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
   * Guitar soundboard / electric pickup frequency shaping curve.
   * Removes sub-Helmholtz boominess and 350Hz mud while shaping sweet clarity.
   */
  function bodyGainAt(fk, mode) {
    if (mode === 'electric') {
      const lowRoll = Math.min(1, Math.pow(fk / 95, 0.55));
      const pickup = 0.9 + 0.55 * Math.exp(-Math.pow((fk - 1850) / 1150, 2));
      const mudCut = 1.0 - 0.25 * Math.exp(-Math.pow((fk - 340) / 110, 2));
      const lp = 1.0 / Math.pow(1 + Math.pow(fk / 4800, 2.2), 0.5);
      return lowRoll * pickup * mudCut * lp;
    }
    const subTight = fk < 105 ? 0.58 + 0.42 * (fk / 105) : 1.0;
    const airRes = 1.0 + (mode === 'nylon' ? 0.26 : 0.20) * Math.exp(-Math.pow((fk - 115) / 34, 2));
    const topRes = 1.0 + (mode === 'nylon' ? 0.20 : 0.16) * Math.exp(-Math.pow((fk - 215) / 55, 2));
    const mudScoop = 1.0 - (mode === 'warm_lofi' ? 0.36 : 0.30) * Math.exp(-Math.pow((fk - 355) / 105, 2));
    const clarityPeak = mode === 'acoustic' ? 0.95 : mode === 'nylon' ? 0.30 : 0.18;
    const clarity = 1.0 + clarityPeak * Math.exp(-Math.pow((fk - 2700) / 1250, 2));
    const cutoff = mode === 'acoustic' ? 6000 : mode === 'nylon' ? 3200 : 2500;
    const airRoll = 1.0 / Math.pow(1 + Math.pow(fk / cutoff, 2.3), 0.5);
    return subTight * airRes * topRes * mudScoop * clarity * airRoll;
  }

  /**
   * Synthesizes a clean, warm guitar pluck via an Analytically-Excited
   * Physical-Modeling Waveguide (zero white-noise fizz, < 0.3 cents pitch error).
   * Supports 4 tone modes: 'acoustic', 'nylon', 'electric', and 'warm_lofi'.
   */
  function synthesizeKarplusStrongSamples(freq, sampleRate, durationSec, toneMode, seed) {
    const sr = sampleRate || 44100;
    const dur = durationSec || 2.5;
    const mode = toneMode || 'acoustic';
    const f0 = Math.max(40, freq);
    const totalSamples = Math.max(2048, Math.floor(sr * dur));
    const out = new Float32Array(totalSamples);

    const period = sr / f0;
    const w0 = (2 * Math.PI * f0) / sr;

    let pickPos = 0.18;
    let rollPow = 0.94;
    let baseBright = 0.068;
    let targetDecaySec = 3.0;
    let noiseMix = 0.022;
    let tapGain = 0.065;
    let tapFreq = 2200;

    if (mode === 'nylon') {
      pickPos = 0.26;
      rollPow = 1.32;
      baseBright = 0.135;
      targetDecaySec = 2.4;
      noiseMix = 0.014;
      tapGain = 0.04;
      tapFreq = 1350;
    } else if (mode === 'electric') {
      pickPos = 0.19;
      rollPow = 0.92;
      baseBright = 0.055;
      targetDecaySec = 3.5;
      noiseMix = 0.015;
      tapGain = 0.05;
      tapFreq = 2400;
    } else if (mode === 'warm_lofi') {
      pickPos = 0.29;
      rollPow = 1.46;
      baseBright = 0.175;
      targetDecaySec = 2.6;
      noiseMix = 0.01;
      tapGain = 0.028;
      tapFreq = 1150;
    }

    // Pitch-compensated 1-pole loop damping filter y[n] = (1 - a) * x[n] + a * y[n-1]
    // Exact phase delay at fundamental w0 keeps YIN pitch error well below +/-0.5 cents
    const a = Math.max(0.02, Math.min(0.36, baseBright * Math.pow(145 / f0, 0.78) * Math.sqrt(sr / 44100)));
    const filterDelay = Math.atan2(a * Math.sin(w0), 1 - a * Math.cos(w0)) / w0;
    const delayLen = Math.max(4, period - filterDelay);
    const initLen = Math.ceil(delayLen) + 4;

    const freqScale = Math.max(0.68, Math.min(1.45, 165 / Math.max(65, f0)));
    const decaySec = targetDecaySec * freqScale;
    const lpGainW0 = (1 - a) / Math.sqrt(1 - 2 * a * Math.cos(w0) + a * a);
    const targetLoopGain = Math.min(0.9993, Math.pow(0.014, period / (decaySec * sr)));
    const gLoop = Math.min(0.9996, targetLoopGain / Math.max(0.5, lpGainW0));

    const rng = createRng(seed || Math.round(f0 * 100));
    const maxHarm = Math.min(34, Math.floor((sr * 0.43) / f0));
    const amps = new Float32Array(maxHarm + 1);
    const phases = new Float32Array(maxHarm + 1);

    for (let k = 1; k <= maxHarm; k += 1) {
      const fk = k * f0;
      const pluckShape = 0.25 + 0.75 * Math.abs(Math.sin(Math.PI * k * pickPos));
      amps[k] = (pluckShape / Math.pow(k, rollPow)) * bodyGainAt(fk, mode);
      phases[k] = k === 1 ? 0 : rng() * 0.35;
    }

    // Initialize one fundamental period analytically + subtle warm breath
    let lpNoise = 0;
    let mean = 0;
    for (let i = 0; i < initLen; i += 1) {
      let val = 0;
      for (let k = 1; k <= maxHarm; k += 1) {
        val += amps[k] * Math.sin(w0 * k * i + phases[k]);
      }
      lpNoise = lpNoise * 0.76 + rng() * 0.24;
      const sample = val + lpNoise * noiseMix * amps[1];
      out[i] = sample;
      mean += sample;
    }
    mean /= initLen;

    let peak = 0;
    for (let i = 0; i < initLen; i += 1) {
      out[i] -= mean;
      const absV = Math.abs(out[i]);
      if (absV > peak) peak = absV;
    }
    const norm = peak > 1e-5 ? 0.68 / peak : 1;
    for (let i = 0; i < initLen; i += 1) {
      out[i] *= norm;
    }

    // Waveguide loop with fractional linear interpolation + pitch-compensated lowpass
    let lpPrev = out[initLen - 1];
    for (let n = initLen; n < totalSamples; n += 1) {
      const readPos = n - delayLen;
      const i0 = Math.floor(readPos);
      const frac = readPos - i0;
      const interp = (1 - frac) * out[i0] + frac * out[i0 + 1];
      lpPrev = (1 - a) * interp + a * lpPrev;
      out[n] = gLoop * lpPrev;
    }

    // Gentle band-limited wooden pick/finger attack transient (14ms)
    const tapLen = Math.min(totalSamples, Math.floor(sr * 0.014));
    let tapLp = 0;
    for (let i = 0; i < tapLen; i += 1) {
      const t = i / sr;
      const env = Math.sin((Math.PI * i) / tapLen) * Math.exp(-t * 240);
      tapLp = tapLp * 0.58 + rng() * 0.42;
      const toneTap = 0.58 * Math.sin(2 * Math.PI * tapFreq * t) + 0.42 * tapLp;
      out[i] += tapGain * env * toneTap;
    }

    // Smooth raised-cosine onset (2.5ms) and release tail (45ms) + soft peak guard
    const fadeIn = Math.min(initLen, Math.floor(sr * 0.0025));
    for (let i = 0; i < fadeIn; i += 1) {
      out[i] *= 0.5 * (1 - Math.cos((Math.PI * i) / fadeIn));
    }
    const fadeOut = Math.min(totalSamples, Math.floor(sr * 0.045));
    for (let i = 0; i < fadeOut; i += 1) {
      const idx = totalSamples - 1 - i;
      out[idx] *= 0.5 * (1 - Math.cos((Math.PI * i) / fadeOut));
    }

    let finalPeak = 0;
    for (let i = 0; i < totalSamples; i += 1) {
      const av = Math.abs(out[i]);
      if (av > finalPeak) finalPeak = av;
    }
    if (finalPeak > 0.85) {
      const scale = 0.85 / finalPeak;
      for (let i = 0; i < totalSamples; i += 1) {
        out[i] *= scale;
      }
    }

    return out;
  }

  /**
   * Generates a decorrelated stereo wooden room / concert hall impulse response
   * with HF air absorption so reverb adds space without metallic shimmer.
   */
  function generateRoomImpulseResponse(sampleRate, mode) {
    const sr = sampleRate || 44100;
    const isHall = mode === 'hall';
    const durationSec = isHall ? 1.45 : 0.78;
    const length = Math.max(1024, Math.floor(sr * durationSec));
    const left = new Float32Array(length);
    const right = new Float32Array(length);

    const decayRate = isHall ? 3.4 : 6.2;
    const lpCoeff = isHall ? 0.72 : 0.68;
    const rngL = createRng(isHall ? 31013 : 19283);
    const rngR = createRng(isHall ? 67219 : 48271);

    // Distinct early reflections (warm wood walls)
    const reflectionsMs = isHall
      ? [
          [9.5, 0.34, 0.18],
          [14.2, 0.19, 0.36],
          [21.0, -0.28, 0.22],
          [27.4, 0.21, -0.29],
          [34.8, -0.18, 0.24],
          [42.5, 0.16, -0.2]
        ]
      : [
          [6.2, 0.36, 0.16],
          [10.8, 0.15, 0.34],
          [15.6, -0.24, 0.2],
          [21.4, 0.18, -0.23],
          [27.8, -0.14, 0.16]
        ];

    for (let i = 0; i < reflectionsMs.length; i += 1) {
      const idxL = Math.min(length - 1, Math.floor((reflectionsMs[i][0] / 1000) * sr));
      const idxR = Math.min(length - 1, idxL + (i % 2 === 0 ? 17 : -13));
      if (idxL >= 0) left[idxL] += reflectionsMs[i][1];
      if (idxR >= 0) right[idxR] += reflectionsMs[i][2];
    }

    // Diffuse stereo tail with 1-pole HF absorption lowpass
    let lpL = 0;
    let lpR = 0;
    const preDelaySamples = Math.floor(sr * (isHall ? 0.012 : 0.007));
    for (let i = preDelaySamples; i < length; i += 1) {
      const t = (i - preDelaySamples) / sr;
      const env = Math.exp(-t * decayRate);
      lpL = lpL * lpCoeff + rngL() * (1 - lpCoeff);
      lpR = lpR * lpCoeff + rngR() * (1 - lpCoeff);
      left[i] += lpL * env * 0.35;
      right[i] += lpR * env * 0.35;
    }

    // Gentle fades and safe normalization
    const fadeIn = Math.min(length, Math.floor(sr * 0.004));
    for (let i = 0; i < fadeIn; i += 1) {
      const w = i / fadeIn;
      left[i] *= w;
      right[i] *= w;
    }
    const fadeOut = Math.min(length, Math.floor(sr * 0.06));
    for (let i = 0; i < fadeOut; i += 1) {
      const idx = length - 1 - i;
      const w = i / fadeOut;
      left[idx] *= w;
      right[idx] *= w;
    }

    let maxPk = 0;
    for (let i = 0; i < length; i += 1) {
      const al = Math.abs(left[i]);
      const ar = Math.abs(right[i]);
      if (al > maxPk) maxPk = al;
      if (ar > maxPk) maxPk = ar;
    }
    if (maxPk > 0.0001) {
      const scale = 0.55 / maxPk;
      for (let i = 0; i < length; i += 1) {
        left[i] *= scale;
        right[i] *= scale;
      }
    }

    return { left, right, sampleRate: sr, durationSec };
  }

  const STRING_STEREO_PAN = [-0.18, -0.11, -0.04, 0.04, 0.11, 0.18];

  class GuitarAudioEngine {
    constructor() {
      this.ctx = null;
      this.guitarBus = null;
      this.hpFilter = null;
      this.mudFilter = null;
      this.bodyFilter = null;
      this.brightnessFilter = null;
      this.airLpFilter = null;
      this.dryGain = null;
      this.convolver = null;
      this.wetGain = null;
      this.masterGain = null;
      this.compressor = null;

      this.bufferCache = new Map();
      this.irCache = new Map();
      this.noiseBuffer = null;
      this.activeVoices = [];
      this.activeVoicesByString = new Map();
      this.pluckCounter = 0;
      this.strumCounter = 0;

      this.toneMode = 'acoustic';
      this.reverbMode = 'room';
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

          // Master gain sits AFTER guitar EQ/reverb so Song Analyzer audio & woodblock
          // metronome pass through clean and transparent without getting guitar reverb.
          this.masterGain = this.ctx.createGain();
          this.masterGain.gain.value = this.muted ? 0 : this.volume;

          this.compressor = this.ctx.createDynamicsCompressor();
          this.compressor.threshold.value = -6;
          this.compressor.knee.value = 24;
          this.compressor.ratio.value = 2.2;
          this.compressor.attack.value = 0.008;
          this.compressor.release.value = 0.18;

          // Guitar Studio Mastering Chain
          this.guitarBus = this.ctx.createGain();
          this.guitarBus.gain.value = 1.0;

          this.hpFilter = this.ctx.createBiquadFilter();
          this.hpFilter.type = 'highpass';
          this.hpFilter.frequency.value = 72;
          this.hpFilter.Q.value = 0.7;

          this.mudFilter = this.ctx.createBiquadFilter();
          this.mudFilter.type = 'peaking';
          this.mudFilter.frequency.value = 320;
          this.mudFilter.Q.value = 1.15;
          this.mudFilter.gain.value = -3.0;

          this.bodyFilter = this.ctx.createBiquadFilter();
          this.bodyFilter.type = 'peaking';
          this.bodyFilter.frequency.value = 115;
          this.bodyFilter.Q.value = 0.9;

          this.brightnessFilter = this.ctx.createBiquadFilter();
          this.brightnessFilter.type = 'highshelf';
          this.brightnessFilter.frequency.value = 3200;

          this.airLpFilter = this.ctx.createBiquadFilter();
          this.airLpFilter.type = 'lowpass';
          this.airLpFilter.frequency.value = 10500;
          this.airLpFilter.Q.value = 0.7;

          this.dryGain = this.ctx.createGain();
          this.wetGain = this.ctx.createGain();

          this.guitarBus.connect(this.hpFilter);
          this.hpFilter.connect(this.mudFilter);
          this.mudFilter.connect(this.bodyFilter);
          this.bodyFilter.connect(this.brightnessFilter);
          this.brightnessFilter.connect(this.airLpFilter);

          this.airLpFilter.connect(this.dryGain);
          this.dryGain.connect(this.masterGain);

          if (typeof this.ctx.createConvolver === 'function') {
            this.convolver = this.ctx.createConvolver();
            this.airLpFilter.connect(this.convolver);
            this.convolver.connect(this.wetGain);
            this.wetGain.connect(this.masterGain);
          }

          this.masterGain.connect(this.compressor);
          this.compressor.connect(this.ctx.destination);

          this._applyToneFilters();
          this._applyReverb();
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

    _getRoomImpulseBuffer(mode) {
      if (!this.ctx) return null;
      const key = mode === 'hall' ? 'hall' : 'room';
      if (this.irCache.has(key)) return this.irCache.get(key);
      const ir = generateRoomImpulseResponse(this.ctx.sampleRate, key);
      const buf = this.ctx.createBuffer(2, ir.left.length, ir.sampleRate);
      buf.copyToChannel(ir.left, 0);
      buf.copyToChannel(ir.right, 1);
      this.irCache.set(key, buf);
      return buf;
    }

    _applyToneFilters() {
      if (!this.bodyFilter || !this.brightnessFilter || !this.mudFilter || !this.airLpFilter) return;
      if (this.toneMode === 'nylon') {
        this.mudFilter.gain.value = -2.8;
        this.bodyFilter.gain.value = 1.8;
        this.brightnessFilter.gain.value = -1.5;
        this.airLpFilter.frequency.value = 7600;
      } else if (this.toneMode === 'electric') {
        this.mudFilter.gain.value = -2.4;
        this.bodyFilter.gain.value = 0.5;
        this.brightnessFilter.gain.value = 1.4;
        this.airLpFilter.frequency.value = 9800;
      } else if (this.toneMode === 'warm_lofi') {
        this.mudFilter.gain.value = -3.6;
        this.bodyFilter.gain.value = 1.0;
        this.brightnessFilter.gain.value = -3.2;
        this.airLpFilter.frequency.value = 5600;
      } else {
        // acoustic steel
        this.mudFilter.gain.value = -3.0;
        this.bodyFilter.gain.value = 1.2;
        this.brightnessFilter.gain.value = 0.8;
        this.airLpFilter.frequency.value = 10500;
      }
    }

    _applyReverb() {
      if (!this.dryGain || !this.wetGain) return;
      if (this.reverbMode === 'off' || !this.convolver) {
        this.dryGain.gain.value = 1.0;
        this.wetGain.gain.value = 0.0;
        return;
      }
      const irBuf = this._getRoomImpulseBuffer(this.reverbMode);
      if (irBuf && this.convolver.buffer !== irBuf) {
        try {
          this.convolver.buffer = irBuf;
        } catch (_) {}
      }
      if (this.reverbMode === 'hall') {
        this.dryGain.gain.value = 0.82;
        this.wetGain.gain.value = 0.36;
      } else {
        // wood room
        this.dryGain.gain.value = 0.88;
        this.wetGain.gain.value = 0.24;
      }
    }

    setToneMode(mode) {
      if (!['acoustic', 'electric', 'nylon', 'warm_lofi'].includes(mode)) return;
      this.toneMode = mode;
      this._applyToneFilters();
    }

    setReverbMode(mode) {
      if (!['room', 'hall', 'off'].includes(mode)) return;
      this.reverbMode = mode;
      this._applyReverb();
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
      const variantIdx = this.pluckCounter % 3;
      this.pluckCounter += 1;
      const dur = durationSec || 2.5;
      const key = `${this.toneMode}_${midi}_${Math.round(dur * 10)}_v${variantIdx}`;
      if (this.bufferCache.has(key)) {
        return this.bufferCache.get(key);
      }
      const freq = midiToFreq(midi);
      const seed = midi * 97 + 13 + variantIdx * 313;
      const samples = synthesizeKarplusStrongSamples(freq, ctx.sampleRate, dur, this.toneMode, seed);
      const audioBuf = ctx.createBuffer(1, samples.length, ctx.sampleRate);
      audioBuf.copyToChannel(samples, 0);

      if (this.bufferCache.size >= 240) {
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

    _stopVoiceSmoothly(v, atTime, fadeSec) {
      if (!v) return;
      const t = atTime !== undefined ? atTime : this.ctx ? this.ctx.currentTime : 0;
      const fade = Math.max(0.015, fadeSec || 0.036);
      if (v.endTime > t) {
        try {
          v.gainNode.gain.cancelScheduledValues(t);
          const curVal = Math.max(0.0001, v.gainNode.gain.value || v.initialGain || 0.35);
          v.gainNode.gain.setValueAtTime(curVal, t);
          v.gainNode.gain.linearRampToValueAtTime(0.0001, t + fade);
          v.source.stop(t + fade + 0.01);
          v.endTime = t + fade;
        } catch (_) {}
      }
    }

    dampAll(atTime, fadeSec) {
      if (!this.ctx) return;
      const t = atTime !== undefined ? atTime : this.ctx.currentTime;
      const fade = fadeSec || 0.042;
      for (let i = 0; i < this.activeVoices.length; i += 1) {
        this._stopVoiceSmoothly(this.activeVoices[i], t, fade);
      }
      this.activeVoices = [];
      this.activeVoicesByString.clear();
    }

    pluckNote(midi, opts) {
      const ctx = this.ensureContext();
      if (!ctx || this.muted) return;
      const options = opts || {};
      const startTime = options.time !== undefined ? options.time : ctx.currentTime;
      const gain = options.gain !== undefined ? options.gain : 0.65;
      const duration = options.duration !== undefined ? options.duration : 2.5;
      const stringIdx =
        options.stringIdx !== undefined && options.stringIdx >= 0 && options.stringIdx <= 5
          ? options.stringIdx
          : null;

      if (stringIdx !== null && this.activeVoicesByString.has(stringIdx)) {
        const prev = this.activeVoicesByString.get(stringIdx);
        this._stopVoiceSmoothly(prev, Math.max(0, startTime - 0.004), 0.026);
      }

      const buf = this._getPluckAudioBuffer(midi, duration);
      if (!buf) return;

      const src = ctx.createBufferSource();
      src.buffer = buf;
      const voiceGain = ctx.createGain();
      const safeGain = Math.max(0.0001, gain);
      voiceGain.gain.setValueAtTime(safeGain, startTime);

      const targetDest = this.guitarBus || this.masterGain;
      src.connect(voiceGain);
      if (stringIdx !== null && typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(STRING_STEREO_PAN[stringIdx] || 0, startTime);
        voiceGain.connect(panner);
        panner.connect(targetDest);
      } else {
        voiceGain.connect(targetDest);
      }

      const endTime = startTime + duration;
      src.start(startTime);
      src.stop(endTime);

      const voiceRec = { source: src, gainNode: voiceGain, endTime, initialGain: safeGain };
      this.activeVoices.push(voiceRec);
      if (stringIdx !== null) {
        this.activeVoicesByString.set(stringIdx, voiceRec);
      }
      if (this.activeVoices.length > 42) {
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
      const targetDest = this.guitarBus || this.masterGain;

      // Soft warm body thump (260Hz)
      const thumpOsc = ctx.createOscillator();
      const thumpGain = ctx.createGain();
      thumpOsc.type = 'sine';
      thumpOsc.frequency.setValueAtTime(260, startTime);
      thumpOsc.frequency.exponentialRampToValueAtTime(95, startTime + 0.042);
      thumpGain.gain.setValueAtTime(0.0001, startTime);
      thumpGain.gain.linearRampToValueAtTime(Math.max(0.01, gain * 0.28), startTime + 0.003);
      thumpGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.045);
      thumpOsc.connect(thumpGain);
      thumpGain.connect(targetDest);
      thumpOsc.start(startTime);
      thumpOsc.stop(startTime + 0.05);

      if (!noiseBuf) return;

      // Crisp non-hissy palm brush across damped strings (780Hz)
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(780, startTime);
      bp.Q.setValueAtTime(1.8, startTime);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0005, startTime);
      env.gain.linearRampToValueAtTime(Math.max(0.01, gain * 0.42), startTime + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.048);

      src.connect(bp);
      bp.connect(env);
      env.connect(targetDest);

      src.start(startTime);
      src.stop(startTime + 0.055);
    }

    /**
     * Fingerpicking helper: plucks 'bass' (lowest sounding string), string 3/2/1
     * (G/B/e), or 'pinch' (soft simultaneous top-string "Chát" for Bolero/Ballad).
     */
    pluckStringInChord(frets, tuningMidi, target, opts) {
      const ctx = this.ensureContext();
      if (!ctx || this.muted) return;
      const options = opts || {};
      const startTime = options.time !== undefined ? options.time : ctx.currentTime;
      const capo = Number(options.capo) || 0;
      const gain = options.gain !== undefined ? options.gain : 0.65;
      const duration = options.duration !== undefined ? options.duration : 2.1;
      const baseMidi = tuningMidi || [40, 45, 50, 55, 59, 64];

      if (options.dampPrevious) {
        this.dampAll(startTime, 0.036);
      }

      const sounding = [];
      for (let s = 0; s < 6; s += 1) {
        if (frets[s] >= 0) {
          sounding.push({ stringIdx: s, midi: baseMidi[s] + frets[s] + capo });
        }
      }
      if (sounding.length === 0) return;

      if (target === 'bass') {
        const low = sounding[0];
        this.pluckNote(low.midi, {
          time: startTime,
          gain: gain * 0.92,
          duration: Math.max(duration, 2.3),
          stringIdx: low.stringIdx
        });
        return;
      }

      if (target === 'pinch') {
        let treble = sounding.filter((n) => n.stringIdx >= 3);
        if (treble.length < 2) treble = sounding.slice(-Math.min(3, sounding.length));
        treble.forEach((n, i) => {
          this.pluckNote(n.midi, {
            time: startTime + i * 0.005,
            gain: gain * (0.46 - i * 0.03),
            duration: 0.85,
            stringIdx: n.stringIdx
          });
        });
        return;
      }

      // Guitar string numbers 3 -> G (idx 3), 2 -> B (idx 4), 1 -> e (idx 5)
      const strNum = Number(target);
      const preferredIdx = strNum === 3 ? 3 : strNum === 2 ? 4 : strNum === 1 ? 5 : -1;
      let picked = sounding.find((n) => n.stringIdx === preferredIdx);
      if (!picked) {
        if (strNum === 3) picked = sounding[Math.max(0, sounding.length - 3)];
        else if (strNum === 2) picked = sounding[Math.max(0, sounding.length - 2)];
        else picked = sounding[sounding.length - 1];
      }
      if (picked) {
        this.pluckNote(picked.midi, {
          time: startTime,
          gain: gain * 0.72,
          duration,
          stringIdx: picked.stringIdx
        });
      }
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
        this.dampAll(baseTime, 0.03);
        this.playMutedChuck({ time: baseTime, gain });
        return;
      }

      if (options.dampPrevious !== false) {
        this.dampAll(baseTime, 0.042);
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
        this.pluckNote(lowest.midi, {
          time: baseTime,
          gain: gain * 0.9,
          duration,
          stringIdx: lowest.stringIdx
        });
        return;
      }

      let order = activeStrings.slice();
      let stepSec = 0.021;
      if (direction === 'up') {
        // Real guitar upstrokes naturally brush the top 3-4 treble strings gently
        order = order.slice(Math.max(0, order.length - 4)).reverse();
        stepSec = 0.016;
      } else if (direction === 'arpeggio') {
        stepSec = 0.115;
      }

      const strumId = this.strumCounter;
      this.strumCounter += 1;

      for (let i = 0; i < order.length; i += 1) {
        const jitter = direction === 'arpeggio' ? 0 : (((strumId * 7 + i * 13) % 5) - 2) * 0.0009;
        const t = Math.max(baseTime, baseTime + i * stepSec + jitter);
        const stringGain =
          direction === 'up'
            ? gain * (0.50 - i * 0.035)
            : gain * (0.64 - i * 0.03);
        this.pluckNote(order[i].midi, {
          time: t,
          gain: Math.max(0.20, stringGain),
          duration,
          stringIdx: order[i].stringIdx
        });
      }
    }

    /**
     * Warm damped wooden block click (non-fatiguing alternative to harsh beeps).
     */
    playMetronomeClick(accent, time) {
      const ctx = this.ensureContext();
      if (!ctx || this.muted) return;
      const t = time !== undefined ? time : ctx.currentTime;

      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      let freq = 660;
      let amp = 0.22;
      if (accent === 2) {
        freq = 880;
        amp = 0.34;
      } else if (accent === 1) {
        freq = 660;
        amp = 0.24;
      } else {
        freq = 520;
        amp = 0.14;
      }

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.62, t + 0.024);

      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(amp, t + 0.002);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.032);

      osc.connect(env);
      env.connect(this.masterGain);

      osc.start(t);
      osc.stop(t + 0.038);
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
    generateRoomImpulseResponse,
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
