import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const AudioEngine = require('../js/audio-engine.js');
const Tuner = require('../js/tuner-engine.js');
const Analyzer = require('../js/song-analyzer.js');

const { synthesizeKarplusStrongSamples, generateRoomImpulseResponse } = AudioEngine;

const TONE_MODES = ['acoustic', 'nylon', 'electric', 'warm_lofi'];
const PITCHES = [
  { name: 'E2', freq: 82.41 },
  { name: 'A2', freq: 110.0 },
  { name: 'D3', freq: 146.83 },
  { name: 'G3', freq: 196.0 },
  { name: 'B3', freq: 246.94 },
  { name: 'E4', freq: 329.63 },
  { name: 'A4', freq: 440.0 }
];

function measureBandEnergies(samples, sr, offsetSec = 0.05, windowSize = 8192) {
  const start = Math.min(samples.length - windowSize, Math.max(0, Math.floor(offsetSec * sr)));
  const frame = new Float32Array(windowSize);
  for (let i = 0; i < windowSize; i++) {
    const w = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (windowSize - 1)));
    frame[i] = samples[start + i] * w;
  }
  const re = new Float64Array(windowSize);
  const im = new Float64Array(windowSize);
  const mag = new Float64Array(windowSize >> 1);
  Analyzer.computeMagnitudeSpectrum(frame, windowSize, re, im, mag);

  const binHz = sr / windowSize;
  let total = 0;
  let bass = 0;      // 60 - 250 Hz
  let mud = 0;       // 250 - 500 Hz
  let midUpper = 0;  // 500 - 5000 Hz
  let harsh = 0;     // 2000 - 5000 Hz

  for (let k = 1; k < mag.length; k++) {
    const f = k * binHz;
    if (f < 50 || f > 12000) continue;
    const e = mag[k] * mag[k];
    total += e;
    if (f >= 60 && f < 250) bass += e;
    if (f >= 250 && f < 500) mud += e;
    if (f >= 500 && f <= 5000) midUpper += e;
    if (f >= 2000 && f <= 5000) harsh += e;
  }

  return {
    total,
    bassShare: total > 0 ? bass / total : 0,
    mudShare: total > 0 ? mud / total : 0,
    midUpperShare: total > 0 ? midUpper / total : 0,
    harshShare: total > 0 ? harsh / total : 0
  };
}

test('Studio Waveguide v2 produces finite, non-clipping, DC-clean, well-decayed plucks with <=1 cent YIN pitch across 44.1kHz and 48kHz', () => {
  for (const sr of [44100, 48000]) {
    for (const mode of TONE_MODES) {
      for (const pitch of PITCHES) {
        const dur = 3.5;
        const buf = synthesizeKarplusStrongSamples(pitch.freq, sr, dur, mode, 0);
        assert.ok(buf instanceof Float32Array);
        assert.equal(buf.length, Math.floor(sr * dur));

        let peak = 0;
        let sum = 0;
        for (let i = 0; i < buf.length; i++) {
          const v = buf[i];
          assert.ok(Number.isFinite(v), `${mode} ${pitch.name} sample ${i} finite`);
          sum += v;
          const av = Math.abs(v);
          if (av > peak) peak = av;
        }
        const dcOffset = Math.abs(sum / buf.length);
        assert.ok(peak > 0.05 && peak <= 0.90, `${mode} ${pitch.name} @ ${sr}Hz peak=${peak}`);
        assert.ok(dcOffset < 0.01, `${mode} ${pitch.name} @ ${sr}Hz dcOffset=${dcOffset}`);

        const tailLen = Math.floor(0.05 * sr);
        let tailSumSq = 0;
        for (let i = buf.length - tailLen; i < buf.length; i++) {
          tailSumSq += buf[i] * buf[i];
        }
        const tailRms = Math.sqrt(tailSumSq / tailLen);
        assert.ok(tailRms < 0.01, `${mode} ${pitch.name} @ ${sr}Hz tailRms=${tailRms}`);
        assert.ok(Math.abs(buf[buf.length - 1]) < 0.002, `${mode} ${pitch.name} fadeout reaches near zero`);

        const sliceStart = Math.floor(0.18 * sr);
        const slice = buf.subarray(sliceStart, sliceStart + 4096);
        const det = Tuner.detectPitchYIN(slice, sr);
        assert.ok(det.frequency > 0, `${mode} ${pitch.name} detected frequency`);
        const centsErr = Math.abs(1200 * Math.log2(det.frequency / pitch.freq));
        assert.ok(centsErr <= 1.0, `${mode} ${pitch.name} @ ${sr}Hz centsErr=${centsErr.toFixed(3)}`);
      }
    }
  }
});

test('Studio Waveguide v2 round-robin seeds produce distinct non-identical waveforms with identical pitch', () => {
  const sr = 44100;
  const freq = 196.0; // G3
  const b0 = synthesizeKarplusStrongSamples(freq, sr, 1.5, 'acoustic', 0);
  const b1 = synthesizeKarplusStrongSamples(freq, sr, 1.5, 'acoustic', 1);
  const b2 = synthesizeKarplusStrongSamples(freq, sr, 1.5, 'acoustic', 2);

  const pairs = [
    [b0, b1, '0 vs 1'],
    [b1, b2, '1 vs 2'],
    [b0, b2, '0 vs 2']
  ];
  for (const [a, b, label] of pairs) {
    let diffSq = 0;
    for (let i = 0; i < Math.min(a.length, 4410); i++) {
      const d = a[i] - b[i];
      diffSq += d * d;
    }
    const rmsDiff = Math.sqrt(diffSq / 4410);
    assert.ok(rmsDiff > 1e-4, `Round-robin seeds ${label} should differ subtly (rmsDiff=${rmsDiff})`);
  }

  for (const [idx, buf] of [[0, b0], [1, b1], [2, b2]]) {
    const det = Tuner.detectPitchYIN(buf.subarray(Math.floor(0.15 * sr), Math.floor(0.15 * sr) + 4096), sr);
    const centsErr = Math.abs(1200 * Math.log2(det.frequency / freq));
    assert.ok(centsErr <= 1.0, `Seed ${idx} pitch error=${centsErr.toFixed(3)}c`);
  }
});

test('Studio Waveguide v2 eliminates low-end mud and 2-5kHz harshness; warm_lofi is softer than acoustic', () => {
  const sr = 44100;
  const acE2 = synthesizeKarplusStrongSamples(82.41, sr, 2.0, 'acoustic', 0);
  const e2Spec = measureBandEnergies(acE2, sr, 0.04, 8192);
  assert.ok(e2Spec.harshShare < 0.12, `acoustic E2 2-5kHz share ${(e2Spec.harshShare * 100).toFixed(2)}%`);
  assert.ok(e2Spec.bassShare > 0.55, `acoustic E2 60-250Hz bass share ${(e2Spec.bassShare * 100).toFixed(2)}%`);
  assert.ok(e2Spec.mudShare < 0.18, `acoustic E2 250-500Hz mud share ${(e2Spec.mudShare * 100).toFixed(2)}%`);

  const acE4 = synthesizeKarplusStrongSamples(329.63, sr, 2.0, 'acoustic', 0);
  const acE4Spec = measureBandEnergies(acE4, sr, 0.04, 8192);
  assert.ok(acE4Spec.midUpperShare > 0.45, `acoustic E4 500-5kHz share ${(acE4Spec.midUpperShare * 100).toFixed(2)}%`);

  const lofiE4 = synthesizeKarplusStrongSamples(329.63, sr, 2.0, 'warm_lofi', 0);
  const lofiE4Spec = measureBandEnergies(lofiE4, sr, 0.04, 8192);
  assert.ok(
    lofiE4Spec.harshShare < acE4Spec.harshShare,
    `warm_lofi E4 harshness (${(lofiE4Spec.harshShare * 100).toFixed(2)}%) should be < acoustic (${(acE4Spec.harshShare * 100).toFixed(2)}%)`
  );
});

test('Stereo Room & Hall IR generator produces decorrelated, finite, exponentially decaying stereo impulses', () => {
  const sr = 44100;
  const room = generateRoomImpulseResponse(sr, 'room');
  const hall = generateRoomImpulseResponse(sr, 'hall');

  assert.ok(room.left instanceof Float32Array && room.right instanceof Float32Array);
  assert.ok(hall.left instanceof Float32Array && hall.right instanceof Float32Array);
  assert.ok(room.left.length > 0 && room.left.length === room.right.length);
  assert.ok(hall.left.length === hall.right.length);
  assert.ok(hall.left.length > room.left.length, 'Hall IR should be longer than Room IR');

  for (const [name, ir] of [['room', room], ['hall', hall]]) {
    let diffSq = 0;
    for (let i = 0; i < ir.left.length; i++) {
      assert.ok(Number.isFinite(ir.left[i]) && Number.isFinite(ir.right[i]), `${name} finite at ${i}`);
      const d = ir.left[i] - ir.right[i];
      diffSq += d * d;
    }
    assert.ok(diffSq > 1e-4, `${name} L/R should be stereo-decorrelated`);

    const seg = Math.max(100, Math.floor(ir.left.length * 0.1));
    let headSq = 0;
    let tailSq = 0;
    for (let i = 0; i < seg; i++) {
      headSq += ir.left[i] * ir.left[i] + ir.right[i] * ir.right[i];
      const ti = ir.left.length - seg + i;
      tailSq += ir.left[ti] * ir.left[ti] + ir.right[ti] * ir.right[ti];
    }
    const headRms = Math.sqrt(headSq / (2 * seg));
    const tailRms = Math.sqrt(tailSq / (2 * seg));
    assert.ok(headRms > 0, `${name} headRms > 0`);
    assert.ok(tailRms < headRms * 0.1, `${name} tailRms (${tailRms}) should decay <10% of headRms (${headRms})`);
  }
});
