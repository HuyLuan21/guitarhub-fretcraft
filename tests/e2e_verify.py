import functools
import http.server
import os
import pathlib
import socketserver
import threading
import time
from playwright.sync_api import sync_playwright

WORKSPACE_DIR = pathlib.Path('/home/antigravity/fretcraft')
ARTIFACT_PATH = pathlib.Path(
    '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/'
    'fe822fd5-6f5e-4012-9219-d166eacc6480/fretcraft-guitar-studio.html'
)
SCRATCH_DIR = pathlib.Path(
    '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/'
    'fe822fd5-6f5e-4012-9219-d166eacc6480/scratch'
)
SCRATCH_DIR.mkdir(parents=True, exist_ok=True)

DARK_HOST_CSS = """
:root {
  color-scheme: dark;
  --background: #141210;
  --content: #1b1815;
  --card: #1f1b17;
  --sidebar: #171411;
  --card-border: #2e2822;
  --border: #362f27;
  --foreground: #f4efe6;
  --muted-foreground: #b5ab9c;
  --placeholder: #847a6b;
  --code-foreground: #e7bc80;
  --primary: #d9822b;
  --primary-foreground: #141210;
  --secondary: #2b251f;
  --secondary-foreground: #f4efe6;
  --accent: #332b23;
  --link: #e59a4a;
  --success: #34a86e;
  --warning: #e0a32e;
  --error: #e05a52;
  --chart-1: #d9822b;
  --chart-2: #4f8ff7;
  --chart-3: #34a86e;
  --chart-4: #e0a32e;
  --chart-5: #ec6c4b;
  --chart-6: #14b8a6;
}
"""

LIGHT_HOST_CSS = """
:root {
  color-scheme: light;
  --background: #f7f4ee;
  --content: #efe9de;
  --card: #ffffff;
  --sidebar: #f2ede3;
  --card-border: #e4ddcf;
  --border: #d8d0c1;
  --foreground: #1c1917;
  --muted-foreground: #5c5347;
  --placeholder: #8c8274;
  --code-foreground: #9a4e12;
  --primary: #b85d19;
  --primary-foreground: #ffffff;
  --secondary: #ebe4d8;
  --secondary-foreground: #1c1917;
  --accent: #e5ddc9;
  --link: #9e4d12;
  --success: #168049;
  --warning: #b47408;
  --error: #c93832;
  --chart-1: #b85d19;
  --chart-2: #2563eb;
  --chart-3: #168049;
  --chart-4: #b47408;
  --chart-5: #c93832;
  --chart-6: #0d9488;
}
"""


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


def assert_layout_and_fonts(page, context_label):
    res = page.evaluate("""() => {
      const overflow = document.documentElement.scrollWidth - window.innerWidth;
      const smallTexts = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT);
      let node;
      while ((node = walker.nextNode())) {
        const style = window.getComputedStyle(node);
        if (style.display === 'none' || style.visibility === 'hidden') continue;
        // Skip hidden sections
        if (node.closest('.fc-hidden')) continue;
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
    # Separate optional VM-offline block for the single allowlisted gstatic Tailwind script
    gstatic_url = 'https://www.gstatic.com/antigravity/web/dev/tailwindcss.min.js'
    non_gstatic_failed = [f for f in errs['failed'] if gstatic_url not in f]
    if len(errs['failed']) != len(non_gstatic_failed):
        print(f'[{label}] Note: gstatic Tailwind CDN blocked/offline in VM ({errs["failed"]}) — verifying CSS fallback rendering.')
    assert len(non_gstatic_failed) == 0, f'[{label}] Request failures: {non_gstatic_failed}'
    assert len(errs['http']) == 0, f'[{label}] HTTP errors: {errs["http"]}'
    assert len(errs['page']) == 0, f'[{label}] Page errors: {errs["page"]}'
    # Filter out generic ERR_FAILED console error ONLY when gstatic failed in VM offline mode
    real_console = errs['console']
    if len(non_gstatic_failed) == 0 and len(errs['failed']) > 0:
        real_console = [c for c in real_console if 'ERR_FAILED' not in c and 'ERR_NAME_NOT_RESOLVED' not in c]
    assert len(real_console) == 0, f'[{label}] Console errors: {real_console}'


def run_functional_suite(page, label, capture_shots=False):
    # 1. Learn Tab
    page.wait_for_selector('#panel-learn')
    assert_layout_and_fonts(page, f'{label}:learn')
    if capture_shots:
        page.screenshot(path=str(SCRATCH_DIR / 'desktop_dark_learn.png'))

    page.click('#lesson-complete-s1_l1')
    assert '1 / 18' in page.inner_text('#learn-stat-completed')
    page.click('#routine-start-btn')
    time.sleep(1.15)
    assert page.inner_text('#routine-timer-display') != '01:00'
    page.click('#routine-start-btn')  # pause

    # Deep link from lesson 3.1 to Switch Trainer C <-> Am
    page.click('#stage-pill-3')
    page.click('#lesson-launch-s3_l1')
    assert not page.locator('#panel-chords').evaluate("el => el.classList.contains('fc-hidden')")
    assert '2nd (B) fret 1' in page.inner_text('#switch-anchor-summary')
    assert_layout_and_fonts(page, f'{label}:chords_switch')
    if capture_shots:
        page.screenshot(path=str(SCRATCH_DIR / 'desktop_dark_chords_switch.png'))

    # Test Switch Trainer tap & loop
    page.click('#switch-drill-tap-btn')
    page.click('#switch-drill-tap-btn')
    assert page.inner_text('#switch-drill-count') == '2'
    page.click('#switch-drill-reset-btn')
    assert page.inner_text('#switch-drill-count') == '0'
    page.click('#switch-loop-toggle-btn')
    time.sleep(0.35)
    page.click('#switch-loop-toggle-btn')

    # 2. Chord Library
    page.click('#chords-sub-library')
    page.fill('#chord-search-input', 'F')
    page.click('#chord-pick-F')
    page.click('#chord-voicing-btn-1')
    page.select_option('#chord-capo-select', '2')
    assert 'Sounds as G' in page.inner_text('#chord-capo-badge')
    page.click('#chord-strum-down-btn')
    page.click('#chord-arpeggio-btn')
    page.locator('#chord-diagram-host [data-pluck-string]').first.click()
    page.select_option('#chord-capo-select', '0')
    page.fill('#chord-search-input', '')
    assert_layout_and_fonts(page, f'{label}:chords_lib')
    if capture_shots:
        page.screenshot(path=str(SCRATCH_DIR / 'desktop_dark_chords.png'))

    # 3. Jam Tab
    page.click('#tab-btn-jam')
    assert_layout_and_fonts(page, f'{label}:jam')
    initial_bars = page.locator('#jam-bar-strip .fc-bar-tile').count()
    page.click('#jam-add-chord-btn')
    assert page.locator('#jam-bar-strip .fc-bar-tile').count() == initial_bars + 1
    page.locator('#jam-strum-rail-host [data-strum-slot="1"]').click()
    page.click('#jam-play-btn')
    assert page.inner_text('#jam-play-btn') == 'Pause Jam'
    time.sleep(0.85)
    if capture_shots:
        page.screenshot(path=str(SCRATCH_DIR / 'desktop_dark_jam.png'))
    page.click('#jam-play-btn')
    assert page.inner_text('#jam-play-btn') == 'Play Jam'

    # 4. Fretboard & Scales Tab
    page.click('#tab-btn-fretboard')
    page.select_option('#fb-root-select', '9')
    page.select_option('#fb-scale-select', 'minor_pentatonic')
    page.select_option('#fb-position-select', '1')
    page.locator('#fb-svg-host [data-fret-string="0"][data-fret-num="5"]').click()
    assert page.inner_text('#fb-active-note') == 'A2'
    assert page.inner_text('#fb-active-freq') == '110.0 Hz'
    assert_layout_and_fonts(page, f'{label}:fretboard')
    if capture_shots:
        page.screenshot(path=str(SCRATCH_DIR / 'desktop_dark_fretboard.png'))

    page.click('#fb-lbl-intervals')
    page.click('#fb-play-scale-btn')
    time.sleep(0.45)
    page.click('#fb-play-scale-btn')
    page.click('#fb-lbl-notes')

    # Left-handed toggle test
    page.click('#global-lefthanded-btn')
    assert page.get_attribute('#global-lefthanded-btn', 'aria-pressed') == 'true'
    page.click('#global-lefthanded-btn')
    assert page.get_attribute('#global-lefthanded-btn', 'aria-pressed') == 'false'

    # 5. Tuner & Tempo Tab
    page.click('#tab-btn-tuner')
    page.select_option('#tuner-tuning-select', 'drop_d')
    assert 'D2' in page.inner_text('#tuner-peg-0')
    page.click('#tuner-peg-0')
    page.click('#metro-plus5-btn')
    assert page.inner_text('#metro-bpm-display') == '95'
    page.click('#metro-toggle-btn')
    time.sleep(0.55)
    assert_layout_and_fonts(page, f'{label}:tuner')
    if capture_shots:
        page.screenshot(path=str(SCRATCH_DIR / 'desktop_dark_tuner.png'))
    page.click('#metro-toggle-btn')
    page.select_option('#tuner-tuning-select', 'standard')

    # 6. Drills Tab
    page.click('#tab-btn-drills')
    page.click('#quiz-note-btn-0')
    fb_text = page.inner_text('#quiz-feedback')
    assert ('Correct!' in fb_text) or ('Not quite' in fb_text)
    assert '(0/1)' in page.inner_text('#quiz-accuracy') or '(1/1)' in page.inner_text('#quiz-accuracy')
    assert_layout_and_fonts(page, f'{label}:drills_quiz')
    if capture_shots:
        page.screenshot(path=str(SCRATCH_DIR / 'desktop_dark_drills.png'))

    page.click('#drills-sub-ear')
    page.click('#ear-play-primary-btn')
    page.locator('#ear-options-pad button').first.click()
    ear_fb = page.inner_text('#ear-feedback')
    assert ('Correct!' in ear_fb) or ('It was' in ear_fb)
    assert_layout_and_fonts(page, f'{label}:drills_ear')


def main():
    assert ARTIFACT_PATH.exists(), f"Missing artifact at {ARTIFACT_PATH}"
    httpd, port = start_ephemeral_server(WORKSPACE_DIR)
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True)

            # A. Verify modular standalone server build
            ctx_standalone = browser.new_context(viewport={'width': 1280, 'height': 800})
            page1 = ctx_standalone.new_page()
            errs1 = attach_error_listeners(page1)
            page1.goto(f'http://127.0.0.1:{port}/index.html', wait_until='networkidle')
            run_functional_suite(page1, 'standalone_desktop', capture_shots=False)

            # Test standalone theme toggle
            page1.click('#standalone-theme-btn')
            bg_light = page1.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--background').trim()")
            assert bg_light == '#f7f4ee', f"Standalone theme switch failed: {bg_light}"
            assert_clean_errors(errs1, 'standalone_desktop')
            ctx_standalone.close()
            print('Standalone modular site E2E passed!')

            # B. Verify self-contained artifact with injected host themes (Dark & Light) + Desktop & Mobile
            ctx_art = browser.new_context(viewport={'width': 1280, 'height': 800})
            page2 = ctx_art.new_page()
            errs2 = attach_error_listeners(page2)
            page2.goto(ARTIFACT_PATH.as_uri(), wait_until='networkidle')
            page2.add_style_tag(content=DARK_HOST_CSS)
            page2.evaluate("window.dispatchEvent(new Event('themechange'))")
            run_functional_suite(page2, 'artifact_desktop_dark', capture_shots=True)

            # Switch to Light Theme dynamically via themechange without resetting state
            page2.click('#tab-btn-chords')
            page2.evaluate("""(css) => {
              const s = document.createElement('style');
              s.id = 'mock-light-theme';
              s.textContent = css;
              document.head.appendChild(s);
              window.dispatchEvent(new Event('themechange'));
            }""", LIGHT_HOST_CSS)
            time.sleep(0.15)
            bg_art_light = page2.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--background').trim()")
            assert bg_art_light == '#f7f4ee'
            assert not page2.locator('#panel-chords').evaluate("el => el.classList.contains('fc-hidden')")
            assert_layout_and_fonts(page2, 'artifact_desktop_light_chords')
            page2.screenshot(path=str(SCRATCH_DIR / 'desktop_light_chords.png'))

            page2.click('#tab-btn-fretboard')
            time.sleep(0.15)
            assert_layout_and_fonts(page2, 'artifact_desktop_light_fretboard')
            page2.screenshot(path=str(SCRATCH_DIR / 'desktop_light_fretboard.png'))

            page2.click('#tab-btn-jam')
            time.sleep(0.15)
            assert_layout_and_fonts(page2, 'artifact_desktop_light_jam')
            page2.screenshot(path=str(SCRATCH_DIR / 'desktop_light_jam.png'))
            assert_clean_errors(errs2, 'artifact_desktop')
            ctx_art.close()

            # C. Mobile 375x812 verification on Artifact (Dark theme)
            ctx_mob = browser.new_context(viewport={'width': 375, 'height': 812})
            page3 = ctx_mob.new_page()
            errs3 = attach_error_listeners(page3)
            page3.goto(ARTIFACT_PATH.as_uri(), wait_until='networkidle')
            page3.add_style_tag(content=DARK_HOST_CSS)
            page3.evaluate("window.dispatchEvent(new Event('themechange'))")

            for tab_id in ['learn', 'chords', 'jam', 'fretboard', 'tuner', 'drills']:
                page3.click(f'#tab-btn-{tab_id}')
                time.sleep(0.12)
                assert_layout_and_fonts(page3, f'artifact_mobile_{tab_id}')
                if tab_id in ['learn', 'chords', 'jam', 'fretboard']:
                    page3.screenshot(path=str(SCRATCH_DIR / f'mobile_dark_{tab_id}.png'))

            assert_clean_errors(errs3, 'artifact_mobile')
            ctx_mob.close()
            browser.close()
            print('Artifact E2E + Mobile + Light/Dark theme tests passed!')
    finally:
        httpd.shutdown()


if __name__ == '__main__':
    main()
