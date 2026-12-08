#!/usr/bin/env python3
"""Optional local companion HTTP server for FretCraft Guitar Studio.

Provides zero-dependency (Python 3 stdlib) CORS endpoints on 127.0.0.1:8787 so
the browser studio (whether running locally or from GitHub Pages HTTPS) can:
  1. Check companion capabilities (`GET /api/health`)
  2. Extract audio from a YouTube URL via local `yt-dlp` (`POST /api/youtube/audio`)
  3. Fetch & parse public HopAmChuan song sheets or search pages (`GET /api/hopamchuan/song`, `GET /api/hopamchuan/search`)
     — strictly respecting anti-bot/Cloudflare responses without bypassing protections.

Usage:
    python3 tools/companion_server.py --port 8787
"""

from __future__ import annotations

import argparse
import html
from html.parser import HTMLParser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
import os
import pathlib
import re
import shutil
import subprocess
import tempfile
from typing import Any, Dict, List, Optional, Tuple
import urllib.error
import urllib.parse
import urllib.request

ALLOWED_YOUTUBE_HOSTS = {
    'youtube.com',
    'www.youtube.com',
    'm.youtube.com',
    'music.youtube.com',
    'youtube-nocookie.com',
    'www.youtube-nocookie.com',
    'youtu.be',
    'www.youtu.be',
}
YOUTUBE_ID_RE = re.compile(r'^[A-Za-z0-9_-]{11}$')
ALLOWED_HAC_HOSTS = {
    'hopamchuan.com',
    'www.hopamchuan.com',
    'hopamchuan.app',
    'www.hopamchuan.app',
}
ANTI_BOT_MARKERS = (
    'cf-browser-verification',
    'challenge-platform',
    '__cf_chl_',
    'just a moment...',
    'g-recaptcha',
    'hcaptcha',
    'turnstile',
)


def extract_youtube_id(raw_url: str) -> Optional[str]:
    """Extracts and strictly validates an 11-char YouTube video ID from a URL or ID."""
    raw = (raw_url or '').strip()
    if not raw:
        return None
    if YOUTUBE_ID_RE.match(raw):
        return raw

    candidate = raw if re.match(r'^https?://', raw, re.I) else f'https://{raw}'
    try:
        parsed = urllib.parse.urlparse(candidate)
    except Exception:
        return None

    host = (parsed.hostname or '').lower()
    if host not in ALLOWED_YOUTUBE_HOSTS:
        return None

    vid = ''
    if host in ('youtu.be', 'www.youtu.be'):
        seg = parsed.path.lstrip('/').split('/')[0]
        if YOUTUBE_ID_RE.match(seg):
            vid = seg
    else:
        qs = urllib.parse.parse_qs(parsed.query)
        v_list = qs.get('v') or []
        if v_list and YOUTUBE_ID_RE.match(v_list[0]):
            vid = v_list[0]
        else:
            parts = parsed.path.lstrip('/').split('/')
            if len(parts) >= 2 and parts[0] in ('embed', 'shorts', 'live', 'v') and YOUTUBE_ID_RE.match(parts[1]):
                vid = parts[1]

    return vid if YOUTUBE_ID_RE.match(vid) else None


def validate_hopamchuan_url(raw_url: str) -> Tuple[bool, str]:
    """Strictly allowlists HopAmChuan HTTP(S) URLs to prevent SSRF."""
    raw = (raw_url or '').strip()
    if not raw:
        return False, 'empty_url'
    try:
        parsed = urllib.parse.urlparse(raw)
    except Exception:
        return False, 'invalid_url'

    if parsed.scheme not in ('https', 'http'):
        return False, 'invalid_scheme'
    if parsed.username or parsed.password:
        return False, 'invalid_userinfo'
    host = (parsed.hostname or '').lower()
    if host not in ALLOWED_HAC_HOSTS:
        return False, 'disallowed_host'
    clean = urllib.parse.urlunparse((parsed.scheme, host, parsed.path or '/', parsed.params, parsed.query, ''))
    return True, clean


def is_bot_challenge_html(html_text: str) -> bool:
    low = (html_text or '').lower()
    return any(marker in low for marker in ANTI_BOT_MARKERS)


class _HopAmChuanSongParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.in_title = False
        self.title_buf: List[str] = []
        self.in_h1 = False
        self.h1_buf: List[str] = []
        self.in_lyric_root = False
        self.lyric_depth = 0
        self.chord_span_depth = 0
        self.chord_buf: List[str] = []
        self.skip_depth = 0
        self.lines_buf: List[str] = []
        self.fallback_buf: List[str] = []
        self.meta_tone = ''
        self.meta_rhythm = ''
        self._in_tone_tag = False
        self._tone_buf: List[str] = []
        self._in_rhythm_tag = False
        self._rhythm_buf: List[str] = []

    @staticmethod
    def _attr_map(attrs: List[Tuple[str, Optional[str]]]) -> Dict[str, str]:
        return {k.lower(): (v or '') for k, v in attrs}

    def handle_starttag(self, tag: str, attrs: List[Tuple[str, Optional[str]]]) -> None:
        tag = tag.lower()
        am = self._attr_map(attrs)
        cls = am.get('class', '').lower()
        el_id = am.get('id', '').lower()

        if tag in ('script', 'style', 'noscript'):
            self.skip_depth += 1
            return
        if self.skip_depth > 0:
            return

        if tag == 'title':
            self.in_title = True
        elif tag == 'h1':
            self.in_h1 = True

        if 'song-tone' in cls or el_id in ('song-tone', 'tone'):
            self._in_tone_tag = True
        if 'song-rhythm' in cls or 'rhythm' in cls or el_id in ('song-rhythm', 'rhythm'):
            self._in_rhythm_tag = True

        if not self.in_lyric_root and (
            el_id in ('song-lyric', 'lyric', 'song_lyric')
            or 'song-lyric' in cls
            or 'chord_lyric_area' in cls
            or cls == 'lyric'
        ):
            self.in_lyric_root = True
            self.lyric_depth = 1
            return

        if self.in_lyric_root and tag not in ('br', 'img', 'hr', 'meta', 'link', 'input'):
            self.lyric_depth += 1

        if tag == 'span':
            if self.chord_span_depth > 0:
                self.chord_span_depth += 1
                return
            if 'hopamchuan_chord' in cls or 'chord_inline' in cls or 'chord' in cls.split():
                self.chord_span_depth = 1
                self.chord_buf = []
                return

        if tag == 'br':
            if self.in_lyric_root:
                self.lines_buf.append('\n')
            else:
                self.fallback_buf.append('\n')

    def handle_endtag(self, tag: str) -> None:
        tag = tag.lower()
        if tag in ('script', 'style', 'noscript') and self.skip_depth > 0:
            self.skip_depth -= 1
            return
        if self.skip_depth > 0:
            return

        if tag == 'title':
            self.in_title = False
        elif tag == 'h1':
            self.in_h1 = False
        elif self._in_tone_tag and tag in ('span', 'div', 'strong', 'a'):
            self._in_tone_tag = False
            cand = ''.join(self._tone_buf).strip()
            if cand and not self.meta_tone:
                self.meta_tone = cand
            self._tone_buf = []
        elif self._in_rhythm_tag and tag in ('span', 'div', 'strong', 'a'):
            self._in_rhythm_tag = False
            cand = ''.join(self._rhythm_buf).strip()
            if cand and not self.meta_rhythm:
                self.meta_rhythm = cand
            self._rhythm_buf = []

        if self.chord_span_depth > 0 and tag == 'span':
            self.chord_span_depth -= 1
            if self.chord_span_depth == 0:
                chord_txt = ''.join(self.chord_buf).strip().strip('[]')
                self.chord_buf = []
                if chord_txt:
                    token = f'[{chord_txt}]'
                    if self.in_lyric_root:
                        self.lines_buf.append(token)
                    else:
                        self.fallback_buf.append(token)

        if self.in_lyric_root and tag not in ('br', 'img', 'hr', 'meta', 'link', 'input'):
            if tag in ('div', 'p', 'li', 'pre'):
                self.lines_buf.append('\n')
            self.lyric_depth -= 1
            if self.lyric_depth <= 0:
                self.in_lyric_root = False
                self.lyric_depth = 0

    def handle_data(self, data: str) -> None:
        if self.skip_depth > 0:
            return
        if self.in_title:
            self.title_buf.append(data)
        if self.in_h1:
            self.h1_buf.append(data)
        if self._in_tone_tag:
            self._tone_buf.append(data)
        if self._in_rhythm_tag:
            self._rhythm_buf.append(data)

        if self.chord_span_depth > 0:
            self.chord_buf.append(data)
        elif self.in_lyric_root:
            self.lines_buf.append(data)
        else:
            self.fallback_buf.append(data)


def parse_hopamchuan_html(html_text: str) -> Dict[str, Any]:
    """Parses a HopAmChuan song page into title, metadata, and normalized `[Chord]lyric` sheet."""
    parser = _HopAmChuanSongParser()
    parser.feed(html_text or '')
    parser.close()

    h1_text = re.sub(r'\s+', ' ', ''.join(parser.h1_buf)).strip()
    page_title = re.sub(r'\s+', ' ', ''.join(parser.title_buf)).strip()
    title = h1_text or page_title.split('|')[0].strip() or 'HopAmChuan Song'

    raw_body = ''.join(parser.lines_buf) if parser.lines_buf else ''.join(parser.fallback_buf)
    cleaned_lines: List[str] = []
    for line in raw_body.splitlines():
        line_norm = re.sub(r'[ \t]{2,}', ' ', html.unescape(line)).strip()
        if line_norm or (cleaned_lines and cleaned_lines[-1] != ''):
            cleaned_lines.append(line_norm)
    sheet_body = '\n'.join(cleaned_lines).strip()

    headers: List[str] = []
    if parser.meta_tone and not re.search(r'^\s*tone\b', sheet_body, re.I | re.M):
        headers.append(f'Tone: {parser.meta_tone}')
    if parser.meta_rhythm and not re.search(r'^\s*(?:điệu|rhythm)\b', sheet_body, re.I | re.M):
        headers.append(f'Điệu: {parser.meta_rhythm}')

    full_sheet = ('\n'.join(headers) + '\n\n' + sheet_body).strip() if headers else sheet_body

    return {
        'title': title,
        'tone': parser.meta_tone,
        'rhythm': parser.meta_rhythm,
        'sheet': full_sheet,
    }


def parse_hopamchuan_search_html(html_text: str) -> List[Dict[str, str]]:
    """Extracts song search hits from a HopAmChuan search result HTML page."""
    results: List[Dict[str, str]] = []
    seen: set[str] = set()
    pattern = re.compile(
        r'<a[^>]+href=["\']((?:https?://(?:www\.)?hopamchuan\.(?:com|app))?/song/\d+/[^"\']+)["\'][^>]*>(.*?)</a>',
        re.I | re.S,
    )
    for m in pattern.finditer(html_text or ''):
        href = html.unescape(m.group(1)).strip()
        if href.startswith('/'):
            href = f'https://hopamchuan.com{href}'
        if href in seen:
            continue
        inner = re.sub(r'<[^>]+>', ' ', m.group(2))
        title = re.sub(r'\s+', ' ', html.unescape(inner)).strip()
        if not title:
            continue
        seen.add(href)
        results.append({'title': title, 'url': href, 'tone': ''})
        if len(results) >= 10:
            break
    return results


class _SafeHopAmChuanRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        abs_url = urllib.parse.urljoin(req.full_url, newurl)
        ok, clean = validate_hopamchuan_url(abs_url)
        if not ok:
            raise urllib.error.HTTPError(abs_url, 403, f'Disallowed redirect host: {clean}', headers, fp)
        return super().redirect_request(req, fp, code, msg, headers, clean)


def fetch_hopamchuan_html(url: str, timeout_sec: float = 10.0) -> Tuple[int, str]:
    opener = urllib.request.build_opener(_SafeHopAmChuanRedirect())
    req = urllib.request.Request(
        url,
        headers={
            'User-Agent': 'Mozilla/5.0 (compatible; FretCraftStudio/1.0)',
            'Accept': 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7',
        },
    )
    with opener.open(req, timeout=timeout_sec) as resp:
        raw = resp.read(2 * 1024 * 1024)
        charset = resp.headers.get_content_charset() or 'utf-8'
        return resp.getcode() or 200, raw.decode(charset, errors='replace')


def extract_youtube_audio_file(watch_url: str, out_dir: str) -> Tuple[pathlib.Path, str]:
    ytdlp = shutil.which('yt-dlp')
    if not ytdlp:
        raise FileNotFoundError('yt-dlp binary not found on PATH')
    ffmpeg = shutil.which('ffmpeg')

    title = watch_url
    try:
        meta_proc = subprocess.run(
            [ytdlp, '--no-playlist', '--no-warnings', '--print', 'title', '--skip-download', watch_url],
            capture_output=True,
            text=True,
            timeout=20,
            check=False,
        )
        if meta_proc.returncode == 0 and meta_proc.stdout.strip():
            title = meta_proc.stdout.strip().splitlines()[0]
    except Exception:
        pass

    out_template = str(pathlib.Path(out_dir) / 'audio.%(ext)s')
    cmd = [ytdlp, '--no-playlist', '--no-warnings', '--max-filesize', '30M', '-o', out_template]
    if ffmpeg:
        cmd.extend(['-x', '--audio-format', 'wav', '--postprocessor-args', 'ffmpeg:-ac 2 -ar 22050'])
    else:
        cmd.extend(['-f', 'bestaudio[ext=m4a]/bestaudio'])
    cmd.append(watch_url)

    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=90, check=False)
    if proc.returncode != 0:
        err_msg = (proc.stderr or proc.stdout or 'yt-dlp failed').strip().splitlines()[-1]
        raise RuntimeError(err_msg)

    files = sorted(pathlib.Path(out_dir).glob('audio.*'))
    if not files:
        raise RuntimeError('yt-dlp succeeded but produced no audio file')
    return files[0], title


class CompanionHandler(BaseHTTPRequestHandler):
    server_version = 'FretCraftCompanion/1.0'

    def log_message(self, format: str, *args: Any) -> None:
        if os.environ.get('FRETCRAFT_QUIET') == '1':
            return
        super().log_message(format, *args)

    def _send_cors(self) -> None:
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.send_header('Access-Control-Expose-Headers', 'X-Video-Title, X-Video-Id, X-Audio-Format')

    def _send_json(self, code: int, payload: Dict[str, Any]) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode('utf-8')
        self.send_response(code)
        self._send_cors()
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self._send_cors()
        self.send_header('Content-Length', '0')
        self.end_headers()

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == '/api/health':
            self._send_json(
                200,
                {
                    'ok': True,
                    'service': 'fretcraft-companion',
                    'ytdlp': bool(shutil.which('yt-dlp')),
                    'ffmpeg': bool(shutil.which('ffmpeg')),
                },
            )
            return

        if parsed.path == '/api/hopamchuan/song':
            qs = urllib.parse.parse_qs(parsed.query)
            raw_url = (qs.get('url') or [''])[0]
            ok, clean_or_err = validate_hopamchuan_url(raw_url)
            if not ok:
                self._send_json(400, {'ok': False, 'error': clean_or_err, 'message': 'Invalid HopAmChuan URL.'})
                return
            try:
                _, body = fetch_hopamchuan_html(clean_or_err)
                if is_bot_challenge_html(body):
                    self._send_json(
                        502,
                        {
                            'ok': False,
                            'error': 'blocked_by_host',
                            'message': 'HopAmChuan returned an anti-bot/Cloudflare challenge page. Open the link in your browser and copy-paste the chords directly.',
                        },
                    )
                    return
                parsed_song = parse_hopamchuan_html(body)
                self._send_json(200, {'ok': True, 'url': clean_or_err, **parsed_song})
            except urllib.error.HTTPError as he:
                if he.code in (403, 429, 503):
                    self._send_json(
                        502,
                        {
                            'ok': False,
                            'error': 'blocked_by_host',
                            'httpStatus': he.code,
                            'message': 'HopAmChuan blocked automated fetch (HTTP ' + str(he.code) + '). Please copy-paste directly in browser.',
                        },
                    )
                else:
                    self._send_json(502, {'ok': False, 'error': 'upstream_http', 'httpStatus': he.code})
            except Exception as exc:
                self._send_json(502, {'ok': False, 'error': 'fetch_failed', 'message': str(exc)})
            return

        if parsed.path == '/api/hopamchuan/search':
            qs = urllib.parse.parse_qs(parsed.query)
            query = (qs.get('q') or [''])[0].strip()
            if not query:
                self._send_json(400, {'ok': False, 'error': 'empty_query'})
                return
            search_url = f'https://hopamchuan.com/search?q={urllib.parse.quote(query)}'
            try:
                _, body = fetch_hopamchuan_html(search_url)
                if is_bot_challenge_html(body):
                    self._send_json(
                        502,
                        {
                            'ok': False,
                            'error': 'blocked_by_host',
                            'message': 'HopAmChuan search is protected by Cloudflare/anti-bot. Use direct browser search instead.',
                        },
                    )
                    return
                hits = parse_hopamchuan_search_html(body)
                self._send_json(200, {'ok': True, 'query': query, 'results': hits})
            except urllib.error.HTTPError as he:
                err_code = 'blocked_by_host' if he.code in (403, 429, 503) else 'upstream_http'
                self._send_json(502, {'ok': False, 'error': err_code, 'httpStatus': he.code})
            except Exception as exc:
                self._send_json(502, {'ok': False, 'error': 'fetch_failed', 'message': str(exc)})
            return

        self._send_json(404, {'ok': False, 'error': 'not_found'})

    def do_POST(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path != '/api/youtube/audio':
            self._send_json(404, {'ok': False, 'error': 'not_found'})
            return

        length = int(self.headers.get('Content-Length') or '0')
        if length <= 0 or length > 16384:
            self._send_json(400, {'ok': False, 'error': 'invalid_body_length'})
            return

        try:
            payload = json.loads(self.rfile.read(length).decode('utf-8'))
        except Exception:
            self._send_json(400, {'ok': False, 'error': 'invalid_json'})
            return

        vid = extract_youtube_id(str(payload.get('url') or ''))
        if not vid:
            self._send_json(400, {'ok': False, 'error': 'invalid_youtube_url'})
            return

        if not shutil.which('yt-dlp'):
            self._send_json(
                501,
                {
                    'ok': False,
                    'error': 'yt_dlp_missing',
                    'message': 'yt-dlp is not installed on the companion host. Install yt-dlp (and optionally ffmpeg) to extract YouTube audio.',
                },
            )
            return

        watch_url = f'https://www.youtube.com/watch?v={vid}'
        try:
            with tempfile.TemporaryDirectory() as tmpdir:
                audio_path, title = extract_youtube_audio_file(watch_url, tmpdir)
                data = audio_path.read_bytes()
                ctype = mimetypes.guess_type(str(audio_path))[0] or 'application/octet-stream'
                if audio_path.suffix.lower() == '.wav':
                    ctype = 'audio/wav'
                elif audio_path.suffix.lower() in ('.m4a', '.mp4'):
                    ctype = 'audio/mp4'
                elif audio_path.suffix.lower() == '.webm':
                    ctype = 'audio/webm'

                self.send_response(200)
                self._send_cors()
                self.send_header('Content-Type', ctype)
                self.send_header('Content-Length', str(len(data)))
                self.send_header('X-Video-Id', vid)
                self.send_header('X-Video-Title', urllib.parse.quote(title, safe=''))
                self.send_header('X-Audio-Format', audio_path.suffix.lstrip('.'))
                self.end_headers()
                self.wfile.write(data)
        except Exception as exc:
            self._send_json(502, {'ok': False, 'error': 'ytdlp_failed', 'message': str(exc)})


def main() -> None:
    ap = argparse.ArgumentParser(description='FretCraft optional local companion server')
    ap.add_argument('--host', default='127.0.0.1', help='Bind host (default 127.0.0.1)')
    ap.add_argument('--port', type=int, default=int(os.environ.get('PORT', '8787')), help='Port (default 8787)')
    args = ap.parse_args()

    httpd = ThreadingHTTPServer((args.host, args.port), CompanionHandler)
    print(f'FretCraft companion server listening on http://{args.host}:{args.port}')
    print(f'  yt-dlp: {"available" if shutil.which("yt-dlp") else "not installed"}')
    print(f'  ffmpeg: {"available" if shutil.which("ffmpeg") else "not installed"}')
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()


if __name__ == '__main__':
    main()
