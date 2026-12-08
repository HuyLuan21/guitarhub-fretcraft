#!/usr/bin/env python3
"""Convert a pretrained BTC (Bi-directional Transformer for Musical Chord Recognition)
PyTorch checkpoint into a compact ONNX model (optionally INT8 quantized) compatible
with FretCraft's browser ONNX/WASM chord engine (`js/onnx-chord-engine.js`).

Expected input tensor:  `cqt`   shape [1, 108, 144] float32 (z-normalized log-CQT, 6 octaves x 24 bins/oct)
Expected output tensor: `logits` shape [1, 108, 170] (large voca) or [1, 108, 25] (maj/min)

Usage:
    # 1. Clone BTC-ISMIR19 and install torch + onnx + onnxruntime:
    #    git clone https://github.com/jayg996/BTC-ISMIR19.git
    #    pip install torch onnx onnxruntime pyyaml
    # 2. Export & quantize for GitHub Pages (~5-12 MB):
    python3 tools/convert_btc_to_onnx.py \
        --btc-repo ./BTC-ISMIR19 \
        --checkpoint ./BTC-ISMIR19/test/btc_model_large_voca.pt \
        --voca large \
        --output ./models/btc_chord_170_int8.onnx \
        --quantize int8
"""

from __future__ import annotations

import argparse
import pathlib
import sys


def parse_args() -> argparse.Namespace:
    ap = argparse.ArgumentParser(description='Export BTC PyTorch checkpoint to FretCraft-compatible ONNX')
    ap.add_argument('--btc-repo', required=True, help='Path to cloned BTC-ISMIR19 repository')
    ap.add_argument('--checkpoint', required=True, help='Path to .pt checkpoint (btc_model.pt or btc_model_large_voca.pt)')
    ap.add_argument('--voca', choices=['standard', 'large'], default='large', help='standard=25 classes, large=170 classes')
    ap.add_argument('--output', default='models/btc_chord_int8.onnx', help='Output .onnx file path')
    ap.add_argument('--quantize', choices=['none', 'int8'], default='int8', help='Optional dynamic INT8 quantization')
    ap.add_argument('--opset', type=int, default=17, help='ONNX opset version (default 17)')
    return ap.parse_args()


def main() -> None:
    args = parse_args()
    btc_dir = pathlib.Path(args.btc_repo).resolve()
    ckpt_path = pathlib.Path(args.checkpoint).resolve()
    out_path = pathlib.Path(args.output).resolve()
    out_path.parent.mkdir(parents=True, exist_ok=True)

    if not btc_dir.exists():
        sys.exit(f'ERROR: BTC repo directory not found: {btc_dir}')
    if not ckpt_path.exists():
        sys.exit(f'ERROR: Checkpoint file not found: {ckpt_path}')

    sys.path.insert(0, str(btc_dir))

    try:
        import numpy as np
        if not hasattr(np, 'float'):
            np.float = float  # type: ignore[attr-defined]
        if not hasattr(np, 'int'):
            np.int = int  # type: ignore[attr-defined]
        import torch
        import torch.nn as nn
        import yaml
        from btc_model import BTC_model
    except ImportError as exc:
        sys.exit(
            f'ERROR: Missing dependency ({exc}). Install torch, onnx, onnxruntime, pyyaml '
            'and ensure --btc-repo points to BTC-ISMIR19.'
        )

    cfg_path = btc_dir / 'run_config.yaml'
    with open(cfg_path, 'r', encoding='utf-8') as fh:
        config_dict = yaml.safe_load(fh)
    model_cfg = dict(config_dict['model'])
    model_cfg['num_chords'] = 170 if args.voca == 'large' else 25

    model = BTC_model(config=model_cfg)
    state = torch.load(str(ckpt_path), map_location='cpu', weights_only=False)
    model.load_state_dict(state['model'] if isinstance(state, dict) and 'model' in state else state)
    model.eval()

    class BTCLogitsWrapper(nn.Module):
        def __init__(self, inner: nn.Module) -> None:
            super().__init__()
            self.inner = inner

        def forward(self, cqt: torch.Tensor) -> torch.Tensor:
            # self_attn_layers returns (features, weights_list); output_projection produces [B, T, num_chords] logits
            feat, _ = self.inner.self_attn_layers(cqt)
            logits = self.inner.output_layer.output_projection(feat)
            return logits

    wrapper = BTCLogitsWrapper(model)
    wrapper.eval()

    dummy_input = torch.randn(1, 108, 144, dtype=torch.float32)
    fp32_path = out_path.with_suffix('.fp32.onnx') if args.quantize == 'int8' else out_path

    print(f'Exporting BTC ({args.voca}, {model_cfg["num_chords"]} classes) -> {fp32_path} ...')
    export_kwargs = dict(
        input_names=['cqt'],
        output_names=['logits'],
        opset_version=args.opset,
        do_constant_folding=True,
    )
    import inspect
    if 'dynamo' in inspect.signature(torch.onnx.export).parameters:
        export_kwargs['dynamo'] = False
    torch.onnx.export(wrapper, dummy_input, str(fp32_path), **export_kwargs)

    if args.quantize == 'int8':
        try:
            from onnxruntime.quantization import QuantType, quantize_dynamic
        except ImportError:
            sys.exit('ERROR: onnxruntime quantization tools not installed (`pip install onnxruntime`).')

        print(f'Quantizing FP32 ONNX -> INT8 ({out_path}) ...')
        quantize_dynamic(
            model_input=str(fp32_path),
            model_output=str(out_path),
            weight_type=QuantType.QUInt8,
        )
        fp32_path.unlink(missing_ok=True)

    size_mb = out_path.stat().st_size / (1024 * 1024)
    print(f'Done! Saved {out_path} ({size_mb:.2f} MB) — ready for FretCraft GitHub Pages.')


if __name__ == '__main__':
    main()
