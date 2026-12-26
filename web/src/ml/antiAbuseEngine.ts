import type {
  AntiAbuseTelemetryInput,
  AntiAbuseTelemetryStrict,
  AntiAbuseVerdict,
} from '../types';

export const ANTI_ABUSE_FEATURES = [
  'inter_event_sec',
  'dwell_time_sec',
  'events_per_ip24_10m',
  'accounts_per_device_24h',
  'account_age_hours',
  'target_rescuer_concentration',
  'phash_min_hamming_dist',
  'text_max_jaccard_sim',
  'pledge_amount_myr',
  'is_min_pledge_split',
  'interaction_entropy',
  'offpeak_sync_score',
  'verified_payment_rail',
  'prior_clean_sessions',
] as const;

export const ANTI_ABUSE_THRESHOLDS = {
  step_up_challenge: 0.4,
  quarantine_block: 0.78,
} as const;

const FEATURE_BOUNDS: Record<keyof AntiAbuseTelemetryStrict, [number, number, number]> = {
  // [min, max, safeDefault]
  inter_event_sec: [0.05, 86400.0, 45.0],
  dwell_time_sec: [0.1, 1800.0, 40.0],
  events_per_ip24_10m: [1.0, 200.0, 2.0],
  accounts_per_device_24h: [1.0, 50.0, 1.0],
  account_age_hours: [0.01, 20000.0, 120.0],
  target_rescuer_concentration: [0.0, 1.0, 0.2],
  phash_min_hamming_dist: [0.0, 64.0, 26.0],
  text_max_jaccard_sim: [0.0, 1.0, 0.1],
  pledge_amount_myr: [1.0, 1000.0, 20.0],
  is_min_pledge_split: [0.0, 1.0, 0.0],
  interaction_entropy: [0.0, 1.0, 0.7],
  offpeak_sync_score: [0.0, 1.0, 0.15],
  verified_payment_rail: [0.0, 1.0, 1.0],
  prior_clean_sessions: [0.0, 200.0, 3.0],
};

function sanitizeTelemetryValue(
  key: keyof AntiAbuseTelemetryStrict,
  raw: unknown
): number {
  const [lo, hi, def] = FEATURE_BOUNDS[key];
  if (raw === null || raw === undefined || raw === '') return def;
  const n = typeof raw === 'number' ? raw : Number(String(raw).trim());
  if (!Number.isFinite(n)) return def;
  return n < lo ? lo : n > hi ? hi : n;
}

export function sanitizeAntiAbuseTelemetry(
  raw: AntiAbuseTelemetryInput
): AntiAbuseTelemetryStrict {
  const input = raw ?? {};
  return {
    inter_event_sec: sanitizeTelemetryValue('inter_event_sec', input.inter_event_sec),
    dwell_time_sec: sanitizeTelemetryValue('dwell_time_sec', input.dwell_time_sec),
    events_per_ip24_10m: sanitizeTelemetryValue('events_per_ip24_10m', input.events_per_ip24_10m),
    accounts_per_device_24h: sanitizeTelemetryValue(
      'accounts_per_device_24h',
      input.accounts_per_device_24h
    ),
    account_age_hours: sanitizeTelemetryValue('account_age_hours', input.account_age_hours),
    target_rescuer_concentration: sanitizeTelemetryValue(
      'target_rescuer_concentration',
      input.target_rescuer_concentration
    ),
    phash_min_hamming_dist: sanitizeTelemetryValue(
      'phash_min_hamming_dist',
      input.phash_min_hamming_dist
    ),
    text_max_jaccard_sim: sanitizeTelemetryValue('text_max_jaccard_sim', input.text_max_jaccard_sim),
    pledge_amount_myr: sanitizeTelemetryValue('pledge_amount_myr', input.pledge_amount_myr),
    is_min_pledge_split: sanitizeTelemetryValue('is_min_pledge_split', input.is_min_pledge_split),
    interaction_entropy: sanitizeTelemetryValue('interaction_entropy', input.interaction_entropy),
    offpeak_sync_score: sanitizeTelemetryValue('offpeak_sync_score', input.offpeak_sync_score),
    verified_payment_rail: sanitizeTelemetryValue(
      'verified_payment_rail',
      input.verified_payment_rail
    ),
    prior_clean_sessions: sanitizeTelemetryValue('prior_clean_sessions', input.prior_clean_sessions),
  };
}

export function extractAntiAbuseFeatures(raw: AntiAbuseTelemetryInput): Float32Array {
  const clean = sanitizeAntiAbuseTelemetry(raw);
  const out = new Float32Array(ANTI_ABUSE_FEATURES.length);
  for (let i = 0; i < ANTI_ABUSE_FEATURES.length; i++) {
    const key = ANTI_ABUSE_FEATURES[i];
    out[i] = Math.fround(clean[key]);
  }
  return out;
}

/**
 * Exact 1-to-1 TypeScript port of Layer-1 deterministic hard rules in
 * `src/anti_abuse.py` & `src/export_web_assets.py:apply_layer1_anti_abuse_rules`.
 */
export function evaluateLayer1HardRules(raw: AntiAbuseTelemetryInput): {
  triggered: boolean;
  reasons: string[];
} {
  const f = extractAntiAbuseFeatures(raw);
  const interEventSec = f[0];
  const dwellTimeSec = f[1];
  const eventsPerIp = f[2];
  const accountsPerDevice = f[3];
  const accountAgeHours = f[4];
  const phashDist = f[6];
  const isMinSplit = f[9];

  const reasons: string[] = [];
  if (phashDist <= 4.0) {
    reasons.push('duplicate_photo_phash_le_4');
  }
  if (interEventSec < 1.0 && dwellTimeSec < 1.5) {
    reasons.push('impossible_bot_velocity_sub_1s');
  }
  if (accountsPerDevice >= 7.0 && accountAgeHours < 24.0) {
    reasons.push('sybil_device_burst_ge7_fresh_accts');
  }
  if (isMinSplit >= 0.5 && eventsPerIp >= 14.0) {
    reasons.push('match_pool_micro_split_burst');
  }
  return { triggered: reasons.length > 0, reasons };
}

export function combineAntiAbuseDecision(
  raw: AntiAbuseTelemetryInput,
  mlProbRaw: number
): {
  mlProb: number;
  layer1Triggered: boolean;
  layer1Reasons: string[];
  hybridRiskScore: number;
  verdict: AntiAbuseVerdict;
  matchPoolStatus: 'UNLOCKED' | 'HELD_STEP_UP' | 'BLOCKED';
} {
  const mlProb = Number.isFinite(mlProbRaw)
    ? Math.max(0.0, Math.min(1.0, mlProbRaw))
    : 0.5;
  const l1 = evaluateLayer1HardRules(raw);
  const hybridRiskScore = l1.triggered ? Math.max(mlProb, 0.99) : mlProb;

  let verdict: AntiAbuseVerdict = 'ALLOW';
  let matchPoolStatus: 'UNLOCKED' | 'HELD_STEP_UP' | 'BLOCKED' = 'UNLOCKED';

  if (hybridRiskScore >= ANTI_ABUSE_THRESHOLDS.quarantine_block) {
    verdict = 'QUARANTINE_BLOCK';
    matchPoolStatus = 'BLOCKED';
  } else if (hybridRiskScore >= ANTI_ABUSE_THRESHOLDS.step_up_challenge) {
    verdict = 'STEP_UP_CHALLENGE';
    matchPoolStatus = 'HELD_STEP_UP';
  }

  return {
    mlProb,
    layer1Triggered: l1.triggered,
    layer1Reasons: l1.reasons,
    hybridRiskScore,
    verdict,
    matchPoolStatus,
  };
}
