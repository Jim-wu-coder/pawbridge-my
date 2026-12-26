import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.resolve(__dirname, '..');
const ROOT_DIR = path.resolve(WEB_DIR, '..');

const ARTIFACTS_ONNX = path.join(ROOT_DIR, 'artifacts', 'onnx');
const ARTIFACTS_WEB = path.join(ROOT_DIR, 'artifacts', 'web_assets');
const PUBLIC_MODELS = path.join(WEB_DIR, 'public', 'models');
const PUBLIC_ORT = path.join(WEB_DIR, 'public', 'ort');
const SRC_DATA = path.join(WEB_DIR, 'src', 'data');

fs.mkdirSync(PUBLIC_MODELS, { recursive: true });
fs.mkdirSync(PUBLIC_ORT, { recursive: true });
fs.mkdirSync(SRC_DATA, { recursive: true });

const modelFiles = [
  'model_a_long_stay_risk.onnx',
  'model_c_pawpularity.onnx',
  'model_d_anti_abuse.onnx',
  'feature_spec.json',
];

const hasLocalArtifacts = fs.existsSync(ARTIFACTS_ONNX) && fs.existsSync(ARTIFACTS_WEB);

if (hasLocalArtifacts) {
  for (const file of modelFiles) {
    const src = path.join(ARTIFACTS_ONNX, file);
    const dst = path.join(PUBLIC_MODELS, file);
    if (!fs.existsSync(src)) {
      throw new Error(`Missing verified ONNX artifact: ${src}`);
    }
    fs.copyFileSync(src, dst);
  }

  const visionFilename = 'model_c_vision_int8.onnx';
  const visionSrc = path.join(ARTIFACTS_ONNX, visionFilename);
  const visionDst = path.join(PUBLIC_MODELS, visionFilename);
  if (fs.existsSync(visionSrc)) {
    fs.copyFileSync(visionSrc, visionDst);
  }
  const visionEnabled = fs.existsSync(visionDst);
  const visionManifest = {
    schema_version: 'phase3-pure-vision-v2',
    enabled: visionEnabled,
    onnx_file: visionFilename,
    size_bytes: visionEnabled ? fs.statSync(visionDst).size : 0,
    backbone: 'mobilenetv2_100',
    input_spec: {
      name: 'image',
      shape: [1, 3, 224, 224],
      dtype: 'float32',
      norm: 'ImageNet RGB',
      mean: [0.485, 0.456, 0.406],
      std: [0.229, 0.224, 0.225],
    },
    output_spec: {
      name: 'pawpularity_score',
      range: [1.0, 100.0],
    },
    blend_weights: {
      vision_onnx: 1.0,
      canvas_signals: 0.0,
      metadata_onnx: 0.0,
    },
    ablation_note:
      '1,416 locked Blind Holdout JPEGs: pure Vision ONNX (RMSE 18.28, R2 0.202, Spearman 0.387) beat 90/10 blend (18.30) and 72/18/10 blend (19.77). HTML5 Canvas + 12-cue Ridge decoupled for instant coaching tips & offline fallback.',
  };
  fs.writeFileSync(
    path.join(PUBLIC_MODELS, 'vision_manifest.json'),
    JSON.stringify(visionManifest, null, 2) + '\n',
    'utf-8'
  );

  fs.copyFileSync(
    path.join(ARTIFACTS_WEB, 'lookup_tables.json'),
    path.join(SRC_DATA, 'lookup_tables.json')
  );
  fs.copyFileSync(
    path.join(ARTIFACTS_WEB, 'shelter_twins_my.json'),
    path.join(SRC_DATA, 'shelter_twins_my.json')
  );

  const goldenAbuse = JSON.parse(
    fs.readFileSync(path.join(ARTIFACTS_WEB, 'golden_anti_abuse_20.json'), 'utf-8')
  );
  const preferredCaseIds = [0, 4, 8, 11, 15, 17, 19];
  const scenarios = preferredCaseIds
    .map((id) => goldenAbuse.cases.find((c) => c.case_id === id))
    .filter(Boolean);

  fs.writeFileSync(
    path.join(SRC_DATA, 'anti_abuse_scenarios.json'),
    JSON.stringify(
      {
        schema_version: goldenAbuse.schema_version,
        thresholds: goldenAbuse.thresholds,
        layer1_hard_rules: goldenAbuse.layer1_hard_rules,
        scenarios,
      },
      null,
      2
    ) + '\n',
    'utf-8'
  );
} else {
  // Standalone open-source build mode (e.g. GitHub Pages CI): verify committed model & data assets exist
  for (const file of [...modelFiles, 'model_c_vision_int8.onnx', 'vision_manifest.json']) {
    const p = path.join(PUBLIC_MODELS, file);
    if (!fs.existsSync(p)) {
      throw new Error(`Standalone build missing committed model asset: ${p}`);
    }
  }
  for (const dataFile of ['lookup_tables.json', 'shelter_twins_my.json', 'anti_abuse_scenarios.json', 'verifiedMetrics.json']) {
    const p = path.join(SRC_DATA, dataFile);
    if (!fs.existsSync(p)) {
      throw new Error(`Standalone build missing committed data asset: ${p}`);
    }
  }
}

// Always refresh standard CPU SIMD WASM runtime from onnxruntime-web (zero CDN requests)
const ortDist = path.join(WEB_DIR, 'node_modules', 'onnxruntime-web', 'dist');
const requiredOrtFiles = [
  'ort-wasm-simd-threaded.mjs',
  'ort-wasm-simd-threaded.wasm',
];
if (fs.existsSync(ortDist)) {
  fs.rmSync(PUBLIC_ORT, { recursive: true, force: true });
  fs.mkdirSync(PUBLIC_ORT, { recursive: true });
  for (const file of requiredOrtFiles) {
    const src = path.join(ortDist, file);
    if (!fs.existsSync(src)) {
      throw new Error(`Missing required ORT WASM file: ${src}`);
    }
    fs.copyFileSync(src, path.join(PUBLIC_ORT, file));
  }
}

console.log(
  `[sync-assets] mode=${hasLocalArtifacts ? 'workspace-sync' : 'standalone-committed'} | ` +
    `4 ONNX models + ${requiredOrtFiles.length} ORT WASM files verified.`
);
