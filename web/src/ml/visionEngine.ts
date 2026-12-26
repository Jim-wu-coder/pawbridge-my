import * as ort from 'onnxruntime-web/wasm';
import type { CanvasAnalysisMetrics } from '../types';

export interface VisionManifest {
  schema_version: string;
  enabled: boolean;
  onnx_file: string;
  size_bytes: number;
  backbone: string;
  input_spec: {
    name: string;
    shape: [number, number, number, number];
    dtype: 'float32';
    norm: string;
    mean: [number, number, number];
    std: [number, number, number];
  };
  output_spec: {
    name: string;
    range: [number, number];
  };
  blend_weights: {
    vision_onnx: number;
    canvas_signals: number;
    metadata_onnx: number;
  };
}

export interface VisionEngineState {
  mode: 'pure-vision-onnx' | 'canvas+metadata';
  visionModelReady: boolean;
  backbone: string;
  sizeMb: number;
  lastVisionLatencyMs: number | null;
}

const DEFAULT_MEAN: [number, number, number] = [0.485, 0.456, 0.406];
const DEFAULT_STD: [number, number, number] = [0.229, 0.224, 0.225];

/**
 * Preprocess RGBA canvas pixel data into [1, 3, 224, 224] ImageNet-normalized NCHW float32 tensor.
 * Exact parity with `src/kaggle_train_pawpularity_vision_onnx.py` MobileNetV2-100 input spec.
 */
export function preprocessImageToCHW224(
  rgba: Uint8ClampedArray,
  srcWidth: number,
  srcHeight: number,
  mean: [number, number, number] = DEFAULT_MEAN,
  std: [number, number, number] = DEFAULT_STD
): Float32Array {
  const W = 224;
  const H = 224;
  const out = new Float32Array(3 * H * W);
  if (srcWidth <= 0 || srcHeight <= 0 || rgba.length < srcWidth * srcHeight * 4) {
    return out;
  }

  const plane = H * W;
  const scaleX = srcWidth / W;
  const scaleY = srcHeight / H;

  for (let y = 0; y < H; y++) {
    const sy = Math.min(srcHeight - 1, Math.floor((y + 0.5) * scaleY));
    for (let x = 0; x < W; x++) {
      const sx = Math.min(srcWidth - 1, Math.floor((x + 0.5) * scaleX));
      const idx = (sy * srcWidth + sx) * 4;
      const r = rgba[idx] / 255.0;
      const g = rgba[idx + 1] / 255.0;
      const b = rgba[idx + 2] / 255.0;
      const p = y * W + x;
      out[p] = (r - mean[0]) / std[0];
      out[plane + p] = (g - mean[1]) / std[1];
      out[2 * plane + p] = (b - mean[2]) / std[2];
    }
  }
  return out;
}

class PawVisionEngine {
  private manifest: VisionManifest | null = null;
  private visionSession: ort.InferenceSession | null = null;
  private initPromise: Promise<VisionEngineState> | null = null;
  private lastVisionLatencyMs: number | null = null;

  getState(): VisionEngineState {
    const ready = this.visionSession !== null;
    return {
      mode: ready ? 'pure-vision-onnx' : 'canvas+metadata',
      visionModelReady: ready,
      backbone: this.manifest?.backbone ?? 'mobilenetv2_100',
      sizeMb: this.manifest ? Number((this.manifest.size_bytes / (1024 * 1024)).toFixed(2)) : 2.81,
      lastVisionLatencyMs: this.lastVisionLatencyMs,
    };
  }

  /**
   * Checks `public/models/vision_manifest.json` (always HTTP 200 — zero 404 console/network noise!).
   * When `enabled: true` and `model_c_vision_int8.onnx` is present, loads the INT8 vision session once
   * via a shared `initPromise` so concurrent callers never race into fallback mode.
   */
  async initFromManifest(): Promise<VisionEngineState> {
    if (this.visionSession) return this.getState();
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      try {
        const baseUri = typeof document !== 'undefined' ? document.baseURI : window.location.href;
        const res = await fetch(new URL('./models/vision_manifest.json', baseUri).href);
        if (!res.ok) return this.getState();
        const manifest = (await res.json()) as VisionManifest;
        this.manifest = manifest;

        if (manifest.enabled && manifest.onnx_file) {
          ort.env.wasm.wasmPaths = new URL('./ort/', baseUri).href;
          ort.env.wasm.numThreads = 1;
          ort.env.wasm.simd = true;
          this.visionSession = await ort.InferenceSession.create(
            new URL(`./models/${manifest.onnx_file}`, baseUri).href,
            {
              executionProviders: ['wasm'],
              graphOptimizationLevel: 'all',
              intraOpNumThreads: 1,
              interOpNumThreads: 1,
            }
          );
        }
      } catch (err) {
        // Graceful fallback to Canvas + Metadata ONNX
        console.warn('[visionEngine] Falling back to canvas+metadata:', err);
      }
      return this.getState();
    })();

    return this.initPromise;
  }

  /**
   * Direct runtime plug-in hook for dropping an INT8 vision ONNX ArrayBuffer without rebuild.
   */
  async loadCustomVisionBuffer(buffer: ArrayBuffer): Promise<VisionEngineState> {
    ort.env.wasm.wasmPaths = new URL('./ort/', typeof document !== 'undefined' ? document.baseURI : window.location.href).href;
    ort.env.wasm.numThreads = 1;
    this.visionSession = await ort.InferenceSession.create(buffer, {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
      intraOpNumThreads: 1,
      interOpNumThreads: 1,
    });
    return this.getState();
  }

  /**
   * Computes final Pawpularity Score (1-100):
   * - If INT8 MobileNetV2-100 ONNX is loaded: uses empirically optimal 100% pure INT8 Vision ONNX
   *   (1,416-JPEG Blind Holdout ablation: 18.28 pure vision vs 18.30 90/10 vs 19.77 naive 72/18/10 blend).
   *   HTML5 Canvas + 12-cue Ridge ONNX stay decoupled for instant photo-coaching tips & offline fallback.
   * - Otherwise: combines Metadata ONNX (base prior + directional cues) with calibrated HTML5 Canvas visual delta.
   */
  async scorePhoto(params: {
    rgba: Uint8ClampedArray;
    width: number;
    height: number;
    canvasMetrics: CanvasAnalysisMetrics;
    metadataOnnxScore: number;
  }): Promise<{
    finalScore: number;
    visionRawScore: number | null;
    canvasAdjustment: number;
    mode: 'pure-vision-onnx' | 'canvas+metadata';
    visionLatencyMs: number | null;
  }> {
    await this.initFromManifest();
    const { rgba, width, height, canvasMetrics, metadataOnnxScore } = params;

    if (this.visionSession) {
      const t0 = performance.now();
      const mean = this.manifest?.input_spec.mean ?? DEFAULT_MEAN;
      const std = this.manifest?.input_spec.std ?? DEFAULT_STD;
      const inputName = this.manifest?.input_spec.name ?? 'image';
      const outputName = this.manifest?.output_spec.name ?? 'pawpularity_score';

      const chw = preprocessImageToCHW224(rgba, width, height, mean, std);
      const tensor = new ort.Tensor('float32', chw, [1, 3, 224, 224]);
      const result = await this.visionSession.run({ [inputName]: tensor });
      const rawVision = Number(result[outputName]?.data[0] ?? Object.values(result)[0].data[0]);
      const visionScore = Math.max(1.0, Math.min(100.0, Number.isFinite(rawVision) ? rawVision : 38.0));
      this.lastVisionLatencyMs = Number((performance.now() - t0).toFixed(2));

      const w = this.manifest?.blend_weights ?? {
        vision_onnx: 1.0,
        canvas_signals: 0.0,
        metadata_onnx: 0.0,
      };
      const blended =
        w.vision_onnx * visionScore +
        w.canvas_signals * canvasMetrics.overallCanvasScore +
        w.metadata_onnx * metadataOnnxScore;

      return {
        finalScore: Math.max(1.0, Math.min(100.0, Number(blended.toFixed(1)))),
        visionRawScore: Number(visionScore.toFixed(1)),
        canvasAdjustment: Number((blended - metadataOnnxScore).toFixed(1)),
        mode: 'pure-vision-onnx',
        visionLatencyMs: this.lastVisionLatencyMs,
      };
    }

    // Hybrid Canvas + Metadata ONNX calibration (transparently explains visual lift around Model C baseline)
    const canvasDelta = (canvasMetrics.overallCanvasScore - 55.0) * 0.42;
    const combined = Math.max(1.0, Math.min(100.0, metadataOnnxScore + canvasDelta));
    return {
      finalScore: Number(combined.toFixed(1)),
      visionRawScore: null,
      canvasAdjustment: Number(canvasDelta.toFixed(1)),
      mode: 'canvas+metadata',
      visionLatencyMs: null,
    };
  }
}

export const visionEngine = new PawVisionEngine();
