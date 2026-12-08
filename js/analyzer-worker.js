/* Web Worker for off-main-thread CQT + Beat-Sync + Harmonic Viterbi + Optional ONNX/WASM Chord Analysis */
/* eslint-disable no-restricted-globals */
importScripts('./music-data.js', './song-analyzer.js', './onnx-chord-engine.js');

const Analyzer = self.FretCraftAnalyzer;
const OnnxMod = self.FretCraftOnnxEngine;
const onnxEngine = OnnxMod ? new OnnxMod.OnnxChordEngine() : null;

self.onmessage = async (ev) => {
  const msg = ev.data || {};
  const id = msg.id;

  try {
    if (msg.type === 'load_onnx') {
      if (!onnxEngine) throw new Error('ONNX engine unavailable in worker');
      const info = await onnxEngine.loadModel(msg.source, msg.label);
      self.postMessage({ id, ok: true, type: 'load_onnx', info });
      return;
    }

    if (msg.type === 'unload_onnx') {
      if (onnxEngine) onnxEngine.unload();
      self.postMessage({ id, ok: true, type: 'unload_onnx' });
      return;
    }

    if (msg.type === 'analyze') {
      const channels = msg.channels || [];
      const sampleRate = msg.sampleRate || 22050;
      const options = Object.assign({}, msg.options || {});

      const feat = Analyzer.extractCQTFeatures(channels, sampleRate, options);
      let externalFrameScores = null;
      let engineName = 'cqt-dsp';

      if (options.useOnnx && onnxEngine && onnxEngine.isLoaded) {
        const templates = Analyzer.getTemplatesForVocabulary(options.vocabulary || 'standard');
        externalFrameScores = await onnxEngine.scoreCQTFrames(feat.btcCqtLogFrames || feat.cqtLogFrames, templates);
        engineName = `onnx-${onnxEngine.provider}`;
      }

      const result = Analyzer.analyzeAudioSamples(channels, sampleRate, Object.assign({}, options, {
        precomputedFeatures: feat,
        externalFrameScores,
        engineName
      }));

      self.postMessage({ id, ok: true, type: 'analyze', result });
      return;
    }

    self.postMessage({ id, ok: false, error: `Unknown worker message type: ${msg.type}` });
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      type: msg.type,
      error: err && err.message ? err.message : String(err)
    });
  }
};
