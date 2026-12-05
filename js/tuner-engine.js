(function (rootScope) {
  'use strict';

  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

  /**
   * YIN fundamental pitch detector for guitar signals (60 Hz – 1100 Hz).
   * Pure DSP function: accepts Float32Array or Array<number>.
   */
  function detectPitchYIN(samples, sampleRate, options) {
    if (!samples || !samples.length || !sampleRate) return null;
    const opts = options || {};
    const threshold = opts.threshold !== undefined ? opts.threshold : 0.14;
    const rmsGate = opts.rmsGate !== undefined ? opts.rmsGate : 0.012;
    const minFreq = opts.minFreq !== undefined ? opts.minFreq : 60;
    const maxFreq = opts.maxFreq !== undefined ? opts.maxFreq : 1100;

    // 1. RMS noise gate
    let sumSq = 0;
    for (let i = 0; i < samples.length; i += 1) {
      const v = samples[i];
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / samples.length);
    if (rms < rmsGate) return null;

    const tauMin = Math.max(2, Math.floor(sampleRate / maxFreq));
    const maxAllowedTau = Math.floor(samples.length * 0.55);
    const tauMax = Math.min(maxAllowedTau, Math.ceil(sampleRate / minFreq));
    if (tauMax <= tauMin + 2) return null;

    const integrationWindow = Math.min(
      Math.floor(samples.length * 0.45),
      samples.length - tauMax - 1
    );
    if (integrationWindow < 64) return null;

    // 2. Difference function d(tau) & 3. CMNDF d'(tau)
    const cmndf = new Float32Array(tauMax + 1);
    cmndf[0] = 1;
    let runningSum = 0;

    for (let tau = 1; tau <= tauMax; tau += 1) {
      let diffSum = 0;
      for (let j = 0; j < integrationWindow; j += 1) {
        const delta = samples[j] - samples[j + tau];
        diffSum += delta * delta;
      }
      runningSum += diffSum;
      cmndf[tau] = runningSum > 1e-12 ? (diffSum * tau) / runningSum : 1;
    }

    // 4. Absolute threshold search (first local dip below threshold)
    let bestTau = -1;
    for (let tau = tauMin; tau <= tauMax; tau += 1) {
      if (cmndf[tau] < threshold) {
        while (tau + 1 <= tauMax && cmndf[tau + 1] < cmndf[tau]) {
          tau += 1;
        }
        bestTau = tau;
        break;
      }
    }

    // Fallback to global minimum if mildly noisy but still tonal
    if (bestTau === -1) {
      let minVal = 1;
      let minIdx = -1;
      for (let tau = tauMin; tau <= tauMax; tau += 1) {
        if (cmndf[tau] < minVal) {
          minVal = cmndf[tau];
          minIdx = tau;
        }
      }
      if (minIdx !== -1 && minVal < 0.25) {
        bestTau = minIdx;
      } else {
        return null;
      }
    }

    // 5. Parabolic interpolation for sub-sample precision
    let betterTau = bestTau;
    if (bestTau > 1 && bestTau < tauMax) {
      const s0 = cmndf[bestTau - 1];
      const s1 = cmndf[bestTau];
      const s2 = cmndf[bestTau + 1];
      const denom = 2 * (s0 + s2 - 2 * s1);
      if (Math.abs(denom) > 1e-12) {
        const shift = Math.max(-0.5, Math.min(0.5, (s0 - s2) / denom));
        betterTau = bestTau + shift;
      }
    }

    const frequency = sampleRate / betterTau;
    if (!Number.isFinite(frequency) || frequency < minFreq || frequency > maxFreq) {
      return null;
    }
    const clarity = Math.max(0, Math.min(1, 1 - cmndf[bestTau]));
    return { frequency, clarity, rms };
  }

  function frequencyToNoteInfo(freq) {
    if (!freq || freq <= 0) return null;
    const midiFloat = 69 + 12 * Math.log2(freq / 440);
    const midi = Math.round(midiFloat);
    const cents = Math.round((midiFloat - midi) * 100);
    const targetFreq = 440 * Math.pow(2, (midi - 69) / 12);
    const noteName = NOTE_NAMES[((midi % 12) + 12) % 12];
    const octave = Math.floor(midi / 12) - 1;
    return {
      frequency: freq,
      midi,
      noteName,
      octave,
      fullName: noteName + octave,
      cents,
      targetFreq,
      isInTune: Math.abs(cents) <= 5
    };
  }

  function findNearestTuningString(freq, tuningMidi) {
    if (!freq || !tuningMidi || !tuningMidi.length) return null;
    let bestIdx = 0;
    let bestCents = Infinity;
    for (let i = 0; i < tuningMidi.length; i += 1) {
      const targetFreq = 440 * Math.pow(2, (tuningMidi[i] - 69) / 12);
      const diffCents = 1200 * Math.log2(freq / targetFreq);
      if (Math.abs(diffCents) < Math.abs(bestCents)) {
        bestCents = diffCents;
        bestIdx = i;
      }
    }
    return {
      stringIdx: bestIdx,
      centsFromTarget: Math.round(bestCents)
    };
  }

  class LiveTunerController {
    constructor(opts) {
      this.opts = opts || {};
      this.ctx = null;
      this.analyser = null;
      this.stream = null;
      this.source = null;
      this.buffer = null;
      this.rafId = null;
      this.isRunning = false;
      this.history = [];
      this.lastSignalTime = 0;
    }

    async start() {
      if (this.isRunning) return true;
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        this._emitStatus(
          'unavailable',
          'Microphone input is unavailable in this browser context. Use the interactive Reference Strings below to tune by ear.'
        );
        return false;
      }

      try {
        this.stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false
          }
        });

        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioCtx();
        if (this.ctx.state === 'suspended') {
          await this.ctx.resume();
        }
        this.source = this.ctx.createMediaStreamSource(this.stream);
        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 4096;
        this.buffer = new Float32Array(this.analyser.fftSize);
        this.source.connect(this.analyser);

        this.isRunning = true;
        this.history = [];
        this.lastSignalTime = performance.now();
        this._emitStatus('listening', 'Listening — pluck one open string cleanly.');
        this._loop();
        return true;
      } catch (err) {
        const msg =
          err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')
            ? 'Microphone permission was declined. Enable mic access or tune using the Reference String tones below.'
            : 'Could not open microphone input. Use the Reference String tones below to tune accurately by ear.';
        this.stop();
        this._emitStatus('unavailable', msg);
        return false;
      }
    }

    stop() {
      this.isRunning = false;
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      if (this.source) {
        try {
          this.source.disconnect();
        } catch (_) {}
        this.source = null;
      }
      if (this.stream) {
        this.stream.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch (_) {}
        });
        this.stream = null;
      }
      if (this.ctx) {
        try {
          this.ctx.close();
        } catch (_) {}
        this.ctx = null;
      }
      this.analyser = null;
      this.history = [];
      this._emitStatus('idle', 'Microphone stopped.');
    }

    _emitStatus(state, message) {
      if (typeof this.opts.onStatus === 'function') {
        this.opts.onStatus(state, message);
      }
    }

    _loop() {
      if (!this.isRunning || !this.analyser || !this.ctx) return;
      this.analyser.getFloatTimeDomainData(this.buffer);
      const detection = detectPitchYIN(this.buffer, this.ctx.sampleRate);

      if (detection && detection.clarity >= 0.72) {
        this.lastSignalTime = performance.now();
        this.history.push(detection.frequency);
        if (this.history.length > 5) {
          this.history.shift();
        }
        const sorted = this.history.slice().sort((a, b) => a - b);
        const medianFreq = sorted[Math.floor(sorted.length / 2)];
        const info = frequencyToNoteInfo(medianFreq);
        if (info && typeof this.opts.onPitch === 'function') {
          this.opts.onPitch(info);
        }
      } else if (performance.now() - this.lastSignalTime > 1400) {
        this.history = [];
        if (typeof this.opts.onPitch === 'function') {
          this.opts.onPitch(null);
        }
      }

      this.rafId = requestAnimationFrame(() => this._loop());
    }
  }

  const exported = {
    detectPitchYIN,
    frequencyToNoteInfo,
    findNearestTuningString,
    LiveTunerController
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
  if (rootScope) {
    rootScope.FretCraftTuner = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
