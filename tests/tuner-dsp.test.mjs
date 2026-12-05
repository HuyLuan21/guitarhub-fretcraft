import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Tuner = require('../js/tuner-engine.js');
const AudioMod = require('../js/audio-engine.js');

function makeSine(freq, sampleRate, length) {
  const buf = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    buf[i] = 0.6 * Math.sin((2 * Math.PI * freq * i) / sampleRate);
  }
  return buf;
}

function centsError(detected, expected) {
  return Math.abs(1200 * Math.log2(detected / expected));
}

const GUITAR_TARGETS = [
  { name: 'D2', freq: 73.416 },
  { name: 'E2', freq: 82.407 },
  { name: 'A2', freq: 110.0 },
  { name: 'D3', freq: 146.832 },
  { name: 'G3', freq: 195.998 },
  { name: 'B3', freq: 246.942 },
  { name: 'E4', freq: 329.628 },
  { name: 'G5', freq: 783.991 }
];

test('YIN detects pure sine frequencies across D2–G5 within +/-1.5 cents at 44.1kHz and 48kHz', () => {
  for (const sr of [44100, 48000]) {
    for (const target of GUITAR_TARGETS) {
      const samples = makeSine(target.freq, sr, 4096);
      const res = Tuner.detectPitchYIN(samples, sr);
      assert.ok(res !== null, `Failed to detect ${target.name} at ${sr}Hz`);
      const err = centsError(res.frequency, target.freq);
      assert.ok(
        err <= 1.5,
        `${target.name} @ ${sr}Hz: expected ${target.freq.toFixed(2)}Hz, got ${res.frequency.toFixed(2)}Hz (${err.toFixed(2)} cents error)`
      );
    }
  }
});

test('YIN detects synthesized Karplus-Strong guitar plucks within +/-1.5 cents across all tone modes', () => {
  const sr = 44100;
  for (const mode of ['acoustic', 'electric', 'nylon', 'warm_lofi']) {
    for (const target of GUITAR_TARGETS) {
      const full = AudioMod.synthesizeKarplusStrongSamples(target.freq, sr, 1.5, mode, 42);
      // Sample sustain slice after initial pick transient (~120ms in)
      const start = Math.floor(sr * 0.12);
      const slice = full.subarray(start, start + 4096);
      const res = Tuner.detectPitchYIN(slice, sr);
      assert.ok(res !== null, `Failed to detect Karplus-Strong ${mode} ${target.name}`);
      const err = centsError(res.frequency, target.freq);
      assert.ok(
        err <= 1.5,
        `KS ${mode} ${target.name}: expected ${target.freq.toFixed(2)}Hz, got ${res.frequency.toFixed(2)}Hz (${err.toFixed(2)} cents error)`
      );
    }
  }
});

test('YIN accurately measures detuned +18c and -23c signals and frequencyToNoteInfo converts correctly', () => {
  const sr = 44100;
  const sharpFreq = 110 * Math.pow(2, 18 / 1200);
  const flatFreq = 110 * Math.pow(2, -23 / 1200);

  const sharpDet = Tuner.detectPitchYIN(makeSine(sharpFreq, sr, 4096), sr);
  assert.ok(sharpDet && centsError(sharpDet.frequency, sharpFreq) <= 1.5);
  const sharpInfo = Tuner.frequencyToNoteInfo(sharpDet.frequency);
  assert.equal(sharpInfo.noteName, 'A');
  assert.equal(sharpInfo.octave, 2);
  assert.ok(Math.abs(sharpInfo.cents - 18) <= 1, `Expected +18c, got ${sharpInfo.cents}c`);

  const flatDet = Tuner.detectPitchYIN(makeSine(flatFreq, sr, 4096), sr);
  assert.ok(flatDet && centsError(flatDet.frequency, flatFreq) <= 1.5);
  const flatInfo = Tuner.frequencyToNoteInfo(flatDet.frequency);
  assert.equal(flatInfo.noteName, 'A');
  assert.equal(flatInfo.octave, 2);
  assert.ok(Math.abs(flatInfo.cents - (-23)) <= 1, `Expected -23c, got ${flatInfo.cents}c`);
});

test('YIN rejects silence and sub-threshold noise', () => {
  const silence = new Float32Array(4096);
  assert.equal(Tuner.detectPitchYIN(silence, 44100), null);

  const quietNoise = new Float32Array(4096);
  for (let i = 0; i < quietNoise.length; i += 1) {
    quietNoise[i] = ((i % 17) / 17 - 0.5) * 0.004;
  }
  assert.equal(Tuner.detectPitchYIN(quietNoise, 44100), null);
});
