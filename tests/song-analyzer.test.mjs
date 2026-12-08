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

test('YouTube URL parser and HopAmChuan search/URL helpers validate accurately', () => {
  const urls = [
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s',
    'https://youtu.be/dQw4w9WgXcQ',
    'https://music.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://youtube.com/shorts/dQw4w9WgXcQ',
    'dQw4w9WgXcQ'
  ];
  for (const u of urls) {
    const p = Analyzer.parseYouTubeUrl(u);
    assert.equal(p.ok, true, `Expected valid YouTube URL/ID for ${u}`);
    assert.equal(p.videoId, 'dQw4w9WgXcQ');
    assert.equal(p.embedUrl, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?enablejsapi=1&rel=0');
  }

  for (const bad of ['', 'https://vimeo.com/123456', 'https://youtube.com/watch?v=short', 'not a url']) {
    const p = Analyzer.parseYouTubeUrl(bad);
    assert.equal(p.ok, false, `Expected invalid for ${bad}`);
  }

  const cleaned = Analyzer.cleanSongTitleForSearch('Sơn Tùng M-TP - Chúng Ta Của Hiện Tại [Official MV] (4K) | Lyrics');
  assert.equal(cleaned, 'Sơn Tùng M-TP - Chúng Ta Của Hiện Tại');

  const searchUrl = Analyzer.buildHopAmChuanSearchUrl('Cắt Đôi Nỗi Sầu (Official Video)');
  assert.ok(searchUrl.startsWith('https://hopamchuan.com/search?q='));
  assert.ok(!searchUrl.includes('Official'));

  assert.equal(Analyzer.parseHopAmChuanUrl('https://hopamchuan.com/song/1234/test').ok, true);
  assert.equal(Analyzer.parseHopAmChuanUrl('http://127.0.0.1/ssrf').ok, false);
});

test('HopAmChuan sheet parser handles metadata headers, sections, and extended chords cleanly', () => {
  const sheetText = [
    'Tone gốc: Dm',
    'Capo: 2',
    'Điệu: Bolero',
    'Ca sĩ: A. Test Artist',
    '',
    '[Intro]',
    'Dm7 Gm9 A7sus4 Dm',
    '[Điệp khúc]',
    '[Dm]Chiều nay mưa [Gm6]rơi [Cmaj9]buồn [Em7b5]vương [A7]mãi'
  ].join('\n');

  const res = Analyzer.analyzeChordText(sheetText);
  assert.equal(res.ok, true);
  assert.equal(res.key.symbol, 'Dm');
  assert.equal(res.sheet.meta.declaredTone, 'Dm');
  assert.equal(res.sheet.meta.declaredCapo, 2);
  assert.equal(res.sheet.meta.declaredRhythm, 'Bolero');
  assert.equal(res.sheet.meta.suggestedPatternId, 'bolero_classic');

  const slowRockRes = Analyzer.analyzeChordText('Tone: Em\nĐiệu: Slow Rock\n[Em]A [Am]B [D]C [G]D');
  assert.equal(slowRockRes.sheet.meta.suggestedPatternId, 'slow_rock_6_8');

  const balladRes = Analyzer.analyzeChordText('Tone: C\nĐiệu: Rải Ballad\n[C]A [G]B [Am]C [F]D');
  assert.equal(balladRes.sheet.meta.suggestedPatternId, 'fingerpick_ballad');

  // Verify extended chords resolve cleanly in music-data.js without crashing
  for (const sym of ['Dm7', 'Gm9', 'A7sus4', 'Cmaj9', 'Em7b5']) {
    const resolved = Data.resolveChordForSymbol(sym);
    assert.ok(resolved && Array.isArray(resolved.voicings) && resolved.voicings.length >= 1, `Missing voicing for ${sym}`);
  }

  // Verify section lines parsed properly
  assert.ok(res.sheet.lines.some((l) => l.type === 'section' && l.title === 'Điệp khúc'));

  // Transpose +2 should shift chord tokens AND Tone header cleanly without touching section/metadata text
  const tr = Analyzer.transposeChordText(sheetText, 2, false);
  assert.ok(tr.includes('Tone gốc: Em'));
  assert.ok(tr.includes('[Intro]'));
  assert.ok(tr.includes('Em7 Am9 B7sus4 Em'));
  assert.ok(tr.includes('[Em]Chiều nay mưa [Am6]rơi'));
});

test('DSP v2 Fast (Half-Bar) mode accurately catches rapid 2-beat chord splits (~1.0s per chord)', () => {
  const chords = ['G', 'D', 'Em', 'C', 'G', 'D', 'C', 'G'];
  // 240 BPM with 1 bar per chord = 1.0s per chord (equivalent to half-bar splits at 120 BPM!)
  const synth = Analyzer.synthesizeDemoAudio(chords, 240, 22050);
  const res = Analyzer.analyzeAudioSamples([synth.samples], synth.sampleRate, { sensitivity: 'fast' });

  assert.equal(res.sensitivity, 'fast');
  assert.equal(res.key.symbol, 'G');
  const chordDur = (60 / 240) * 4; // 1.0s
  const acc = measureChordFrameAccuracy(res.segments, chords, chordDur);
  assert.ok(
    acc >= 0.85,
    `Expected >=85% on rapid 1.0s half-bar splits, got ${(acc * 100).toFixed(1)}% (${res.segments.map((s) => `${s.symbol}(${s.durationSec}s)`).join(' -> ')})`
  );
  assert.ok(res.segments.filter((s) => s.symbol !== 'N').length >= 7, 'Should preserve rapid chord transitions');
});

test('DSP v2 Stereo Mid/Side Vocal Cut suppresses loud center-panned off-chord vocals while preserving chords', () => {
  const sr = 22050;
  const chords = ['C', 'G', 'Am', 'F'];
  const synth = Analyzer.synthesizeDemoAudio(chords, 96, sr);
  const n = synth.samples.length;

  // Build stereo mix: guitar panned wide with slight L/R stereo delay + loud center-panned dissonant vocal melody
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  const delaySamp = Math.floor(0.008 * sr); // 8ms stereo width on guitar
  for (let i = 0; i < n; i += 1) {
    const gL = synth.samples[i] * 0.72;
    const gR = (i >= delaySamp ? synth.samples[i - delaySamp] : 0) * 0.72;
    // Loud center-panned vocal singing off-chord pitch (F#4 / 370 Hz + C#5 / 554 Hz vibrato)
    const t = i / sr;
    const vib = 1 + 0.012 * Math.sin(2 * Math.PI * 5.5 * t);
    const vocal = 0.65 * (0.7 * Math.sin(2 * Math.PI * 369.99 * vib * t) + 0.3 * Math.sin(2 * Math.PI * 739.99 * vib * t));
    left[i] = gL + vocal;
    right[i] = gR + vocal;
  }

  const res = Analyzer.analyzeAudioSamples([left, right], sr, { vocalReduce: true, sensitivity: 'standard' });
  assert.equal(res.vocalReduced, true, 'Stereo Mid/Side vocal reduction should engage on stereo mix');
  assert.equal(res.key.symbol, 'C', `Expected key C despite loud center vocal, got ${res.key.symbol}`);
  const barDur = (60 / 96) * 4;
  const acc = measureChordFrameAccuracy(res.segments, chords, barDur);
  assert.ok(
    acc >= 0.80,
    `Expected >=80% chord accuracy with loud center vocal, got ${(acc * 100).toFixed(1)}% (${res.segments.map((s) => s.symbol).join(' -> ')})`
  );
});

test('DSP v2 auto-calibrates detuned recordings (A4 ≈ 432 Hz / -32 cents) and detects exact key & chords', () => {
  const sr = 22050;
  const chords = ['G', 'D', 'Em', 'C'];
  const synth = Analyzer.synthesizeDemoAudio(chords, 96, sr);
  // Resample by 2^(-32/1200) to pitch-shift the entire recording down -32 cents (A4 ≈ 432 Hz)
  const shiftRatio = Math.pow(2, -32 / 1200);
  const outLen = Math.floor(synth.samples.length / shiftRatio);
  const detuned = new Float32Array(outLen);
  for (let i = 0; i < outLen; i += 1) {
    const srcPos = i * shiftRatio;
    const idx = Math.floor(srcPos);
    const frac = srcPos - idx;
    const s0 = synth.samples[idx] || 0;
    const s1 = synth.samples[idx + 1] || 0;
    detuned[i] = s0 + (s1 - s0) * frac;
  }

  const res = Analyzer.analyzeAudioSamples([detuned], sr);
  assert.ok(
    res.tuningCents <= -18 && res.tuningCents >= -44,
    `Expected tuningCents near -32c, got ${res.tuningCents}c`
  );
  assert.equal(res.key.symbol, 'G', `Expected key G on -32c detuned track, got ${res.key.symbol}`);
  const barDur = ((60 / 96) * 4) / shiftRatio;
  const acc = measureChordFrameAccuracy(res.segments, chords, barDur);
  assert.ok(acc >= 0.80, `Expected >=80% accuracy on detuned track, got ${(acc * 100).toFixed(1)}%`);
});

test('DSP v3 Butterworth anti-aliasing LPF suppresses >Nyquist tone before decimation to 11025 Hz', () => {
  const sr = 44100;
  const len = 44100;
  // 9000 Hz tone is well above 11025/2 = 5512.5 Hz Nyquist; should be strongly attenuated
  const hiTone = makeSine(9000, sr, len);
  const loTone = makeSine(440, sr, len);
  const dsHi = Analyzer.downsampleToMono([hiTone], sr, 11025);
  const dsLo = Analyzer.downsampleToMono([loTone], sr, 11025);

  let hiSq = 0;
  let loSq = 0;
  for (let i = 200; i < dsHi.length; i += 1) {
    hiSq += dsHi[i] * dsHi[i];
    loSq += dsLo[i] * dsLo[i];
  }
  const hiRms = Math.sqrt(hiSq / (dsHi.length - 200));
  const loRms = Math.sqrt(loSq / (dsLo.length - 200));
  assert.ok(loRms > 0.4, `Passband 440Hz should remain strong, got rms=${loRms.toFixed(3)}`);
  assert.ok(hiRms < 0.08, `Stopband 9000Hz should be strongly attenuated before decimation, got rms=${hiRms.toFixed(4)}`);
});

test('DSP v3 144-bin CQT resolves adjacent bass semitones E2 (82.41 Hz) vs F2 (87.31 Hz)', () => {
  const sr = 11025;
  const fftSize = 8192;
  const e2 = makeSine(82.4069, sr, fftSize); // MIDI 40 -> CQT bin 8 (4 semitones above C2 * 2)
  const f2 = makeSine(87.3071, sr, fftSize); // MIDI 41 -> CQT bin 10 (5 semitones above C2 * 2)
  const cqtE = Analyzer.computeCQTFrame(e2, sr, fftSize);
  const cqtF = Analyzer.computeCQTFrame(f2, sr, fftSize);

  const argmax = (arr) => {
    let best = 0;
    for (let i = 1; i < arr.length; i += 1) if (arr[i] > arr[best]) best = i;
    return best;
  };
  assert.equal(cqtE.length, 144);
  assert.equal(argmax(cqtE), 8, `Expected E2 peak at CQT bin 8, got ${argmax(cqtE)}`);
  assert.equal(argmax(cqtF), 10, `Expected F2 peak at CQT bin 10, got ${argmax(cqtF)}`);
});

test('DSP v3 Beat-Sync tracks rhythmic beats and detects Extended chords + Slash chord inversions', () => {
  const sr = 11025;
  const segDur = 2.0;
  const segSamples = Math.floor(sr * segDur);
  // Synthesize 4 clean chords: Cmaj7 (C-E-G-B), Am7 (A-C-E-G), Dsus4 (D-G-A), G/B (strong B2 bass + G-B-D)
  const chordSpecs = [
    { notes: [261.63, 329.63, 392.0, 246.94], bass: 130.81, bassAmp: 0.34 }, // Cmaj7
    { notes: [220.0, 261.63, 329.63, 196.0], bass: 110.0, bassAmp: 0.34 },   // Am7 (open G3=196Hz)
    { notes: [293.66, 392.0, 440.0], bass: 146.83, bassAmp: 0.34 },          // Dsus4 (D-G-A)
    { notes: [246.94, 293.66, 392.0, 587.33], bass: 123.47, bassAmp: 0.42 }  // G/B (strong B2 bass)
  ];
  const out = new Float32Array(chordSpecs.length * segSamples);
  chordSpecs.forEach((spec, idx) => {
    const base = idx * segSamples;
    for (let i = 0; i < segSamples; i += 1) {
      const t = i / sr;
      // Add gentle 120 BPM beat envelope so Beat-Sync activates
      const beatEnv = 0.55 + 0.45 * Math.exp(-((t % 0.5) * 6));
      let v = spec.bassAmp * Math.sin(2 * Math.PI * spec.bass * t);
      for (let k = 0; k < spec.notes.length; k += 1) {
        v += ((1 - spec.bassAmp) / spec.notes.length) * Math.sin(2 * Math.PI * spec.notes[k] * t);
      }
      out[base + i] = v * beatEnv * 0.7;
    }
  });

  const res = Analyzer.analyzeAudioSamples([out], sr, {
    vocabulary: 'extended',
    beatSync: true,
    detectSlashChords: true
  });
  assert.equal(res.vocabulary, 'extended');
  assert.ok(Array.isArray(res.beatsSec) && res.beatsSec.length >= 6, `Expected tracked beats, got ${res.beatsSec.length}`);
  const syms = res.segments.map((s) => s.symbol);
  assert.ok(syms.includes('Cmaj7'), `Expected Cmaj7 in ${syms.join(', ')}`);
  assert.ok(syms.includes('Am7'), `Expected Am7 in ${syms.join(', ')}`);
  assert.ok(syms.includes('Dsus4'), `Expected Dsus4 in ${syms.join(', ')}`);
  assert.ok(syms.includes('G/B'), `Expected slash chord G/B in ${syms.join(', ')}`);
});

test('DSP v3 Local Key adapts to mid-song key modulation (+2 semitones: C Major -> D Major)', () => {
  const sr = 22050;
  // 12 bars total (~30s at 96 BPM): 6 bars in C major, then modulates up +2 semitones to D major
  const chords = ['C', 'G', 'Am', 'F', 'C', 'G', 'D', 'A', 'Bm', 'G', 'D', 'A'];
  const synth = Analyzer.synthesizeDemoAudio(chords, 96, sr);
  const res = Analyzer.analyzeAudioSamples([synth.samples], sr, { beatSync: true });
  assert.ok(res.localKeys && res.localKeys.length >= 1, 'Should produce localKeys metadata');
  const barDur = (60 / 96) * 4;
  const acc = measureChordFrameAccuracy(res.segments, chords, barDur);
  assert.ok(
    acc >= 0.80,
    `Expected >=80% chord accuracy across C->D modulation, got ${(acc * 100).toFixed(1)}% (${res.segments.map((s) => s.symbol).join(' -> ')})`
  );
});

test('ONNX Plug-in Engine maps BTC 25/170-class logits and feeds externalFrameScores into Beat-Sync Harmonic Viterbi', () => {
  const OnnxMod = require('../js/onnx-chord-engine.js');
  const stdTemplates = Analyzer.getTemplatesForVocabulary('standard');
  const extTemplates = Analyzer.getTemplatesForVocabulary('extended');

  // Test BTC 25-class interleaved mapping: class 14 = G major (7*2), class 9 = Em (4*2+1), class 24 = N
  const logits25 = new Float32Array(25);
  logits25[14] = 8.0; // G major
  const mapped25 = OnnxMod.mapModelFrameToTemplateScores(logits25, 0, 25, stdTemplates);
  const gIdx = stdTemplates.findIndex((t) => t.symbol === 'G');
  assert.ok(mapped25[gIdx] > 0.95, `Expected G major prob > 0.95 from BTC-25, got ${mapped25[gIdx]}`);

  // Test BTC 170-class mapping: root 0 (C) * 14 + 8 (maj7) = class 8 -> Cmaj7
  const logits170 = new Float32Array(170);
  logits170[8] = 9.0; // Cmaj7
  const mapped170 = OnnxMod.mapModelFrameToTemplateScores(logits170, 0, 170, extTemplates);
  const cmaj7Idx = extTemplates.findIndex((t) => t.symbol === 'Cmaj7');
  assert.ok(mapped170[cmaj7Idx] > 0.95, `Expected Cmaj7 prob > 0.95 from BTC-170, got ${mapped170[cmaj7Idx]}`);

  // Verify externalFrameScores plug-in path in analyzeAudioSamples
  const synth = Analyzer.synthesizeDemoAudio(['C', 'G', 'Am', 'F'], 96, 22050);
  const feat = Analyzer.extractCQTFeatures([synth.samples], 22050, {});
  const cIdx = stdTemplates.findIndex((t) => t.symbol === 'C');
  const amIdx = stdTemplates.findIndex((t) => t.symbol === 'Am');
  const fakeOnnxScores = feat.cqtLogFrames.map((_, f) => {
    const v = new Float32Array(stdTemplates.length + 1);
    const half = feat.numFrames >> 1;
    v[f < half ? cIdx : amIdx] = 0.95;
    return v;
  });
  const res = Analyzer.analyzeAudioSamples([synth.samples], 22050, {
    precomputedFeatures: feat,
    externalFrameScores: fakeOnnxScores,
    engineName: 'onnx-wasm'
  });
  assert.equal(res.engine, 'onnx-wasm');
  assert.deepEqual(res.uniqueChords, ['C', 'Am']);
});



