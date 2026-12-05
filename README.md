# FretCraft Guitar Studio

Practical, zero-dependency interactive guitar learning studio built with semantic HTML/CSS/SVG and Web Audio DSP.

## Features
- **Learn (6-Stage Curriculum & Guided Routines):** 18 structured lessons across 6 stages with one-click deep links into the studio tools, plus 3 timed daily practice routines.
- **Chords & Switch Trainer:** 43 chords (50 voicings) across Open, Barre, 7th, Sus/Add9, and Power chords with interactive string-by-string plucking, Capo `0–9` transposition, Left-Handed mirroring, automatic **Anchor Finger highlighting**, a 1-Minute Change Drill, and a Timed Auto-Switch Loop (`+5 BPM / 4 bars` speed ramp).
- **Jam (Progressions & Strumming):** 12 genre-tagged progressions plus a custom bar builder, Now Playing / Up Next chord previews, and 8 customizable strumming patterns (`↓ / ↑ / × / B / ·`).
- **Fretboard & Scales:** 15-fret interactive SVG neck with 10 scales/modes, CAGED Boxes 1–5 + Full Neck, Note/Interval/Degree labels, diatonic Chord-Tone overlays, Capo `0–9`, and ascending/descending scale playback.
- **Tuner & Tempo:** Live YIN chromatic microphone tuner (`D2`–`G5`) across 5 tunings (`E Standard`, `Drop D`, `Eb Standard`, `Open G`, `DADGAD`), clickable reference strings (keys `6`–`1`), and a `40–220 BPM` Tap-Tempo metronome.
- **Drills:** Fretboard Note Quiz (with per-string accuracy) and Guitar Ear Trainer (Chord Qualities & Intervals).

## Running & Testing Locally
Serve the static directory with any HTTP server (no build step required):

```bash
python3 -m http.server 8080
```

Run the music-theory and DSP unit tests (Node.js 22+):

```bash
node --test tests/music-theory.test.mjs tests/tuner-dsp.test.mjs
```

## Deploying to GitHub Pages
1. Push all files at the repository root (`index.html`, `styles.css`, `theme-standalone.css`, `js/`, `.nojekyll`).
2. In GitHub: **Settings → Pages → Build and deployment**, select **Deploy from a branch** (`main` / `/(root)`).
3. Access the published HTTPS URL (HTTPS enables live microphone input for the Chromatic Tuner).
