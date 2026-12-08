(function (rootScope) {
  'use strict';

  const DEFAULT_ORT_CDN = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/ort.min.js';
  const DEFAULT_WASM_CDN = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';

  // Exact BTC-ISMIR19 170-class quality ordering (12 roots x 14 qualities = 168, plus X=168, N=169)
  // From BTC-ISMIR19/utils/mir_eval_modules.py:
  // ['min', 'maj', 'dim', 'aug', 'min6', 'maj6', 'min7', 'minmaj7', 'maj7', '7', 'dim7', 'hdim7', 'sus2', 'sus4']
  const BTC_170_QUALITIES = [
    'm',    // 0: min
    '',     // 1: maj
    'dim',  // 2: dim
    'aug',  // 3: aug
    'm',    // 4: min6 -> m
    '',     // 5: maj6 -> maj
    'm7',   // 6: min7
    'm',    // 7: minmaj7 -> m
    'maj7', // 8: maj7
    '7',    // 9: 7
    'dim',  // 10: dim7 -> dim
    'dim',  // 11: hdim7 -> dim
    'sus2', // 12: sus2
    'sus4'  // 13: sus4
  ];

  function softmaxInPlace(arr, offset, len) {
    let maxV = -Infinity;
    for (let i = 0; i < len; i += 1) {
      const v = arr[offset + i];
      if (v > maxV) maxV = v;
    }
    let sum = 0;
    for (let i = 0; i < len; i += 1) {
      const e = Math.exp(arr[offset + i] - maxV);
      arr[offset + i] = e;
      sum += e;
    }
    if (sum > 1e-12) {
      for (let i = 0; i < len; i += 1) {
        arr[offset + i] /= sum;
      }
    }
  }

  /**
   * Maps a single frame of model probabilities/logits (length C) into the target
   * FretCraft template score vector (length templates.length + 1).
   */
  function mapModelFrameToTemplateScores(logitsOrProbs, offset, numClasses, templates) {
    const numCh = templates.length;
    const stateNone = numCh;
    const out = new Float32Array(numCh + 1);

    // Copy slice and convert logits to probabilities via softmax
    const probs = new Float32Array(numClasses);
    for (let i = 0; i < numClasses; i += 1) {
      probs[i] = logitsOrProbs[offset + i];
    }
    softmaxInPlace(probs, 0, numClasses);

    // Direct 1-to-1 match with FretCraft template space (37 or 121)
    if (numClasses === numCh + 1) {
      out.set(probs);
      return out;
    }

    // Build quick lookup: "rootPc:suffix" -> template index
    const lookup = new Map();
    for (let c = 0; c < numCh; c += 1) {
      lookup.set(`${templates[c].rootPc}:${templates[c].suffix}`, c);
    }

    if (numClasses === 25) {
      // Exact BTC-ISMIR19 25-class interleaved ordering: ['C', 'C:min', 'C#', 'C#:min', ..., 'B', 'B:min', 'N']
      for (let pc = 0; pc < 12; pc += 1) {
        const majIdx = lookup.get(`${pc}:`);
        const minIdx = lookup.get(`${pc}:m`);
        if (majIdx !== undefined) out[majIdx] = probs[pc * 2];
        if (minIdx !== undefined) out[minIdx] = probs[pc * 2 + 1];
      }
      out[stateNone] = probs[24];
      return out;
    }

    if (numClasses === 170) {
      // BTC 170-class: 12 roots x 14 qualities + X (168) + N (169)
      for (let pc = 0; pc < 12; pc += 1) {
        for (let q = 0; q < 14; q += 1) {
          const p = probs[pc * 14 + q];
          const mappedSuffix = BTC_170_QUALITIES[q];
          let idx = lookup.get(`${pc}:${mappedSuffix}`);
          if (idx === undefined) {
            // Fall back to base Major/Minor triad when running in 'standard' 36-chord mode
            const fallbackSuffix = mappedSuffix === 'm7' || mappedSuffix === 'dim' ? 'm' : '';
            idx = lookup.get(`${pc}:${fallbackSuffix}`);
          }
          if (idx !== undefined) {
            out[idx] += p;
          }
        }
      }
      out[stateNone] = (probs[168] || 0) + (probs[169] || 0);
      return out;
    }

    // Generic fallback: copy overlapping classes and put remainder in N
    const copyLen = Math.min(numClasses - 1, numCh);
    for (let i = 0; i < copyLen; i += 1) out[i] = probs[i];
    out[stateNone] = probs[numClasses - 1] || 0.05;
    return out;
  }

  /**
   * Z-score normalizes a [T, 144] CQT log-magnitude sequence into a flat Float32Array.
   */
  function normalizeCQTSequence(cqtLogFrames, numBins) {
    const T = cqtLogFrames.length;
    const F = numBins || 144;
    const flat = new Float32Array(T * F);
    let sum = 0;
    for (let t = 0; t < T; t += 1) {
      const row = cqtLogFrames[t];
      const base = t * F;
      for (let b = 0; b < F; b += 1) {
        const v = b < row.length ? row[b] : -12;
        flat[base + b] = v;
        sum += v;
      }
    }
    const total = Math.max(1, T * F);
    const mean = sum / total;
    let varSum = 0;
    for (let i = 0; i < flat.length; i += 1) {
      const d = flat[i] - mean;
      varSum += d * d;
    }
    const std = Math.sqrt(varSum / total) + 1e-6;
    for (let i = 0; i < flat.length; i += 1) {
      flat[i] = (flat[i] - mean) / std;
    }
    return flat;
  }

  class OnnxChordEngine {
    constructor(opts) {
      this.opts = opts || {};
      this.ort = null;
      this.session = null;
      this.provider = 'none';
      this.modelLabel = '';
      this.inputName = '';
      this.outputName = '';
      this.chunkFrames = 108; // BTC standard 108-frame (~10s) temporal window
      this.numCqtBins = 144;
      this.isLoaded = false;
    }

    async ensureOrt(ortScriptUrl, wasmBaseUrl) {
      if (this.ort) return this.ort;
      if (rootScope && rootScope.ort) {
        this.ort = rootScope.ort;
      } else if (typeof importScripts === 'function') {
        importScripts(ortScriptUrl || DEFAULT_ORT_CDN);
        this.ort = rootScope.ort || self.ort;
      } else if (typeof document !== 'undefined') {
        await new Promise((resolve, reject) => {
          const s = document.createElement('script');
          s.src = ortScriptUrl || DEFAULT_ORT_CDN;
          s.async = true;
          s.onload = resolve;
          s.onerror = () => reject(new Error('Failed to load onnxruntime-web from CDN'));
          document.head.appendChild(s);
        });
        this.ort = window.ort;
      } else {
        throw new Error('onnxruntime-web is not available in this environment');
      }

      if (!this.ort) throw new Error('onnxruntime-web loaded but global `ort` was not found');
      // GitHub Pages compatible settings: single-thread WASM SIMD (no COOP/COEP SharedArrayBuffer needed)
      if (this.ort.env && this.ort.env.wasm) {
        this.ort.env.wasm.numThreads = 1;
        this.ort.env.wasm.simd = true;
        this.ort.env.wasm.wasmPaths = wasmBaseUrl || DEFAULT_WASM_CDN;
      }
      return this.ort;
    }

    async loadModel(urlOrBuffer, label) {
      const ort = await this.ensureOrt(this.opts.ortScriptUrl, this.opts.wasmBaseUrl);
      let source;
      if (urlOrBuffer instanceof ArrayBuffer) {
        source = new Uint8Array(urlOrBuffer);
      } else if (urlOrBuffer instanceof Uint8Array) {
        source = urlOrBuffer;
      } else if (typeof urlOrBuffer === 'string') {
        const resp = await fetch(urlOrBuffer);
        if (!resp.ok) {
          throw new Error(`HTTP ${resp.status} while fetching ${urlOrBuffer}`);
        }
        source = new Uint8Array(await resp.arrayBuffer());
      } else {
        throw new Error('Invalid ONNX model source');
      }

      let session = null;
      let provider = 'wasm';
      const hasWebGpu = typeof navigator !== 'undefined' && Boolean(navigator.gpu);
      const tryProviders = hasWebGpu ? [['webgpu', 'wasm'], ['wasm']] : [['wasm']];

      let lastErr = null;
      for (let i = 0; i < tryProviders.length; i += 1) {
        try {
          session = await ort.InferenceSession.create(source, {
            executionProviders: tryProviders[i],
            graphOptimizationLevel: 'all'
          });
          provider = tryProviders[i][0];
          break;
        } catch (err) {
          lastErr = err;
        }
      }
      if (!session) {
        throw lastErr || new Error('Unable to initialize ONNX InferenceSession');
      }

      this.session = session;
      this.provider = provider;
      this.modelLabel = label || (typeof urlOrBuffer === 'string' ? urlOrBuffer.split('/').pop() : 'local.onnx');
      this.inputName = session.inputNames[0];
      this.outputName = session.outputNames[0];
      this.isLoaded = true;

      return {
        ok: true,
        provider: this.provider,
        modelLabel: this.modelLabel,
        inputNames: session.inputNames,
        outputNames: session.outputNames
      };
    }

    unload() {
      this.session = null;
      this.isLoaded = false;
      this.provider = 'none';
      this.modelLabel = '';
    }

    /**
     * Runs batched ONNX inference over [T, 144] log-CQT frames and returns
     * per-frame template score vectors compatible with FretCraftAnalyzer.analyzeAudioSamples.
     */
    async scoreCQTFrames(cqtLogFrames, templates) {
      if (!this.isLoaded || !this.session || !this.ort) {
        throw new Error('ONNX model is not loaded');
      }
      const T = cqtLogFrames.length;
      const F = this.numCqtBins;
      const flat = normalizeCQTSequence(cqtLogFrames, F);
      const frameScores = new Array(T);
      const chunkLen = this.chunkFrames;

      for (let start = 0; start < T; start += chunkLen) {
        const validLen = Math.min(chunkLen, T - start);
        const chunkBuf = new Float32Array(chunkLen * F);
        chunkBuf.set(flat.subarray(start * F, (start + validLen) * F), 0);

        const tensor = new this.ort.Tensor('float32', chunkBuf, [1, chunkLen, F]);
        const feeds = {};
        feeds[this.inputName] = tensor;
        const results = await this.session.run(feeds);
        const outTensor = results[this.outputName];
        const outData = outTensor.data;
        const dims = outTensor.dims;
        const numClasses = dims[dims.length - 1];

        for (let i = 0; i < validLen; i += 1) {
          frameScores[start + i] = mapModelFrameToTemplateScores(outData, i * numClasses, numClasses, templates);
        }
      }

      return frameScores;
    }
  }

  const exported = {
    DEFAULT_ORT_CDN,
    DEFAULT_WASM_CDN,
    BTC_170_QUALITIES,
    mapModelFrameToTemplateScores,
    normalizeCQTSequence,
    OnnxChordEngine
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
  if (rootScope) {
    rootScope.FretCraftOnnxEngine = exported;
  }
})(typeof self !== 'undefined' ? self : typeof window !== 'undefined' ? window : globalThis);
