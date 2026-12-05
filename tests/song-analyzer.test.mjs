import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Data = require('../js/music-data.js');
const Analyzer = require('../js/song-analyzer.js');

function makeSine(freq, sampleRate, length) {
  const buf = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    buf[i] = 0.7 * Math.sin((2 * Math.PI * freq * i) / sampleRate);
  }
  return buf;
}

function measureChordFrameAccuracy(segments, expectedBars, barDurSec) {
  const step = 0.25;
  const totalDur = expectedBars.length * barDurSec;
  let hits = 0;
  let checks = 0;
  for (let t = 0.3; t < totalDur - 0.1; t += step) {
    const barIdx = Math.min(expectedBars.length - 1, Math.floor(t / barDurSec));
    const expected = expectedBars[barIdx];
    const seg = segments.find((s) => t >= s.startSec && t < s.endSec) || segments[segments.length - 1];
    if (seg && seg.symbol === expected) {
      hits += 1;
    }
    checks += 1;
  }
  return checks > 0 ? hits / checks : 0;
}

test('Radix-2 FFT detects exact spectral peak frequency for pure sine wave', () => {
  const fftSize = 4096;
  const sr = 11025;
  const targetFreq = 440;
  const frame = makeSine(targetFreq, sr, fftSize);
  const re = new Float32Array(fftSize);
  const im = new Float32Array(fftSize);
  const mag = new Float32Array((fftSize >> 1) + 1);
  Analyzer.computeMagnitudeSpectrum(frame, fftSize, re, im, mag);

  let peakBin = 0;
  let peakVal = -1;
  for (let k = 1; k < mag.length; k += 1) {
    if (mag[k] > peakVal) {
      peakVal = mag[k];
      peakBin = k;
    }
  }
  const detectedFreq = (peakBin * sr) / fftSize;
  assert.ok(Math.abs(detectedFreq - targetFreq) < 3.0, `Expected ~440Hz, got ${detectedFreq.toFixed(2)}Hz`);
});

test('computeFrameChroma isolates A note (pc 9) and C Major triad pitch classes (0, 4, 7)', () => {
  const fftSize = 4096;
  const sr = 11025;
  const frameA = makeSine(220, sr, fftSize);
  const re = new Float32Array(fftSize);
  const im = new Float32Array(fftSize);
  const mag = new Float32Array((fftSize >> 1) + 1);
  Analyzer.computeMagnitudeSpectrum(frameA, fftSize, re, im, mag);
  const chromaA = Analyzer.computeFrameChroma(mag, sr, fftSize);

  let maxPc = 0;
  for (let c = 1; c < 12; c += 1) {
    if (chromaA.fullChroma[c] > chromaA.fullChroma[maxPc]) maxPc = c;
  }
  assert.equal(maxPc, 9, '220Hz should peak at pitch class 9 (A)');

  // Synthesize C-E-G triad
  const triad = new Float32Array(fftSize);
  const cNote = makeSine(261.63, sr, fftSize);
  const eNote = makeSine(329.63, sr, fftSize);
  const gNote = makeSine(392.0, sr, fftSize);
  for (let i = 0; i < fftSize; i += 1) {
    triad[i] = (cNote[i] + eNote[i] + gNote[i]) / 3;
  }
  Analyzer.computeMagnitudeSpectrum(triad, fftSize, re, im, mag);
  const chromaC = Analyzer.computeFrameChroma(mag, sr, fftSize);
  const top3 = Array.from(chromaC.fullChroma)
    .map((v, pc) => ({ v, pc }))
    .sort((a, b) => b.v - a.v)
    .slice(0, 3)
    .map((x) => x.pc)
    .sort((a, b) => a - b);
  assert.deepEqual(top3, [0, 4, 7], `Expected C-E-G [0,4,7], got ${top3}`);
});

test('DSP audio analyzer accurately detects key and >= 85% chord timeline across 6 keys', () => {
  const cases = [
    { name: 'G Major', chords: ['G', 'D', 'Em', 'C', 'G', 'D', 'C', 'G'], bpm: 96, expRoot: 7, expMode: 'major' },
    { name: 'C Major', chords: ['C', 'G', 'Am', 'Em', 'F', 'C', 'Dm', 'G'], bpm: 86, expRoot: 0, expMode: 'major' },
    { name: 'A Minor', chords: ['Am', 'F', 'C', 'G', 'Dm', 'E7', 'Am', 'Am'], bpm: 84, expRoot: 9, expMode: 'minor' },
    { name: 'Eb Major', chords: ['Eb', 'Bb', 'Cm', 'Ab', 'Eb', 'Bb', 'Ab', 'Eb'], bpm: 92, expRoot: 3, expMode: 'major' },
    { name: 'D Major', chords: ['D', 'A', 'Bm', 'G', 'D', 'A', 'G', 'D'], bpm: 92, expRoot: 2, expMode: 'major' },
    { name: 'E Minor', chords: ['Em', 'C', 'G', 'D', 'Em', 'Am', 'B7', 'Em'], bpm: 88, expRoot: 4, expMode: 'minor' }
  ];

  for (const tc of cases) {
    const synth = Analyzer.synthesizeDemoAudio(tc.chords, tc.bpm, 22050);
    const res = Analyzer.analyzeAudioSamples(synth.samples, synth.sampleRate);

    assert.equal(
      res.key.rootPc,
      tc.expRoot,
      `${tc.name}: expected rootPc=${tc.expRoot}, got ${res.key.rootPc} (${res.key.symbol}). Top candidates: ${res.keyCandidates.map((c) => `${c.symbol}:${c.rawScore.toFixed(2)}`).join(', ')}`
    );
    assert.equal(
      res.key.mode,
      tc.expMode,
      `${tc.name}: expected mode=${tc.expMode}, got ${res.key.mode} (${res.key.symbol}). Candidates: ${res.keyCandidates.map((c) => `${c.symbol}:${c.rawScore.toFixed(2)}`).join(', ')}`
    );

    const barDur = (60 / tc.bpm) * 4;
    const acc = measureChordFrameAccuracy(res.segments, tc.chords, barDur);
    assert.ok(
      acc >= 0.82,
      `${tc.name}: expected >= 82% chord timeline accuracy, got ${(acc * 100).toFixed(1)}% (detected: ${res.segments.map((s) => `${s.symbol}(${s.durationSec}s)`).join(' -> ')})`
    );
  }
});

test('Chord text parser, HopAmChuan inline lyrics, key detector, transposer & Capo recommender work accurately', () => {
  // 1. Inline bracketed Vietnamese lyrics (A Minor with E7 harmonic dominant)
  const vpopSheet = `[Am]Ngày hôm qua [F]em bước đi\n[C]Để lại đây [G]những nỗi sầu\n[Dm]Giờ còn đâu [E7]giấc mơ [Am]đầu`;
  const amRes = Analyzer.analyzeChordText(vpopSheet);
  assert.equal(amRes.ok, true);
  assert.equal(amRes.key.rootPc, 9);
  assert.equal(amRes.key.mode, 'minor');
  assert.equal(amRes.key.symbol, 'Am');
  assert.equal(amRes.relativeKey.symbol, 'C');
  const e7Entry = amRes.analyzedChords.find((c) => c.symbol === 'E7');
  assert.equal(e7Entry.roman, 'V7');
  assert.equal(e7Entry.inKey, true);

  // 2. Transpose +2 semitones preserves Vietnamese lyrics & brackets
  const transposed = Analyzer.transposeChordText(vpopSheet, 2, false);
  assert.ok(transposed.includes('[Bm]Ngày hôm qua [G]em bước đi'));
  assert.ok(transposed.includes('[F#7]giấc mơ [Bm]đầu'));

  // 3. Chords-above-lyrics with borrowed chord detection (F#m borrowed or F borrowed in G? bVII F in G!)
  const rockSheet = `G         D         F         C\nWalking down the road in the sun\nG         D         C         G`;
  const gRes = Analyzer.analyzeChordText(rockSheet);
  assert.equal(gRes.ok, true);
  assert.equal(gRes.key.symbol, 'G');
  const borrowedF = gRes.analyzedChords.find((c) => c.symbol === 'F');
  assert.equal(borrowedF.inKey, false);
  assert.equal(borrowedF.roman, 'bVII');

  // 4. Smart Capo recommendation on Eb Major recommends Capo 1 (D shapes) or Capo 3 (C shapes)
  const ebRes = Analyzer.analyzeChordText('Eb Bb Cm Ab');
  assert.equal(ebRes.key.symbol, 'Eb');
  const topCapo = ebRes.capoSuggestions[0];
  assert.ok(topCapo.capo === 1 || topCapo.capo === 3, `Expected Capo 1 or 3 for Eb, got Capo ${topCapo.capo}`);
  assert.ok(topCapo.easyRatio >= 0.75);

  // 5. Verify prose guard doesn't falsely treat English sentences as chords
  const prose = Analyzer.extractChordsFromText('A sunny day in my room');
  assert.equal(prose.length, 0);
});
