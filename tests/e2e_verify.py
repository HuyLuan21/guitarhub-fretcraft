import functools
import http.server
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


def run_functional_suite(page, wav_path: pathlib.Path, label: str, capture_shots=False):
    # 0. Verify Vietnamese default + Language Toggle to EN & back to VI
    page.wait_for_selector('#panel-learn')
    assert 'Lộ Trình' in page.inner_text('#tab-btn-learn')
    assert 'Dò Tone' in page.inner_text('#tab-btn-analyzer')
    assert 'Nhạc Lý' in page.inner_text('#tab-btn-theory')
    assert_layout_and_fonts(page, f'{label}:learn_vi')

    page.click('#global-lang-btn')
    assert 'Learn' in page.inner_text('#tab-btn-learn')
    assert 'Song Key Finder' in page.inner_text('#tab-btn-analyzer')
    page.click('#global-lang-btn')
    assert 'Lộ Trình' in page.inner_text('#tab-btn-learn')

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

    # 2d. Guides
    page.click('#th-sub-guides')
    assert page.locator('#th-guides-grid article').count() == 4
    assert_layout_and_fonts(page, f'{label}:theory_guides')

    # 3. Song Analyzer Tab (Demo + WAV Upload + Capo + Text + Mic)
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
    assert_layout_and_fonts(page, f'{label}:analyzer_audio')
    if capture_shots:
        time.sleep(0.12)
        page.screenshot(path=str(SCRATCH_DIR / 'desktop_dark_analyzer_audio.png'))
        page.locator('#an-waveform-host').scroll_into_view_if_needed()
        time.sleep(0.12)
        page.screenshot(path=str(SCRATCH_DIR / 'desktop_dark_analyzer_wave.png'))
        page.evaluate("window.scrollTo(0, 0)")

    # Send to Jam and come back
    page.click('#an-send-jam-btn')
    assert not page.locator('#panel-jam').evaluate("el => el.classList.contains('fc-hidden')")
    page.click('#tab-btn-analyzer')

    # 3c. Live Mic View Layout
    page.click('#an-sub-mic')
    assert_layout_and_fonts(page, f'{label}:analyzer_mic')

    # 3d. Chord Sheet & Lyrics Parser + Transpose
    page.click('#an-sub-text')
    page.click('#an-text-preset-0')
    assert 'Am' in page.inner_text('#an-txt-key')
    page.click('#an-tr-up-btn')
    page.click('#an-tr-up-btn')
    assert 'Bm' in page.inner_text('#an-txt-key')
    assert '[Bm]' in page.inner_text('#an-txt-preview')
    assert_layout_and_fonts(page, f'{label}:analyzer_text')
    if capture_shots:
        time.sleep(0.12)
        page.screenshot(path=str(SCRATCH_DIR / 'desktop_dark_analyzer_text.png'))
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
    assert 'Sounds as G' in page.inner_text('#chord-capo-badge')
    page.select_option('#chord-capo-select', '0')
    page.fill('#chord-search-input', '')
    assert_layout_and_fonts(page, f'{label}:chords_lib')

    # 5. Jam Tab
    page.click('#tab-btn-jam')
    initial_bars = page.locator('#jam-bar-strip .fc-bar-tile').count()
    page.click('#jam-add-chord-btn')
    assert page.locator('#jam-bar-strip .fc-bar-tile').count() == initial_bars + 1
    page.click('#jam-play-btn')
    time.sleep(0.5)
    page.click('#jam-play-btn')
    assert_layout_and_fonts(page, f'{label}:jam')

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
    page.click('#quiz-note-btn-0')
    assert '(0/1)' in page.inner_text('#quiz-accuracy') or '(1/1)' in page.inner_text('#quiz-accuracy')
    assert_layout_and_fonts(page, f'{label}:drills_fretboard')

    page.click('#drills-sub-ear')
    page.locator('#ear-options-pad button').first.click()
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
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True)

            # A. Desktop 1280x800 Dark + Light Theme
            ctx_desk = browser.new_context(viewport={'width': 1280, 'height': 800})
            page = ctx_desk.new_page()
            errs = attach_error_listeners(page)
            page.goto(f'http://127.0.0.1:{port}/index.html', wait_until='networkidle')
            run_functional_suite(page, wav_path, 'desktop_dark', capture_shots=True)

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

            assert_clean_errors(errs, 'desktop')
            ctx_desk.close()
            print('Desktop Dark + Light E2E passed!')

            # B. Mobile 375x812 Dark Theme across all 8 tabs & analyzer/theory views
            ctx_mob = browser.new_context(viewport={'width': 375, 'height': 812})
            page_m = ctx_mob.new_page()
            errs_m = attach_error_listeners(page_m)
            page_m.goto(f'http://127.0.0.1:{port}/index.html', wait_until='networkidle')

            for tab_id in ['learn', 'analyzer', 'theory', 'chords', 'jam', 'fretboard', 'tuner', 'drills']:
                page_m.click(f'#tab-btn-{tab_id}')
                if tab_id == 'analyzer':
                    page_m.click('#analyzer-demo-0')
                    page_m.wait_for_selector('#analyzer-audio-results:not(.fc-hidden)')
                    assert_layout_and_fonts(page_m, 'mobile_analyzer_audio')
                    page_m.screenshot(path=str(SCRATCH_DIR / 'mobile_dark_analyzer.png'))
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
                    assert_layout_and_fonts(page_m, 'mobile_theory_guides')
                else:
                    assert_layout_and_fonts(page_m, f'mobile_{tab_id}')

            assert_clean_errors(errs_m, 'mobile')
            ctx_mob.close()
            browser.close()
            print('Mobile 375x812 E2E across all 8 tabs passed!')
    finally:
        httpd.shutdown()


if __name__ == '__main__':
    main()
