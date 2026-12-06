# FretCraft Guitar Studio

**Live Studio (GitHub Pages):** https://huyluan21.github.io/guitarhub-fretcraft/

Practical, zero-dependency interactive guitar learning, **music theory (Nhạc lý)**, and **song key & chord detection (Dò Tone & Hợp Âm)** studio built with semantic HTML/CSS/SVG and pure Web Audio DSP. Supports bilingual **Vietnamese (default) + English (`VI / EN`)** with persistent Light/Dark themes.

## Features
- **Studio Audio Engine v2 (Warm, Fatigue-Free Web Audio DSP):** Analytically-excited physical-modeling waveguide synthesis (`acoustic`, `electric`, `nylon`, and fatigue-free `warm_lofi`) routed through a **Stereo Studio Mastering Chain** (`72 Hz` HPF → `320 Hz` mud cut → body warmth → gentle air shelf → `10.5 kHz` LPF → stereo `ConvolverNode` **Room / Hall / Off** impulse reverb → `-6 dB` safety limiter), per-string `StereoPannerNode` spread, 3× round-robin pluck variation, per-string voice crossfading (no harsh overlaps), treble-only upstrokes, warm dual-sine woodblock metronome, and an isolated dry bus for Song Analyzer audio playback.
- **Learn (7-Stage Curriculum & Guided Routines):** 21 structured lessons across 7 stages (including *Stage 7: Music Theory & Song Key Analysis*) and 4 timed daily practice routines, fully bilingual **Vietnamese (default) + English (`VI / EN`)**, with one-click deep links into studio tools.
- **Song Analyzer (Dò Tone & Hợp Âm Bài Hát):**
  - **Audio File & Demo DSP v2:** Offline Radix-2 FFT chromagram (`93 ms` hop resolution, full `70–1600 Hz` + bass `65–265 Hz`), **Stereo Mid/Side Vocal Cut**, automatic **A4 tuning offset calibration** (`±45 cents`), temporal median HPSS drum suppression, 36 chord templates with 2-pass Viterbi HMM (**Standard** & **Fast / Half-Bar** sensitivity), global key & relative key detection, BPM estimation, interactive SVG waveform timeline with seekable synchronized playback, **`0.6x–1.0x` practice speed**, **A–B section loop** overlay, live Capo transposition, 1-click **Export to HopAmChuan Songbook**, and deep links to Jam & Fretboard.
  - **YouTube URL Tone & Chord Detector:** Paste any YouTube / YouTube Music / Shorts URL to embed playback, **capture browser tab audio natively on GitHub Pages** with live chord & key estimation + full-song Viterbi finalization (`11025 Hz` PCM), search the title on HopAmChuan, or extract audio automatically via the optional local Companion Server (`tools/companion_server.py` + `yt-dlp`).
  - **Live Microphone:** Real-time frame analysis detecting the active chord, key estimate, and chord history stream directly from microphone input.
  - **HopAmChuan Interactive Sheet & Songbook:** Search or paste HopAmChuan sheets (`Tone gốc / Capo / Điệu` metadata headers, `[Intro]/[Chorus]` sections, `[Am]...` inline brackets, and chords-over-lyrics), click any `[Chord]` to preview its SVG diagram & strum sound, auto-scroll lyrics hands-free, apply optimal Capo transpositions in one click, save songs locally (`localStorage` Songbook), and export patterns to Jam.
- **Music Theory Studio (Nhạc Lý Thực Chiến):**
  - Interactive SVG **Circle of Fifths (Vòng Tròn Bậc 5)** across all 12 major/minor keys with live key-signature info, diatonic chord strip (`I / ii / iii / IV / V / vi / vii°`), and one-click shortcut to practice Chord Degrees in the selected key.
  - **Chord Builder & Intervals:** Construct triads/7ths/suspended/diminished/extended chords across 10 formulas (`1–b3–5`, `1–3–5–b7`, etc.) with live audio playback, plus a playable 13-interval reference table (`Unison` through `Octave`).
  - **Capo Map & Classic Progressions:** Interactive Capo transposition table (`Capo 0–9`) and 8 classic progressions with instant Jam loading.
  - **Degree Sound Lab & 5 Practical Guides:** Interactive feel-by-feel chord degree comparison player (`I, IV, V, vi, ii, iii` in Major; `i, iv, V7, VI, VII, III` in Minor) pairing Tonic → Degree and progression demos, plus 5 practical guides including how to hear chord degrees once you know the song key.
- **Chords & Switch Trainer:** 70 chords (80 voicings across Open, Barre, 7th, Diminished, Sus/Add9, and Power chords) plus dynamic movable barre voicings across all 12 keys, interactive string plucking, Capo `0–9` transposition, Left-Handed mirroring, automatic **Anchor Finger highlighting**, a 1-Minute Change Drill, and a Timed Auto-Switch Loop (`+5 BPM / 4 bars` speed ramp).
- **Jam (Progressions & Strumming):** 16 genre-tagged & Vietnamese progressions (*V-Pop Canon C*, *Bolero Dm*, *Ballad Am*, *Slow Rock 6/8 Em*, etc.) plus a custom bar builder, Now Playing / Up Next chord previews, **1-bar Count-In**, and 11 customizable strumming & fingerpicking patterns (`↓ / ↑ / × / B / P / ③ / ② / ① / ·`, including *Fingerpick Ballad*, *Bolero Cổ Điển*, and *Slow Rock 6/8*).
- **Fretboard & Scales:** 15-fret interactive SVG neck with 10 scales/modes, CAGED Boxes 1–5 + Full Neck, Note/Interval/Degree labels, diatonic Chord-Tone overlays, Capo `0–9`, and ascending/descending scale playback.
- **Tuner & Tempo:** Live YIN chromatic microphone tuner (`D2`–`G5`) across 5 tunings (`E Standard`, `Drop D`, `Eb Standard`, `Open G`, `DADGAD`), clickable reference strings (keys `6`–`1`), and a `40–220 BPM` Tap-Tempo metronome.
- **Drills:** Fretboard Note Quiz (with per-string accuracy), upgraded **Guitar Ear Trainer** (**Chord Degrees relative to Tonic**, **4-Chord Progressions** with Bass-Note Hint, **Chord Qualities**, and **Intervals**), and **Key & Theory Quiz** (Circle of Fifths, diatonic chords, intervals, and relative keys).

## Optional Local Companion Server (YouTube `yt-dlp` & HopAmChuan Import)
Static browsers on GitHub Pages cannot directly download protected YouTube streams or bypass cross-origin/anti-bot rules on external sites. If you want one-click automatic YouTube audio extraction or HopAmChuan URL parsing while using either localhost or the hosted GitHub Pages app:

```bash
python3 tools/companion_server.py --port 8787
```

Requirements for `/api/youtube/audio`: `yt-dlp` (and optional `ffmpeg`) installed on your machine `PATH`.

## Running & Testing Locally
Serve the static directory with any HTTP server (no build step required):

```bash
python3 -m http.server 8080
```

Run the music-theory, DSP tuner, song-analyzer, and audio-quality unit tests (Node.js 22+):

```bash
node --test tests/music-theory.test.mjs tests/tuner-dsp.test.mjs tests/song-analyzer.test.mjs tests/audio-quality.test.mjs
```

Run the companion server unit tests (Python 3):

```bash
python3 -m unittest -v tests/test_companion_server.py
```

Run the headless browser Playwright E2E suite (Desktop Dark/Light + Mobile `375x812`):

```bash
python3 tests/e2e_verify.py
```

## Deploying to GitHub Pages
1. Push all files at the repository root (`index.html`, `styles.css`, `theme-standalone.css`, `js/`, `.nojekyll`).
2. In GitHub: **Settings → Pages → Build and deployment**, select **Deploy from a branch** (`main` / `/(root)`).
3. Access **https://huyluan21.github.io/guitarhub-fretcraft/** (HTTPS enables live microphone input and Chrome Tab Audio Capture).
