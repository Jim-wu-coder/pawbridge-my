import * as ort from 'onnxruntime-web/wasm';
import type {
  AntiAbuseDecision,
  AntiAbuseTelemetryInput,
  PawpularityRawFlags,
  RawAdoptionInput,
} from '../types';
import {
  extractAdoptionFeatures,
  extractPawpularityFeatures,
} from './featureExtractor';
import {
  combineAntiAbuseDecision,
  extractAntiAbuseFeatures,
} from './antiAbuseEngine';

// Exact Model C Ridge coefficients from feature_spec.json (safe fallback only if WASM unavailable)
const MODEL_C_INTERCEPT = 36.9584;
const MODEL_C_COEFS = [
  -0.7621, -1.5621, 0.2205, 0.6832, -0.8373, 0.9816, 1.8077, -0.0244, 0.1809,
  0.4499, 1.0105, -2.0077, 1.4161, -0.5722, 1.0217, -0.7611, 0.1755, -1.9182,
  0.1389, 0.7257,
];

export interface EngineStatus {
  ready: boolean;
  loading: boolean;
  backend: 'wasm-onnx' | 'fallback' | 'initializing';
  error: string | null;
  initLatencyMs: number;
  lastLatencyMs: number;
  loadedModels: string[];
}

export interface PredictionResult {
  value: number;
  latencyMs: number;
  backend: 'wasm-onnx' | 'fallback';
}

class PawBridgeOnnxEngine {
  private sessA: ort.InferenceSession | null = null;
  private sessC: ort.InferenceSession | null = null;
  private sessD: ort.InferenceSession | null = null;
  private initPromise: Promise<EngineStatus> | null = null;
  private status: EngineStatus = {
    ready: false,
    loading: false,
    backend: 'initializing',
    error: null,
    initLatencyMs: 0,
    lastLatencyMs: 0,
    loadedModels: [],
  };

  getStatus(): EngineStatus {
    return { ...this.status };
  }

  async init(): Promise<EngineStatus> {
    if (this.status.ready) return this.getStatus();
    if (this.initPromise) return this.initPromise;

    this.status.loading = true;
    const t0 = performance.now();

    this.initPromise = (async () => {
      try {
        // Guaranteed zero external CDN requests + universal GitHub Pages compatibility (no COOP/COEP)
        const baseUri = typeof document !== 'undefined' ? document.baseURI : window.location.href;
        ort.env.wasm.wasmPaths = new URL('./ort/', baseUri).href;
        ort.env.wasm.numThreads = 1;
        ort.env.wasm.simd = true;

        const sessionOptions: ort.InferenceSession.SessionOptions = {
          executionProviders: ['wasm'],
          graphOptimizationLevel: 'all',
          intraOpNumThreads: 1,
          interOpNumThreads: 1,
        };

        const [sA, sC, sD] = await Promise.all([
          ort.InferenceSession.create(new URL('./models/model_a_long_stay_risk.onnx', baseUri).href, sessionOptions),
          ort.InferenceSession.create(new URL('./models/model_c_pawpularity.onnx', baseUri).href, sessionOptions),
          ort.InferenceSession.create(new URL('./models/model_d_anti_abuse.onnx', baseUri).href, sessionOptions),
        ]);

        this.sessA = sA;
        this.sessC = sC;
        this.sessD = sD;

        this.status = {
          ready: true,
          loading: false,
          backend: 'wasm-onnx',
          error: null,
          initLatencyMs: Number((performance.now() - t0).toFixed(2)),
          lastLatencyMs: 0,
          loadedModels: [
            'model_a_long_stay_risk.onnx',
            'model_c_pawpularity.onnx',
            'model_d_anti_abuse.onnx',
          ],
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.status = {
          ready: true,
          loading: false,
          backend: 'fallback',
          error: msg,
          initLatencyMs: Number((performance.now() - t0).toFixed(2)),
          lastLatencyMs: 0,
          loadedModels: [],
        };
      }
      return this.getStatus();
    })();

    return this.initPromise;
  }

  async predictLongStayRisk(raw: RawAdoptionInput): Promise<PredictionResult> {
    if (!this.status.ready) await this.init();
    const feats = extractAdoptionFeatures(raw);
    const t0 = performance.now();

    if (this.sessA) {
      const tensor = new ort.Tensor('float32', feats, [1, 81]);
      const out = await this.sessA.run({ input: tensor });
      const prob = Number(out.calibrated_long_stay_prob.data[0]);
      const latencyMs = Number((performance.now() - t0).toFixed(3));
      this.status.lastLatencyMs = latencyMs;
      return {
        value: Math.max(0.0, Math.min(1.0, Number.isFinite(prob) ? prob : 0.28)),
        latencyMs,
        backend: 'wasm-onnx',
      };
    }

    // Safe deterministic linear fallback if browser blocks WASM
    const ageTerm = 0.24 * feats[2];
    const photoTerm = -0.32 * feats[51];
    const descTerm = -0.08 * feats[60];
    const z = -0.9 + ageTerm + photoTerm + descTerm;
    const p = 1 / (1 + Math.exp(-z));
    const latencyMs = Number((performance.now() - t0).toFixed(3));
    return { value: p, latencyMs, backend: 'fallback' };
  }

  async predictPawpularityMetadata(flags: PawpularityRawFlags): Promise<PredictionResult> {
    if (!this.status.ready) await this.init();
    const feats = extractPawpularityFeatures(flags);
    const t0 = performance.now();

    if (this.sessC) {
      const tensor = new ort.Tensor('float32', feats, [1, 20]);
      const out = await this.sessC.run({ input: tensor });
      const rawScore = Number(out.variable.data[0]);
      const score = Math.max(1.0, Math.min(100.0, Number.isFinite(rawScore) ? rawScore : 37.0));
      const latencyMs = Number((performance.now() - t0).toFixed(3));
      this.status.lastLatencyMs = latencyMs;
      return { value: score, latencyMs, backend: 'wasm-onnx' };
    }

    let score = MODEL_C_INTERCEPT;
    for (let i = 0; i < 20; i++) score += feats[i] * MODEL_C_COEFS[i];
    const latencyMs = Number((performance.now() - t0).toFixed(3));
    return {
      value: Math.max(1.0, Math.min(100.0, score)),
      latencyMs,
      backend: 'fallback',
    };
  }

  async evaluateAntiAbuse(raw: AntiAbuseTelemetryInput): Promise<AntiAbuseDecision> {
    if (!this.status.ready) await this.init();
    const feats = extractAntiAbuseFeatures(raw);
    const t0 = performance.now();

    if (this.sessD) {
      const tensor = new ort.Tensor('float32', feats, [1, 14]);
      const out = await this.sessD.run({ input: tensor });
      const mlProb = Number(out.abuse_risk_prob.data[0]);
      const latencyMs = Number((performance.now() - t0).toFixed(3));
      this.status.lastLatencyMs = latencyMs;
      const decision = combineAntiAbuseDecision(raw, mlProb);
      return { ...decision, latencyMs, backend: 'wasm-onnx' };
    }

    // Heuristic fallback only if WASM unavailable
    const heurProb = Math.min(
      0.95,
      Math.max(0.02, (feats[2] > 15 ? 0.5 : 0.05) + (1 - feats[10]) * 0.35)
    );
    const latencyMs = Number((performance.now() - t0).toFixed(3));
    const decision = combineAntiAbuseDecision(raw, heurProb);
    return { ...decision, latencyMs, backend: 'fallback' };
  }
}

export const onnxEngine = new PawBridgeOnnxEngine();
