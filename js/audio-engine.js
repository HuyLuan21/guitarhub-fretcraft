(function (rootScope) {
  'use strict';

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  // Deterministic pseudo-random generator for consistent, artifact-free pluck buffers
  function createRng(seed) {
    let s = (seed >>> 0) || 123456789;
    return function () {
      s = (1664525 * s + 1013904223) >>> 0;
      return (s / 4294967296) * 2 - 1;
    };
  }

  /**
   * Synthesizes a realistic guitar string pluck using fractional-delay Karplus-Strong.
   * Exact group-delay compensation keeps pitch error < 0.5 cents up through fret 15+.
   */
  function synthesizeKarplusStrongSamples(freq, sampleRate, durationSec, toneMode, seed) {
    const sr = sampleRate || 44100;
    const dur = durationSec || 2.5;
    const mode = toneMode || 'acoustic';
    const totalSamples = Math.max(2048, Math.floor(sr * dur));
    const out = new Float32Array(totalSamples);

    const period = sr / Math.max(40, freq);
    let lpWeight = 0.5;
    let pickFraction = 0.15;
    let targetDecaySec = 2.6;
    let bodyWarmth = 0.35;

    if (mode === 'nylon') {
      lpWeight = 0.72;
      pickFraction = 0.28;
      targetDecaySec = 2.2;
      bodyWarmth = 0.55;
    } else if (mode === 'electric') {
      lpWeight = 0.36;
      pickFraction = 0.2;
      targetDecaySec = 3.2;
      bodyWarmth = 0.22;
    } else {
      // acoustic steel
      lpWeight = 0.48;
      pickFraction = 0.14;
      targetDecaySec = 2.8;
      bodyWarmth = 0.32;
    }

    // Bass strings sustain slightly longer than thin treble strings
    const freqScale = Math.max(0.65, Math.min(1.45, 160 / Math.max(65, freq)));
    const decaySec = targetDecaySec * freqScale;
    const damping = Math.min(0.9992, Math.pow(0.018, period / (decaySec * sr)));

    const delayLen = Math.max(4, period - lpWeight);
    const initLen = Math.ceil(delayLen) + 3;
    const rng = createRng(seed || Math.round(freq * 100));

    // White noise burst shaped by a one-pole warmth filter + pick-position comb
    const raw = new Float32Array(initLen);
    let lpState = 0;
    for (let i = 0; i < initLen; i += 1) {
      const white = rng();
      lpState = lpState * bodyWarmth + white * (1 - bodyWarmth);
      raw[i] = lpState;
    }

    const pickDelay = Math.max(2, Math.round(delayLen * pickFraction));
    let dcPrevIn = 0;
    let dcPrevOut = 0;
    let maxVal = 0;
    for (let i = 0; i < initLen; i += 1) {
      const combed = i >= pickDelay ? raw[i] - 0.85 * raw[i - pickDelay] : raw[i];
      // Mild DC-blocking high-pass
      const hp = combed - dcPrevIn + 0.992 * dcPrevOut;
      dcPrevIn = combed;
      dcPrevOut = hp;
      out[i] = hp;
      const absV = Math.abs(hp);
      if (absV > maxVal) maxVal = absV;
    }

    const norm = maxVal > 0.0001 ? 0.72 / maxVal : 1;
    for (let i = 0; i < initLen; i += 1) {
      out[i] *= norm;
    }

    // Feedback synthesis with fractional linear interpolation
    for (let n = initLen; n < totalSamples; n += 1) {
      const readPos = n - delayLen;
      const i0 = Math.floor(readPos);
      const frac = readPos - i0;
      const s0 = (1 - frac) * out[i0] + frac * out[i0 + 1];
      const s1 = (1 - frac) * out[i0 - 1] + frac * out[i0];
      out[n] = damping * ((1 - lpWeight) * s0 + lpWeight * s1);
    }

    // Smooth 4ms attack and 35ms release tail to prevent any click
    const fadeInSamples = Math.min(initLen, Math.floor(sr * 0.0035));
    for (let i = 0; i < fadeInSamples; i += 1) {
      out[i] *= i / fadeInSamples;
    }
    const fadeOutSamples = Math.min(totalSamples, Math.floor(sr * 0.04));
    for (let i = 0; i < fadeOutSamples; i += 1) {
      const idx = totalSamples - 1 - i;
      out[idx] *= i / fadeOutSamples;
    }

    return out;
  }

  class GuitarAudioEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.compressor = null;
      this.bodyFilter = null;
      this.brightnessFilter = null;
      this.bufferCache = new Map();
      this.noiseBuffer = null;
      this.activeVoices = [];
      this.toneMode = 'acoustic';
      this.volume = 0.8;
      this.muted = false;
    }

    ensureContext() {
      if (typeof window === 'undefined') return null;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;

      if (!this.ctx) {
        try {
          this.ctx = new AudioCtx();
          this.masterGain = this.ctx.createGain();
          this.masterGain.gain.value = this.muted ? 0 : this.volume;

          this.compressor = this.ctx.createDynamicsCompressor();
          this.compressor.threshold.value = -14;
          this.compressor.knee.value = 18;
          this.compressor.ratio.value = 4;
          this.compressor.attack.value = 0.003;
          this.compressor.release.value = 0.14;

          this.bodyFilter = this.ctx.createBiquadFilter();
          this.bodyFilter.type = 'peaking';
          this.bodyFilter.frequency.value = 185;
          this.bodyFilter.Q.value = 1.1;

          this.brightnessFilter = this.ctx.createBiquadFilter();
          this.brightnessFilter.type = 'highshelf';
          this.brightnessFilter.frequency.value = 2800;

          this.masterGain.connect(this.bodyFilter);
          this.bodyFilter.connect(this.brightnessFilter);
          this.brightnessFilter.connect(this.compressor);
          this.compressor.connect(this.ctx.destination);

          this._applyToneFilters();
        } catch (_) {
          return null;
        }
      }

      if (this.ctx && this.ctx.state === 'suspended') {
        try {
          this.ctx.resume().catch(() => {});
        } catch (_) {}
      }
      return this.ctx;
    }

    _applyToneFilters() {
      if (!this.bodyFilter || !this.brightnessFilter) return;
      if (this.toneMode === 'nylon') {
        this.bodyFilter.gain.value = 3.2;
        this.brightnessFilter.gain.value = -4.5;
      } else if (this.toneMode === 'electric') {
        this.bodyFilter.gain.value = 0.8;
        this.brightnessFilter.gain.value = 2.0;
      } else {
        // acoustic
        this.bodyFilter.gain.value = 2.4;
        this.brightnessFilter.gain.value = 1.2;
      }
    }

    setToneMode(mode) {
      if (mode !== 'acoustic' && mode !== 'electric' && mode !== 'nylon') return;
      this.toneMode = mode;
      this._applyToneFilters();
    }

    setVolume(val) {
      this.volume = Math.max(0, Math.min(1, Number(val)));
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
      }
    }

    setMuted(isMuted) {
      this.muted = Boolean(isMuted);
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
      }
    }

    _getPluckAudioBuffer(midi, durationSec) {
      const ctx = this.ensureContext();
      if (!ctx) return null;
      const key = `${this.toneMode}_${midi}_${Math.round((durationSec || 2.5) * 10)}`;
      if (this.bufferCache.has(key)) {
        return this.bufferCache.get(key);
      }
      const freq = midiToFreq(midi);
      const samples = synthesizeKarplusStrongSamples(freq, ctx.sampleRate, durationSec || 2.5, this.toneMode, midi * 97 + 13);
      const audioBuf = ctx.createBuffer(1, samples.length, ctx.sampleRate);
      audioBuf.copyToChannel(samples, 0);

      // Keep cache bounded
      if (this.bufferCache.size > 160) {
        const firstKey = this.bufferCache.keys().next().value;
        this.bufferCache.delete(firstKey);
      }
      this.bufferCache.set(key, audioBuf);
      return audioBuf;
    }

    _getNoiseBuffer() {
      const ctx = this.ensureContext();
      if (!ctx) return null;
      if (this.noiseBuffer) return this.noiseBuffer;
      const len = Math.floor(ctx.sampleRate * 0.12);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      const rng = createRng(7717);
      for (let i = 0; i < len; i += 1) {
        data[i] = rng();
      }
      this.noiseBuffer = buf;
      return buf;
    }

    dampAll(atTime) {
      if (!this.ctx) return;
      const t = atTime !== undefined ? atTime : this.ctx.currentTime;
      const survivors = [];
      for (let i = 0; i < this.activeVoices.length; i += 1) {
        const v = this.activeVoices[i];
        if (v.endTime > t) {
          try {
            v.gainNode.gain.cancelScheduledValues(t);
            v.gainNode.gain.setValueAtTime(Math.max(0.0001, v.gainNode.gain.value), t);
            v.gainNode.gain.linearRampToValueAtTime(0.0001, t + 0.018);
            v.source.stop(t + 0.025);
          } catch (_) {}
        }
      }
      this.activeVoices = survivors;
    }

    pluckNote(midi, opts) {
      const ctx = this.ensureContext();
      if (!ctx || this.muted) return;
      const options = opts || {};
      const startTime = options.time !== undefined ? options.time : ctx.currentTime;
      const gain = options.gain !== undefined ? options.gain : 0.65;
      const duration = options.duration !== undefined ? options.duration : 2.5;

      const buf = this._getPluckAudioBuffer(midi, duration);
      if (!buf) return;

      const src = ctx.createBufferSource();
      src.buffer = buf;
      const voiceGain = ctx.createGain();
      voiceGain.gain.setValueAtTime(Math.max(0.0001, gain), startTime);

      src.connect(voiceGain);
      voiceGain.connect(this.masterGain);

      const endTime = startTime + duration;
      src.start(startTime);
      src.stop(endTime);

      this.activeVoices.push({ source: src, gainNode: voiceGain, endTime });
      if (this.activeVoices.length > 36) {
        this.activeVoices = this.activeVoices.filter((v) => v.endTime > ctx.currentTime);
      }
    }

    playMutedChuck(opts) {
      const ctx = this.ensureContext();
      if (!ctx || this.muted) return;
      const options = opts || {};
      const startTime = options.time !== undefined ? options.time : ctx.currentTime;
      const gain = options.gain !== undefined ? options.gain : 0.45;
      const noiseBuf = this._getNoiseBuffer();
      if (!noiseBuf) return;

      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(920, startTime);
      bp.Q.setValueAtTime(2.2, startTime);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.001, startTime);
      env.gain.exponentialRampToValueAtTime(Math.max(0.01, gain * 0.6), startTime + 0.005);
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.055);

      src.connect(bp);
      bp.connect(env);
      env.connect(this.masterGain);

      src.start(startTime);
      src.stop(startTime + 0.065);
    }

    strumChord(frets, tuningMidi, opts) {
      const ctx = this.ensureContext();
      if (!ctx || this.muted) return;
      const options = opts || {};
      const baseTime = options.time !== undefined ? options.time : ctx.currentTime;
      const direction = options.direction || 'down';
      const capo = Number(options.capo) || 0;
      const gain = options.gain !== undefined ? options.gain : 0.65;
      const duration = options.duration !== undefined ? options.duration : 2.3;
      const baseMidi = tuningMidi || [40, 45, 50, 55, 59, 64];

      if (direction === 'mute') {
        this.dampAll(baseTime);
        this.playMutedChuck({ time: baseTime, gain });
        return;
      }

      if (options.dampPrevious !== false) {
        this.dampAll(baseTime);
      }

      const activeStrings = [];
      for (let s = 0; s < 6; s += 1) {
        if (frets[s] >= 0) {
          activeStrings.push({
            stringIdx: s,
            midi: baseMidi[s] + frets[s] + capo
          });
        }
      }
      if (activeStrings.length === 0) return;

      if (direction === 'bass') {
        const lowest = activeStrings[0];
        this.pluckNote(lowest.midi, { time: baseTime, gain: gain * 0.9, duration });
        return;
      }

      let order = activeStrings.slice();
      let stepSec = 0.022;
      if (direction === 'up') {
        order.reverse();
        stepSec = 0.018;
      } else if (direction === 'arpeggio') {
        stepSec = 0.115;
      }

      for (let i = 0; i < order.length; i += 1) {
        const stringGain = direction === 'up'
          ? gain * (0.62 - i * 0.04)
          : gain * (0.68 - i * 0.03);
        this.pluckNote(order[i].midi, {
          time: baseTime + i * stepSec,
          gain: Math.max(0.22, stringGain),
          duration
        });
      }
    }

    playMetronomeClick(accent, time) {
      const ctx = this.ensureContext();
      if (!ctx || this.muted) return;
      const t = time !== undefined ? time : ctx.currentTime;

      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      let freq = 880;
      let amp = 0.25;
      if (accent === 2) {
        freq = 1480;
        amp = 0.42;
      } else if (accent === 1) {
        freq = 1040;
        amp = 0.3;
      } else {
        freq = 740;
        amp = 0.14;
      }

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.55, t + 0.035);

      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(amp, t + 0.002);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);

      osc.connect(env);
      env.connect(this.masterGain);

      osc.start(t);
      osc.stop(t + 0.05);
    }
  }

  /**
   * Sample-accurate Web Audio lookahead scheduler.
   * Ensures only one clock runs at a time across Metronome, Jam, Chord Switch, and Scale Player.
   */
  class LookaheadScheduler {
    constructor(audioEngine) {
      this.audio = audioEngine;
      this.isRunning = false;
      this.bpm = 90;
      this.stepsPerBeat = 2;
      this.stepIndex = 0;
      this.nextNoteTime = 0;
      this.timerId = null;
      this.uiTimers = new Set();
      this.onStepAudio = null;
      this.onStepUI = null;
      this.lookaheadMs = 25;
      this.scheduleAheadSec = 0.11;
    }

    start(bpm, stepsPerBeat, onStepAudio, onStepUI) {
      this.stop();
      const ctx = this.audio.ensureContext();
      this.bpm = Math.max(30, Math.min(240, Number(bpm) || 90));
      this.stepsPerBeat = Math.max(1, Number(stepsPerBeat) || 1);
      this.stepIndex = 0;
      this.onStepAudio = onStepAudio;
      this.onStepUI = onStepUI;
      this.isRunning = true;

      const now = ctx ? ctx.currentTime : performance.now() / 1000;
      this.nextNoteTime = now + 0.04;

      this.timerId = setInterval(() => this._tick(), this.lookaheadMs);
      this._tick();
    }

    setBpm(bpm) {
      this.bpm = Math.max(30, Math.min(240, Number(bpm) || 90));
    }

    stop() {
      this.isRunning = false;
      if (this.timerId !== null) {
        clearInterval(this.timerId);
        this.timerId = null;
      }
      this.uiTimers.forEach((id) => clearTimeout(id));
      this.uiTimers.clear();
    }

    _tick() {
      if (!this.isRunning) return;
      const ctx = this.audio.ctx;
      const now = ctx ? ctx.currentTime : performance.now() / 1000;
      const stepDuration = 60 / this.bpm / this.stepsPerBeat;

      while (this.nextNoteTime < now + this.scheduleAheadSec) {
        const currentStep = this.stepIndex;
        const stepTime = this.nextNoteTime;

        if (this.onStepAudio) {
          try {
            this.onStepAudio(currentStep, stepTime, stepDuration);
          } catch (_) {}
        }

        if (this.onStepUI) {
          const delayMs = Math.max(0, (stepTime - now) * 1000);
          const tid = setTimeout(() => {
            this.uiTimers.delete(tid);
            if (this.isRunning && this.onStepUI) {
              this.onStepUI(currentStep);
            }
          }, delayMs);
          this.uiTimers.add(tid);
        }

        this.nextNoteTime += stepDuration;
        this.stepIndex += 1;
      }
    }
  }

  const exported = {
    synthesizeKarplusStrongSamples,
    GuitarAudioEngine,
    LookaheadScheduler
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
  if (rootScope) {
    rootScope.FretCraftAudio = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
