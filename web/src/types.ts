export type Lang = 'en' | 'bm';

export type ActiveTab = 'triage' | 'pawstudio' | 'antiabuse' | 'economics';

export type RescuerTierKey =
  | 'unspecified'
  | 'solo_1'
  | 'micro_2_5'
  | 'foster_6_20'
  | 'mid_shelter_21_50'
  | 'established_shelter_51plus';

export interface RawAdoptionInput {
  Type?: number | string | null;
  Name?: string | null;
  Age?: number | string | null;
  Breed1?: number | string | null;
  Breed2?: number | string | null;
  Gender?: number | string | null;
  Color1?: number | string | null;
  Color2?: number | string | null;
  Color3?: number | string | null;
  MaturitySize?: number | string | null;
  FurLength?: number | string | null;
  Vaccinated?: number | string | null;
  Dewormed?: number | string | null;
  Sterilized?: number | string | null;
  Health?: number | string | null;
  Quantity?: number | string | null;
  Fee?: number | string | null;
  State?: number | string | null;
  VideoAmt?: number | string | null;
  Description?: string | null;
  PhotoAmt?: number | string | null;
}

export interface AdoptionListingForm {
  Type: number;
  Name: string;
  Age: number;
  Breed1: number;
  Breed2: number;
  Gender: number;
  Color1: number;
  Color2: number;
  Color3: number;
  MaturitySize: number;
  FurLength: number;
  Vaccinated: number;
  Dewormed: number;
  Sterilized: number;
  Health: number;
  Quantity: number;
  Fee: number;
  State: number;
  VideoAmt: number;
  Description: string;
  PhotoAmt: number;
}

export interface PawpularityRawFlags {
  'Subject Focus'?: number | string | null;
  Eyes?: number | string | null;
  Face?: number | string | null;
  Near?: number | string | null;
  Action?: number | string | null;
  Accessory?: number | string | null;
  Group?: number | string | null;
  Collage?: number | string | null;
  Human?: number | string | null;
  Occlusion?: number | string | null;
  Info?: number | string | null;
  Blur?: number | string | null;
}

export interface PawpularityFlagsStrict {
  'Subject Focus': number;
  Eyes: number;
  Face: number;
  Near: number;
  Action: number;
  Accessory: number;
  Group: number;
  Collage: number;
  Human: number;
  Occlusion: number;
  Info: number;
  Blur: number;
}

export interface AntiAbuseTelemetryInput {
  inter_event_sec?: number | string | null;
  dwell_time_sec?: number | string | null;
  events_per_ip24_10m?: number | string | null;
  accounts_per_device_24h?: number | string | null;
  account_age_hours?: number | string | null;
  target_rescuer_concentration?: number | string | null;
  phash_min_hamming_dist?: number | string | null;
  text_max_jaccard_sim?: number | string | null;
  pledge_amount_myr?: number | string | null;
  is_min_pledge_split?: number | string | null;
  interaction_entropy?: number | string | null;
  offpeak_sync_score?: number | string | null;
  verified_payment_rail?: number | string | null;
  prior_clean_sessions?: number | string | null;
}

export interface AntiAbuseTelemetryStrict {
  inter_event_sec: number;
  dwell_time_sec: number;
  events_per_ip24_10m: number;
  accounts_per_device_24h: number;
  account_age_hours: number;
  target_rescuer_concentration: number;
  phash_min_hamming_dist: number;
  text_max_jaccard_sim: number;
  pledge_amount_myr: number;
  is_min_pledge_split: number;
  interaction_entropy: number;
  offpeak_sync_score: number;
  verified_payment_rail: number;
  prior_clean_sessions: number;
}

export type AntiAbuseVerdict = 'ALLOW' | 'STEP_UP_CHALLENGE' | 'QUARANTINE_BLOCK';

export interface AntiAbuseDecision {
  mlProb: number;
  layer1Triggered: boolean;
  layer1Reasons: string[];
  hybridRiskScore: number;
  verdict: AntiAbuseVerdict;
  matchPoolStatus: 'UNLOCKED' | 'HELD_STEP_UP' | 'BLOCKED';
  latencyMs: number;
  backend: 'wasm-onnx' | 'fallback';
}

export interface ShelterMilestone {
  id: string;
  label: string;
  label_bm: string;
  amount_myr: number;
}

export interface ShelterTwinArchetype {
  twin_id: string;
  name: string;
  species: 'Dog' | 'Cat';
  breed_name: string;
  color_name: string;
  color_group: string;
  state_name: string;
  age_months: number;
  age_band: string;
  rescuer_tier: RescuerTierKey;
  rescuer_tier_label: string;
  bio_en: string;
  bio_bm: string;
  listing_input: AdoptionListingForm;
  model_a_intrinsic_risk: number;
  capacity_adjusted_risk: number;
  risk_tier: 'CRITICAL' | 'HIGH' | 'ELEVATED' | string;
  expected_days_in_care: number;
  monthly_care_myr: number;
  medical_voucher_gap_myr: number;
  total_care_gap_myr: number;
  uplift_preview: {
    upgraded_intrinsic_risk: number;
    delta_risk: number;
    est_days_saved: number;
    est_myr_saved: number;
  };
  milestones: ShelterMilestone[];
}

export interface CanvasAnalysisMetrics {
  width: number;
  height: number;
  aspectRatio: number;
  laplacianVariance: number;
  sharpnessScore: number; // 0-100
  meanBrightness: number; // 0-255
  exposureScore: number; // 0-100
  clippedHighlightPct: number;
  clippedShadowPct: number;
  centerContrastRatio: number;
  framingScore: number; // 0-100
  borderUniformityScore: number; // 0-100 (higher = clean border, lower = letterbox/frame clutter)
  overallCanvasScore: number; // 0-100
  suggestedFlags: Partial<PawpularityFlagsStrict>;
  topFixes: Array<{ title: string; titleBm: string; detail: string; impact: string }>;
  analysisMs: number;
}

export interface CheckoutContext {
  petName: string;
  twinId?: string;
  species: 'Dog' | 'Cat';
  stateName: string;
  rescuerTierLabel: string;
  riskPct: number;
  defaultMilestoneId?: string;
  isPawStudioTip?: boolean;
}
