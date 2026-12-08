(function (rootScope) {
  'use strict';

  let Data = rootScope && rootScope.FretCraftData;
  let AudioMod = rootScope && rootScope.FretCraftAudio;
  if ((!Data || !AudioMod) && typeof require === 'function') {
    try {
      if (!Data) Data = require('./music-data.js');
      if (!AudioMod) AudioMod = require('./audio-engine.js');
    } catch (_) {}
  }

  const NOTE_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const NOTE_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

  // Temperley / Krumhansl-style pop/rock key profiles (normalized relative to C = index 0)
  const MAJOR_PROFILE = [5.0, 2.0, 3.5, 2.0, 4.5, 4.0, 2.0, 4.5, 2.0, 3.5, 1.5, 4.0];
  const MINOR_PROFILE = [5.0, 2.0, 3.5, 4.5, 2.0, 4.0, 2.0, 4.5, 3.5, 2.0, 3.5, 2.8];

  const hannWindowCache = new Map();

  function getHannWindow(size) {
    if (hannWindowCache.has(size)) return hannWindowCache.get(size);
    const w = new Float32Array(size);
    for (let i = 0; i < size; i += 1) {
      w[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (size - 1)));
    }
    hannWindowCache.set(size, w);
    return w;
  }

  /**
   * In-place iterative Radix-2 Cooley-Tukey FFT.
   * re and im must be Float32Array/Float64Array of power-of-two length N.
   */
  function fftRadix2(re, im) {
    const n = re.length;
    if (n <= 1) return;

    // Bit-reversal permutation
    let j = 0;
    for (let i = 0; i < n; i += 1) {
      if (i < j) {
        const tr = re[i];
        re[i] = re[j];
        re[j] = tr;
        const ti = im[i];
        im[i] = im[j];
        im[j] = ti;
      }
      let m = n >> 1;
      while (m >= 1 && j >= m) {
        j -= m;
        m >>= 1;
      }
      j += m;
    }

    // Butterfly stages
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1;
      const angleStep = (-2 * Math.PI) / size;
      const wStepRe = Math.cos(angleStep);
      const wStepIm = Math.sin(angleStep);

      for (let start = 0; start < n; start += size) {
        let wRe = 1;
        let wIm = 0;
        for (let k = 0; k < half; k += 1) {
          const evenIdx = start + k;
          const oddIdx = evenIdx + half;
          const oddRe = re[oddIdx];
          const oddIm = im[oddIdx];

          const tRe = wRe * oddRe - wIm * oddIm;
          const tIm = wRe * oddIm + wIm * oddRe;

          re[oddIdx] = re[evenIdx] - tRe;
          im[oddIdx] = im[evenIdx] - tIm;
          re[evenIdx] += tRe;
          im[evenIdx] += tIm;

          const nextWRe = wRe * wStepRe - wIm * wStepIm;
          wIm = wRe * wStepIm + wIm * wStepRe;
          wRe = nextWRe;
        }
      }
    }
  }

  function computeMagnitudeSpectrum(frame, fftSize, reBuf, imBuf, magOut) {
    const win = getHannWindow(fftSize);
    const len = Math.min(frame.length, fftSize);
    for (let i = 0; i < len; i += 1) {
      reBuf[i] = frame[i] * win[i];
      imBuf[i] = 0;
    }
    for (let i = len; i < fftSize; i += 1) {
      reBuf[i] = 0;
      imBuf[i] = 0;
    }

    fftRadix2(reBuf, imBuf);

    const bins = fftSize >> 1;
    for (let k = 0; k <= bins; k += 1) {
      const r = reBuf[k];
      const m = imBuf[k];
      magOut[k] = Math.sqrt(r * r + m * m);
    }
    return magOut;
  }

  /**
   * 4th-order Butterworth low-pass filter (two cascaded 2nd-order biquads)
   * used to suppress high-frequency aliasing before decimation.
   */
  function applyLowPassBiquad4thOrder(samples, sampleRate, cutoffHz) {
    const n = samples.length;
    if (n === 0 || !sampleRate || cutoffHz >= sampleRate * 0.495) {
      return new Float32Array(samples);
    }
    const qs = [0.5411961, 1.306563];
    let src = new Float32Array(samples);
    const dst = new Float32Array(n);
    const w0 = (2 * Math.PI * cutoffHz) / sampleRate;
    const cosW0 = Math.cos(w0);
    const sinW0 = Math.sin(w0);

    for (let s = 0; s < qs.length; s += 1) {
      const alpha = sinW0 / (2 * qs[s]);
      const a0 = 1 + alpha;
      const b0 = ((1 - cosW0) * 0.5) / a0;
      const b1 = (1 - cosW0) / a0;
      const b2 = b0;
      const a1 = (-2 * cosW0) / a0;
      const a2 = (1 - alpha) / a0;

      let x1 = 0;
      let x2 = 0;
      let y1 = 0;
      let y2 = 0;
      for (let i = 0; i < n; i += 1) {
        const x0 = src[i];
        const y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
        dst[i] = y0;
        x2 = x1;
        x1 = x0;
        y2 = y1;
        y1 = y0;
      }
      src.set(dst);
    }
    return src;
  }

  function downsampleSingleChannel(channel, origSampleRate, targetRate) {
    const tRate = targetRate || 11025;
    if (!channel || !channel.length) return new Float32Array(0);
    if (!origSampleRate || origSampleRate <= tRate) {
      return new Float32Array(channel);
    }
    const origLen = channel.length;
    // Anti-alias with 4th-order Butterworth LPF at 0.44 * targetRate before decimation
    const filtered = applyLowPassBiquad4thOrder(channel, origSampleRate, tRate * 0.44);
    const ratio = origSampleRate / tRate;
    const outLen = Math.max(1, Math.floor(origLen / ratio));
    const out = new Float32Array(outLen);
    for (let i = 0; i < outLen; i += 1) {
      const pos = i * ratio;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const s0 = filtered[idx];
      const s1 = idx + 1 < origLen ? filtered[idx + 1] : s0;
      out[i] = s0 + (s1 - s0) * frac;
    }
    return out;
  }

  /**
   * Mixes multi-channel audio to mono and downsamples to targetRate (default 11025 Hz)
   * with block averaging to suppress high-frequency aliasing.
   */
  function downsampleToMono(channels, origSampleRate, targetRate) {
    const tRate = targetRate || 11025;
    if (!channels || !channels.length || !channels[0] || !channels[0].length) {
      return new Float32Array(0);
    }
    const numCh = channels.length;
    const origLen = channels[0].length;
    const mono = new Float32Array(origLen);

    if (numCh === 1) {
      mono.set(channels[0]);
    } else {
      for (let i = 0; i < origLen; i += 1) {
        let sum = 0;
        for (let c = 0; c < numCh; c += 1) {
          sum += channels[c][i];
        }
        mono[i] = sum / numCh;
      }
    }

    return downsampleSingleChannel(mono, origSampleRate, tRate);
  }

  /**
   * Builds downsampled Stereo Side channel (L - R) / 2 to isolate stereo instruments
   * while cancelling center-panned lead vocals.
   */
  function downsampleStereoSide(channels, origSampleRate, targetRate) {
    if (!channels || channels.length < 2 || !channels[0] || !channels[1]) return null;
    const len = Math.min(channels[0].length, channels[1].length);
    if (len === 0) return null;
    const sideRaw = new Float32Array(len);
    const L = channels[0];
    const R = channels[1];
    for (let i = 0; i < len; i += 1) {
      sideRaw[i] = 0.5 * (L[i] - R[i]);
    }
    return downsampleSingleChannel(sideRaw, origSampleRate, targetRate || 11025);
  }

  function computeRms(arr) {
    if (!arr || !arr.length) return 0;
    let sq = 0;
    for (let i = 0; i < arr.length; i += 1) sq += arr[i] * arr[i];
    return Math.sqrt(sq / arr.length);
  }

  function l2Normalize(vec) {
    let sq = 0;
    for (let i = 0; i < vec.length; i += 1) {
      sq += vec[i] * vec[i];
    }
    const norm = Math.sqrt(sq);
    if (norm > 1e-9) {
      for (let i = 0; i < vec.length; i += 1) {
        vec[i] /= norm;
      }
    }
    return vec;
  }

  /**
   * Estimates global tuning deviation from A4=440Hz in semitones (range [-0.45, +0.45])
   * using a circular histogram of spectral peak deviations across non-silent frames.
   */
  function estimateTuningOffsetSemitones(frameMags, sampleRate, fftSize, frameIsSilent) {
    if (!frameMags || !frameMags.length) return 0;
    const bins = 50; // 2 cents per bin across [-0.5, +0.5) semitones
    const hist = new Float64Array(bins);
    const binHz = sampleRate / fftSize;
    const kMin = Math.max(2, Math.floor(110 / binHz));
    const kMax = Math.min((fftSize >> 1) - 2, Math.ceil(1200 / binHz));

    const step = Math.max(1, Math.floor(frameMags.length / 60));
    let weightTotal = 0;

    for (let f = 0; f < frameMags.length; f += step) {
      if (frameIsSilent && frameIsSilent[f]) continue;
      const mag = frameMags[f];
      if (!mag) continue;
      for (let k = kMin; k <= kMax; k += 1) {
        const m = mag[k];
        if (m <= 1e-5 || m < mag[k - 1] || m < mag[k + 1]) continue;
        // Parabolic peak interpolation for sub-bin frequency accuracy
        const denom = mag[k - 1] - 2 * m + mag[k + 1];
        const delta = Math.abs(denom) > 1e-12 ? Math.max(-0.5, Math.min(0.5, (0.5 * (mag[k - 1] - mag[k + 1])) / denom)) : 0;
        const freq = (k + delta) * binHz;
        const midiFloat = 69 + 12 * Math.log2(freq / 440);
        let dev = midiFloat - Math.round(midiFloat); // [-0.5, 0.5]
        if (dev >= 0.5) dev -= 1;
        if (dev < -0.5) dev += 1;
        const bIdx = Math.min(bins - 1, Math.max(0, Math.floor((dev + 0.5) * bins)));
        hist[bIdx] += m;
        weightTotal += m;
      }
    }

    if (weightTotal <= 1e-6) return 0;

    // Circular 3-bin smooth to find dominant tuning offset cleanly
    let bestBin = 25;
    let bestVal = -1;
    for (let b = 0; b < bins; b += 1) {
      const val = hist[(b - 1 + bins) % bins] * 0.25 + hist[b] * 0.5 + hist[(b + 1) % bins] * 0.25;
      if (val > bestVal) {
        bestVal = val;
        bestBin = b;
      }
    }

    const offsetSemi = (bestBin + 0.5) / bins - 0.5;
    // Ignore tiny noise (< 6 cents) so standard A4=440Hz recordings stay exact 0
    if (Math.abs(offsetSemi) < 0.06) return 0;
    return Math.max(-0.45, Math.min(0.45, offsetSemi));
  }

  /**
   * Lightweight HPSS-style temporal median filter across adjacent chroma frames:
   * suppresses 1-2 frame percussive drum hits while preserving sharp chord change edges.
   */
  function applyTemporalMedianChroma(chromas, windowSize) {
    const n = chromas ? chromas.length : 0;
    const w = windowSize || 3;
    if (n < 3 || w < 3) return chromas;
    const half = w >> 1;
    const tmp = new Float32Array(w);
    const out = new Array(n);

    for (let f = 0; f < n; f += 1) {
      const dst = new Float32Array(12);
      for (let c = 0; c < 12; c += 1) {
        let len = 0;
        for (let d = -half; d <= half; d += 1) {
          const idx = Math.max(0, Math.min(n - 1, f + d));
          tmp[len] = chromas[idx][c];
          len += 1;
        }
        // Insertion sort small fixed array (len = 3 or 5)
        for (let i = 1; i < len; i += 1) {
          const key = tmp[i];
          let j = i - 1;
          while (j >= 0 && tmp[j] > key) {
            tmp[j + 1] = tmp[j];
            j -= 1;
          }
          tmp[j + 1] = key;
        }
        dst[c] = tmp[len >> 1];
      }
      l2Normalize(dst);
      out[f] = dst;
    }
    return out;
  }

  /**
   * Computes dual 12-bin chroma (full 70-1600 Hz and bass 65-265 Hz) from magnitude spectrum.
   * Supports optional tuningOffsetSemitones for recordings detuned from A4=440 Hz.
   */
  function computeFrameChroma(mag, sampleRate, fftSize, tuningOffsetSemitones) {
    const fullRaw = new Float32Array(12);
    const bassRaw = new Float32Array(12);
    const bins = Math.min(mag.length - 1, fftSize >> 1);
    const binHz = sampleRate / fftSize;
    const tuneOff = Number.isFinite(tuningOffsetSemitones) ? tuningOffsetSemitones : 0;

    const kMin = Math.max(1, Math.floor(65 / binHz));
    const kMax = Math.min(bins, Math.ceil(1600 / binHz));

    let totalPower = 0;
    for (let k = kMin; k <= kMax; k += 1) {
      const freq = k * binHz;
      const m = mag[k];
      if (m <= 1e-7) continue;

      const midiFloat = 69 + 12 * Math.log2(freq / 440) - tuneOff;
      const nearest = Math.round(midiFloat);
      const diff = midiFloat - nearest;
      const gauss = Math.exp(-0.5 * (diff / 0.28) * (diff / 0.28));
      if (gauss < 0.05) continue;

      let freqWeight = 1.0;
      if (freq < 75) freqWeight = 0.75;
      else if (freq <= 360) freqWeight = 1.25;
      else if (freq <= 620) freqWeight = 0.52;
      else freqWeight = 0.18;

      const pc = ((nearest % 12) + 12) % 12;
      if (freq >= 70) {
        const contrib = m * freqWeight * gauss;
        fullRaw[pc] += contrib;
        totalPower += contrib;
      }
      if (freq >= 65 && freq <= 265) {
        const bassWeight = Math.pow(130 / Math.max(75, freq), 1.2);
        bassRaw[pc] += m * bassWeight * gauss;
      }
    }

    const fullChroma = new Float32Array(12);
    const bassChroma = new Float32Array(12);

    if (totalPower > 1e-12) {
      let bassSum = 0;
      for (let c = 0; c < 12; c += 1) {
        bassSum += bassRaw[c];
      }
      for (let c = 0; c < 12; c += 1) {
        fullChroma[c] = Math.log1p(14 * (fullRaw[c] / totalPower));
        bassChroma[c] = bassSum > 1e-12 ? Math.log1p(14 * (bassRaw[c] / bassSum)) : 0;
      }
      l2Normalize(fullChroma);
      l2Normalize(bassChroma);
    }

    return { fullChroma, bassChroma, energy: totalPower };
  }

  // ==================== CONSTANT-Q TRANSFORM (144 BINS, BTC-COMPATIBLE) ====================
  const CQT_FMIN = 65.40639132514966; // C2 (MIDI 36) for DSP chroma
  const BTC_CQT_FMIN = 32.70319566257483; // C1 (MIDI 24) — exact librosa.cqt default used by BTC-ISMIR19
  const CQT_OCTAVES = 6; // 6 octaves
  const CQT_BINS_PER_OCTAVE = 24; // 2 bins per semitone (50 cents) -> 144 bins total
  const CQT_NUM_BINS = CQT_OCTAVES * CQT_BINS_PER_OCTAVE; // 144 (matches BTC ONNX input)
  const cqtKernelCache = new Map();

  function sinc(x) {
    if (Math.abs(x) < 1e-8) return 1;
    const px = Math.PI * x;
    return Math.sin(px) / px;
  }

  function hannFreqResponse(u) {
    return 0.5 * sinc(u) + 0.25 * sinc(u - 1) + 0.25 * sinc(u + 1);
  }

  /**
   * Builds (and caches) a sparse Constant-Q frequency-domain filterbank kernel
   * (144 half-semitone bins, 24 bins/octave) applied to a Hann-windowed FFT magnitude spectrum.
   * Using a Hann-windowed FFT suppresses out-of-band spectral leakage from loud vocals by >32 dB
   * while 8192-pt FFT at 11025 Hz (1.345 Hz/bin) keeps bass CQT resolution sharp down to C1/C2.
   */
  function getCQTKernel(sampleRate, fftSize, fminOpt) {
    const fmin = fminOpt || CQT_FMIN;
    const key = `${sampleRate}:${fftSize}:${fmin.toFixed(4)}`;
    if (cqtKernelCache.has(key)) return cqtKernelCache.get(key);

    const Q = 1 / (Math.pow(2, 1 / CQT_BINS_PER_OCTAVE) - 1);
    const maxBin = fftSize >> 1;
    const binHz = sampleRate / fftSize;
    const freqs = new Float32Array(CQT_NUM_BINS);
    const startBins = new Int32Array(CQT_NUM_BINS);
    const lengths = new Int32Array(CQT_NUM_BINS);
    const weightsList = new Array(CQT_NUM_BINS);

    for (let b = 0; b < CQT_NUM_BINS; b += 1) {
      const fk = fmin * Math.pow(2, b / CQT_BINS_PER_OCTAVE);
      freqs[b] = fk;
      if (fk >= sampleRate * 0.49) {
        startBins[b] = 0;
        lengths[b] = 0;
        weightsList[b] = new Float32Array(0);
        continue;
      }
      const kc = fk / binHz;
      // Constant-Q Gaussian sigma in FFT bins (FWHM = fk / Q)
      const bwBins = Math.max(0.85, (fk / Q) / binHz);
      const sigma = bwBins * 0.4247; // FWHM / 2.3548
      const halfSpan = Math.max(2, Math.ceil(sigma * 3.0));
      const k0 = Math.max(1, Math.floor(kc) - halfSpan);
      const k1 = Math.min(maxBin - 1, Math.ceil(kc) + halfSpan);
      const len = Math.max(0, k1 - k0 + 1);
      const w = new Float32Array(len);

      let wSum = 0;
      for (let i = 0; i < len; i += 1) {
        const k = k0 + i;
        const d = (k - kc) / sigma;
        const val = Math.exp(-0.5 * d * d);
        w[i] = val;
        wSum += val;
      }
      if (wSum > 1e-12) {
        for (let i = 0; i < len; i += 1) w[i] /= wSum;
      }
      startBins[b] = k0;
      lengths[b] = len;
      weightsList[b] = w;
    }

    const kernel = { sampleRate, fftSize, numBins: CQT_NUM_BINS, freqs, startBins, lengths, weightsList };
    cqtKernelCache.set(key, kernel);
    return kernel;
  }

  /**
   * Projects a Hann-windowed FFT magnitude spectrum into 144 Constant-Q bins (C2..B7).
   */
  function computeCQTFromMagnitudeSpectrum(magBuf, kernel, outCqt) {
    const out = outCqt || new Float32Array(kernel.numBins);
    const { numBins, startBins, lengths, weightsList } = kernel;
    for (let b = 0; b < numBins; b += 1) {
      const len = lengths[b];
      if (len === 0) {
        out[b] = 0;
        continue;
      }
      const k0 = startBins[b];
      const w = weightsList[b];
      let acc = 0;
      for (let i = 0; i < len; i += 1) {
        acc += w[i] * magBuf[k0 + i];
      }
      out[b] = acc;
    }
    return out;
  }

  /**
   * Computes 144-bin CQT magnitude directly from a time-domain frame.
   */
  function computeCQTFrame(frame, sampleRate, fftSize, reBuf, imBuf, outCqt) {
    const N = fftSize || 8192;
    const re = reBuf || new Float32Array(N);
    const im = imBuf || new Float32Array(N);
    const mag = new Float32Array((N >> 1) + 1);
    computeMagnitudeSpectrum(frame, N, re, im, mag);
    const kernel = getCQTKernel(sampleRate, N);
    return computeCQTFromMagnitudeSpectrum(mag, kernel, outCqt);
  }

  /**
   * Projects 144-bin CQT magnitudes (C2..B7, 24 bins/oct) into 12-bin fullChroma and bassChroma,
   * applying optional global tuningOffsetSemitones.
   */
  function computeChromaFromCQT(cqtMag, tuningOffsetSemitones, bassCqtMag) {
    const fullRaw = new Float32Array(12);
    const bassRaw = new Float32Array(12);
    const tuneOff = Number.isFinite(tuningOffsetSemitones) ? tuningOffsetSemitones : 0;
    const nBins = Math.min(CQT_NUM_BINS, cqtMag.length);
    let totalPower = 0;

    for (let b = 0; b < nBins; b += 1) {
      const m = cqtMag[b];
      if (m <= 1e-8) continue;
      const freq = CQT_FMIN * Math.pow(2, b / CQT_BINS_PER_OCTAVE);
      const midiFloat = 36 + b / 2 - tuneOff;
      const nearest = Math.round(midiFloat);
      const diff = midiFloat - nearest;
      const gauss = Math.exp(-0.5 * (diff / 0.28) * (diff / 0.28));
      if (gauss < 0.05) continue;

      const pc = ((nearest % 12) + 12) % 12;
      let freqWeight = 1.0;
      if (freq < 75) freqWeight = 0.75;
      else if (freq <= 360) freqWeight = 1.25;
      else if (freq <= 620) freqWeight = 0.52;
      else freqWeight = 0.18;

      if (freq >= 70) {
        const contrib = m * freqWeight * gauss;
        fullRaw[pc] += contrib;
        totalPower += contrib;
      }

      // Bass chroma: C2..C4 (65..265 Hz, b = 0..48)
      if (freq >= 65 && freq <= 265) {
        const bm = bassCqtMag && b < bassCqtMag.length ? bassCqtMag[b] : m;
        const bassWeight = Math.pow(130 / Math.max(75, freq), 1.2);
        bassRaw[pc] += bm * bassWeight * gauss;
      }
    }

    const fullChroma = new Float32Array(12);
    const bassChroma = new Float32Array(12);
    if (totalPower > 1e-12) {
      let bassSum = 0;
      for (let c = 0; c < 12; c += 1) bassSum += bassRaw[c];
      for (let c = 0; c < 12; c += 1) {
        fullChroma[c] = Math.log1p(14 * (fullRaw[c] / totalPower));
        bassChroma[c] = bassSum > 1e-12 ? Math.log1p(14 * (bassRaw[c] / bassSum)) : 0;
      }
      l2Normalize(fullChroma);
      l2Normalize(bassChroma);
    }

    return { fullChroma, bassChroma, energy: totalPower };
  }

  // ==================== CHORD TEMPLATES (36 STANDARD / 120 EXTENDED + N) ====================
  function buildChordTemplates(includeExtended) {
    const templates = [];
    const families = [
      { suffix: '', quality: 'Major', intervals: [0, 4, 7], penalty: 0 },
      { suffix: 'm', quality: 'Minor', intervals: [0, 3, 7], penalty: 0 },
      { suffix: '7', quality: 'Dominant 7th', intervals: [0, 4, 7, 10], penalty: 0.068 }
    ];
    if (includeExtended) {
      families.push(
        { suffix: 'maj7', quality: 'Major 7th', intervals: [0, 4, 7, 11], penalty: 0.036 },
        { suffix: 'm7', quality: 'Minor 7th', intervals: [0, 3, 7, 10], penalty: 0.034 },
        { suffix: 'sus2', quality: 'Suspended 2nd', intervals: [0, 2, 7], penalty: 0.030 },
        { suffix: 'sus4', quality: 'Suspended 4th', intervals: [0, 5, 7], penalty: 0.030 },
        { suffix: 'dim', quality: 'Diminished', intervals: [0, 3, 6], penalty: 0.035 },
        { suffix: 'aug', quality: 'Augmented', intervals: [0, 4, 8], penalty: 0.042 },
        { suffix: 'add9', quality: 'Add9', intervals: [0, 4, 7, 2], penalty: 0.040 }
      );
    }

    families.forEach((fam) => {
      for (let rootPc = 0; rootPc < 12; rootPc += 1) {
        const preferFlats = [1, 3, 8, 10].includes(rootPc);
        const rootName = preferFlats ? NOTE_FLAT[rootPc] : NOTE_SHARP[rootPc];
        const symbol = rootName + fam.suffix;
        const vec = new Float32Array(12);

        fam.intervals.forEach((iv, idx) => {
          const pc = (rootPc + iv) % 12;
          const baseWeight = idx === 0 ? 1.15 : 1.0;
          vec[pc] += baseWeight;
          // Mild acoustic harmonic spill (+5th / 3rd harmonic)
          vec[(pc + 7) % 12] += baseWeight * 0.22;
        });

        l2Normalize(vec);
        templates.push({
          id: symbol,
          symbol,
          rootPc,
          quality: fam.quality,
          suffix: fam.suffix,
          intervals: fam.intervals,
          penalty: fam.penalty,
          vec
        });
      }
    });

    return templates;
  }

  const CHORD_TEMPLATES = buildChordTemplates(false); // 36 standard chords
  const EXTENDED_CHORD_TEMPLATES = buildChordTemplates(true); // 120 extended chords
  const NUM_CHORDS = CHORD_TEMPLATES.length; // 36
  const STATE_NONE = NUM_CHORDS; // 36 = 'N' (silence / non-chord)

  function getTemplatesForVocabulary(vocabulary) {
    return vocabulary === 'extended' ? EXTENDED_CHORD_TEMPLATES : CHORD_TEMPLATES;
  }

  function dotProduct12(a, b) {
    let s = 0;
    for (let i = 0; i < 12; i += 1) {
      s += a[i] * b[i];
    }
    return s;
  }

  function scoreFrameAgainstTemplates(fullChroma, bassChroma, keyBoostVec, templatesOpt, allowSlashBass) {
    const templates = templatesOpt || CHORD_TEMPLATES;
    const numCh = templates.length;
    const stateNone = numCh;
    const scores = new Float32Array(numCh + 1);
    let maxChordScore = -Infinity;

    // Monophonic Vocal Guard: a real chord frame has 3+ pitch classes sharing energy
    // (top2 + top3 >= 1.15 * top1). When 1 vocal note dominates (top1 > 0.68, poly < 1.15),
    // soften emission weight so Viterbi holds the true underlying accompaniment chord.
    let s0 = 0;
    let s1 = 0;
    let s2 = 0;
    for (let i = 0; i < 12; i += 1) {
      const v = fullChroma[i];
      if (v > s0) {
        s2 = s1;
        s1 = s0;
        s0 = v;
      } else if (v > s1) {
        s2 = s1;
        s1 = v;
      } else if (v > s2) {
        s2 = v;
      }
    }
    let polyWeight = 1.0;
    if (s0 > 0.68) {
      const poly = (s1 + s2) / (s0 + 1e-6);
      if (poly < 1.15) {
        polyWeight = Math.max(0.24, Math.min(1.0, (poly - 0.35) / 0.80));
      }
    }

    for (let c = 0; c < numCh; c += 1) {
      const tmpl = templates[c];
      const chromaSim = dotProduct12(fullChroma, tmpl.vec);
      let bassSim = bassChroma[tmpl.rootPc];
      if (allowSlashBass && tmpl.intervals.length >= 3) {
        // Allow strong chord-tone inversions (e.g. G/B, D/F#, C/E) without penalizing the parent triad
        const thirdPc = (tmpl.rootPc + tmpl.intervals[1]) % 12;
        const fifthPc = (tmpl.rootPc + tmpl.intervals[2]) % 12;
        const invBass = Math.max(bassChroma[thirdPc] * 0.88, bassChroma[fifthPc] * 0.84);
        if (invBass > bassSim) bassSim = invBass;
      }
      const prior = keyBoostVec ? keyBoostVec[c] : 0;
      const sc = polyWeight * (0.76 * chromaSim + 0.24 * bassSim - tmpl.penalty) + prior;
      scores[c] = sc;
      if (sc > maxChordScore) maxChordScore = sc;
    }

    scores[stateNone] = maxChordScore > 0.15 ? maxChordScore - 0.25 : 0.05;
    return scores;
  }

  const harmonicTransCache = new Map();

  /**
   * Builds a music-theory transition adjustment matrix (S x S) for Viterbi decoding:
   * lowers transition penalty for Circle-of-Fifths (V->I, IV->I, ii->V), relative major/minor,
   * and stepwise diatonic progressions, while slightly discouraging distant chromatic jumps.
   */
  function getHarmonicTransitionAdj(templates) {
    const numCh = templates.length;
    if (harmonicTransCache.has(numCh)) return harmonicTransCache.get(numCh);
    const S = numCh + 1;
    const adj = new Float32Array(S * S);

    for (let p = 0; p < numCh; p += 1) {
      const tp = templates[p];
      const pIsMin = tp.suffix === 'm' || tp.suffix === 'm7';
      const row = p * S;
      for (let s = 0; s < numCh; s += 1) {
        if (p === s) continue;
        const ts = templates[s];
        const sIsMin = ts.suffix === 'm' || ts.suffix === 'm7';
        const diff = (ts.rootPc - tp.rootPc + 12) % 12;

        let delta = 0;
        if (diff === 5 || diff === 7) {
          // Circle of Fifths: V->I (diff 5), I->V (diff 7), ii->V (diff 5), IV->I (diff 7)
          delta = 0.075;
        } else if ((diff === 9 && !pIsMin && sIsMin) || (diff === 3 && pIsMin && !sIsMin)) {
          // Relative Major <-> Relative Minor (e.g., C <-> Am, G <-> Em)
          delta = 0.07;
        } else if (diff === 8 && pIsMin && !sIsMin) {
          // Pop/Ballad vi -> IV (e.g., Am -> F, Em -> C)
          delta = 0.07;
        } else if (diff === 2 || diff === 10) {
          // Whole-step motion (IV->V, vi->V, bVII->I)
          delta = 0.045;
        } else if (diff === 4 || diff === 8) {
          // Mediant / submediant motion (I->iii, vi->IV, I->vi)
          delta = 0.035;
        } else if (diff === 0) {
          // Same root quality change (e.g. G -> G7, D -> Dm)
          delta = 0.05;
        } else if (diff === 6 || diff === 1 || diff === 11) {
          // Tritone / semitone distant chromatic jump
          delta = -0.07;
        }
        adj[row + s] = delta;
      }
    }

    harmonicTransCache.set(numCh, adj);
    return adj;
  }

  function viterbiDecodeChords(frameScores, frameIsSilent, changePenalty, templatesOpt, useHarmonicTrans) {
    const T = frameScores.length;
    if (T === 0) return [];
    const templates = templatesOpt || CHORD_TEMPLATES;
    const numCh = templates.length;
    const S = numCh + 1;
    const stateNone = numCh;
    const pen = changePenalty !== undefined ? changePenalty : 0.65;
    const harmonicAdj = useHarmonicTrans ? getHarmonicTransitionAdj(templates) : null;

    const dp = new Float32Array(S);
    const nextDp = new Float32Array(S);
    const back = new Uint16Array(T * S);

    for (let s = 0; s < S; s += 1) {
      dp[s] = frameIsSilent[0] ? (s === stateNone ? 1.0 : -2.0) : frameScores[0][s];
    }

    for (let t = 1; t < T; t += 1) {
      const silent = frameIsSilent[t];
      const fs = frameScores[t];

      // Adaptive Viterbi Penalty: when dense drums/synth/vocals flatten chord score contrast
      // (maxScore - meanScore < 0.32), scale transition penalty proportionally so chord changes
      // still fire cleanly instead of sticking to one chord across a whole drop/chorus.
      let contrastScale = 1.0;
      if (!silent) {
        let maxS = -Infinity;
        let sumS = 0;
        for (let c = 0; c < numCh; c += 1) {
          const v = fs[c];
          if (v > maxS) maxS = v;
          sumS += v;
        }
        const contrast = maxS - sumS / Math.max(1, numCh);
        contrastScale = Math.max(0.32, Math.min(1.0, contrast / 0.32));
      }
      const stepPen = pen * contrastScale;

      if (!harmonicAdj) {
        let bestPrevVal = -Infinity;
        let bestPrevIdx = 0;
        for (let p = 0; p < S; p += 1) {
          if (dp[p] > bestPrevVal) {
            bestPrevVal = dp[p];
            bestPrevIdx = p;
          }
        }
        for (let s = 0; s < S; s += 1) {
          const stayScore = dp[s];
          const switchScore = bestPrevVal - stepPen;
          if (stayScore >= switchScore) {
            nextDp[s] = stayScore;
            back[t * S + s] = s;
          } else {
            nextDp[s] = switchScore;
            back[t * S + s] = bestPrevIdx;
          }
          const emit = silent ? (s === stateNone ? 1.2 : -2.0) : fs[s];
          nextDp[s] += emit;
        }
      } else {
        // Harmonic Viterbi: full O(S^2) with contrast-scaled Circle-of-Fifths transition bias
        for (let s = 0; s < S; s += 1) {
          let bestVal = dp[s];
          let bestP = s;
          for (let p = 0; p < S; p += 1) {
            if (p === s) continue;
            const cand = dp[p] - stepPen + harmonicAdj[p * S + s] * contrastScale;
            if (cand > bestVal) {
              bestVal = cand;
              bestP = p;
            }
          }
          const emit = silent ? (s === stateNone ? 1.2 : -2.0) : fs[s];
          nextDp[s] = bestVal + emit;
          back[t * S + s] = bestP;
        }
      }

      dp.set(nextDp);
    }

    let lastBest = 0;
    let lastVal = -Infinity;
    for (let s = 0; s < S; s += 1) {
      if (dp[s] > lastVal) {
        lastVal = dp[s];
        lastBest = s;
      }
    }

    const path = new Array(T);
    let curr = lastBest;
    for (let t = T - 1; t >= 0; t -= 1) {
      path[t] = curr;
      curr = back[t * S + curr];
    }
    return path;
  }

  function mergePathToSegments(path, frameDurationSec, frameScores, minSegSec, templatesOpt, cellBoundsSec) {
    if (!path.length) return [];
    const templates = templatesOpt || CHORD_TEMPLATES;
    const stateNone = templates.length;
    const glitchThreshold = typeof minSegSec === 'number' && minSegSec > 0 ? minSegSec : 0.35;
    const raw = [];
    let startIdx = 0;
    let currState = path[0];

    for (let i = 1; i <= path.length; i += 1) {
      if (i === path.length || path[i] !== currState) {
        let sumScore = 0;
        const count = i - startIdx;
        for (let k = startIdx; k < i; k += 1) {
          sumScore += frameScores[k][currState];
        }
        const tmpl = currState === stateNone ? null : templates[currState];
        const sSec = cellBoundsSec ? cellBoundsSec[startIdx].startSec : startIdx * frameDurationSec;
        const eSec = cellBoundsSec ? cellBoundsSec[i - 1].endSec : i * frameDurationSec;
        raw.push({
          stateIdx: currState,
          symbol: tmpl ? tmpl.symbol : 'N',
          rootPc: tmpl ? tmpl.rootPc : -1,
          quality: tmpl ? tmpl.quality : 'None',
          suffix: tmpl ? tmpl.suffix : '',
          startSec: Number(sSec.toFixed(2)),
          endSec: Number(eSec.toFixed(2)),
          durationSec: Number(Math.max(0, eSec - sSec).toFixed(2)),
          confidence: Math.max(0, Math.min(1, sumScore / count))
        });
        if (i < path.length) {
          startIdx = i;
          currState = path[i];
        }
      }
    }

    // Absorb tiny glitch segments (< glitchThreshold) if flanked by valid chords
    const cleaned = [];
    for (let i = 0; i < raw.length; i += 1) {
      const seg = raw[i];
      if (seg.durationSec < glitchThreshold && cleaned.length > 0 && raw.length > 1) {
        cleaned[cleaned.length - 1].endSec = seg.endSec;
        cleaned[cleaned.length - 1].durationSec = Number(
          (cleaned[cleaned.length - 1].endSec - cleaned[cleaned.length - 1].startSec).toFixed(2)
        );
      } else {
        cleaned.push(seg);
      }
    }

    // Merge adjacent identical chords after glitch absorption
    const merged = [];
    for (let i = 0; i < cleaned.length; i += 1) {
      const seg = cleaned[i];
      if (merged.length > 0 && merged[merged.length - 1].symbol === seg.symbol) {
        const prev = merged[merged.length - 1];
        const totDur = prev.durationSec + seg.durationSec;
        prev.confidence = totDur > 0 ? (prev.confidence * prev.durationSec + seg.confidence * seg.durationSec) / totDur : prev.confidence;
        prev.endSec = seg.endSec;
        prev.durationSec = Number(totDur.toFixed(2));
      } else {
        merged.push(seg);
      }
    }

    return merged;
  }

  function pearsonCorrelation(a, b) {
    const n = a.length;
    let sumA = 0;
    let sumB = 0;
    for (let i = 0; i < n; i += 1) {
      sumA += a[i];
      sumB += b[i];
    }
    const meanA = sumA / n;
    const meanB = sumB / n;
    let num = 0;
    let denA = 0;
    let denB = 0;
    for (let i = 0; i < n; i += 1) {
      const da = a[i] - meanA;
      const db = b[i] - meanB;
      num += da * db;
      denA += da * da;
      denB += db * db;
    }
    const den = Math.sqrt(denA * denB);
    return den > 1e-12 ? num / den : 0;
  }

  function isChordDiatonicInKey(rootPc, qualitySuffix, keyRootPc, keyMode) {
    const rel = ((rootPc - keyRootPc) % 12 + 12) % 12;
    const q = qualitySuffix === '7' ? '' : qualitySuffix; // allow Dom7 on V or blues chords
    if (keyMode === 'major') {
      const map = {
        0: ['', 'maj7', 'add9', 'sus2', 'sus4'],
        2: ['m', 'm7', 'sus2', 'sus4'],
        4: ['m', 'm7'],
        5: ['', 'maj7', 'add9', 'sus2'],
        7: ['', '7', 'sus4', 'add9'],
        9: ['m', 'm7', 'sus2', 'sus4'],
        11: ['dim']
      };
      return Boolean(map[rel] && (map[rel].includes(qualitySuffix) || map[rel].includes(q)));
    }
    // Natural + Harmonic minor
    const minMap = {
      0: ['m', 'm7', 'sus2', 'sus4'],
      2: ['dim'],
      3: ['', 'maj7', 'add9'],
      5: ['m', 'm7', 'sus2', 'sus4'],
      7: ['m', 'm7', '', '7'], // v natural OR V/V7 harmonic minor
      8: ['', 'maj7', 'add9'],
      10: ['', '7', 'add9']
    };
    return Boolean(minMap[rel] && (minMap[rel].includes(qualitySuffix) || minMap[rel].includes(q)));
  }

  function getRomanAndFunction(rootPc, qualitySuffix, keyRootPc, keyMode) {
    const rel = ((rootPc - keyRootPc) % 12 + 12) % 12;
    if (keyMode === 'major') {
      const table = {
        0: { r: 'I', fn: 'tonic', qExpected: '' },
        2: { r: 'ii', fn: 'subdominant', qExpected: 'm' },
        4: { r: 'iii', fn: 'tonic', qExpected: 'm' },
        5: { r: 'IV', fn: 'subdominant', qExpected: '' },
        7: { r: 'V', fn: 'dominant', qExpected: '' },
        9: { r: 'vi', fn: 'tonic', qExpected: 'm' },
        11: { r: 'vii°', fn: 'dominant', qExpected: 'dim' }
      };
      const entry = table[rel];
      const normQ = ['maj7', 'add9', 'sus2', 'sus4', ''].includes(qualitySuffix) ? '' : qualitySuffix === 'm7' ? 'm' : qualitySuffix;
      if (entry && (normQ === entry.qExpected || (rel === 7 && qualitySuffix === '7'))) {
        return {
          roman: rel === 7 && qualitySuffix === '7' ? 'V7' : entry.r,
          functionRole: entry.fn,
          inKey: true
        };
      }
      // Common borrowed chords in major: bVII, iv, bVI, bIII, V/vi, II7
      const majBorrowed = {
        0: qualitySuffix === 'm' ? 'i' : `I${qualitySuffix}`,
        1: qualitySuffix === 'm' ? 'bii' : `bII${qualitySuffix}`,
        2: qualitySuffix === '' || qualitySuffix === '7' ? `V${qualitySuffix === '7' ? '7' : ''}/V` : `ii${qualitySuffix}`,
        3: qualitySuffix === 'm' ? 'biii' : `bIII${qualitySuffix}`,
        4: qualitySuffix === '' || qualitySuffix === '7' ? `V${qualitySuffix === '7' ? '7' : ''}/vi` : `iii${qualitySuffix}`,
        5: qualitySuffix === 'm' ? 'iv' : `IV${qualitySuffix}`,
        6: qualitySuffix === 'm' ? '#iv' : `#IV${qualitySuffix}`,
        7: qualitySuffix === 'm' ? 'v' : `V${qualitySuffix}`,
        8: qualitySuffix === 'm' ? 'bvi' : `bVI${qualitySuffix}`,
        9: qualitySuffix === '' || qualitySuffix === '7' ? `V${qualitySuffix === '7' ? '7' : ''}/ii` : `vi${qualitySuffix}`,
        10: qualitySuffix === 'm' ? 'bvii' : `bVII${qualitySuffix}`,
        11: qualitySuffix === '' || qualitySuffix === '7' ? `V${qualitySuffix === '7' ? '7' : ''}/iii` : `VII${qualitySuffix}`
      };
      return {
        roman: majBorrowed[rel] || 'N/A',
        functionRole: 'borrowed',
        inKey: false
      };
    }

    // Minor key
    const minTable = {
      0: { r: 'i', fn: 'tonic', qExpected: 'm' },
      2: { r: 'ii°', fn: 'subdominant', qExpected: 'dim' },
      3: { r: 'III', fn: 'tonic', qExpected: '' },
      5: { r: 'iv', fn: 'subdominant', qExpected: 'm' },
      7: { r: 'v', fn: 'dominant', qExpected: 'm' },
      8: { r: 'VI', fn: 'subdominant', qExpected: '' },
      10: { r: 'VII', fn: 'dominant', qExpected: '' }
    };
    if (rel === 7 && (qualitySuffix === '' || qualitySuffix === '7')) {
      return {
        roman: qualitySuffix === '7' ? 'V7' : 'V',
        functionRole: 'dominant',
        inKey: true
      };
    }
    const entry = minTable[rel];
    const normQ = ['maj7', 'add9', 'sus2', 'sus4', ''].includes(qualitySuffix) ? '' : qualitySuffix === 'm7' ? 'm' : qualitySuffix;
    if (entry && normQ === entry.qExpected) {
      return { roman: entry.r, functionRole: entry.fn, inKey: true };
    }
    const minBorrowed = {
      0: qualitySuffix === '' || qualitySuffix === '7' ? `V${qualitySuffix === '7' ? '7' : ''}/iv` : `i${qualitySuffix}`,
      1: qualitySuffix === 'm' ? 'bii' : `bII${qualitySuffix}`,
      2: qualitySuffix === 'm' ? 'ii' : (qualitySuffix === '' || qualitySuffix === '7' ? `V${qualitySuffix === '7' ? '7' : ''}/V` : `II${qualitySuffix}`),
      3: qualitySuffix === 'm' ? 'iii' : `III${qualitySuffix}`,
      4: qualitySuffix === 'm' ? '#iii' : `#III${qualitySuffix}`,
      5: qualitySuffix === '' || qualitySuffix === '7' ? `IV${qualitySuffix}` : `iv${qualitySuffix}`,
      6: qualitySuffix === 'm' ? '#iv' : `#IV${qualitySuffix}`,
      7: `V${qualitySuffix}`,
      8: qualitySuffix === 'm' ? 'vi' : `VI${qualitySuffix}`,
      9: qualitySuffix === 'm' ? 'vi°' : `VI#${qualitySuffix}`,
      10: qualitySuffix === '7' ? 'VII7' : (qualitySuffix === 'm' ? 'vii' : `VII${qualitySuffix}`),
      11: qualitySuffix === 'm' ? '#vii' : `#VII${qualitySuffix}`
    };
    return {
      roman: minBorrowed[rel] || 'N/A',
      functionRole: 'borrowed',
      inKey: false
    };
  }

  function detectKeyFromChromaAndChords(avgChroma, avgBassChroma, chordEvents) {
    const validEvents = (chordEvents || []).filter((e) => e.symbol !== 'N' && e.rootPc >= 0);
    const totalDur = validEvents.reduce((acc, e) => acc + (e.durationSec || 1), 0) || 1;
    const firstEv = validEvents[0] || null;
    const lastEv = validEvents[validEvents.length - 1] || null;

    const candidates = [];

    for (let rootPc = 0; rootPc < 12; rootPc += 1) {
      for (const mode of ['major', 'minor']) {
        const baseProf = mode === 'major' ? MAJOR_PROFILE : MINOR_PROFILE;
        const rotated = new Float32Array(12);
        for (let i = 0; i < 12; i += 1) {
          rotated[(rootPc + i) % 12] = baseProf[i];
        }
        const chromaCorr = avgChroma ? pearsonCorrelation(avgChroma, rotated) : 0;

        let diatonicDur = 0;
        let tonicDur = 0;
        let harmonicMinorV7Dur = 0;
        let cadenceBonus = 0;

        for (let i = 0; i < validEvents.length; i += 1) {
          const ev = validEvents[i];
          const w = ev.durationSec || 1;
          const qNorm = ev.suffix === 'm7' ? 'm' : ['maj7', 'add9', 'sus2', 'sus4', '5'].includes(ev.suffix) ? '' : ev.suffix || '';
          if (isChordDiatonicInKey(ev.rootPc, qNorm, rootPc, mode)) {
            diatonicDur += w;
          }
          const isExpectedTonicQ = mode === 'minor' ? qNorm === 'm' : qNorm === '';
          if (ev.rootPc === rootPc && isExpectedTonicQ) {
            tonicDur += w;
          }
          if (mode === 'minor' && ((ev.rootPc - rootPc + 12) % 12) === 7 && (ev.suffix === '7' || qNorm === '')) {
            harmonicMinorV7Dur += w;
          }
          if (i > 0) {
            const prev = validEvents[i - 1];
            const prevRel = (prev.rootPc - rootPc + 12) % 12;
            if (ev.rootPc === rootPc && isExpectedTonicQ && (prevRel === 7 || prevRel === 5)) {
              cadenceBonus = Math.max(cadenceBonus, prevRel === 7 ? 0.14 : 0.08);
            }
          }
        }

        const diatonicRatio = diatonicDur / totalDur;
        const tonicRatio = tonicDur / totalDur;
        const bassTonic = avgBassChroma ? avgBassChroma[rootPc] : 0;

        let firstBonus = 0;
        if (firstEv) {
          const fq = firstEv.suffix === 'm7' ? 'm' : ['maj7', 'add9', 'sus2', 'sus4', '5'].includes(firstEv.suffix) ? '' : firstEv.suffix || '';
          if (firstEv.rootPc === rootPc && (mode === 'minor' ? fq === 'm' : fq === '')) {
            firstBonus = 0.22;
          }
        }

        let lastBonus = 0;
        if (lastEv) {
          const lq = lastEv.suffix === 'm7' ? 'm' : ['maj7', 'add9', 'sus2', 'sus4', '5'].includes(lastEv.suffix) ? '' : lastEv.suffix || '';
          if (lastEv.rootPc === rootPc && (mode === 'minor' ? lq === 'm' : lq === '')) {
            lastBonus = 0.14;
          }
        }

        const harmBonus = harmonicMinorV7Dur > 0 ? 0.18 : 0;

        // Weighted fusion designed to separate Relative Major vs Relative Minor cleanly
        const rawScore =
          0.32 * Math.max(0, chromaCorr) +
          0.68 * diatonicRatio +
          0.22 * tonicRatio +
          0.18 * bassTonic +
          firstBonus +
          lastBonus +
          harmBonus +
          cadenceBonus;

        const preferFlats = Data ? Data.shouldPreferFlatsForKey(rootPc, mode) : [1, 3, 5, 8, 10].includes(rootPc);
        const keyNote = preferFlats ? NOTE_FLAT[rootPc] : NOTE_SHARP[rootPc];
        candidates.push({
          rootPc,
          mode,
          symbol: keyNote + (mode === 'minor' ? 'm' : ''),
          preferFlats,
          rawScore,
          diatonicRatio
        });
      }
    }

    candidates.sort((a, b) => b.rawScore - a.rawScore);

    // Softmax-like confidence spread over top 6 candidates
    const topRaw = candidates[0] ? candidates[0].rawScore : 1;
    let expSum = 0;
    const topSlice = candidates.slice(0, 6);
    topSlice.forEach((c) => {
      c._exp = Math.exp((c.rawScore - topRaw) * 6.5);
      expSum += c._exp;
    });
    candidates.forEach((c, idx) => {
      c.confidence = idx < 6 && expSum > 0 ? Number((c._exp / expSum).toFixed(3)) : 0.01;
      delete c._exp;
    });

    const best = candidates[0];
    const relPc = best.mode === 'major' ? (best.rootPc + 9) % 12 : (best.rootPc + 3) % 12;
    const relMode = best.mode === 'major' ? 'minor' : 'major';
    const relPreferFlats = Data ? Data.shouldPreferFlatsForKey(relPc, relMode) : false;
    const relSymbol = (relPreferFlats ? NOTE_FLAT[relPc] : NOTE_SHARP[relPc]) + (relMode === 'minor' ? 'm' : '');

    return {
      key: best,
      relativeKey: { rootPc: relPc, mode: relMode, symbol: relSymbol, preferFlats: relPreferFlats },
      candidates: candidates.slice(0, 4)
    };
  }

  function buildKeyPriorVector(keyRootPc, keyMode, templatesOpt) {
    const templates = templatesOpt || CHORD_TEMPLATES;
    const boost = new Float32Array(templates.length);
    for (let c = 0; c < templates.length; c += 1) {
      const tmpl = templates[c];
      if (isChordDiatonicInKey(tmpl.rootPc, tmpl.suffix, keyRootPc, keyMode)) {
        boost[c] = 0.042;
        if (keyMode === 'minor' && ((tmpl.rootPc - keyRootPc + 12) % 12) === 7 && tmpl.suffix === '7') {
          boost[c] = 0.055;
        }
      }
    }
    return boost;
  }

  function computeWaveformPeaks(samples, binCount) {
    const count = binCount || 140;
    const peaks = new Float32Array(count);
    if (!samples || !samples.length) return peaks;
    const step = samples.length / count;
    let globalMax = 0;
    for (let i = 0; i < count; i += 1) {
      const s0 = Math.floor(i * step);
      const s1 = Math.min(samples.length, Math.max(s0 + 1, Math.floor((i + 1) * step)));
      let pk = 0;
      for (let k = s0; k < s1; k += 1) {
        const av = Math.abs(samples[k]);
        if (av > pk) pk = av;
      }
      peaks[i] = pk;
      if (pk > globalMax) globalMax = pk;
    }
    if (globalMax > 1e-6) {
      for (let i = 0; i < count; i += 1) {
        peaks[i] /= globalMax;
      }
    }
    return peaks;
  }

  /**
   * Estimates tempo (BPM) in 60–180 BPM using half-wave rectified energy flux autocorrelation.
   */
  function estimateTempo(samples, sampleRate) {
    if (!samples || samples.length < sampleRate * 2) return 90;
    const hop = 256; // ~23ms at 11025 Hz
    const frameRate = sampleRate / hop;
    const numFrames = Math.floor(samples.length / hop);
    if (numFrames < 30) return 90;

    const env = new Float32Array(numFrames);
    for (let f = 0; f < numFrames; f += 1) {
      const start = f * hop;
      let sumSq = 0;
      for (let i = 0; i < hop; i += 1) {
        const v = samples[start + i];
        sumSq += v * v;
      }
      env[f] = Math.sqrt(sumSq / hop);
    }

    const flux = new Float32Array(numFrames);
    for (let f = 1; f < numFrames; f += 1) {
      const d = env[f] - env[f - 1];
      flux[f] = d > 0 ? d : 0;
    }

    const minLag = Math.max(4, Math.floor((60 / 180) * frameRate));
    const maxLag = Math.min(numFrames >> 1, Math.ceil((60 / 60) * frameRate));
    let bestLag = Math.round((60 / 90) * frameRate);
    let bestCorr = -Infinity;

    for (let lag = minLag; lag <= maxLag; lag += 1) {
      let corr = 0;
      const limit = numFrames - lag;
      for (let f = 0; f < limit; f += 1) {
        corr += flux[f] * flux[f + lag];
      }
      corr /= Math.max(1, limit);
      // Slight preference around 80–125 BPM to avoid octave errors
      const candBpm = (60 * frameRate) / lag;
      const weight = candBpm >= 76 && candBpm <= 132 ? 1.12 : 1.0;
      if (corr * weight > bestCorr) {
        bestCorr = corr * weight;
        bestLag = lag;
      }
    }

    let bpm = Math.round((60 * frameRate) / bestLag);
    while (bpm < 60) bpm *= 2;
    while (bpm > 180) bpm = Math.round(bpm / 2);
    return Math.max(60, Math.min(180, bpm));
  }

  /**
   * Ellis (2007) Dynamic Programming Beat Tracker operating on CQT spectral flux.
   * Returns sorted beat timestamps in seconds.
   */
  function trackBeats(cqtLogFrames, frameDurationSec, bpmHint) {
    const T = cqtLogFrames ? cqtLogFrames.length : 0;
    if (T < 12 || !frameDurationSec) return [];
    const bpm = Math.max(60, Math.min(180, bpmHint || 90));
    const period = 60 / bpm / frameDurationSec;
    if (period < 2 || T < period * 2.5) return [];

    // Half-wave rectified CQT spectral flux onset envelope
    const onset = new Float32Array(T);
    let maxOnset = 0;
    for (let t = 1; t < T; t += 1) {
      const cur = cqtLogFrames[t];
      const prev = cqtLogFrames[t - 1];
      let flux = 0;
      const nBins = Math.min(cur.length, prev.length);
      for (let b = 0; b < nBins; b += 1) {
        const d = cur[b] - prev[b];
        if (d > 0) flux += d;
      }
      onset[t] = flux;
      if (flux > maxOnset) maxOnset = flux;
    }
    if (maxOnset > 1e-6) {
      for (let t = 0; t < T; t += 1) onset[t] /= maxOnset;
    }

    const cumScore = new Float32Array(T);
    const backlink = new Int32Array(T);
    backlink.fill(-1);

    const minLag = Math.max(2, Math.round(period * 0.5));
    const maxLag = Math.max(minLag + 1, Math.round(period * 2.0));
    const tightness = 80; // Keeps tempo steady while allowing natural rubato

    for (let t = 0; t < T; t += 1) {
      let bestPrev = -1;
      let bestVal = 0;
      const pStart = Math.max(0, t - maxLag);
      const pEnd = t - minLag;
      for (let p = pStart; p <= pEnd; p += 1) {
        const ratio = (t - p) / period;
        const logErr = Math.log(ratio);
        const val = cumScore[p] - tightness * logErr * logErr;
        if (bestPrev < 0 || val > bestVal) {
          bestVal = val;
          bestPrev = p;
        }
      }
      cumScore[t] = onset[t] + (bestPrev >= 0 ? bestVal : 0);
      backlink[t] = bestPrev;
    }

    // Start backtrack from best beat in final period window
    const tailStart = Math.max(0, T - Math.ceil(period * 1.25));
    let bestLast = T - 1;
    let bestLastVal = -Infinity;
    for (let t = tailStart; t < T; t += 1) {
      if (cumScore[t] > bestLastVal) {
        bestLastVal = cumScore[t];
        bestLast = t;
      }
    }

    const beatFrames = [];
    let curr = bestLast;
    while (curr >= 0) {
      beatFrames.push(curr);
      curr = backlink[curr];
    }
    beatFrames.reverse();
    return beatFrames.map((f) => Number((f * frameDurationSec).toFixed(3)));
  }

  /**
   * Builds contiguous beat-synchronous (or half-beat in 'fast' mode) grid cells
   * covering [0, numFrames) so Viterbi snaps chord changes cleanly to musical beats.
   */
  function buildBeatSyncCells(numFrames, frameDurationSec, beatsSec, sensitivity, durationSec) {
    if (!beatsSec || beatsSec.length < 4 || numFrames < 16) return null;
    const rawMarks = [0];
    for (let i = 0; i < beatsSec.length; i += 1) {
      const f = Math.round(beatsSec[i] / frameDurationSec);
      if (f > rawMarks[rawMarks.length - 1] && f < numFrames) {
        rawMarks.push(f);
      }
    }
    if (rawMarks[rawMarks.length - 1] < numFrames) rawMarks.push(numFrames);

    const marks = [0];
    const maxCellSec = sensitivity === 'fast' ? 0.36 : 0.72;
    for (let i = 0; i < rawMarks.length - 1; i += 1) {
      const a = rawMarks[i];
      const b = rawMarks[i + 1];
      const span = b - a;
      const spanSec = span * frameDurationSec;
      if ((sensitivity === 'fast' && span >= 4) || (spanSec > maxCellSec && span >= 4)) {
        const mid = a + (span >> 1);
        if (mid > marks[marks.length - 1] && mid < b) marks.push(mid);
      }
      if (b > marks[marks.length - 1]) marks.push(b);
    }

    const cells = [];
    for (let i = 0; i < marks.length - 1; i += 1) {
      const startFrame = marks[i];
      const endFrame = marks[i + 1];
      if (endFrame <= startFrame) continue;
      cells.push({
        startFrame,
        endFrame,
        startSec: startFrame * frameDurationSec,
        endSec: Math.min(durationSec || endFrame * frameDurationSec, endFrame * frameDurationSec)
      });
    }
    return cells.length >= 4 ? cells : null;
  }

  function poolChromasByCells(frameChromas, cells, frameIsSilent) {
    const out = new Array(cells.length);
    for (let i = 0; i < cells.length; i += 1) {
      const { startFrame, endFrame } = cells[i];
      const vec = new Float32Array(12);
      let count = 0;
      for (let f = startFrame; f < endFrame; f += 1) {
        if (frameIsSilent[f]) continue;
        const fc = frameChromas[f];
        for (let c = 0; c < 12; c += 1) vec[c] += fc[c];
        count += 1;
      }
      if (count > 0) {
        l2Normalize(vec);
      }
      out[i] = vec;
    }
    return out;
  }

  function poolScoresByCells(frameScores, cells, frameIsSilent) {
    const S = frameScores[0].length;
    const out = new Array(cells.length);
    for (let i = 0; i < cells.length; i += 1) {
      const { startFrame, endFrame } = cells[i];
      const avg = new Float32Array(S);
      let count = 0;
      for (let f = startFrame; f < endFrame; f += 1) {
        if (frameIsSilent[f]) continue;
        const fs = frameScores[f];
        for (let s = 0; s < S; s += 1) avg[s] += fs[s];
        count += 1;
      }
      if (count > 0) {
        for (let s = 0; s < S; s += 1) avg[s] /= count;
      } else {
        avg[S - 1] = 1.0;
      }
      out[i] = avg;
    }
    return out;
  }

  /**
   * Sliding-window local key estimator to handle mid-song key modulations (e.g. +1/+2 semitones).
   * Returns per-cell key prior vectors and detected local key sections.
   */
  function computeLocalKeyPriors(cellChromas, cellBassChromas, pass1Segments, cellBounds, templates, globalKeyInfo) {
    const totalDur = cellBounds.length ? cellBounds[cellBounds.length - 1].endSec : 0;
    const globalPrior = buildKeyPriorVector(globalKeyInfo.key.rootPc, globalKeyInfo.key.mode, templates);
    if (totalDur < 22 || cellChromas.length < 24) {
      return {
        cellPriors: cellChromas.map(() => globalPrior),
        localKeys: [{ startSec: 0, endSec: Number(totalDur.toFixed(2)), key: globalKeyInfo.key }]
      };
    }

    const winSec = 16;
    const hopSec = 6;
    const windows = [];
    for (let wStart = 0; wStart < totalDur - 4; wStart += hopSec) {
      const wEnd = Math.min(totalDur, wStart + winSec);
      const wChroma = new Float32Array(12);
      const wBass = new Float32Array(12);
      let cnt = 0;
      for (let i = 0; i < cellBounds.length; i += 1) {
        const mid = 0.5 * (cellBounds[i].startSec + cellBounds[i].endSec);
        if (mid >= wStart && mid < wEnd) {
          for (let c = 0; c < 12; c += 1) {
            wChroma[c] += cellChromas[i][c];
            wBass[c] += cellBassChromas[i][c];
          }
          cnt += 1;
        }
      }
      if (cnt < 4) continue;
      l2Normalize(wChroma);
      l2Normalize(wBass);
      const wSegs = pass1Segments.filter((s) => s.endSec > wStart && s.startSec < wEnd && s.symbol !== 'N');
      const wKeyInfo = detectKeyFromChromaAndChords(wChroma, wBass, wSegs);
      const globCand = wKeyInfo.candidates.find(
        (c) => c.rootPc === globalKeyInfo.key.rootPc && c.mode === globalKeyInfo.key.mode
      );
      const globScore = globCand ? globCand.rawScore : wKeyInfo.key.rawScore - 0.35;
      const isModulated =
        (wKeyInfo.key.rootPc !== globalKeyInfo.key.rootPc || wKeyInfo.key.mode !== globalKeyInfo.key.mode) &&
        wKeyInfo.key.rawScore - globScore >= 0.16 &&
        wKeyInfo.key.confidence >= 0.32;

      const chosenKey = isModulated ? wKeyInfo.key : globalKeyInfo.key;
      windows.push({
        startSec: wStart,
        endSec: wEnd,
        key: chosenKey,
        prior: isModulated ? buildKeyPriorVector(chosenKey.rootPc, chosenKey.mode, templates) : globalPrior
      });
    }

    if (!windows.length) {
      return {
        cellPriors: cellChromas.map(() => globalPrior),
        localKeys: [{ startSec: 0, endSec: Number(totalDur.toFixed(2)), key: globalKeyInfo.key }]
      };
    }

    const cellPriors = cellBounds.map((cb) => {
      const mid = 0.5 * (cb.startSec + cb.endSec);
      let bestWin = windows[0];
      let bestDist = Infinity;
      for (let w = 0; w < windows.length; w += 1) {
        const wMid = 0.5 * (windows[w].startSec + windows[w].endSec);
        const d = Math.abs(mid - wMid);
        if (d < bestDist) {
          bestDist = d;
          bestWin = windows[w];
        }
      }
      return bestWin.prior;
    });

    // Compress consecutive windows with same key
    const localKeys = [];
    for (let w = 0; w < windows.length; w += 1) {
      const cur = windows[w];
      const prev = localKeys[localKeys.length - 1];
      if (prev && prev.key.rootPc === cur.key.rootPc && prev.key.mode === cur.key.mode) {
        prev.endSec = Number(Math.max(prev.endSec, cur.endSec).toFixed(2));
      } else {
        localKeys.push({
          startSec: Number(cur.startSec.toFixed(2)),
          endSec: Number(cur.endSec.toFixed(2)),
          key: cur.key
        });
      }
    }

    return { cellPriors, localKeys };
  }

  /**
   * Detects strong chord-tone bass inversions (e.g. G/B, D/F#, C/E) for each segment
   * using the CQT bass chromagram.
   */
  function annotateSlashBass(segments, frameBassChromas, frameDurationSec, templates, preferFlats) {
    if (!segments || !segments.length || !frameBassChromas || !frameBassChromas.length) return segments;
    return segments.map((seg) => {
      if (seg.symbol === 'N' || seg.rootPc < 0) return seg;
      const tmpl = templates[seg.stateIdx];
      if (!tmpl || !tmpl.intervals || tmpl.intervals.length < 3) return seg;

      const f0 = Math.max(0, Math.floor(seg.startSec / frameDurationSec));
      const f1 = Math.min(frameBassChromas.length, Math.max(f0 + 1, Math.ceil(seg.endSec / frameDurationSec)));
      const avgB = new Float32Array(12);
      for (let f = f0; f < f1; f += 1) {
        const bc = frameBassChromas[f];
        for (let c = 0; c < 12; c += 1) avgB[c] += bc[c];
      }
      l2Normalize(avgB);

      const rootBass = avgB[tmpl.rootPc];
      let bestAltPc = -1;
      let bestAltVal = 0;
      for (let i = 1; i < tmpl.intervals.length; i += 1) {
        const altPc = (tmpl.rootPc + tmpl.intervals[i]) % 12;
        if (avgB[altPc] > bestAltVal) {
          bestAltVal = avgB[altPc];
          bestAltPc = altPc;
        }
      }

      if (bestAltPc >= 0 && bestAltVal >= 0.62 && bestAltVal >= rootBass * 1.42) {
        const bassNote = preferFlats ? NOTE_FLAT[bestAltPc] : NOTE_SHARP[bestAltPc];
        return Object.assign({}, seg, {
          symbol: `${seg.symbol}/${bassNote}`,
          bassPc: bestAltPc,
          bassNote
        });
      }
      return seg;
    });
  }

  /**
   * Extracts CQT (144 bins, C2..B7, 24 bins/oct), tuning offset, dual chromas,
   * BPM, beat grid, and waveform peaks. Shared by both CQT-DSP and ONNX/WASM engines.
   */
  function extractCQTFeatures(rawChannelsOrMono, origSampleRate, options) {
    const opts = options || {};
    const sensitivity = opts.sensitivity === 'fast' ? 'fast' : 'standard';
    const wantVocalReduce = opts.vocalReduce !== false;
    const targetRate = 11025;
    const channels = Array.isArray(rawChannelsOrMono) ? rawChannelsOrMono : [rawChannelsOrMono];
    const mono = downsampleToMono(channels, origSampleRate || targetRate, targetRate);
    const durationSec = Number((mono.length / targetRate).toFixed(2));

    // Stereo Mid/Side Vocal Attenuation: cancels center-panned lead vocals (>145 Hz)
    // while keeping center bass (<=105 Hz) and stereo instruments intact.
    let side = null;
    let vocalReduced = false;
    let sideScale = 1.0;
    if (wantVocalReduce && channels.length >= 2) {
      const sideCand = downsampleStereoSide(channels, origSampleRate || targetRate, targetRate);
      if (sideCand && sideCand.length === mono.length) {
        const monoRms = computeRms(mono);
        const sideRms = computeRms(sideCand);
        const stereoRatio = monoRms > 1e-6 ? sideRms / monoRms : 0;
        if (stereoRatio >= 0.08) {
          side = sideCand;
          vocalReduced = true;
          sideScale = Math.max(0.7, Math.min(2.2, monoRms / Math.max(1e-6, sideRms)));
        }
      }
    }

    const fftSize = 8192; // 1.345 Hz/bin at 11025 Hz -> crisp C2 bass CQT resolution
    const hopSize = 1024; // ~0.09288s per frame
    const frameDurationSec = hopSize / targetRate;
    const halfFft = fftSize >> 1;
    const kernel = getCQTKernel(targetRate, fftSize, CQT_FMIN);
    const wantBtcCqt = Boolean(opts.useOnnx || opts.includeBtcCqt);
    const btcKernel = wantBtcCqt ? getCQTKernel(targetRate, fftSize, BTC_CQT_FMIN) : null;

    // Center-pad signal by fftSize/2 on both sides so frame f is centered at exact time f * frameDurationSec
    const paddedMono = new Float32Array(mono.length + fftSize);
    paddedMono.set(mono, halfFft);
    let paddedSide = null;
    if (side) {
      paddedSide = new Float32Array(side.length + fftSize);
      paddedSide.set(side, halfFft);
    }

    const numFrames = Math.max(1, Math.floor(mono.length / hopSize));
    const reBuf = new Float32Array(fftSize);
    const imBuf = new Float32Array(fftSize);
    const magMonoBuf = new Float32Array((fftSize >> 1) + 1);
    const magSideBuf = side ? new Float32Array((fftSize >> 1) + 1) : null;
    const cqtMonoBuf = new Float32Array(CQT_NUM_BINS);
    const cqtSideBuf = side ? new Float32Array(CQT_NUM_BINS) : null;
    const btcCqtBuf = wantBtcCqt ? new Float32Array(CQT_NUM_BINS) : null;
    const tuningStep = Math.max(1, Math.floor(numFrames / 60));
    const kMaxT = Math.min(fftSize >> 1, Math.ceil(1250 / (targetRate / fftSize)) + 2);

    const frameRms = new Array(numFrames);
    const cqtMagFrames = new Array(numFrames);
    const cqtLogFrames = new Array(numFrames);
    const btcCqtLogFrames = wantBtcCqt ? new Array(numFrames) : null;
    const cqtBassFrames = new Array(numFrames);
    const tuningSampleMags = [];
    const tuningSampleFrameIdx = [];
    let maxRms = 0;

    for (let f = 0; f < numFrames; f += 1) {
      const centerSample = f * hopSize;
      const offset = centerSample;

      // Measure RMS over the local ~2048-sample region around the frame center
      const rmsStart = Math.max(0, centerSample - 1024);
      const rmsEnd = Math.min(mono.length, centerSample + 1024);
      let sumSq = 0;
      for (let i = rmsStart; i < rmsEnd; i += 1) {
        const v = mono[i];
        sumSq += v * v;
      }
      const rms = rmsEnd > rmsStart ? Math.sqrt(sumSq / (rmsEnd - rmsStart)) : 0;
      if (rms > maxRms) maxRms = rms;
      frameRms[f] = rms;

      // Hann-windowed 8192-pt FFT -> 144-bin Constant-Q filterbank
      const monoSlice = paddedMono.subarray(offset, offset + fftSize);
      computeMagnitudeSpectrum(monoSlice, fftSize, reBuf, imBuf, magMonoBuf);
      computeCQTFromMagnitudeSpectrum(magMonoBuf, kernel, cqtMonoBuf);

      if (btcKernel && btcCqtBuf && btcCqtLogFrames) {
        computeCQTFromMagnitudeSpectrum(magMonoBuf, btcKernel, btcCqtBuf);
        const btcLog = new Float32Array(CQT_NUM_BINS);
        for (let b = 0; b < CQT_NUM_BINS; b += 1) {
          // Match librosa.cqt amplitude scaling (~1/sqrt(fftSize)) + log(abs + 1e-6)
          btcLog[b] = Math.log(btcCqtBuf[b] / 64 + 1e-6);
        }
        btcCqtLogFrames[f] = btcLog;
      }

      if (f % tuningStep === 0 && !side) {
        tuningSampleMags.push(magMonoBuf.slice(0, kMaxT + 1));
        tuningSampleFrameIdx.push(f);
      }

      const effCqt = new Float32Array(CQT_NUM_BINS);
      const logCqt = new Float32Array(CQT_NUM_BINS);
      let bassCqt = null;

      if (paddedSide && magSideBuf && cqtSideBuf) {
        const sideSlice = paddedSide.subarray(offset, offset + fftSize);
        computeMagnitudeSpectrum(sideSlice, fftSize, reBuf, imBuf, magSideBuf);
        computeCQTFromMagnitudeSpectrum(magSideBuf, kernel, cqtSideBuf);

        if (f % tuningStep === 0) {
          tuningSampleMags.push(magSideBuf.slice(0, kMaxT + 1));
          tuningSampleFrameIdx.push(f);
        }

        bassCqt = new Float32Array(49);
        for (let b = 0; b < CQT_NUM_BINS; b += 1) {
          const fk = kernel.freqs[b];
          const mm = cqtMonoBuf[b];
          const ms = Math.min(mm * 1.45, cqtSideBuf[b] * sideScale);
          if (b < 49) {
            if (fk <= 105) {
              bassCqt[b] = mm;
            } else {
              const bBlend = Math.min(1, (fk - 105) / 40);
              bassCqt[b] = mm * (1 - 0.92 * bBlend) + ms * (0.92 * bBlend);
            }
          }
          if (fk <= 105) {
            effCqt[b] = mm;
          } else {
            const blend = fk >= 145 ? 1.0 : (fk - 105) / 40;
            // Suppress center-only vocal spikes aggressively when mono >> side
            const centerDom = mm > ms * 2.5 ? 0.015 : 0.05;
            const vrMag = centerDom * mm + (1 - centerDom) * ms;
            effCqt[b] = mm * (1 - blend) + vrMag * blend;
          }
          logCqt[b] = Math.log(effCqt[b] + 1e-6);
        }
      } else {
        for (let b = 0; b < CQT_NUM_BINS; b += 1) {
          const v = cqtMonoBuf[b];
          effCqt[b] = v;
          logCqt[b] = Math.log(v + 1e-6);
        }
      }

      cqtMagFrames[f] = effCqt;
      cqtLogFrames[f] = logCqt;
      cqtBassFrames[f] = bassCqt;
    }

    const silenceGate = Math.max(0.002, maxRms * 0.045);
    const frameIsSilent = frameRms.map((r) => r < silenceGate);
    const tuningSampleSilent = tuningSampleFrameIdx.map((idx) => frameIsSilent[idx]);

    // Auto-calibrate global tuning deviation from A4=440Hz
    const tuningOffsetSemitones = estimateTuningOffsetSemitones(tuningSampleMags, targetRate, fftSize, tuningSampleSilent);
    const tuningCents = Math.round(tuningOffsetSemitones * 100);

    const rawFrameChromas = new Array(numFrames);
    const rawFrameBassChromas = new Array(numFrames);
    for (let f = 0; f < numFrames; f += 1) {
      const res = computeChromaFromCQT(cqtMagFrames[f], tuningOffsetSemitones, cqtBassFrames[f]);
      rawFrameChromas[f] = res.fullChroma;
      rawFrameBassChromas[f] = res.bassChroma;
    }

    // Temporal harmonic median smoothing (lightweight HPSS): suppresses drum hits while preserving chord edges
    const medianWin = sensitivity === 'fast' ? 3 : 5;
    const frameChromas = applyTemporalMedianChroma(rawFrameChromas, medianWin);
    const frameBassChromas = applyTemporalMedianChroma(rawFrameBassChromas, medianWin);

    // Weighted average chroma & bass chroma across non-silent frames
    const avgChroma = new Float32Array(12);
    const avgBassChroma = new Float32Array(12);
    let weightSum = 0;
    for (let f = 0; f < numFrames; f += 1) {
      if (frameIsSilent[f]) continue;
      const w = frameRms[f];
      weightSum += w;
      for (let c = 0; c < 12; c += 1) {
        avgChroma[c] += frameChromas[f][c] * w;
        avgBassChroma[c] += frameBassChromas[f][c] * w;
      }
    }
    if (weightSum > 0) {
      l2Normalize(avgChroma);
      l2Normalize(avgBassChroma);
    }

    const bpm = estimateTempo(side || mono, targetRate);
    const beatsSec = trackBeats(cqtLogFrames, frameDurationSec, bpm);
    const waveformPeaks = Array.from(computeWaveformPeaks(mono, 140));

    return {
      targetRate,
      durationSec,
      frameDurationSec,
      numFrames,
      vocalReduced,
      tuningOffsetSemitones,
      tuningCents,
      frameRms,
      frameIsSilent,
      cqtMagFrames,
      cqtLogFrames,
      btcCqtLogFrames,
      frameChromas,
      frameBassChromas,
      avgChroma,
      avgBassChroma,
      bpm,
      beatsSec,
      waveformPeaks
    };
  }

  /**
   * Full offline audio analyzer (v3):
   * CQT 144-bin -> (DSP Template Scorer OR External ONNX Neural Scorer)
   * -> Beat-Synchronous Pooling -> Harmonic Viterbi (2-pass + Local Key Modulation)
   * -> Optional Extended Vocabulary & Slash Chord Bass Annotation.
   */
  function analyzeAudioSamples(rawChannelsOrMono, origSampleRate, options) {
    const opts = options || {};
    const sensitivity = opts.sensitivity === 'fast' ? 'fast' : 'standard';
    const vocabulary = opts.vocabulary === 'extended' ? 'extended' : 'standard';
    const wantBeatSync = opts.beatSync !== false;
    const wantSlashChords =
      typeof opts.detectSlashChords === 'boolean' ? opts.detectSlashChords : vocabulary === 'extended';
    const templates = getTemplatesForVocabulary(vocabulary);
    const externalScores = Array.isArray(opts.externalFrameScores) ? opts.externalFrameScores : null;

    const feat = opts.precomputedFeatures || extractCQTFeatures(rawChannelsOrMono, origSampleRate, opts);
    const {
      targetRate,
      durationSec,
      frameDurationSec,
      numFrames,
      vocalReduced,
      tuningCents,
      frameIsSilent,
      frameChromas,
      frameBassChromas,
      avgChroma,
      avgBassChroma,
      bpm,
      beatsSec,
      waveformPeaks,
      cqtLogFrames
    } = feat;

    // Optional Beat-Synchronous grid pooling (snaps chord boundaries to musical beats/half-beats)
    const beatCells = wantBeatSync
      ? buildBeatSyncCells(numFrames, frameDurationSec, beatsSec, sensitivity, durationSec)
      : null;

    const useCells = Boolean(beatCells);
    const gridChromas = useCells ? poolChromasByCells(frameChromas, beatCells, frameIsSilent) : frameChromas;
    const gridBassChromas = useCells ? poolChromasByCells(frameBassChromas, beatCells, frameIsSilent) : frameBassChromas;
    const gridSilent = useCells
      ? beatCells.map((c) => {
          let silentCnt = 0;
          for (let f = c.startFrame; f < c.endFrame; f += 1) {
            if (frameIsSilent[f]) silentCnt += 1;
          }
          return silentCnt >= (c.endFrame - c.startFrame) * 0.75;
        })
      : frameIsSilent;
    const cellBounds = useCells
      ? beatCells
      : frameChromas.map((_, idx) => ({
          startSec: idx * frameDurationSec,
          endSec: Math.min(durationSec, (idx + 1) * frameDurationSec)
        }));

    // Scale Viterbi transition penalty inversely with frames-per-cell so beat-sync has consistent stiffness per second
    const avgCellFrames = useCells ? numFrames / beatCells.length : 1;
    const cellScale = useCells ? Math.max(0.16, Math.min(1.0, 1.15 / Math.max(1, avgCellFrames))) : 1.0;
    const pass1Penalty = (sensitivity === 'fast' ? 0.44 : 0.84) * cellScale;
    const pass2Penalty = (sensitivity === 'fast' ? 0.48 : 0.88) * cellScale;
    const minSegSec = sensitivity === 'fast' ? 0.22 : 0.34;

    // Frame/cell scoring: use external ONNX neural scores if provided, else CQT-DSP template scorer
    const hasValidExternal =
      externalScores && externalScores.length === numFrames && externalScores[0] && externalScores[0].length === templates.length + 1;
    const engineUsed = hasValidExternal ? opts.engineName || 'onnx-hybrid' : 'cqt-dsp';

    const pass1Scores = hasValidExternal
      ? useCells
        ? poolScoresByCells(externalScores, beatCells, frameIsSilent)
        : externalScores
      : gridChromas.map((fc, idx) =>
          scoreFrameAgainstTemplates(fc, gridBassChromas[idx], null, templates, wantSlashChords)
        );

    // Pass 1: Harmonic Viterbi (no key prior)
    const pass1Path = viterbiDecodeChords(pass1Scores, gridSilent, pass1Penalty, templates, true);
    const pass1Segments = mergePathToSegments(pass1Path, frameDurationSec, pass1Scores, minSegSec, templates, cellBounds);

    // Global key + sliding-window Local Key (handles mid-song modulations)
    const keyInfo = detectKeyFromChromaAndChords(avgChroma, avgBassChroma, pass1Segments);
    const { cellPriors, localKeys } = computeLocalKeyPriors(
      gridChromas,
      gridBassChromas,
      pass1Segments,
      cellBounds,
      templates,
      keyInfo
    );

    // Pass 2: Harmonic Viterbi with local key diatonic prior
    const pass2Scores = hasValidExternal
      ? pass1Scores.map((sc, idx) => {
          const boosted = new Float32Array(sc.length);
          const pr = cellPriors[idx];
          for (let c = 0; c < templates.length; c += 1) {
            boosted[c] = sc[c] + (pr ? pr[c] * 0.65 : 0);
          }
          boosted[templates.length] = sc[templates.length];
          return boosted;
        })
      : gridChromas.map((fc, idx) =>
          scoreFrameAgainstTemplates(fc, gridBassChromas[idx], cellPriors[idx], templates, wantSlashChords)
        );

    const pass2Path = viterbiDecodeChords(pass2Scores, gridSilent, pass2Penalty, templates, true);
    let segments = mergePathToSegments(pass2Path, frameDurationSec, pass2Scores, minSegSec, templates, cellBounds);

    // Optional slash chord bass annotation (G/B, D/F#, C/E...)
    if (wantSlashChords) {
      segments = annotateSlashBass(segments, frameBassChromas, frameDurationSec, templates, keyInfo.key.preferFlats);
    }

    // Trim short 'N' silences & annotate Roman numerals + harmonic function
    segments = segments
      .filter((s) => s.symbol !== 'N' || s.durationSec >= 0.6)
      .map((s) => {
        if (s.symbol === 'N') {
          return Object.assign({}, s, { chordId: 'N', roman: '—', functionRole: 'rest', inKey: true });
        }
        const rf = getRomanAndFunction(s.rootPc, s.suffix, keyInfo.key.rootPc, keyInfo.key.mode);
        const resolved = Data ? Data.resolveChordForSymbol(s.symbol) : { id: s.symbol };
        return Object.assign({}, s, {
          chordId: resolved.id,
          roman: rf.roman,
          functionRole: rf.functionRole,
          inKey: rf.inKey
        });
      });

    const uniqueChords = [];
    const seen = new Set();
    segments.forEach((s) => {
      if (s.symbol !== 'N' && !seen.has(s.symbol)) {
        seen.add(s.symbol);
        uniqueChords.push(s.symbol);
      }
    });

    const capoSuggestions = suggestCapoPositions(uniqueChords, keyInfo.key.rootPc, keyInfo.key.mode);
    const diatonicInfo = Data ? Data.getKeyDiatonicChords(keyInfo.key.rootPc, keyInfo.key.mode) : null;

    const result = {
      durationSec,
      bpm,
      beatsSec,
      sampleRate: targetRate,
      frameDurationSec,
      tuningCents,
      vocalReduced,
      sensitivity,
      vocabulary,
      beatSync: useCells,
      slashChordsEnabled: wantSlashChords,
      engine: engineUsed,
      key: keyInfo.key,
      relativeKey: keyInfo.relativeKey,
      keyCandidates: keyInfo.candidates,
      localKeys,
      segments,
      uniqueChords,
      capoSuggestions,
      diatonicChords: diatonicInfo ? diatonicInfo.chords : [],
      harmonicV7: diatonicInfo ? diatonicInfo.harmonicV7 : null,
      avgChroma: Array.from(avgChroma),
      frameChromas: frameChromas.map((a) => Array.from(a)),
      frameBassChromas: frameBassChromas.map((a) => Array.from(a)),
      waveformPeaks
    };
    if (opts.includeCqt) {
      result.cqtLogFrames = cqtLogFrames;
    }
    return result;
  }

  // ==================== YOUTUBE & HOPAMCHUAN URL HELPERS ====================
  function parseYouTubeUrl(rawInput) {
    const raw = String(rawInput || '').trim();
    if (!raw) return { ok: false, error: 'empty' };

    const ID_RE = /^[A-Za-z0-9_-]{11}$/;
    let videoId = '';

    if (ID_RE.test(raw)) {
      videoId = raw;
    } else {
      const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
      try {
        const u = new URL(candidate);
        const host = u.hostname.toLowerCase().replace(/^www\./, '');
        if (host === 'youtu.be') {
          const seg = u.pathname.replace(/^\/+/, '').split('/')[0] || '';
          if (ID_RE.test(seg)) videoId = seg;
        } else if (
          host === 'youtube.com' ||
          host === 'm.youtube.com' ||
          host === 'music.youtube.com' ||
          host === 'youtube-nocookie.com'
        ) {
          const vParam = u.searchParams.get('v') || '';
          if (ID_RE.test(vParam)) {
            videoId = vParam;
          } else {
            const parts = u.pathname.replace(/^\/+/, '').split('/');
            if (['embed', 'shorts', 'live', 'v'].includes(parts[0]) && ID_RE.test(parts[1] || '')) {
              videoId = parts[1];
            }
          }
        }
      } catch (_) {
        return { ok: false, error: 'invalid_url' };
      }
    }

    if (!ID_RE.test(videoId)) {
      return { ok: false, error: 'invalid_url' };
    }

    return {
      ok: true,
      videoId,
      watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
      embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?enablejsapi=1&rel=0`,
      thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
    };
  }

  function cleanSongTitleForSearch(title) {
    return String(title || '')
      .replace(/\[(?:official|lyrics?|mv|hd|4k|audio|video|karaoke|cover|live|visualizer|full)[^\]]*\]/gi, ' ')
      .replace(/\((?:official|lyrics?|mv|hd|4k|audio|video|karaoke|cover|live|visualizer|full)[^)]*\)/gi, ' ')
      .replace(/\s*\|\s*[^|]+$/g, ' ')
      .replace(/\s*-\s*Topic\b/gi, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function buildHopAmChuanSearchUrl(query) {
    const cleaned = cleanSongTitleForSearch(query);
    return `https://hopamchuan.com/search?q=${encodeURIComponent(cleaned)}`;
  }

  function parseHopAmChuanUrl(rawInput) {
    const clean = String(rawInput || '').trim();
    if (!clean) return { ok: false, error: 'empty' };
    const match = /^https?:\/\/(?:www\.)?hopamchuan\.(?:com|app)\/[^\s]+$/i.test(clean);
    return match ? { ok: true, url: clean } : { ok: false, error: 'invalid_hopamchuan_url' };
  }

  // ==================== CHORD TEXT / HOPAMCHUAN PARSER & TRANSPOSER ====================
  const CHORD_QUALITIES_PATTERN =
    'maj9|maj7|M7|m7b5|min7|m9|m7|m6|dim7|dim|aug|7sus4|sus2|sus4|sus|add9|add2|6|9|11|13|7|5|m|min';
  const CHORD_TOKEN_RE = new RegExp(`^([A-G])([#b]?)(${CHORD_QUALITIES_PATTERN})?(\\/[A-G][#b]?)?$`);
  const CHORD_INLINE_SCAN_RE = new RegExp(
    `[A-G][#b]?(?:${CHORD_QUALITIES_PATTERN})?(?:\\/[A-G][#b]?)?`,
    'g'
  );
  const SHEET_META_LINE_RE =
    /^\s*(tone(?:\s+gốc)?|giọng|key|capo|điệu|rhythm|tempo|bpm|ca\s*sĩ|sáng\s*tác|composer|artist|author|nhạc\s*sĩ)\s*[:：]\s*(.*)$/i;
  const SECTION_LINE_RE =
    /^\s*(?:\[(?:intro|verse\s*\d*|pre[- ]?chorus|chorus|điệp\s*khúc|đk|bridge|outro|giang\s*tấu|solo|ending|rap|interlude)[^\]]*\]|(?:intro|verse\s*\d*|pre[- ]?chorus|chorus|điệp\s*khúc|đk|bridge|outro|giang\s*tấu|solo|ending|interlude)\s*[:：]?)\s*$/i;

  function parseChordSymbol(raw) {
    const clean = String(raw || '').trim().replace(/^[\[|(|]+|[\]|)|.,;:!?]+$/g, '');
    if (!clean) return null;
    const m = CHORD_TOKEN_RE.exec(clean);
    if (!m) return null;
    const baseMap = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
    let pc = baseMap[m[1]];
    if (m[2] === '#') pc += 1;
    if (m[2] === 'b') pc -= 1;
    pc = ((pc % 12) + 12) % 12;

    const qRaw = m[3] || '';
    let suffix = '';
    if (qRaw === 'm' || qRaw === 'min' || qRaw === 'm6') suffix = 'm';
    else if (qRaw === 'm7' || qRaw === 'min7' || qRaw === 'm9') suffix = 'm7';
    else if (qRaw === 'maj7' || qRaw === 'M7' || qRaw === 'maj9') suffix = 'maj7';
    else if (qRaw === 'dim' || qRaw === 'dim7' || qRaw === 'm7b5') suffix = 'dim';
    else if (qRaw === 'aug') suffix = 'aug';
    else if (qRaw === 'sus2') suffix = 'sus2';
    else if (qRaw === 'sus4' || qRaw === 'sus') suffix = 'sus4';
    else if (qRaw === 'add9' || qRaw === 'add2' || qRaw === '9' || qRaw === '6') suffix = 'add9';
    else if (qRaw === '7' || qRaw === '7sus4' || qRaw === '11' || qRaw === '13') suffix = '7';
    else if (qRaw === '5') suffix = '5';

    return {
      symbol: clean,
      rootToken: m[1] + m[2],
      rootPc: pc,
      qualityRaw: qRaw,
      suffix,
      bass: m[4] || ''
    };
  }

  function mapRhythmToPatternId(rhythmStr) {
    const r = String(rhythmStr || '').toLowerCase();
    if (!r) return null;
    if (/waltz|valse|3\/4|ba\s*bốn/.test(r)) return 'waltz_3_4';
    if (/slow\s*rock|6\/8/.test(r)) return 'slow_rock_6_8';
    if (/bolero|rumba|rhumba|habanera/.test(r)) return 'bolero_classic';
    if (/rải|finger|arpeggio|ballad|slow|chậm/.test(r)) return 'fingerpick_ballad';
    if (/blues|shuffle/.test(r)) return 'blues_shuffle';
    if (/rock|disco|fox|funk|muted/.test(r)) return 'muted_rock';
    if (/folk|country|march|boom/.test(r)) return 'folk_boom_chuck';
    if (/steady|8th|pop/.test(r)) return 'steady_8ths';
    return 'old_faithful';
  }

  function isPlainChordLine(line) {
    if (SHEET_META_LINE_RE.test(line) || SECTION_LINE_RE.test(line)) return null;
    const rawWords = line
      .trim()
      .split(/[\s|,;]+/)
      .map((w) => w.trim())
      .filter((w) => w && !/^[-–—/\\:()]+$/.test(w));

    if (!rawWords.length) return null;
    const parsedWords = rawWords.map((w) => parseChordSymbol(w));
    const validCount = parsedWords.filter(Boolean).length;
    const hasComplexChord = parsedWords.some((p) => p && (p.qualityRaw || p.rootToken.length > 1 || p.bass));
    const isChordLine =
      (validCount / rawWords.length >= 0.7 && (validCount >= 2 || hasComplexChord)) ||
      (rawWords.length === 1 && validCount === 1 && (hasComplexChord || /^[CDEFG]$/.test(rawWords[0])));
    return isChordLine ? parsedWords.filter(Boolean) : null;
  }

  function parseHopAmChuanSheet(rawText) {
    const text = String(rawText || '');
    const meta = {
      declaredTone: '',
      declaredCapo: null,
      declaredRhythm: '',
      suggestedPatternId: null
    };
    const parsedLines = [];

    text.split(/\r?\n/).forEach((rawLine) => {
      const trimmed = rawLine.trim();
      if (!trimmed) {
        parsedLines.push({ type: 'blank', raw: rawLine });
        return;
      }

      const metaMatch = SHEET_META_LINE_RE.exec(rawLine);
      if (metaMatch) {
        rawLine.split(/[|•;]+/).forEach((part) => {
          const pm = SHEET_META_LINE_RE.exec(part.trim());
          if (!pm) return;
          const keyLabel = pm[1].toLowerCase().replace(/\s+/g, ' ');
          const val = pm[2].trim();
          if (keyLabel.startsWith('tone') || keyLabel === 'giọng' || keyLabel === 'key') {
            const parsedTone = parseChordSymbol(val.replace(/[\[\]]/g, '').split(/\s+/)[0]);
            meta.declaredTone = parsedTone ? parsedTone.symbol : val;
          } else if (keyLabel === 'capo') {
            const capNum = parseInt(val.replace(/[^0-9]/g, ''), 10);
            if (!Number.isNaN(capNum) && capNum >= 0 && capNum <= 11) meta.declaredCapo = capNum;
          } else if (keyLabel === 'điệu' || keyLabel === 'rhythm') {
            meta.declaredRhythm = val;
            meta.suggestedPatternId = mapRhythmToPatternId(val);
          }
        });
        parsedLines.push({ type: 'meta', label: metaMatch[1].trim(), value: metaMatch[2].trim(), raw: rawLine });
        return;
      }

      if (SECTION_LINE_RE.test(trimmed)) {
        const cleanSection = trimmed.replace(/^\[|\]$/g, '').replace(/[:：]$/, '').trim();
        parsedLines.push({ type: 'section', title: cleanSection, raw: rawLine });
        return;
      }

      if (/\[[^\]]+\]/.test(rawLine)) {
        const segments = [];
        let lastIdx = 0;
        let hasInlineChord = false;
        const re = /\[([^\]]+)\]/g;
        let m;
        while ((m = re.exec(rawLine)) !== null) {
          const pChord = parseChordSymbol(m[1]);
          if (!pChord) continue;
          hasInlineChord = true;
          const prefixText = rawLine.slice(lastIdx, m.index);
          if (segments.length === 0 && prefixText) {
            segments.push({ chord: null, text: prefixText });
          } else if (segments.length > 0 && prefixText) {
            segments[segments.length - 1].text += prefixText;
          }
          segments.push({ chord: pChord.symbol, parsed: pChord, text: '' });
          lastIdx = re.lastIndex;
        }
        const tailText = rawLine.slice(lastIdx);
        if (hasInlineChord) {
          if (tailText && segments.length > 0) {
            segments[segments.length - 1].text += tailText;
          }
          parsedLines.push({ type: 'inline_chords', raw: rawLine, segments });
          return;
        }
      }

      const chordWords = isPlainChordLine(rawLine);
      if (chordWords) {
        parsedLines.push({ type: 'chord_line', raw: rawLine, tokens: chordWords });
        return;
      }

      parsedLines.push({ type: 'lyric', raw: rawLine });
    });

    return { meta, lines: parsedLines };
  }

  function extractChordsFromText(text) {
    const input = String(text || '');
    const tokens = [];
    const lines = input.split(/\r?\n/);

    lines.forEach((line) => {
      if (SHEET_META_LINE_RE.test(line) || SECTION_LINE_RE.test(line)) return;

      const bracketMatches = [...line.matchAll(/\[([^\]]+)\]/g)];
      if (bracketMatches.length > 0) {
        let foundInBrackets = false;
        bracketMatches.forEach((bm) => {
          const parsed = parseChordSymbol(bm[1]);
          if (parsed) {
            tokens.push(parsed);
            foundInBrackets = true;
          }
        });
        if (foundInBrackets) return;
      }

      const chordWords = isPlainChordLine(line);
      if (chordWords) {
        chordWords.forEach((p) => tokens.push(p));
      }
    });

    return tokens;
  }

  function transposeSingleChord(symbol, semitones, preferFlats) {
    const parsed = parseChordSymbol(symbol);
    if (!parsed) return symbol;
    const shift = ((semitones % 12) + 12) % 12;
    if (shift === 0) return symbol;

    const newRootPc = (parsed.rootPc + shift) % 12;
    const useFlats = preferFlats !== undefined ? preferFlats : [1, 3, 5, 8, 10].includes(newRootPc);
    const newRoot = useFlats ? NOTE_FLAT[newRootPc] : NOTE_SHARP[newRootPc];

    let newBass = '';
    if (parsed.bass) {
      const bassNote = parsed.bass.slice(1);
      const bParsed = parseChordSymbol(bassNote);
      if (bParsed) {
        const nbPc = (bParsed.rootPc + shift) % 12;
        const nbName = useFlats ? NOTE_FLAT[nbPc] : NOTE_SHARP[nbPc];
        newBass = '/' + nbName;
      }
    }
    return newRoot + parsed.qualityRaw + newBass;
  }

  function transposeChordText(text, semitones, preferFlats) {
    const shift = ((semitones % 12) + 12) % 12;
    if (shift === 0) return String(text || '');
    const lines = String(text || '').split(/\r?\n/);

    return lines
      .map((line) => {
        if (SHEET_META_LINE_RE.test(line)) {
          const mm = SHEET_META_LINE_RE.exec(line);
          if (mm && /^(tone(?:\s+gốc)?|giọng|key)$/i.test(mm[1].trim())) {
            return line.replace(mm[2], (fullVal) => {
              const tok = fullVal.trim().split(/\s+/)[0];
              const p = parseChordSymbol(tok);
              return p ? fullVal.replace(tok, transposeSingleChord(tok, shift, preferFlats)) : fullVal;
            });
          }
          return line;
        }
        if (SECTION_LINE_RE.test(line)) return line;

        if (/\[[^\]]+\]/.test(line)) {
          return line.replace(/\[([^\]]+)\]/g, (full, inner) => {
            const p = parseChordSymbol(inner);
            if (!p) return full;
            return `[${transposeSingleChord(inner, shift, preferFlats)}]`;
          });
        }

        if (!isPlainChordLine(line)) return line;

        return line.replace(CHORD_INLINE_SCAN_RE, (tok) => {
          const p = parseChordSymbol(tok);
          return p ? transposeSingleChord(tok, shift, preferFlats) : tok;
        });
      })
      .join('\n');
  }

  const SUPER_EASY_OPEN = new Set([
    'C', 'G', 'D', 'A', 'E', 'Am', 'Em', 'Dm',
    'A7', 'E7', 'D7', 'G7', 'Cmaj7', 'Fmaj7', 'Am7', 'Em7',
    'Cadd9', 'Dsus2', 'Dsus4', 'Asus2', 'Asus4'
  ]);
  const MODERATE_CHORDS = new Set(['F', 'B7', 'C7', 'Dm7', 'Bm7', 'Gmaj7', 'Amaj7', 'Esus4']);

  function suggestCapoPositions(uniqueChords, keyRootPc, keyMode) {
    const chords = Array.isArray(uniqueChords) && uniqueChords.length ? uniqueChords : [];
    const results = [];

    for (let capo = 0; capo <= 7; capo += 1) {
      const shapeKeyPc = ((keyRootPc - capo) % 12 + 12) % 12;
      const shapePrefFlats = Data ? Data.shouldPreferFlatsForKey(shapeKeyPc, keyMode) : false;
      const shapeKeyNote = shapePrefFlats ? NOTE_FLAT[shapeKeyPc] : NOTE_SHARP[shapeKeyPc];
      const shapeKeySymbol = shapeKeyNote + (keyMode === 'minor' ? 'm' : '');

      let score = 0;
      let easyCount = 0;
      const shapeChords = chords.map((sym) => {
        const tr = transposeSingleChord(sym, 12 - capo, shapePrefFlats);
        const base = tr.split('/')[0];
        if (SUPER_EASY_OPEN.has(base)) {
          score += 3.0;
          easyCount += 1;
        } else if (MODERATE_CHORDS.has(base)) {
          score += 1.0;
        } else {
          score -= 2.4;
        }
        return tr;
      });

      // Bonus if shape key is one of the 5 guitar C-A-G-E-D open families (or Em/Am/Dm)
      const openMajorKeys = new Set([0, 7, 2, 9, 4]); // C, G, D, A, E
      const openMinorKeys = new Set([9, 4, 2]); // Am, Em, Dm
      if ((keyMode === 'major' && openMajorKeys.has(shapeKeyPc)) || (keyMode === 'minor' && openMinorKeys.has(shapeKeyPc))) {
        score += 2.2;
      }

      // Slight penalty for high capo frets so Capo 0 wins if song is already open-chord friendly
      score -= capo * 0.25;

      results.push({
        capo,
        score: Number(score.toFixed(2)),
        easyRatio: chords.length ? Number((easyCount / chords.length).toFixed(2)) : 1,
        shapeKeyPc,
        shapeKeySymbol,
        shapeChords
      });
    }

    results.sort((a, b) => b.score - a.score || a.capo - b.capo);
    return results.slice(0, 4);
  }

  function analyzeChordText(text) {
    const sheet = parseHopAmChuanSheet(text);
    const tokens = extractChordsFromText(text);
    if (tokens.length === 0) {
      return {
        ok: false,
        tokens: [],
        uniqueChords: [],
        key: null,
        relativeKey: null,
        keyCandidates: [],
        analyzedChords: [],
        capoSuggestions: [],
        diatonicChords: [],
        sheet
      };
    }

    // Build synthetic chroma + event list from parsed text chords
    const avgChroma = new Float32Array(12);
    const avgBassChroma = new Float32Array(12);
    const events = tokens.map((tok, idx) => {
      const weight = idx === 0 || idx === tokens.length - 1 ? 1.35 : 1.0;
      const specIntervals =
        tok.suffix === 'm' || tok.suffix === 'm7'
          ? [0, 3, 7]
          : tok.suffix === 'dim'
          ? [0, 3, 6]
          : tok.suffix === 'sus2'
          ? [0, 2, 7]
          : tok.suffix === 'sus4'
          ? [0, 5, 7]
          : [0, 4, 7];

      specIntervals.forEach((iv, iPos) => {
        avgChroma[(tok.rootPc + iv) % 12] += weight * (iPos === 0 ? 1.2 : 1.0);
      });
      avgBassChroma[tok.rootPc] += weight;

      return {
        rootPc: tok.rootPc,
        suffix: tok.suffix,
        symbol: tok.symbol,
        durationSec: 1.0
      };
    });

    l2Normalize(avgChroma);
    l2Normalize(avgBassChroma);

    const keyInfo = detectKeyFromChromaAndChords(avgChroma, avgBassChroma, events);

    const uniqueChords = [];
    const seen = new Set();
    const analyzedChords = tokens.map((tok) => {
      if (!seen.has(tok.symbol)) {
        seen.add(tok.symbol);
        uniqueChords.push(tok.symbol);
      }
      const rf = getRomanAndFunction(tok.rootPc, tok.suffix, keyInfo.key.rootPc, keyInfo.key.mode);
      const resolved = Data ? Data.resolveChordForSymbol(tok.symbol) : { id: tok.symbol };
      return {
        symbol: tok.symbol,
        chordId: resolved.id,
        rootPc: tok.rootPc,
        suffix: tok.suffix,
        roman: rf.roman,
        functionRole: rf.functionRole,
        inKey: rf.inKey
      };
    });

    const capoSuggestions = suggestCapoPositions(uniqueChords, keyInfo.key.rootPc, keyInfo.key.mode);
    const diatonicInfo = Data ? Data.getKeyDiatonicChords(keyInfo.key.rootPc, keyInfo.key.mode) : null;

    return {
      ok: true,
      tokens,
      uniqueChords,
      key: keyInfo.key,
      relativeKey: keyInfo.relativeKey,
      keyCandidates: keyInfo.candidates,
      analyzedChords,
      capoSuggestions,
      diatonicChords: diatonicInfo ? diatonicInfo.chords : [],
      harmonicV7: diatonicInfo ? diatonicInfo.harmonicV7 : null,
      sheet
    };
  }

  // ==================== BUILT-IN SYNTHESIZED DEMO SONGS ====================
  const DEMO_SONGS = [
    {
      id: 'demo_pop_g',
      titleVi: 'Pop Acoustic — Tone Sol Trưởng (G–D–Em–C)',
      titleEn: 'Pop Acoustic — G Major (G–D–Em–C)',
      chords: ['G', 'D', 'Em', 'C', 'G', 'D', 'C', 'G'],
      expectedKey: 'G',
      bpm: 96
    },
    {
      id: 'demo_vpop_c',
      titleVi: 'Ballad Canon — Tone Đô Trưởng (C–G–Am–Em–F–C–Dm–G)',
      titleEn: 'Canon Ballad — C Major (C–G–Am–Em–F–C–Dm–G)',
      chords: ['C', 'G', 'Am', 'Em', 'F', 'C', 'Dm', 'G'],
      expectedKey: 'C',
      bpm: 86
    },
    {
      id: 'demo_ballad_am',
      titleVi: 'Ballad Trữ Tình — Tone La Thứ (Am–F–C–G–Dm–E7–Am)',
      titleEn: 'Minor Ballad — A Minor (Am–F–C–G–Dm–E7–Am)',
      chords: ['Am', 'F', 'C', 'G', 'Dm', 'E7', 'Am', 'Am'],
      expectedKey: 'Am',
      bpm: 84
    },
    {
      id: 'demo_capo_eb',
      titleVi: 'Tone Cao Cần Capo — Eb Major (Eb–Bb–Cm–Ab)',
      titleEn: 'Capo Friendly — Eb Major (Eb–Bb–Cm–Ab)',
      chords: ['Eb', 'Bb', 'Cm', 'Ab', 'Eb', 'Bb', 'Ab', 'Eb'],
      expectedKey: 'Eb',
      bpm: 92
    }
  ];

  function synthesizeDemoAudio(chords, bpm, sampleRate) {
    const sr = sampleRate || 22050;
    const tempo = bpm || 92;
    const barDur = (60 / tempo) * 4;
    const totalDur = chords.length * barDur + 0.35;
    const totalSamples = Math.floor(totalDur * sr);
    const out = new Float32Array(totalSamples);
    const tuningMidi = Data ? Data.TUNINGS.standard.midi : [40, 45, 50, 55, 59, 64];

    const pluckCache = new Map();
    const noteDur = Math.min(2.1, barDur * 0.72);
    const getPluck = (midi) => {
      if (pluckCache.has(midi)) return pluckCache.get(midi);
      const freq = 440 * Math.pow(2, (midi - 69) / 12);
      const buf = AudioMod
        ? AudioMod.synthesizeKarplusStrongSamples(freq, sr, noteDur, 'acoustic', midi * 73 + 17)
        : new Float32Array(Math.floor(sr * noteDur));
      pluckCache.set(midi, buf);
      return buf;
    };

    const fadeSamples = Math.max(1, Math.floor(sr * 0.04));
    const mixStrum = (frets, startTimeSec, barEndTimeSec, gain) => {
      const barEndIdx = Math.min(totalSamples, Math.floor(barEndTimeSec * sr));
      const fadeStartIdx = barEndIdx - fadeSamples;
      let stringOffset = 0;
      for (let s = 0; s < 6; s += 1) {
        if (frets[s] < 0) continue;
        const midi = tuningMidi[s] + frets[s];
        const buf = getPluck(midi);
        const startIdx = Math.floor((startTimeSec + stringOffset) * sr);
        const maxWrite = Math.min(buf.length, barEndIdx - startIdx);
        for (let i = 0; i < maxWrite; i += 1) {
          const sampleIdx = startIdx + i;
          const env = sampleIdx >= fadeStartIdx ? Math.max(0, (barEndIdx - sampleIdx) / fadeSamples) : 1;
          out[sampleIdx] += buf[i] * gain * env;
        }
        stringOffset += 0.018;
      }
    };

    chords.forEach((cid, barIdx) => {
      const chord = Data ? Data.resolveChordForSymbol(cid) : { voicings: [{ frets: [-1, 3, 2, 0, 1, 0] }] };
      const frets = chord.voicings[0].frets;
      const barStart = barIdx * barDur;
      const barEnd = (barIdx + 1) * barDur;
      const beatSec = 60 / tempo;

      mixStrum(frets, barStart, barEnd, 0.42);
      mixStrum(frets, barStart + beatSec, barEnd, 0.24);
      mixStrum(frets, barStart + beatSec * 2, barEnd, 0.34);
      mixStrum(frets, barStart + beatSec * 3, barEnd, 0.25);
    });

    // Soft limiter / normalization
    let pk = 0;
    for (let i = 0; i < out.length; i += 1) {
      const av = Math.abs(out[i]);
      if (av > pk) pk = av;
    }
    if (pk > 0.001) {
      const scale = 0.85 / pk;
      for (let i = 0; i < out.length; i += 1) {
        out[i] *= scale;
      }
    }

    return { samples: out, sampleRate: sr, durationSec: totalDur };
  }

  // ==================== LIVE MICROPHONE & TAB AUDIO CHORD/KEY LISTENER ====================
  class LiveSongListener {
    constructor(opts) {
      this.opts = opts || {};
      this.ctx = null;
      this.stream = null;
      this.source = null;
      this.analyser = null;
      this.scriptNode = null;
      this.silentGain = null;
      this.timeBuf = null;
      this.fftSize = 8192;
      this.reBuf = new Float32Array(this.fftSize);
      this.imBuf = new Float32Array(this.fftSize);
      this.magBuf = new Float32Array((this.fftSize >> 1) + 1);
      this.isRunning = false;
      this.sourceKind = 'mic';
      this.timerId = null;
      this.maxRecordedSec = 240;
      this.resetHistory();
    }

    resetHistory() {
      this.accumChroma = new Float32Array(12);
      this.accumBass = new Float32Array(12);
      this.chordHistory = [];
      this.recentScores = [];
      this.currentChord = null;
      this.currentKeyInfo = null;
      this.lastChroma = new Float32Array(12);
      this.lastBass = new Float32Array(12);
      this.recordedChunks = [];
      this.recordedSamples = 0;
      this.recordedSec = 0;
      this.noiseFloor = 0.004;
      this.currentChordIdx = -1;
      this.pendingChordIdx = -1;
      this.pendingChordHits = 0;
    }

    async _attachStream(stream, sourceKind) {
      try {
        this.stream = stream;
        this.sourceKind = sourceKind === 'tab' ? 'tab' : 'mic';
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioCtx();
        if (this.ctx.state === 'suspended') {
          await this.ctx.resume();
        }
        this.source = this.ctx.createMediaStreamSource(this.stream);
        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = this.fftSize;
        this.timeBuf = new Float32Array(this.fftSize);
        this.source.connect(this.analyser);

        // Optional silent ScriptProcessor tap for downsampled 11025 Hz recording
        try {
          if (typeof this.ctx.createScriptProcessor === 'function') {
            this.scriptNode = this.ctx.createScriptProcessor(4096, 1, 1);
            this.silentGain = this.ctx.createGain();
            this.silentGain.gain.value = 0;
            this.scriptNode.onaudioprocess = (ev) => {
              if (!this.isRunning || this.recordedSec >= this.maxRecordedSec) return;
              const input = ev.inputBuffer.getChannelData(0);
              const ds = downsampleToMono([input], this.ctx.sampleRate, 11025);
              this.recordedChunks.push(ds);
              this.recordedSamples += ds.length;
              this.recordedSec = this.recordedSamples / 11025;
            };
            this.source.connect(this.scriptNode);
            this.scriptNode.connect(this.silentGain);
            this.silentGain.connect(this.ctx.destination);
          }
        } catch (_) {
          this.scriptNode = null;
          this.silentGain = null;
        }

        this.stream.getTracks().forEach((tr) => {
          tr.onended = () => {
            if (this.isRunning) this.stop();
          };
        });

        this.isRunning = true;
        this._emitStatus(
          'listening',
          this.sourceKind === 'tab'
            ? 'Capturing tab audio — play the YouTube video to detect chords & key.'
            : 'Listening — play chords or music near your microphone.'
        );
        this.timerId = setInterval(() => this._step(), 180);
        return true;
      } catch (_) {
        this.stop();
        this._emitStatus('unavailable', 'Audio input unavailable or permission denied.');
        return false;
      }
    }

    async start() {
      if (this.isRunning) return true;
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        this._emitStatus('unavailable', 'Microphone API unavailable in this browser context.');
        return false;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false
          }
        });
        return await this._attachStream(stream, 'mic');
      } catch (_) {
        this.stop();
        this._emitStatus('unavailable', 'Microphone access denied or unavailable.');
        return false;
      }
    }

    async startTabAudio() {
      if (this.isRunning) return true;
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getDisplayMedia !== 'function'
      ) {
        this._emitStatus('unavailable', 'Tab audio capture is not supported in this browser.');
        return false;
      }

      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false
          },
          preferCurrentTab: true,
          systemAudio: 'include'
        });

        if (!stream.getAudioTracks || stream.getAudioTracks().length === 0) {
          stream.getTracks().forEach((tr) => {
            try {
              tr.stop();
            } catch (_) {}
          });
          this._emitStatus('no_audio_track', 'No audio track was shared. Please check "Also share tab audio".');
          return false;
        }
        return await this._attachStream(stream, 'tab');
      } catch (_) {
        this.stop();
        this._emitStatus('unavailable', 'Tab audio sharing was canceled or denied.');
        return false;
      }
    }

    getRecordedAudio() {
      const merged = new Float32Array(this.recordedSamples);
      let offset = 0;
      for (let i = 0; i < this.recordedChunks.length; i += 1) {
        const chunk = this.recordedChunks[i];
        merged.set(chunk, offset);
        offset += chunk.length;
      }
      return {
        samples: merged,
        sampleRate: 11025,
        durationSec: Number((this.recordedSamples / 11025).toFixed(2))
      };
    }

    stop() {
      this.isRunning = false;
      if (this.timerId !== null) {
        clearInterval(this.timerId);
        this.timerId = null;
      }
      if (this.scriptNode) {
        try {
          this.scriptNode.onaudioprocess = null;
          this.scriptNode.disconnect();
        } catch (_) {}
        this.scriptNode = null;
      }
      if (this.silentGain) {
        try {
          this.silentGain.disconnect();
        } catch (_) {}
        this.silentGain = null;
      }
      if (this.source) {
        try {
          this.source.disconnect();
        } catch (_) {}
        this.source = null;
      }
      if (this.stream) {
        this.stream.getTracks().forEach((tr) => {
          try {
            tr.onended = null;
            tr.stop();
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
      this._emitStatus('idle', 'Audio listener stopped.');
    }

    _emitStatus(state, message) {
      if (typeof this.opts.onStatus === 'function') {
        this.opts.onStatus(state, message);
      }
    }

    _computeCapoSuggestions() {
      if (!this.currentKeyInfo || !this.currentKeyInfo.key || !this.chordHistory.length) return [];
      const unique = [];
      const seen = new Set();
      this.chordHistory.forEach((h) => {
        if (!seen.has(h.symbol)) {
          seen.add(h.symbol);
          unique.push(h.symbol);
        }
      });
      return suggestCapoPositions(unique, this.currentKeyInfo.key.rootPc, this.currentKeyInfo.key.mode);
    }

    _step() {
      if (!this.isRunning || !this.analyser || !this.ctx) return;
      this.analyser.getFloatTimeDomainData(this.timeBuf);
      let sumSq = 0;
      for (let i = 0; i < this.timeBuf.length; i += 1) {
        sumSq += this.timeBuf[i] * this.timeBuf[i];
      }
      const rms = Math.sqrt(sumSq / this.timeBuf.length);
      // Adaptive noise floor: slowly tracks quiet background level
      if (rms < this.noiseFloor * 1.8) {
        this.noiseFloor = this.noiseFloor * 0.92 + rms * 0.08;
      } else {
        this.noiseFloor = Math.max(0.0025, this.noiseFloor * 0.995 + rms * 0.005);
      }
      const silenceGate = Math.max(0.006, Math.min(0.035, this.noiseFloor * 2.2));
      if (rms < silenceGate) {
        if (typeof this.opts.onUpdate === 'function') {
          this.opts.onUpdate({
            silent: true,
            sourceKind: this.sourceKind,
            recordedSec: this.recordedSec,
            chroma: Array.from(this.lastChroma),
            bassChroma: Array.from(this.lastBass),
            currentChord: this.currentChord,
            keyInfo: this.currentKeyInfo,
            chordHistory: this.chordHistory.slice(),
            capoSuggestions: this._computeCapoSuggestions()
          });
        }
        return;
      }

      computeMagnitudeSpectrum(this.timeBuf, this.fftSize, this.reBuf, this.imBuf, this.magBuf);
      const { fullChroma, bassChroma } = computeFrameChroma(this.magBuf, this.ctx.sampleRate, this.fftSize);
      this.lastChroma = fullChroma;
      this.lastBass = bassChroma;

      for (let c = 0; c < 12; c += 1) {
        this.accumChroma[c] += fullChroma[c] * rms;
        this.accumBass[c] += bassChroma[c] * rms;
      }

      const scores = scoreFrameAgainstTemplates(fullChroma, bassChroma, null);
      this.recentScores.push(scores);
      if (this.recentScores.length > 4) this.recentScores.shift();

      let bestIdx = 0;
      let bestVal = -Infinity;
      let currVal = -Infinity;
      for (let c = 0; c < NUM_CHORDS; c += 1) {
        let avgS = 0;
        for (let r = 0; r < this.recentScores.length; r += 1) {
          avgS += this.recentScores[r][c];
        }
        avgS /= this.recentScores.length;
        if (c === this.currentChordIdx) currVal = avgS;
        if (avgS > bestVal) {
          bestVal = avgS;
          bestIdx = c;
        }
      }

      // Stability hysteresis: switch chord only if clearly stronger (+0.075) or confirmed on 2 consecutive steps
      let chosenIdx = bestIdx;
      let chosenVal = bestVal;
      if (this.currentChordIdx >= 0 && bestIdx !== this.currentChordIdx) {
        if (bestVal - currVal >= 0.075) {
          this.currentChordIdx = bestIdx;
          this.pendingChordIdx = -1;
          this.pendingChordHits = 0;
        } else {
          if (this.pendingChordIdx === bestIdx) {
            this.pendingChordHits += 1;
          } else {
            this.pendingChordIdx = bestIdx;
            this.pendingChordHits = 1;
          }
          if (this.pendingChordHits >= 2) {
            this.currentChordIdx = bestIdx;
            this.pendingChordIdx = -1;
            this.pendingChordHits = 0;
          } else {
            chosenIdx = this.currentChordIdx;
            chosenVal = currVal;
          }
        }
      } else {
        this.currentChordIdx = bestIdx;
        this.pendingChordIdx = -1;
        this.pendingChordHits = 0;
      }

      const tmpl = CHORD_TEMPLATES[chosenIdx];
      this.currentChord = {
        symbol: tmpl.symbol,
        rootPc: tmpl.rootPc,
        suffix: tmpl.suffix,
        quality: tmpl.quality,
        confidence: Math.max(0, Math.min(1, chosenVal))
      };

      const lastHist = this.chordHistory[this.chordHistory.length - 1];
      if (!lastHist || lastHist.symbol !== tmpl.symbol) {
        this.chordHistory.push({
          symbol: tmpl.symbol,
          rootPc: tmpl.rootPc,
          suffix: tmpl.suffix,
          durationSec: 1
        });
        if (this.chordHistory.length > 32) this.chordHistory.shift();
      } else {
        lastHist.durationSec += 0.18;
      }

      const normC = new Float32Array(this.accumChroma);
      const normB = new Float32Array(this.accumBass);
      l2Normalize(normC);
      l2Normalize(normB);
      this.currentKeyInfo = detectKeyFromChromaAndChords(normC, normB, this.chordHistory);

      if (typeof this.opts.onUpdate === 'function') {
        this.opts.onUpdate({
          silent: false,
          sourceKind: this.sourceKind,
          recordedSec: this.recordedSec,
          chroma: Array.from(fullChroma),
          bassChroma: Array.from(bassChroma),
          currentChord: this.currentChord,
          keyInfo: this.currentKeyInfo,
          chordHistory: this.chordHistory.slice(),
          capoSuggestions: this._computeCapoSuggestions()
        });
      }
    }
  }

  const exported = {
    fftRadix2,
    computeMagnitudeSpectrum,
    applyLowPassBiquad4thOrder,
    downsampleToMono,
    estimateTuningOffsetSemitones,
    applyTemporalMedianChroma,
    computeFrameChroma,
    CQT_FMIN,
    CQT_OCTAVES,
    CQT_BINS_PER_OCTAVE,
    CQT_NUM_BINS,
    getCQTKernel,
    computeCQTFrame,
    computeChromaFromCQT,
    CHORD_TEMPLATES,
    EXTENDED_CHORD_TEMPLATES,
    getTemplatesForVocabulary,
    trackBeats,
    extractCQTFeatures,
    analyzeAudioSamples,
    detectKeyFromChromaAndChords,
    estimateTempo,
    computeWaveformPeaks,
    parseYouTubeUrl,
    cleanSongTitleForSearch,
    buildHopAmChuanSearchUrl,
    parseHopAmChuanUrl,
    parseHopAmChuanSheet,
    parseChordSymbol,
    extractChordsFromText,
    analyzeChordText,
    transposeSingleChord,
    transposeChordText,
    suggestCapoPositions,
    getRomanAndFunction,
    DEMO_SONGS,
    synthesizeDemoAudio,
    LiveSongListener
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
  if (rootScope) {
    rootScope.FretCraftAnalyzer = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
