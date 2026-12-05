# FretCraft Guitar Studio

Practical, zero-dependency interactive guitar learning, **music theory (Nhạc lý)**, and **song key & chord detection (Dò Tone & Hợp Âm)** studio built with semantic HTML/CSS/SVG and pure Web Audio DSP. Supports bilingual **Vietnamese (default) + English (`VI / EN`)** with persistent Light/Dark themes.

## Features
- **Learn (7-Stage Curriculum & Guided Routines):** 21 structured lessons across 7 stages (including *Stage 7: Music Theory & Song Key Analysis*) with one-click deep links into studio tools, plus 4 timed daily practice routines.
- **Song Analyzer (Dò Tone & Hợp Âm Bài Hát):**
  - **Audio File & Demo DSP:** Offline Radix-2 FFT chromagram (full `70–1600 Hz` + bass `65–265 Hz`), 36 chord templates with 2-pass Viterbi HMM smoothing, global key & relative key detection, BPM estimation, interactive SVG waveform timeline with seekable synchronized playback, live Capo transposition, and deep links to Jam & Fretboard.
  - **Live Microphone:** Real-time frame analysis detecting the active chord, key estimate, and chord history stream directly from microphone input.
  - **Chord Sheet & `[C]` Inline Lyrics:** Paste chord charts or HopAmChuan-style `[Am]...` lyric sheets to detect the song's key, annotate Roman-numeral functions (`I–vii°`), transpose keys (`-11..+11`), and find optimal guitar Capo positions (open-shape friendliness scoring).
- **Music Theory Studio (Nhạc Lý Thực Chiến):**
  - Interactive SVG **Circle of Fifths (Vòng Tròn Bậc 5)** across all 12 major/minor keys with live key-signature info and diatonic chord strip (`I / ii / iii / IV / V / vi / vii°`).
  - **Chord Builder & Intervals:** Construct triads/7ths/suspended/diminished chords across 10 formulas (`1–b3–5`, `1–3–5–b7`, etc.) with live audio playback, plus a playable 13-interval reference table (`Unison` through `Octave`).
  - **Capo Map & Classic Progressions:** Interactive Capo transposition table (`Capo 0–9`) and 8 classic progressions with instant Jam loading.
  - **Practical Guides:** 4 concise theory guides on key signatures, Roman numerals, borrowed chords, and practical ear/song analysis.
- **Chords & Switch Trainer:** 70 chords (80 voicings across Open, Barre, 7th, Diminished, Sus/Add9, and Power chords) plus dynamic movable barre voicings across all 12 keys, interactive string plucking, Capo `0–9` transposition, Left-Handed mirroring, automatic **Anchor Finger highlighting**, a 1-Minute Change Drill, and a Timed Auto-Switch Loop (`+5 BPM / 4 bars` speed ramp).
- **Jam (Progressions & Strumming):** 12 genre-tagged progressions plus a custom bar builder, Now Playing / Up Next chord previews, and 8 customizable strumming patterns (`↓ / ↑ / × / B / ·`).
- **Fretboard & Scales:** 15-fret interactive SVG neck with 10 scales/modes, CAGED Boxes 1–5 + Full Neck, Note/Interval/Degree labels, diatonic Chord-Tone overlays, Capo `0–9`, and ascending/descending scale playback.
- **Tuner & Tempo:** Live YIN chromatic microphone tuner (`D2`–`G5`) across 5 tunings (`E Standard`, `Drop D`, `Eb Standard`, `Open G`, `DADGAD`), clickable reference strings (keys `6`–`1`), and a `40–220 BPM` Tap-Tempo metronome.
- **Drills:** Fretboard Note Quiz (with per-string accuracy), Guitar Ear Trainer (Chord Qualities & Intervals), and **Key & Theory Quiz** (Circle of Fifths, diatonic chords, intervals, and relative keys).

## Running & Testing Locally
Serve the static directory with any HTTP server (no build step required):

```bash
python3 -m http.server 8080
```

Run the music-theory, DSP tuner, and song-analyzer unit tests (Node.js 22+):

```bash
node --test tests/music-theory.test.mjs tests/tuner-dsp.test.mjs tests/song-analyzer.test.mjs
```

Run the headless browser Playwright E2E suite (Desktop Dark/Light + Mobile `375x812`):

```bash
python3 tests/e2e_verify.py
```

## Deploying to GitHub Pages
1. Push all files at the repository root (`index.html`, `styles.css`, `theme-standalone.css`, `js/`, `.nojekyll`).
2. In GitHub: **Settings → Pages → Build and deployment**, select **Deploy from a branch** (`main` / `/(root)`).
3. Access the published HTTPS URL (HTTPS enables live microphone input for the Chromatic Tuner and Live Song Analyzer).
