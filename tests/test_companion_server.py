import http.server
import json
import os
import pathlib
import sys
import threading
import unittest
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))

import companion_server  # noqa: E402


class CompanionServerTests(unittest.TestCase):
    def test_extract_youtube_id(self):
        self.assertEqual(companion_server.extract_youtube_id('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10'), 'dQw4w9WgXcQ')
        self.assertEqual(companion_server.extract_youtube_id('https://youtu.be/dQw4w9WgXcQ'), 'dQw4w9WgXcQ')
        self.assertEqual(companion_server.extract_youtube_id('https://music.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ')
        self.assertEqual(companion_server.extract_youtube_id('https://youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ')
        self.assertEqual(companion_server.extract_youtube_id('dQw4w9WgXcQ'), 'dQw4w9WgXcQ')

        for bad in ['', 'https://evil.com/watch?v=dQw4w9WgXcQ', 'http://127.0.0.1/watch?v=dQw4w9WgXcQ', 'abc;rm -rf /']:
            self.assertIsNone(companion_server.extract_youtube_id(bad))

    def test_validate_hopamchuan_url_ssrf_guard(self):
        ok, clean = companion_server.validate_hopamchuan_url('https://hopamchuan.com/song/1234/em-cua-ngay-hom-qua')
        self.assertTrue(ok)
        self.assertEqual(clean, 'https://hopamchuan.com/song/1234/em-cua-ngay-hom-qua')

        ok_app, _ = companion_server.validate_hopamchuan_url('https://hopamchuan.app/song/99/test')
        self.assertTrue(ok_app)

        for bad in [
            'http://127.0.0.1:8080/secret',
            'http://169.254.169.254/latest/meta-data',
            'file:///etc/passwd',
            'https://hopamchuan.com.evil.example/song/1',
            'https://user:pass@hopamchuan.com/song/1',
        ]:
            ok_bad, _ = companion_server.validate_hopamchuan_url(bad)
            self.assertFalse(ok_bad, f'Should reject SSRF/disallowed URL: {bad}')

    def test_parse_hopamchuan_html_and_challenge_detection(self):
        sample_html = """<!doctype html>
        <html>
          <head><title>Lệ Lưu Ly - Hợp Âm Chuẩn</title></head>
          <body>
            <h1>Lệ Lưu Ly</h1>
            <span class="song-tone">Am</span>
            <span class="song-rhythm">Ballad</span>
            <div id="song-lyric">
              <div class="chord_lyric_line"><span class="hopamchuan_chord_inline"><i>[</i><span class="hopamchuan_chord">Am</span><i>]</i></span>Cố nén nỗi <span class="hopamchuan_chord_inline"><i>[</i><span class="hopamchuan_chord">F</span><i>]</i></span>đau vào tim</div>
              <div class="chord_lyric_line"><span class="hopamchuan_chord_inline"><i>[</i><span class="hopamchuan_chord">C</span><i>]</i></span>Ngày em bước <span class="hopamchuan_chord_inline"><i>[</i><span class="hopamchuan_chord">G</span><i>]</i></span>đi mãi xa</div>
            </div>
          </body>
        </html>"""
        # Wait - make sure nested span inside hopamchuan_chord_inline extracts cleanly or direct hopamchuan_chord works!
        sample_clean_html = """<!doctype html>
        <html>
          <head><title>Nơi Này Có Anh | Hợp Âm Chuẩn</title></head>
          <body>
            <h1>Nơi Này Có Anh</h1>
            <span class="song-tone">C</span>
            <span class="song-rhythm">Ballad</span>
            <div id="song-lyric">
              <div><span class="hopamchuan_chord">C</span>Em là ai từ <span class="hopamchuan_chord">G</span>đâu bước đến</div>
              <div><span class="hopamchuan_chord">Am</span>Dịu dàng chân <span class="hopamchuan_chord">Em</span>phương</div>
            </div>
          </body>
        </html>"""
        parsed_nested = companion_server.parse_hopamchuan_html(sample_html)
        self.assertEqual(parsed_nested['title'], 'Lệ Lưu Ly')
        self.assertEqual(parsed_nested['tone'], 'Am')
        self.assertIn('[Am]Cố nén nỗi [F]đau vào tim', parsed_nested['sheet'])
        self.assertIn('[C]Ngày em bước [G]đi mãi xa', parsed_nested['sheet'])

        parsed = companion_server.parse_hopamchuan_html(sample_clean_html)
        self.assertEqual(parsed['title'], 'Nơi Này Có Anh')
        self.assertEqual(parsed['tone'], 'C')
        self.assertEqual(parsed['rhythm'], 'Ballad')
        self.assertIn('[C]Em là ai từ [G]đâu bước đến', parsed['sheet'])
        self.assertIn('Tone: C', parsed['sheet'])

        self.assertTrue(companion_server.is_bot_challenge_html('<html>Just a moment... cf-browser-verification</html>'))
        self.assertFalse(companion_server.is_bot_challenge_html(sample_clean_html))

    def test_http_endpoints(self):
        os.environ['FRETCRAFT_QUIET'] = '1'
        httpd = http.server.ThreadingHTTPServer(('127.0.0.1', 0), companion_server.CompanionHandler)
        port = httpd.server_address[1]
        t = threading.Thread(target=httpd.serve_forever, daemon=True)
        t.start()
        try:
            with urllib.request.urlopen(f'http://127.0.0.1:{port}/api/health', timeout=5) as resp:
                self.assertEqual(resp.status, 200)
                self.assertEqual(resp.headers.get('Access-Control-Allow-Origin'), '*')
                data = json.loads(resp.read().decode('utf-8'))
                self.assertTrue(data['ok'])
                self.assertEqual(data['service'], 'fretcraft-companion')

            # Invalid YouTube URL -> 400
            req = urllib.request.Request(
                f'http://127.0.0.1:{port}/api/youtube/audio',
                data=json.dumps({'url': 'https://evil.example/foo'}).encode('utf-8'),
                headers={'Content-Type': 'application/json'},
                method='POST',
            )
            with self.assertRaises(urllib.error.HTTPError) as ctx:
                urllib.request.urlopen(req, timeout=5)
            self.assertEqual(ctx.exception.code, 400)

            # Disallowed HopAmChuan host -> 400
            with self.assertRaises(urllib.error.HTTPError) as ctx2:
                urllib.request.urlopen(
                    f'http://127.0.0.1:{port}/api/hopamchuan/song?url=http://127.0.0.1:80/secret',
                    timeout=5,
                )
            self.assertEqual(ctx2.exception.code, 400)
        finally:
            httpd.shutdown()
            httpd.server_close()


if __name__ == '__main__':
    unittest.main()
