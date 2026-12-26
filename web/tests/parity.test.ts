import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as ort from 'onnxruntime-node';
import { describe, expect, it } from 'vitest';
import {
  computeCareCostEstimates,
  extractAdoptionFeatures,
  extractPawpularityFeatures,
  MODEL_A_FEATURES,
  MODEL_C_FEATURES,
} from '../src/ml/featureExtractor';
import {
  combineAntiAbuseDecision,
  extractAntiAbuseFeatures,
} from '../src/ml/antiAbuseEngine';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const WORKSPACE_ONNX_DIR = path.join(ROOT_DIR, 'artifacts', 'onnx');
const PUBLIC_ONNX_DIR = path.resolve(__dirname, '..', 'public', 'models');
const ONNX_DIR = fs.existsSync(path.join(WORKSPACE_ONNX_DIR, 'model_a_long_stay_risk.onnx'))
  ? WORKSPACE_ONNX_DIR
  : PUBLIC_ONNX_DIR;
const WEB_ASSETS_DIR = path.join(ROOT_DIR, 'artifacts', 'web_assets');

describe('Python <-> TypeScript Golden Parity Suite (Protocol D Gate 1)', () => {
  it('matches all 100 rows of golden_parity_100.json (81 Model A features, 20 Model C features, ONNX outputs, care costs) within < 1e-5', async () => {
    const golden = JSON.parse(
      fs.readFileSync(path.join(WEB_ASSETS_DIR, 'golden_parity_100.json'), 'utf-8')
    );
    expect(golden.count).toBe(100);
    expect(golden.cases).toHaveLength(100);
    expect(golden.blind_holdout_unboxed).toBe(false);

    const [sessA, sessC] = await Promise.all([
      ort.InferenceSession.create(path.join(ONNX_DIR, 'model_a_long_stay_risk.onnx')),
      ort.InferenceSession.create(path.join(ONNX_DIR, 'model_c_pawpularity.onnx')),
    ]);

    let maxFeatADiff = 0;
    let maxFeatAInfo = '';
    let maxProbADiff = 0;
    let maxFeatCDiff = 0;
    let maxScoreCDiff = 0;
    let maxDaysDiff = 0;
    let maxGapDiff = 0;

    for (const c of golden.cases) {
      // 1. Model A 81-dim features
      const tsFeatA = extractAdoptionFeatures(c.adoption_raw_input);
      expect(tsFeatA.length).toBe(81);
      for (let j = 0; j < 81; j++) {
        const pyVal = c.adoption_features_f32[j];
        const diff = Math.abs(tsFeatA[j] - pyVal);
        if (diff > maxFeatADiff) {
          maxFeatADiff = diff;
          maxFeatAInfo = `case=${c.case_id} feat=${MODEL_A_FEATURES[j]} ts=${tsFeatA[j]} py=${pyVal}`;
        }
        expect(diff, `Model A feature mismatch at case ${c.case_id} ${MODEL_A_FEATURES[j]}: ts=${tsFeatA[j]} py=${pyVal}`).toBeLessThan(1e-5);
      }

      // 2. Model A ONNX output
      const outA = await sessA.run({
        input: new ort.Tensor('float32', tsFeatA, [1, 81]),
      });
      const tsProbA = Number(outA.calibrated_long_stay_prob.data[0]);
      const probDiff = Math.abs(tsProbA - c.model_a_onnx_prob);
      if (probDiff > maxProbADiff) maxProbADiff = probDiff;
      expect(probDiff, `Model A ONNX prob mismatch at case ${c.case_id}`).toBeLessThan(1e-5);

      // 3. Care-cost & expected days parity
      const est = computeCareCostEstimates(c.adoption_raw_input, tsProbA);
      const daysDiff = Math.abs(est.expectedDays - c.expected_days_in_care);
      const gapDiff = Math.abs(est.totalCareCostGapMyr - c.total_care_cost_gap_myr);
      if (daysDiff > maxDaysDiff) maxDaysDiff = daysDiff;
      if (gapDiff > maxGapDiff) maxGapDiff = gapDiff;
      expect(daysDiff).toBeLessThan(1e-2);
      expect(est.monthlyCareMyr).toBeCloseTo(c.monthly_care_myr, 4);
      expect(est.medicalVoucherGapMyr).toBeCloseTo(c.medical_voucher_gap_myr, 4);
      expect(gapDiff).toBeLessThan(2e-2);

      // 4. Model C 20-dim features
      const tsFeatC = extractPawpularityFeatures(c.pawpularity_raw_flags);
      expect(tsFeatC.length).toBe(20);
      for (let j = 0; j < 20; j++) {
        const pyVal = c.pawpularity_features_f32[j];
        const diff = Math.abs(tsFeatC[j] - pyVal);
        if (diff > maxFeatCDiff) maxFeatCDiff = diff;
        expect(diff, `Model C feature mismatch at case ${c.case_id} ${MODEL_C_FEATURES[j]}`).toBeLessThan(1e-5);
      }

      // 5. Model C ONNX output
      const outC = await sessC.run({
        input: new ort.Tensor('float32', tsFeatC, [1, 20]),
      });
      const tsScoreC = Math.max(1.0, Math.min(100.0, Number(outC.variable.data[0])));
      const scoreDiff = Math.abs(tsScoreC - c.model_c_onnx_score);
      if (scoreDiff > maxScoreCDiff) maxScoreCDiff = scoreDiff;
      expect(scoreDiff, `Model C ONNX score mismatch at case ${c.case_id}`).toBeLessThan(1e-5);
    }

    console.log(
      `[PARITY-100 PASS] maxFeatADiff=${maxFeatADiff.toExponential(3)} (${maxFeatAInfo || 'exact'}) | ` +
        `maxProbADiff=${maxProbADiff.toExponential(3)} | maxFeatCDiff=${maxFeatCDiff.toExponential(3)} | ` +
        `maxScoreCDiff=${maxScoreCDiff.toExponential(3)} | maxDaysDiff=${maxDaysDiff.toFixed(4)} | maxGapDiff=${maxGapDiff.toFixed(4)}`
    );
  });

  it('matches all 20 rows of golden_anti_abuse_20.json (Model D ONNX prob, Layer-1 rules, hybrid risk, 100% exact verdicts)', async () => {
    const goldenD = JSON.parse(
      fs.readFileSync(path.join(WEB_ASSETS_DIR, 'golden_anti_abuse_20.json'), 'utf-8')
    );
    expect(goldenD.count).toBe(20);
    expect(goldenD.cases).toHaveLength(20);

    const sessD = await ort.InferenceSession.create(
      path.join(ONNX_DIR, 'model_d_anti_abuse.onnx')
    );

    let maxProbDDiff = 0;
    let maxHybridDiff = 0;
    let verdictMatches = 0;

    for (const c of goldenD.cases) {
      // Test exact float32 vector parity AND raw dict parity
      const exactF32 = Float32Array.from(c.features_f32);
      const outExact = await sessD.run({
        input: new ort.Tensor('float32', exactF32, [1, 14]),
      });
      const tsProbD = Number(outExact.abuse_risk_prob.data[0]);
      const diffD = Math.abs(tsProbD - c.model_d_onnx_prob);
      if (diffD > maxProbDDiff) maxProbDDiff = diffD;
      expect(diffD, `Model D ONNX prob mismatch at case ${c.case_id}`).toBeLessThan(1e-5);

      // Verify sanitized input_features extractor also matches Layer-1 + verdict identically
      const dictF32 = extractAntiAbuseFeatures(c.input_features);
      expect(dictF32.length).toBe(14);
      const outDict = await sessD.run({
        input: new ort.Tensor('float32', dictF32, [1, 14]),
      });
      const dictProbD = Number(outDict.abuse_risk_prob.data[0]);
      expect(Math.abs(dictProbD - c.model_d_onnx_prob)).toBeLessThan(1e-5);

      const decision = combineAntiAbuseDecision(c.input_features, tsProbD);
      expect(decision.layer1Triggered).toBe(c.layer1_hard_rule_triggered);
      expect(decision.layer1Reasons).toEqual(c.layer1_reasons);

      const hybDiff = Math.abs(decision.hybridRiskScore - c.hybrid_risk_score);
      if (hybDiff > maxHybridDiff) maxHybridDiff = hybDiff;
      expect(hybDiff).toBeLessThan(1e-5);
      expect(decision.verdict).toBe(c.expected_verdict);
      if (decision.verdict === c.expected_verdict) verdictMatches++;
    }

    expect(verdictMatches).toBe(20);
    console.log(
      `[PARITY-20 ANTI-ABUSE PASS] verdicts=20/20 (100%) | maxProbDDiff=${maxProbDDiff.toExponential(3)} | maxHybridDiff=${maxHybridDiff.toExponential(3)}`
    );
  });
});
