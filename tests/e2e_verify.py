import functools
import http.server
import json
import pathlib
import socketserver
import subprocess
import threading
import time
from playwright.sync_api import sync_playwright

WORKSPACE_DIR = pathlib.Path(__file__).resolve().parent.parent
SCRATCH_DIR = pathlib.Path(
    '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/'
    '6c5894ef-e3b3-4160-840f-598c8b0b3e9b/scratch'
)
SCRATCH_DIR.mkdir(parents=True, exist_ok=True)


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def start_ephemeral_server(directory: pathlib.Path):
    handler = functools.partial(QuietHandler, directory=str(directory))
    httpd = socketserver.ThreadingTCPServer(('127.0.0.1', 0), handler)
    httpd.daemon_threads = True
    port = httpd.server_address[1]
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd, port


def start_mock_companion_server(wav_path: pathlib.Path):
    wav_bytes = wav_path.read_bytes()

    class MockCompanionHandler(http.server.BaseHTTPRequestHandler):
        def log_message(self, format, *args):
            pass

        def _send_cors(self):
            self.send_header('Access-Control-Allow-Origin', '*')
            self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
            self.send_header('Access-Control-Allow-Headers', 'Content-Type')
            self.send_header('Access-Control-Expose-Headers', 'X-Video-Title, X-Video-Id, X-Audio-Format')

        def do_OPTIONS(self):
            self.send_response(204)
            self._send_cors()
            self.send_header('Content-Length', '0')
            self.end_headers()

        def do_GET(self):
            if self.path.startswith('/api/health'):
                body = json.dumps({'ok': True, 'service': 'fretcraft-companion', 'ytdlp': True, 'ffmpeg': True}).encode('utf-8')
                self.send_response(200)
                self._send_cors()
                self.send_header('Content-Type', 'application/json; charset=utf-8')
                self.send_header('Content-Length', str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return

            if self.path.startswith('/api/hopamchuan/song'):
                payload = {
                    'ok': True,
                    'title': 'Biển Nhớ (Demo)',
                    'tone': 'Dm',
                    'rhythm': 'Bolero',
                    'sheet': 'Tone gốc: Dm | Điệu: Bolero\n[Dm]Ngày mai em [Gm]đi biển nhớ\n[C]Tên em gọi [F]về\n[Bb]Gọi hồn liễu [A7]rủ lê [Dm]thê',
                    'url': 'https://hopamchuan.com/song/1234/demo',
                }
                body = json.dumps(payload, ensure_ascii=False).encode('utf-8')
                self.send_response(200)
                self._send_cors()
                self.send_header('Content-Type', 'application/json; charset=utf-8')
                self.send_header('Content-Length', str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return

            self.send_response(404)
            self._send_cors()
            self.end_headers()

        def do_POST(self):
            if self.path.startswith('/api/youtube/audio'):
                length = int(self.headers.get('Content-Length') or '0')
                if length:
                    self.rfile.read(length)
                self.send_response(200)
                self._send_cors()
                self.send_header('Content-Type', 'audio/wav')
                self.send_header('Content-Length', str(len(wav_bytes)))
                self.send_header('X-Video-Id', 'dQw4w9WgXcQ')
                self.send_header('X-Video-Title', 'Mock%20YouTube%20Guitar%20Track')
                self.end_headers()
                self.wfile.write(wav_bytes)
                return
            self.send_response(404)
            self._send_cors()
            self.end_headers()

    httpd = socketserver.ThreadingTCPServer(('127.0.0.1', 0), MockCompanionHandler)
    httpd.daemon_threads = True
    port = httpd.server_address[1]
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd, port


def install_external_routes(page):
    def handle_noembed(route):
        route.fulfill(
            status=200,
            content_type='application/json; charset=utf-8',
            body=json.dumps({'title': 'Sơn Tùng M-TP - Demo Guitar [Official MV]', 'author_name': 'Demo Channel'}),
        )

    def handle_yt_embed(route):
        route.fulfill(
            status=200,
            content_type='text/html; charset=utf-8',
            body='<!doctype html><html><body style="margin:0;background:#111;color:#eee;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;">YouTube Player Stub</body></html>',
        )

    page.route('https://noembed.com/**', handle_noembed)
    page.route('https://www.youtube-nocookie.com/**', handle_yt_embed)


def generate_test_wav(wav_path: pathlib.Path):
    """Uses Node + SongAnalyzer Karplus-Strong synthesis to write a realistic 16-bit PCM WAV file."""
    js_script = """
    const fs = require('fs');
    const A = require('./js/song-analyzer.js');
    const synth = A.synthesizeDemoAudio(['G', 'D', 'Em', 'C'], 96, 22050);
    const samples = synth.samples;
    const dataLen = samples.length * 2;
    const buf = Buffer.alloc(44 + dataLen);
    buf.write('RIFF', 0);
    buf.writeUInt32LE(36 + dataLen, 4);
    buf.write('WAVE', 8);
    buf.write('fmt ', 12);
    buf.writeUInt32LE(16, 16);
    buf.writeUInt16LE(1, 20);
    buf.writeUInt16LE(1, 22);
    buf.writeUInt32LE(synth.sampleRate, 24);
    buf.writeUInt32LE(synth.sampleRate * 2, 28);
    buf.writeUInt16LE(2, 32);
    buf.writeUInt16LE(16, 34);
    buf.write('data', 36);
    buf.writeUInt32LE(dataLen, 40);
    for (let i = 0; i < samples.length; i++) {
      const s = Math.max(-1, Math.min(1, samples[i]));
      buf.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
    }
    fs.writeFileSync(process.argv[1], buf);
    """
    subprocess.run(['node', '-e', js_script, str(wav_path)], cwd=str(WORKSPACE_DIR), check=True)


def assert_layout_and_fonts(page, context_label):
    res = page.evaluate("""() => {
      const overflow = document.documentElement.scrollWidth - window.innerWidth;
      const smallTexts = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT);
      let node;
      while ((node = walker.nextNode())) {
        const style = window.getComputedStyle(node);
        if (style.display === 'none' || style.visibility === 'hidden') continue;
        if (node.closest('.fc-hidden') || node.classList.contains('fc-sr-only')) continue;
        const rect = node.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        const hasDirectText = Array.from(node.childNodes).some(
          c => c.nodeType === Node.TEXT_NODE && c.textContent.trim().length > 0
        );
        if (hasDirectText) {
          const fs = parseFloat(style.fontSize);
          if (fs < 11.9) {
            smallTexts.push({ tag: node.tagName, id: node.id, text: node.textContent.trim().slice(0, 30), fs });
          }
        }
      }
      return { overflow, scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth, smallTexts };
    }""")
    assert res['overflow'] <= 1, (
        f"[{context_label}] Horizontal overflow detected: scrollWidth={res['scrollW']} > innerWidth={res['innerW']}"
    )
    assert len(res['smallTexts']) == 0, f"[{context_label}] Found < 12px text: {res['smallTexts']}"


def attach_error_listeners(page):
    errs = {'console': [], 'page': [], 'http': [], 'failed': []}

    def on_console(msg):
        if msg.type == 'error':
            errs['console'].append(msg.text)

    def on_response(resp):
        if resp.status >= 400:
            errs['http'].append(f'{resp.status} {resp.url}')

    def on_failed(req):
        errs['failed'].append(f'{req.failure} {req.url}')

    page.on('console', on_console)
    page.on('pageerror', lambda err: errs['page'].append(str(err)))
    page.on('response', on_response)
    page.on('requestfailed', on_failed)
    return errs


def assert_clean_errors(errs, label):
    assert len(errs['failed']) == 0, f'[{label}] Request failures: {errs["failed"]}'
    assert len(errs['http']) == 0, f'[{label}] HTTP errors: {errs["http"]}'
    assert len(errs['page']) == 0, f'[{label}] Page errors: {errs["page"]}'
    assert len(errs['console']) == 0, f'[{label}] Console errors: {errs["console"]}'


def run_functional_suite(page, wav_path: pathlib.Path, label: str, companion_port: int, capture_shots=False):
    # 0. Verify Vietnamese default + Tone/Reverb selectors + Language Toggle to EN & back to VI
    page.wait_for_selector('#panel-learn')
    assert 'Lộ Trình' in page.inner_text('#tab-btn-learn')
    assert 'Dò Tone' in page.inner_text('#tab-btn-analyzer')
    assert 'Nhạc Lý' in page.inner_text('#tab-btn-theory')
    assert 'Chặng 1:' in page.inner_text('#curriculum-stage-title')
    assert_layout_and_fonts(page, f'{label}:learn_vi')

    page.select_option('#global-tone-select', 'warm_lofi')
    assert page.locator('#global-tone-select').input_value() == 'warm_lofi'
    for rev in ('hall', 'off', 'room'):
        page.select_option('#global-reverb-select', rev)
        assert page.locator('#global-reverb-select').input_value() == rev
    page.select_option('#global-tone-select', 'acoustic')

    if capture_shots:
        time.sleep(0.12)
        page.screenshot(path=str(SCRATCH_DIR / 'desktop_dark_learn.png'))

    page.click('#global-lang-btn')
    assert 'Learn' in page.inner_text('#tab-btn-learn')
    assert 'Song Key Finder' in page.inner_text('#tab-btn-analyzer')
    page.click('#stage-pill-7')
    assert 'Stage 7:' in page.inner_text('#curriculum-stage-title')
    page.click('#global-lang-btn')
    assert 'Lộ Trình' in page.inner_text('#tab-btn-learn')
    page.click('#stage-pill-1')
    assert 'Chặng 1:' in page.inner_text('#curriculum-stage-title')

    # 1. Learn Tab (Stage 1 + Stage 7 deep link)
    page.click('#lesson-complete-s1_l1')
    assert '1 / 21' in page.inner_text('#learn-stat-completed')
    page.click('#routine-start-btn')
    time.sleep(1.1)
    assert page.inner_text('#routine-timer-display') != '01:00'
    page.click('#routine-start-btn')

    page.click('#stage-pill-7')
    page.click('#lesson-launch-s7_l1')
    assert not page.locator('#panel-theory').evaluate("el => el.classList.contains('fc-hidden')")

    # 2. Music Theory Tab (4 sub-views)
    # 2a. Circle of Fifths
    page.locator('#th-cof-svg-host [data-cof-root="7"][data-cof-mode="major"]').click()
    assert 'G' in page.inner_text('#th-key-title')
    page.click('#th-dia-card-5')  # Em
    assert 'Em' in page.inner_text('#th-diag-preview-sym')
    assert_layout_and_fonts(page, f'{label}:theory_cof')
    if capture_shots:
        page.screenshot(path=str(SCRATCH_DIR / 'desktop_dark_theory_cof.png'))

    # Click Relative Minor wedge directly on SVG
    page.locator('#th-cof-svg-host [data-cof-root="9"][data-cof-mode="minor"]').click()
    assert 'Am' in page.inner_text('#th-key-title')
    assert not page.locator('#th-harmonic-v7-hint').evaluate("el => el.classList.contains('fc-hidden')")

    # 2b. Chord Builder & Intervals
    page.click('#th-sub-builder')
    page.select_option('#th-bld-root-select', '6')  # F#
    page.select_option('#th-bld-quality-select', 'maj7')
    assert 'F#maj7' in page.inner_text('#th-bld-symbol')
    page.click('#th-interval-7')
    assert_layout_and_fonts(page, f'{label}:theory_builder')
    if capture_shots:
        page.screenshot(path=str(SCRATCH_DIR / 'desktop_dark_theory_builder.png'))

    # 2c. Progressions & Capo Map
    page.click('#th-sub-capo')
    page.select_option('#th-capo-key-select', '3')  # Eb
    assert 'Capo' in page.inner_text('#th-capo-results-grid')
    assert_layout_and_fonts(page, f'{label}:theory_capo')
    if capture_shots:
        time.sleep(0.12)
        page.screenshot(path=str(SCRATCH_DIR / 'desktop_dark_theory_capo.png'))

    # 2d. Guides & Degree Sound Lab
    page.click('#th-sub-guides')
    assert page.locator('#th-guides-grid article').count() == 5
    assert page.locator('#th-deg-cards-grid .fc-deg-card').count() == 6
    page.select_option('#th-deg-key-select', '9:minor')
    assert 'V7 · E7' in page.inner_text('#th-deg-cards-grid')
    page.select_option('#th-deg-key-select', '0:major')
    assert 'IV · F' in page.inner_text('#th-deg-cards-grid')
    page.click('#th-deg-cadence-btn')
    page.click('#th-deg-pair-1')
    assert_layout_and_fonts(page, f'{label}:theory_guides')
    if capture_shots:
        time.sleep(0.12)
        page.screenshot(path=str(SCRATCH_DIR / 'desktop_dark_theory_guides.png'))
    page.click('#th-deg-practice-btn')
    assert not page.locator('#panel-drills').evaluate("el => el.classList.contains('fc-hidden')")
    assert not page.locator('#drills-ear-view').evaluate("el => el.classList.contains('fc-hidden')")
    assert page.locator('#ear-mode-select').input_value() == 'degrees'

    # 3. Song Analyzer Tab (Demo + WAV Upload + Capo + YouTube + Mic + HopAmChuan)
    page.click('#tab-btn-analyzer')
    # 3a. Demo Track 2 (A Minor)
    page.click('#analyzer-demo-2')
    page.wait_for_selector('#analyzer-audio-results:not(.fc-hidden)')
    assert 'Am' in page.inner_text('#an-key-main')
    assert 'C' in page.inner_text('#an-key-rel')

    # Demo Track 3 (Eb Major -> Capo 1 or 3)
    page.click('#analyzer-demo-3')
    assert 'Eb' in page.inner_text('#an-key-main')
    assert ('Capo 1' in page.inner_text('#an-capo-best')) or ('Capo 3' in page.inner_text('#an-capo-best'))

    # 3b. Real WAV File Upload
    page.set_input_files('#analyzer-file-input', str(wav_path))
    page.wait_for_function(
        "() => document.querySelector('#analyzer-audio-status').textContent.includes('sample_g_major.wav')"
    )
    assert 'G' in page.inner_text('#an-key-main')
    bpm_txt = page.inner_text('#an-bpm-val')
    bpm_num = int(''.join(ch for ch in bpm_txt if ch.isdigit()))
    assert 92 <= bpm_num <= 100, f"Expected ~96 BPM, got {bpm_txt}"
    page.select_option('#an-capo-select', '2')
    assert 'F' in page.inner_text('#an-curr-chord-sym')
    page.select_option('#an-capo-select', '0')

    page.select_option('#an-speed-select', '0.75')
    assert page.locator('#an-speed-select').input_value() == '0.75'
    page.select_option('#an-sensitivity-select', 'fast')
    assert page.locator('#an-sensitivity-select').input_value() == 'fast'
    assert not page.locator('#an-dsp-info-badge').evaluate("el => el.classList.contains('fc-hidden')")
    page.click('#an-vocal-reduce-btn')
    assert not page.locator('#an-vocal-reduce-btn').evaluate("el => el.classList.contains('is-selected')")
    page.click('#an-vocal-reduce-btn')
    assert page.locator('#an-vocal-reduce-btn').evaluate("el => el.classList.contains('is-selected')")
    page.select_option('#an-sensitivity-select', 'standard')
    page.click('#an-loop-a-btn')
    page.click('#an-loop-b-btn')
    assert not page.locator('#an-loop-badge').evaluate("el => el.classList.contains('fc-hidden')")
    assert not page.locator('#an-loop-clear-btn').evaluate("el => el.classList.contains('fc-hidden')")
    assert 'A–B:' in page.inner_text('#an-loop-badge')
    assert_layout_and_fonts(page, f'{label}:analyzer_audio')
    if capture_shots:
        time.sleep(0.12)
        page.screenshot(path=str(SCRATCH_DIR / 'desktop_dark_analyzer_audio.png'))
        page.locator('#an-waveform-host').scroll_into_view_if_needed()
        time.sleep(0.12)
        page.screenshot(path=str(SCRATCH_DIR / 'desktop_dark_analyzer_wave.png'))
        page.evaluate("window.scrollTo(0, 0)")

    page.click('#an-loop-clear-btn')
    assert page.locator('#an-loop-badge').evaluate("el => el.classList.contains('fc-hidden')")
    page.select_option('#an-speed-select', '1')

    # Send to Jam and come back, then Export to HopAmChuan Chord Sheet
    page.click('#an-send-jam-btn')
    assert not page.locator('#panel-jam').evaluate("el => el.classList.contains('fc-hidden')")
    page.click('#tab-btn-analyzer')
    page.click('#an-export-sheet-btn')
    assert not page.locator('#analyzer-text-view').evaluate("el => el.classList.contains('fc-hidden')")
    assert not page.locator('#analyzer-text-results').evaluate("el => el.classList.contains('fc-hidden')")
    assert page.inner_text('#an-txt-key').strip() != '—'

    # 3c. YouTube URL Detector & Companion Extraction
    page.click('#an-sub-youtube')
    page.fill('#an-yt-url', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ')
    page.click('#an-yt-load-btn')
    page.wait_for_selector('#an-yt-workspace:not(.fc-hidden)')
    page.wait_for_function(
        "() => document.querySelector('#an-yt-title').textContent.includes('Demo Guitar')"
    )
    iframe_src = page.locator('#an-yt-embed-host iframe').get_attribute('src') or ''
    assert 'youtube-nocookie.com/embed/dQw4w9WgXcQ' in iframe_src
    assert_layout_and_fonts(page, f'{label}:analyzer_youtube')
    if capture_shots:
        time.sleep(0.15)
        page.screenshot(path=str(SCRATCH_DIR / 'desktop_dark_analyzer_youtube.png'))

    # Companion Server Ping + Auto-Extract Audio End-to-End
    page.locator('#an-yt-server-details summary').click()
    page.fill('#an-server-url', f'http://127.0.0.1:{companion_port}')
    page.dispatch_event('#an-server-url', 'change')
    page.click('#an-server-ping-btn')
    page.wait_for_function(
        "() => document.querySelector('#an-server-status').textContent.includes('OK')"
    )
    page.click('#an-yt-server-analyze-btn')
    page.wait_for_function(
        "() => document.querySelector('#analyzer-audio-status').textContent.includes('Mock YouTube Guitar Track')"
    )
    assert 'G' in page.inner_text('#an-key-main')
    bpm_yt = int(''.join(ch for ch in page.inner_text('#an-bpm-val') if ch.isdigit()))
    assert 92 <= bpm_yt <= 100, f"Expected ~96 BPM from YouTube companion audio, got {bpm_yt}"

    # 3d. Live Mic View Layout
    page.click('#an-sub-mic')
    assert_layout_and_fonts(page, f'{label}:analyzer_mic')

    # 3e. HopAmChuan / Chord Sheet + Interactive Chords + Capo + AutoScroll + Songbook + Companion URL Import
    page.click('#an-sub-text')
    page.click('#an-text-preset-0')
    assert 'Am' in page.inner_text('#an-txt-key')
    page.click('#an-tr-up-btn')
    page.click('#an-tr-up-btn')
    assert 'Bm' in page.inner_text('#an-txt-key')
    assert '[Bm]' in page.inner_text('#an-txt-preview')

    # Preset 1: Bolero with metadata + clickable inline chord + Songbook save
    page.click('#an-text-preset-1')
    assert 'Bolero' in page.inner_text('#an-txt-meta-strip')
    page.locator('#an-txt-preview .fc-inline-chord-btn').first.click()
    assert page.inner_text('#an-txt-active-sym') != '—'

    page.fill('#an-song-title-input', 'Bài Bolero Mẫu')
    page.click('#an-song-save-btn')
    assert 'Bài Bolero Mẫu' in page.inner_text('#an-songbook-list')

    # AutoScroll toggle
    page.click('#an-autoscroll-btn')
    assert page.locator('#an-autoscroll-btn').evaluate("el => el.classList.contains('is-selected')")
    page.click('#an-autoscroll-btn')
    assert not page.locator('#an-autoscroll-btn').evaluate("el => el.classList.contains('is-selected')")

    # Companion Server HopAmChuan URL import
    page.fill('#an-hac-query', 'https://hopamchuan.com/song/1234/demo')
    page.click('#an-hac-import-btn')
    page.wait_for_function(
        "() => document.querySelector('#an-hac-status').textContent.includes('Biển Nhớ')"
    )
    assert 'Dm' in page.inner_text('#an-txt-key')
    assert '[Dm]' in page.inner_text('#an-txt-preview')

    assert_layout_and_fonts(page, f'{label}:analyzer_text')
    if capture_shots:
        time.sleep(0.12)
        page.screenshot(path=str(SCRATCH_DIR / 'desktop_dark_analyzer_text.png'))
        page.locator('#an-txt-preview').scroll_into_view_if_needed()
        time.sleep(0.12)
        page.screenshot(path=str(SCRATCH_DIR / 'desktop_dark_analyzer_hac.png'))
        page.locator('#an-txt-diagrams-grid').scroll_into_view_if_needed()
        time.sleep(0.12)
        page.screenshot(path=str(SCRATCH_DIR / 'desktop_dark_analyzer_text_lower.png'))
        page.evaluate("window.scrollTo(0, 0)")

    # 4. Chords & Switch Trainer
    page.click('#tab-btn-chords')
    page.click('#chords-sub-switch')
    assert '2nd (B) fret 1' in page.inner_text('#switch-anchor-summary')
    page.click('#switch-drill-tap-btn')
    page.click('#switch-drill-tap-btn')
    assert page.inner_text('#switch-drill-count') == '2'
    page.click('#switch-drill-reset-btn')
    assert_layout_and_fonts(page, f'{label}:chords_switch')

    page.click('#chords-sub-library')
    page.fill('#chord-search-input', 'F')
    page.click('#chord-pick-F')
    page.select_option('#chord-capo-select', '2')
    capo_badge = page.inner_text('#chord-capo-badge')
    assert ('Vang thành G' in capo_badge) or ('Sounds as G' in capo_badge), f"Unexpected capo badge: {capo_badge}"
    page.select_option('#chord-capo-select', '0')
    page.fill('#chord-search-input', '')
    assert_layout_and_fonts(page, f'{label}:chords_lib')

    # 5. Jam Tab
    page.click('#tab-btn-jam')
    initial_bars = page.locator('#jam-bar-strip .fc-bar-tile').count()
    page.click('#jam-add-chord-btn')
    assert page.locator('#jam-bar-strip .fc-bar-tile').count() == initial_bars + 1

    page.select_option('#jam-pattern-select', 'fingerpick_ballad')
    assert page.locator('#jam-strum-rail-host svg').count() >= 1
    assert len(page.inner_text('#jam-pattern-feel').strip()) > 0
    page.select_option('#jam-pattern-select', 'bolero_classic')
    assert page.locator('#jam-strum-rail-host svg').count() >= 1

    page.click('#jam-countin-btn')
    assert page.locator('#jam-countin-btn').evaluate("el => el.classList.contains('is-selected')")
    page.click('#jam-play-btn')
    time.sleep(0.55)
    page.click('#jam-play-btn')
    assert_layout_and_fonts(page, f'{label}:jam')
    if capture_shots:
        time.sleep(0.12)
        page.screenshot(path=str(SCRATCH_DIR / 'desktop_dark_jam.png'))
    page.click('#jam-countin-btn')

    # 6. Fretboard Tab
    page.click('#tab-btn-fretboard')
    page.select_option('#fb-root-select', '9')
    page.select_option('#fb-scale-select', 'minor_pentatonic')
    page.select_option('#fb-position-select', '1')
    page.locator('#fb-svg-host [data-fret-string="0"][data-fret-num="5"]').click()
    assert page.inner_text('#fb-active-note') == 'A2'
    assert page.inner_text('#fb-active-freq') == '110.0 Hz'
    assert_layout_and_fonts(page, f'{label}:fretboard')

    # 7. Tuner & Metronome Tab
    page.click('#tab-btn-tuner')
    page.select_option('#tuner-tuning-select', 'drop_d')
    assert 'D2' in page.inner_text('#tuner-peg-0')
    page.click('#metro-plus5-btn')
    assert page.inner_text('#metro-bpm-display') == '95'
    page.select_option('#tuner-tuning-select', 'standard')
    assert_layout_and_fonts(page, f'{label}:tuner')

    # 8. Drills Tab (Fretboard Quiz + Ear Trainer + Key/Theory Quiz)
    page.click('#tab-btn-drills')
    page.click('#drills-sub-fretboard')
    page.click('#quiz-note-btn-0')
    assert '(0/1)' in page.inner_text('#quiz-accuracy') or '(1/1)' in page.inner_text('#quiz-accuracy')
    assert_layout_and_fonts(page, f'{label}:drills_fretboard')

    page.click('#drills-sub-ear')
    page.select_option('#ear-mode-select', 'degrees')
    assert not page.locator('#ear-context-banner').evaluate("el => el.classList.contains('fc-hidden')")
    assert not page.locator('#ear-hint-btn').evaluate("el => el.classList.contains('fc-hidden')")
    page.click('#ear-hint-btn')
    page.locator('#ear-options-pad button').first.click()
    assert ('(0/' in page.inner_text('#ear-accuracy')) or ('(1/' in page.inner_text('#ear-accuracy'))
    if capture_shots:
        time.sleep(0.12)
        page.screenshot(path=str(SCRATCH_DIR / 'desktop_dark_drills_ear_degrees.png'))
    page.select_option('#ear-mode-select', 'progressions')
    assert page.locator('#ear-options-pad.is-wide').count() == 1
    page.locator('#ear-options-pad button').first.click()
    page.select_option('#ear-mode-select', 'chords')
    assert page.locator('#ear-context-banner').evaluate("el => el.classList.contains('fc-hidden')")
    page.locator('#ear-options-pad button').first.click()
    page.select_option('#ear-mode-select', 'intervals')
    page.locator('#ear-options-pad button').first.click()
    page.select_option('#ear-mode-select', 'degrees')
    assert_layout_and_fonts(page, f'{label}:drills_ear')

    page.click('#drills-sub-theory')
    page.click('#tq-opt-0')
    assert '(0/1)' in page.inner_text('#tq-accuracy') or '(1/1)' in page.inner_text('#tq-accuracy')
    page.select_option('#tq-mode-select', 'roman')
    page.click('#tq-opt-0')
    assert_layout_and_fonts(page, f'{label}:drills_theory')
    if capture_shots:
        page.screenshot(path=str(SCRATCH_DIR / 'desktop_dark_drills_theory.png'))


def main():
    wav_path = SCRATCH_DIR / 'sample_g_major.wav'
    generate_test_wav(wav_path)

    httpd, port = start_ephemeral_server(WORKSPACE_DIR)
    comp_httpd, comp_port = start_mock_companion_server(wav_path)
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True)

            # A. Desktop 1280x800 Dark + Light Theme
            ctx_desk = browser.new_context(viewport={'width': 1280, 'height': 800})
            page = ctx_desk.new_page()
            install_external_routes(page)
            errs = attach_error_listeners(page)
            page.goto(f'http://127.0.0.1:{port}/index.html', wait_until='networkidle')
            run_functional_suite(page, wav_path, 'desktop_dark', comp_port, capture_shots=True)

            # Light theme checks
            page.click('#standalone-theme-btn')
            bg_light = page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--background').trim()")
            assert bg_light == '#f7f4ee', f"Light mode failed: {bg_light}"

            page.click('#tab-btn-theory')
            page.click('#th-sub-cof')
            time.sleep(0.15)
            assert_layout_and_fonts(page, 'desktop_light_theory')
            page.screenshot(path=str(SCRATCH_DIR / 'desktop_light_theory_cof.png'))

            page.click('#tab-btn-analyzer')
            page.click('#an-sub-audio')
            time.sleep(0.15)
            assert_layout_and_fonts(page, 'desktop_light_analyzer')
            page.screenshot(path=str(SCRATCH_DIR / 'desktop_light_analyzer_audio.png'))

            page.click('#an-sub-youtube')
            time.sleep(0.15)
            assert_layout_and_fonts(page, 'desktop_light_youtube')
            page.screenshot(path=str(SCRATCH_DIR / 'desktop_light_analyzer_youtube.png'))

            assert_clean_errors(errs, 'desktop')
            ctx_desk.close()
            print('Desktop Dark + Light E2E passed!')

            # B. Mobile 375x812 Dark Theme across all 8 tabs & analyzer/theory views
            ctx_mob = browser.new_context(viewport={'width': 375, 'height': 812})
            page_m = ctx_mob.new_page()
            install_external_routes(page_m)
            errs_m = attach_error_listeners(page_m)
            page_m.goto(f'http://127.0.0.1:{port}/index.html', wait_until='networkidle')

            for tab_id in ['learn', 'analyzer', 'theory', 'chords', 'jam', 'fretboard', 'tuner', 'drills']:
                page_m.click(f'#tab-btn-{tab_id}')
                if tab_id == 'analyzer':
                    page_m.click('#analyzer-demo-0')
                    page_m.wait_for_selector('#analyzer-audio-results:not(.fc-hidden)')
                    assert_layout_and_fonts(page_m, 'mobile_analyzer_audio')
                    page_m.screenshot(path=str(SCRATCH_DIR / 'mobile_dark_analyzer.png'))

                    page_m.click('#an-sub-youtube')
                    page_m.fill('#an-yt-url', 'https://youtu.be/dQw4w9WgXcQ')
                    page_m.click('#an-yt-load-btn')
                    page_m.wait_for_selector('#an-yt-workspace:not(.fc-hidden)')
                    time.sleep(0.12)
                    assert_layout_and_fonts(page_m, 'mobile_analyzer_youtube')
                    page_m.screenshot(path=str(SCRATCH_DIR / 'mobile_dark_analyzer_youtube.png'))

                    page_m.click('#an-sub-text')
                    assert_layout_and_fonts(page_m, 'mobile_analyzer_text')
                elif tab_id == 'theory':
                    assert_layout_and_fonts(page_m, 'mobile_theory_cof')
                    page_m.screenshot(path=str(SCRATCH_DIR / 'mobile_dark_theory.png'))
                    page_m.click('#th-sub-builder')
                    assert_layout_and_fonts(page_m, 'mobile_theory_builder')
                    page_m.click('#th-sub-capo')
                    assert_layout_and_fonts(page_m, 'mobile_theory_capo')
                    page_m.click('#th-sub-guides')
                    time.sleep(0.12)
                    assert_layout_and_fonts(page_m, 'mobile_theory_guides')
                    page_m.screenshot(path=str(SCRATCH_DIR / 'mobile_dark_theory_guides.png'))
                elif tab_id == 'drills':
                    assert_layout_and_fonts(page_m, 'mobile_drills_fretboard')
                    page_m.click('#drills-sub-ear')
                    time.sleep(0.12)
                    assert_layout_and_fonts(page_m, 'mobile_drills_ear')
                    page_m.screenshot(path=str(SCRATCH_DIR / 'mobile_dark_drills_ear.png'))
                else:
                    assert_layout_and_fonts(page_m, f'mobile_{tab_id}')
                    if tab_id in ('learn', 'jam'):
                        page_m.screenshot(path=str(SCRATCH_DIR / f'mobile_dark_{tab_id}.png'))

            assert_clean_errors(errs_m, 'mobile')
            ctx_mob.close()
            browser.close()
            print('Mobile 375x812 E2E across all 8 tabs passed!')
    finally:
        comp_httpd.shutdown()
        httpd.shutdown()


if __name__ == '__main__':
    main()

