import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as ort from 'onnxruntime-node';
import { describe, expect, it } from 'vitest';
import {
  applyRescuerScalePrior,
  computeCareCostEstimates,
  extractAdoptionFeatures,
  extractPawpularityFeatures,
} from '../src/ml/featureExtractor';
import {
  combineAntiAbuseDecision,
  extractAntiAbuseFeatures,
} from '../src/ml/antiAbuseEngine';
import { analyzeRgbaBuffer } from '../src/vision/canvasAnalyzer';
import { preprocessImageToCHW224 } from '../src/ml/visionEngine';
import { matchShelterTwin, normalizePetName } from '../src/vision/twinMatcher';
import { wrapTextLines } from '../src/vision/pawCardRenderer';
import twinsData from '../src/data/shelter_twins_my.json';
import type { RawAdoptionInput, RescuerTierKey, ShelterTwinArchetype } from '../src/types';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE_ONNX_DIR = path.resolve(__dirname, '..', '..', 'artifacts', 'onnx');
const PUBLIC_ONNX_DIR = path.resolve(__dirname, '..', 'public', 'models');
const ONNX_DIR = fs.existsSync(path.join(WORKSPACE_ONNX_DIR, 'model_a_long_stay_risk.onnx'))
  ? WORKSPACE_ONNX_DIR
  : PUBLIC_ONNX_DIR;

function build100FuzzAdoptionInputs(): RawAdoptionInput[] {
  const cases: RawAdoptionInput[] = [];
  const xssPayloads = [
    '<script>alert(1)</script>',
    '"><img src=x onerror=alert("xss")>',
    "'; DROP TABLE pets; --",
    'javascript:void(0)',
    '\u0000\u0007\uFFFD\n\r\t',
    '🐶🐱🐾🇲🇾 '.repeat(200),
    'A'.repeat(50000),
    'URGENT!!! RM 999999 WHATSAPP 0123456789 KUCING MANJA '.repeat(900),
    '',
    '   ',
    'no name 123',
    '1234567890',
    'null',
    'undefined',
    'NaN',
  ];
  const weirdNums: Array<number | string | null | undefined> = [
    NaN,
    Infinity,
    -Infinity,
    -999999,
    0,
    -0,
    1e20,
    -1e-10,
    '',
    'not-a-number',
    '999999999999',
    '-42.7',
    null,
    undefined,
    3.1415926535,
  ];

  for (let i = 0; i < 100; i++) {
    const wn = (offset: number) => weirdNums[(i + offset) % weirdNums.length];
    const xs = (offset: number) => xssPayloads[(i + offset) % xssPayloads.length];
    cases.push({
      Type: wn(0),
      Name: i % 10 === 0 ? null : xs(0),
      Age: wn(1),
      Breed1: wn(2),
      Breed2: wn(3),
      Gender: wn(4),
      Color1: wn(5),
      Color2: wn(6),
      Color3: wn(7),
      MaturitySize: wn(8),
      FurLength: wn(9),
      Vaccinated: wn(10),
      Dewormed: wn(11),
      Sterilized: wn(12),
      Health: wn(13),
      Quantity: wn(14),
      Fee: wn(2),
      State: wn(4),
      VideoAmt: wn(6),
      PhotoAmt: wn(8),
      Description: i % 11 === 0 ? undefined : xs(1),
    });
  }
  return cases;
}

describe('100-Case Malformed-Input Fuzzing Suite (Protocol D Gate 2)', () => {
  it('handles all 100 malformed adoption/pawpularity/anti-abuse/canvas inputs with 0 crashes and valid finite outputs', async () => {
    const [sessA, sessC, sessD] = await Promise.all([
      ort.InferenceSession.create(path.join(ONNX_DIR, 'model_a_long_stay_risk.onnx')),
      ort.InferenceSession.create(path.join(ONNX_DIR, 'model_c_pawpularity.onnx')),
      ort.InferenceSession.create(path.join(ONNX_DIR, 'model_d_anti_abuse.onnx')),
    ]);

    const adoptionFuzz = build100FuzzAdoptionInputs();
    expect(adoptionFuzz).toHaveLength(100);

    const tiers: RescuerTierKey[] = [
      'unspecified',
      'solo_1',
      'micro_2_5',
      'foster_6_20',
      'mid_shelter_21_50',
      'established_shelter_51plus',
    ];
    const extremeVals: Array<number | string | null | undefined> = [
      NaN,
      Infinity,
      -Infinity,
      -1000,
      0,
      0.0001,
      1,
      9999999,
      'abc',
      null,
      undefined,
    ];

    let passed = 0;

    for (let i = 0; i < 100; i++) {
      // A. Malformed Adoption Input -> Feature Extractor -> Model A ONNX -> Care Cost + Bayesian Prior
      const rawA = adoptionFuzz[i];
      const fA = extractAdoptionFeatures(rawA);
      expect(fA.length).toBe(81);
      for (let j = 0; j < 81; j++) {
        expect(Number.isFinite(fA[j]), `Non-finite Model A feature ${j} on fuzz case ${i}`).toBe(true);
      }

      const outA = await sessA.run({ input: new ort.Tensor('float32', fA, [1, 81]) });
      const probA = Number(outA.calibrated_long_stay_prob.data[0]);
      expect(Number.isFinite(probA)).toBe(true);
      expect(probA).toBeGreaterThanOrEqual(0);
      expect(probA).toBeLessThanOrEqual(1);

      const adjProb = applyRescuerScalePrior(probA, tiers[i % tiers.length]);
      expect(Number.isFinite(adjProb)).toBe(true);
      expect(adjProb).toBeGreaterThanOrEqual(0);
      expect(adjProb).toBeLessThanOrEqual(1);

      const care = computeCareCostEstimates(rawA, probA);
      expect(Number.isFinite(care.expectedDays) && care.expectedDays >= 1).toBe(true);
      expect(Number.isFinite(care.totalCareCostGapMyr) && care.totalCareCostGapMyr >= 0).toBe(true);

      // B. Malformed Pawpularity Flags -> Feature Extractor -> Model C ONNX
      const ev = (k: number) => extremeVals[(i + k) % extremeVals.length];
      const fC = extractPawpularityFeatures({
        'Subject Focus': ev(0),
        Eyes: ev(1),
        Face: ev(2),
        Near: ev(3),
        Action: ev(4),
        Accessory: ev(5),
        Group: ev(6),
        Collage: ev(7),
        Human: ev(8),
        Occlusion: ev(9),
        Info: ev(10),
        Blur: ev(0),
      });
      expect(fC.length).toBe(20);
      for (let j = 0; j < 20; j++) {
        expect(Number.isFinite(fC[j])).toBe(true);
      }
      const outC = await sessC.run({ input: new ort.Tensor('float32', fC, [1, 20]) });
      const scoreC = Math.max(1.0, Math.min(100.0, Number(outC.variable.data[0])));
      expect(Number.isFinite(scoreC)).toBe(true);
      expect(scoreC).toBeGreaterThanOrEqual(1);
      expect(scoreC).toBeLessThanOrEqual(100);

      // C. Malformed Anti-Abuse Telemetry -> Sanitizer -> Model D ONNX -> Layer-1 + Decision
      const rawD = {
        inter_event_sec: ev(0),
        dwell_time_sec: ev(1),
        events_per_ip24_10m: ev(2),
        accounts_per_device_24h: ev(3),
        account_age_hours: ev(4),
        target_rescuer_concentration: ev(5),
        phash_min_hamming_dist: ev(6),
        text_max_jaccard_sim: ev(7),
        pledge_amount_myr: ev(8),
        is_min_pledge_split: ev(9),
        interaction_entropy: ev(10),
        offpeak_sync_score: ev(1),
        verified_payment_rail: ev(2),
        prior_clean_sessions: ev(3),
      };
      const fD = extractAntiAbuseFeatures(rawD);
      expect(fD.length).toBe(14);
      for (let j = 0; j < 14; j++) {
        expect(Number.isFinite(fD[j])).toBe(true);
      }
      const outD = await sessD.run({ input: new ort.Tensor('float32', fD, [1, 14]) });
      const probD = Number(outD.abuse_risk_prob.data[0]);
      const decision = combineAntiAbuseDecision(rawD, probD);
      expect(Number.isFinite(decision.hybridRiskScore)).toBe(true);
      expect(decision.hybridRiskScore).toBeGreaterThanOrEqual(0);
      expect(decision.hybridRiskScore).toBeLessThanOrEqual(1);
      expect(['ALLOW', 'STEP_UP_CHALLENGE', 'QUARANTINE_BLOCK']).toContain(decision.verdict);

      // D. Malformed Canvas dimensions & pixel buffers -> Canvas Analyzer + Vision CHW224 preprocessor
      const badDims: Array<[number, number, number]> = [
        [0, 0, 0],
        [-10, 20, 0],
        [1, 1, 4],
        [3, 3, 36],
        [NaN, Infinity, 16],
        [16, 16, 10], // truncated buffer
        [24, 24, 24 * 24 * 4], // valid tiny synthetic buffer
      ];
      const [w, h, len] = badDims[i % badDims.length];
      const buf = new Uint8ClampedArray(len);
      for (let p = 0; p < len; p++) buf[p] = (p * 37 + i * 13) % 256;
      const metrics = analyzeRgbaBuffer(buf, w, h);
      expect(Number.isFinite(metrics.overallCanvasScore)).toBe(true);
      expect(metrics.overallCanvasScore).toBeGreaterThanOrEqual(0);
      expect(metrics.overallCanvasScore).toBeLessThanOrEqual(100);

      const chw = preprocessImageToCHW224(buf, Number.isFinite(w) ? w : 0, Number.isFinite(h) ? h : 0);
      expect(chw.length).toBe(3 * 224 * 224);
      expect(Number.isFinite(chw[0])).toBe(true);

      passed++;
    }

    expect(passed).toBe(100);
    console.log(`[FUZZ-100 PASS] ${passed}/100 malformed multi-pipeline edge cases handled with 0 crashes.`);
  });
});

describe('Shelter Twin Name Collision Guard & PawCard Bio Wrapping QA', () => {
  const archetypes = twinsData.archetypes as ShelterTwinArchetype[];

  it('never matches any pet to a Shelter Twin with the exact same name (including Oyen -> distinct ginger cat)', () => {
    // 1. All 3 built-in PawStudio demo pets
    const kopiTwin = matchShelterTwin(archetypes, {
      petName: 'Kopi',
      species: 'Dog',
      colorId: 1,
      stateId: 41327,
    });
    expect(normalizePetName(kopiTwin.name)).not.toBe('kopi');
    expect(kopiTwin.species).toBe('Dog');

    const mochiTwin = matchShelterTwin(archetypes, {
      petName: 'Mochi',
      species: 'Cat',
      colorId: 1,
      stateId: 41401,
    });
    expect(normalizePetName(mochiTwin.name)).not.toBe('mochi');
    expect(mochiTwin.species).toBe('Cat');

    const oyenTwin = matchShelterTwin(archetypes, {
      petName: 'Oyen',
      species: 'Cat',
      colorId: 4,
      stateId: 41326,
    });
    expect(normalizePetName(oyenTwin.name)).not.toBe('oyen');
    expect(oyenTwin.species).toBe('Cat');
    expect(oyenTwin.color_group).toBe('Golden/Yellow');

    // 2. Exhaustive sweep across all 30 archetypes (case & whitespace variants)
    for (const a of archetypes) {
      const matched = matchShelterTwin(archetypes, {
        petName: `  ${a.name.toUpperCase()}  `,
        species: a.species,
        colorId: a.listing_input.Color1,
        stateId: a.listing_input.State,
      });
      expect(normalizePetName(matched.name)).not.toBe(normalizePetName(a.name));
    }
  });

  it('wraps and cleanly word-boundary ellipsis-truncates all 30 Shelter Twin bios within 2 lines', () => {
    const approxMeasure = (s: string) => s.length * 9.6; // ~18px italic Georgia avg glyph width
    const maxWidth = 744; // PawCard contentW = 900 - 156

    for (const a of archetypes) {
      const quoted = `"${a.bio_en}"`;
      const lines = wrapTextLines(approxMeasure, quoted, maxWidth, 2);
      expect(lines.length).toBeGreaterThanOrEqual(1);
      expect(lines.length).toBeLessThanOrEqual(2);
      for (const ln of lines) {
        expect(approxMeasure(ln)).toBeLessThanOrEqual(maxWidth + 1e-6);
      }
      const joined = lines.join(' ');
      if (joined !== quoted) {
        // Must end with clean ellipsis + closing quote, never a dangling cut word
        expect(lines[lines.length - 1].endsWith('…"')).toBe(true);
      }
    }
  });
});
