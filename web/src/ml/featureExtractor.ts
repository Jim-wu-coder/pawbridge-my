import type {
  PawpularityRawFlags,
  RawAdoptionInput,
  RescuerTierKey,
} from '../types';

export const DOMESTIC_CAT_BREEDS = new Set<number>([264, 265, 266]);
export const MIXED_DOG_BREED = 307;
export const POPULAR_NAMED_BREEDS = new Set<number>([
  20, 103, 109, 128, 141, 179, 189, 195, 205, 218, 247, 254, 285, 292, 299,
]);

export const STATE_SELANGOR = 41326;
export const STATE_KL = 41401;
export const STATE_PENANG = 41327;
export const STATE_JOHOR = 41336;
export const STATE_PERAK = 41330;

export const PLACEHOLDER_NAME_RE =
  /^(|no name.*|unnamed|puppy|puppies|kitten|kittens|dog|dogs|cat|cats|stray|baby|babies|\d+)$/i;
export const RE_MALAY =
  /\b(?:kucing|anjing|manja|vaksin|mandul|comel|bela|haiwan|tolong|rumah|saya|anak|bulu)\b/i;
export const RE_CONTACT =
  /\b(?:whatsapp|sms|call|contact|pm|inbox|phone|email|01\d)\b/i;
export const RE_MEDICAL =
  /\b(?:vaccin|deworm|spay|neuter|steril|vet|clinic|healthy|flea|deflea|shot|medicat)\b/i;
export const RE_PERSONALITY =
  /\b(?:friendly|playful|gentle|shy|sweet|calm|active|affectionate|loving|manja|cuddly|smart|obedient|quiet)\b/i;
export const RE_URGENCY =
  /\b(?:urgent|stray|abandon|rescue|dump|shelter|save|help|foster|street|drain|rain)\b/i;
export const RE_HOUSETRAINED =
  /\b(?:litter|toilet|potty|house.?trained|crate|paper.?trained)\b/i;
export const RE_FEE_MENTION =
  /\b(?:rm\s?\d+|fee|deposit|subsid|reimburs|donat)\b/i;

export const MODEL_A_FEATURES: readonly string[] = [
  'is_cat',
  'age_months',
  'log1p_age',
  'is_baby_le2m',
  'is_juvenile_3_6m',
  'is_young_7_12m',
  'is_adult_ge13m',
  'is_senior_ge60m',
  'age_is_year_multiple',
  'is_mixed_breed',
  'is_domestic_cat',
  'has_second_breed',
  'is_named_purebred',
  'is_popular_named_breed',
  'breed1_code',
  'gender_male',
  'gender_female',
  'gender_mixed',
  'color1_black',
  'color1_brown',
  'color1_light',
  'num_colors',
  'maturity_size',
  'is_large_size',
  'fur_length',
  'is_long_fur',
  'vacc_yes',
  'vacc_unsure',
  'deworm_yes',
  'deworm_unsure',
  'steril_yes',
  'steril_unsure',
  'med_yes_count',
  'med_unsure_count',
  'med_all_known',
  'health_healthy',
  'health_injured',
  'quantity',
  'log1p_quantity',
  'is_litter_group',
  'fee_myr',
  'log1p_fee',
  'is_free_fee',
  'fee_per_pet',
  'state_selangor',
  'state_kl',
  'state_penang',
  'state_johor',
  'state_perak',
  'state_other',
  'photo_amt',
  'log1p_photo_amt',
  'has_zero_photos',
  'has_ge5_photos',
  'photos_per_pet',
  'has_video',
  'has_real_name',
  'name_char_len',
  'name_has_digit',
  'desc_char_len',
  'log1p_desc_len',
  'desc_word_count',
  'desc_sentence_count',
  'desc_upper_ratio',
  'desc_exclam_count',
  'desc_digit_count',
  'desc_has_malay',
  'desc_has_contact',
  'desc_has_medical',
  'desc_has_personality',
  'desc_has_urgency',
  'desc_has_housetrained',
  'desc_has_fee_mention',
  'listing_completeness_score',
  'age_x_is_cat',
  'age_x_steril_yes',
  'age_x_vacc_yes',
  'age_x_deworm_yes',
  'age_x_is_mixed',
  'photo_x_desc',
  'med_age_ratio',
];

export const PAWPULARITY_RAW_FLAGS = [
  'Subject Focus',
  'Eyes',
  'Face',
  'Near',
  'Action',
  'Accessory',
  'Group',
  'Collage',
  'Human',
  'Occlusion',
  'Info',
  'Blur',
] as const;

export const MODEL_C_FEATURES: readonly string[] = [
  ...PAWPULARITY_RAW_FLAGS,
  'clean_portrait_flag',
  'degradation_count',
  'face_without_eyes',
  'eyes_without_face',
  'blur_x_face',
  'group_x_near',
  'active_flags_count',
  'human_x_occlusion',
];

export const EXPECTED_DAYS_MAP = {
  intercept_days: 25.44,
  slope_days: 126.57,
} as const;

export const MALAYSIA_CARE_COST_MODEL = {
  monthly_care_myr: {
    cat: 120.0,
    dog_small: 165.0,
    dog_medium: 195.0,
    dog_large: 240.0,
  },
  one_time_medical_voucher_myr: {
    deworming: 15.0,
    vaccination: 45.0,
    sterilization_cat: 95.0,
    sterilization_dog: 160.0,
  },
} as const;

export const RESCUER_SCALE_LOG_ODDS_SHIFTS: Record<RescuerTierKey, number> = {
  unspecified: 0.0,
  solo_1: 0.453,
  micro_2_5: 0.0595,
  foster_6_20: -0.2997,
  mid_shelter_21_50: -0.1314,
  established_shelter_51plus: -0.6703,
};

const RE_UNICODE_ALPHA = /\p{L}/u;
const RE_UNICODE_UPPER = /\p{Lu}/u;
const RE_UNICODE_DIGIT = /[\p{Nd}\u00B2\u00B3\u00B9\u2070-\u2079\u2080-\u2089]/u;

function toFiniteNumber(val: unknown, fallback: number): number {
  if (val === null || val === undefined || val === '') return fallback;
  if (typeof val === 'boolean') return val ? 1 : 0;
  const n = typeof val === 'number' ? val : Number(String(val).trim());
  return Number.isFinite(n) ? n : fallback;
}

function toSafeInt(val: unknown, fallback: number): number {
  const n = toFiniteNumber(val, fallback);
  if (!Number.isFinite(n)) return fallback;
  const clamped = Math.max(-2147483648, Math.min(2147483647, n));
  return Math.trunc(clamped);
}

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return v < lo ? lo : v > hi ? hi : v;
}

function safeString(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  return '';
}

export function logit(p: number): number {
  const clamped = clamp(p, 1e-6, 1.0 - 1e-6);
  return Math.log(clamped / (1.0 - clamped));
}

export function sigmoid(z: number): number {
  const clamped = clamp(z, -30.0, 30.0);
  return 1.0 / (1.0 + Math.exp(-clamped));
}

export function applyRescuerScalePrior(
  intrinsicProb: number,
  tier: RescuerTierKey
): number {
  const p = clamp(toFiniteNumber(intrinsicProb, 0.28), 1e-6, 1.0 - 1e-6);
  const shift = RESCUER_SCALE_LOG_ODDS_SHIFTS[tier] ?? 0.0;
  if (shift === 0) return p;
  return sigmoid(logit(p) + shift);
}

/**
 * Exact 1-to-1 TypeScript port of Python `src/features.py:build_adoption_features`.
 * Produces a 81-element Float32Array with zero NaNs/Infs for any input.
 */
export function extractAdoptionFeatures(raw: RawAdoptionInput): Float32Array {
  const input = raw ?? {};
  const f32 = Math.fround;

  const petType = f32(toFiniteNumber(input.Type, 1));
  const isCat = petType === 2 ? 1.0 : 0.0;

  const age = f32(clamp(toFiniteNumber(input.Age, 12), 0.0, 240.0));
  const log1pAge = f32(Math.log1p(age));

  const breed1 = toSafeInt(input.Breed1, 0);
  const breed2 = toSafeInt(input.Breed2, 0);
  const isDomesticCat = DOMESTIC_CAT_BREEDS.has(breed1) ? 1.0 : 0.0;
  const hasSecondBreed = breed2 > 0 && breed2 !== breed1 ? 1.0 : 0.0;
  const isMixedBreed = breed1 === MIXED_DOG_BREED || breed2 > 0 ? 1.0 : 0.0;
  const isNamedPurebred =
    isMixedBreed === 0.0 && isDomesticCat === 0.0 && breed1 > 0 ? 1.0 : 0.0;
  const isPopularNamed = POPULAR_NAMED_BREEDS.has(breed1) ? 1.0 : 0.0;

  const gender = toSafeInt(input.Gender, 1);
  const c1 = toSafeInt(input.Color1, 0);
  const c2 = toSafeInt(input.Color2, 0);
  const c3 = toSafeInt(input.Color3, 0);
  const numColors = (c1 > 0 ? 1.0 : 0.0) + (c2 > 0 ? 1.0 : 0.0) + (c3 > 0 ? 1.0 : 0.0);

  const msize = f32(clamp(toFiniteNumber(input.MaturitySize, 2), 0.0, 10.0));
  const fur = f32(clamp(toFiniteNumber(input.FurLength, 1), 0.0, 10.0));

  const vacc = toSafeInt(input.Vaccinated, 3);
  const deworm = toSafeInt(input.Dewormed, 3);
  const steril = toSafeInt(input.Sterilized, 3);
  const health = toSafeInt(input.Health, 1);

  const vaccYes = vacc === 1 ? 1.0 : 0.0;
  const vaccUnsure = vacc === 3 ? 1.0 : 0.0;
  const dewormYes = deworm === 1 ? 1.0 : 0.0;
  const dewormUnsure = deworm === 3 ? 1.0 : 0.0;
  const sterilYes = steril === 1 ? 1.0 : 0.0;
  const sterilUnsure = steril === 3 ? 1.0 : 0.0;

  const medYesCount = vaccYes + dewormYes + sterilYes;
  const medUnsureCount = vaccUnsure + dewormUnsure + sterilUnsure;
  const medAllKnown = medUnsureCount === 0.0 ? 1.0 : 0.0;

  const qty = f32(clamp(toFiniteNumber(input.Quantity, 1), 1.0, 20.0));
  const fee = f32(clamp(toFiniteNumber(input.Fee, 0), 0.0, 3000.0));

  const state = toSafeInt(input.State, 0);
  const stSel = state === STATE_SELANGOR ? 1.0 : 0.0;
  const stKl = state === STATE_KL ? 1.0 : 0.0;
  const stPng = state === STATE_PENANG ? 1.0 : 0.0;
  const stJhr = state === STATE_JOHOR ? 1.0 : 0.0;
  const stPrk = state === STATE_PERAK ? 1.0 : 0.0;
  const stOther = 1.0 - clamp(stSel + stKl + stPng + stJhr + stPrk, 0.0, 1.0);

  const photos = f32(clamp(toFiniteNumber(input.PhotoAmt, 0), 0.0, 30.0));
  const videos = f32(clamp(toFiniteNumber(input.VideoAmt, 0), 0.0, 10.0));

  // Pure Unicode-faithful text & name feature extraction matching Python str methods
  const nm = safeString(input.Name).trim();
  const nmChars = Array.from(nm);
  const nameCharLen = f32(Math.min(nmChars.length, 60));
  const hasRealName = PLACEHOLDER_NAME_RE.test(nm) ? 0.0 : 1.0;
  let nameHasDigit = 0.0;
  for (let i = 0; i < nmChars.length; i++) {
    if (RE_UNICODE_DIGIT.test(nmChars[i])) {
      nameHasDigit = 1.0;
      break;
    }
  }

  const ds = safeString(input.Description).trim();
  const dsChars = Array.from(ds);
  const dlen = dsChars.length;
  const descCharLen = f32(Math.min(dlen, 5000));

  let descWordCount = 0.0;
  let descSentenceCount = 0.0;
  let descUpperRatio = 0.0;
  let descExclamCount = 0.0;
  let descDigitCount = 0.0;
  let descHasMalay = 0.0;
  let descHasContact = 0.0;
  let descHasMedical = 0.0;
  let descHasPersonality = 0.0;
  let descHasUrgency = 0.0;
  let descHasHousetrained = 0.0;
  let descHasFeeMention = 0.0;

  if (dlen > 0) {
    descWordCount = f32(ds.split(/\s+/).length);
    let dots = 0;
    let excl = 0;
    let quest = 0;
    let alphaCnt = 0;
    let upperCnt = 0;
    let digitCnt = 0;

    for (let i = 0; i < dlen; i++) {
      const ch = dsChars[i];
      if (ch === '.') dots++;
      else if (ch === '!') excl++;
      else if (ch === '?') quest++;

      const code = ch.codePointAt(0) ?? 0;
      if (code >= 65 && code <= 90) {
        alphaCnt++;
        upperCnt++;
      } else if (code >= 97 && code <= 122) {
        alphaCnt++;
      } else if (code >= 48 && code <= 57) {
        digitCnt++;
      } else if (code > 127) {
        if (RE_UNICODE_ALPHA.test(ch)) {
          alphaCnt++;
          if (RE_UNICODE_UPPER.test(ch)) upperCnt++;
        } else if (RE_UNICODE_DIGIT.test(ch)) {
          digitCnt++;
        }
      }
    }

    descSentenceCount = f32(Math.max(1, dots + excl + quest));
    descUpperRatio = f32(upperCnt / Math.max(alphaCnt, 1));
    descExclamCount = f32(Math.min(excl, 20));
    descDigitCount = f32(Math.min(digitCnt, 40));

    descHasMalay = RE_MALAY.test(ds) ? 1.0 : 0.0;
    descHasContact = RE_CONTACT.test(ds) ? 1.0 : 0.0;
    descHasMedical = RE_MEDICAL.test(ds) ? 1.0 : 0.0;
    descHasPersonality = RE_PERSONALITY.test(ds) ? 1.0 : 0.0;
    descHasUrgency = RE_URGENCY.test(ds) ? 1.0 : 0.0;
    descHasHousetrained = RE_HOUSETRAINED.test(ds) ? 1.0 : 0.0;
    descHasFeeMention = RE_FEE_MENTION.test(ds) ? 1.0 : 0.0;
  }

  const log1pPhoto = f32(Math.log1p(photos));
  const log1pDesc = f32(Math.log1p(descCharLen));

  const completeness = f32(
    15.0 * hasRealName +
      25.0 * clamp(photos / 5.0, 0.0, 1.0) +
      20.0 * clamp(descCharLen / 250.0, 0.0, 1.0) +
      15.0 * medAllKnown +
      10.0 * descHasPersonality +
      10.0 * descHasMedical +
      5.0 * descHasContact
  );

  const out = new Float32Array(81);
  out[0] = isCat;
  out[1] = age;
  out[2] = log1pAge;
  out[3] = age <= 2 ? 1.0 : 0.0;
  out[4] = age >= 3 && age <= 6 ? 1.0 : 0.0;
  out[5] = age >= 7 && age <= 12 ? 1.0 : 0.0;
  out[6] = age >= 13 ? 1.0 : 0.0;
  out[7] = age >= 60 ? 1.0 : 0.0;
  out[8] = age >= 12 && Math.trunc(age) % 12 === 0 ? 1.0 : 0.0;
  out[9] = isMixedBreed;
  out[10] = isDomesticCat;
  out[11] = hasSecondBreed;
  out[12] = isNamedPurebred;
  out[13] = isPopularNamed;
  out[14] = f32(breed1);
  out[15] = gender === 1 ? 1.0 : 0.0;
  out[16] = gender === 2 ? 1.0 : 0.0;
  out[17] = gender === 3 ? 1.0 : 0.0;
  out[18] = c1 === 1 ? 1.0 : 0.0;
  out[19] = c1 === 2 ? 1.0 : 0.0;
  out[20] = c1 === 3 || c1 === 5 || c1 === 6 || c1 === 7 ? 1.0 : 0.0;
  out[21] = numColors;
  out[22] = msize;
  out[23] = msize >= 3 ? 1.0 : 0.0;
  out[24] = fur;
  out[25] = fur === 3 ? 1.0 : 0.0;
  out[26] = vaccYes;
  out[27] = vaccUnsure;
  out[28] = dewormYes;
  out[29] = dewormUnsure;
  out[30] = sterilYes;
  out[31] = sterilUnsure;
  out[32] = medYesCount;
  out[33] = medUnsureCount;
  out[34] = medAllKnown;
  out[35] = health === 1 ? 1.0 : 0.0;
  out[36] = health >= 2 ? 1.0 : 0.0;
  out[37] = qty;
  out[38] = f32(Math.log1p(qty));
  out[39] = qty > 1 ? 1.0 : 0.0;
  out[40] = fee;
  out[41] = f32(Math.log1p(fee));
  out[42] = fee === 0 ? 1.0 : 0.0;
  out[43] = f32(fee / qty);
  out[44] = stSel;
  out[45] = stKl;
  out[46] = stPng;
  out[47] = stJhr;
  out[48] = stPrk;
  out[49] = stOther;
  out[50] = photos;
  out[51] = log1pPhoto;
  out[52] = photos === 0 ? 1.0 : 0.0;
  out[53] = photos >= 5 ? 1.0 : 0.0;
  out[54] = f32(photos / qty);
  out[55] = videos > 0 ? 1.0 : 0.0;
  out[56] = hasRealName;
  out[57] = nameCharLen;
  out[58] = nameHasDigit;
  out[59] = descCharLen;
  out[60] = log1pDesc;
  out[61] = descWordCount;
  out[62] = descSentenceCount;
  out[63] = descUpperRatio;
  out[64] = descExclamCount;
  out[65] = descDigitCount;
  out[66] = descHasMalay;
  out[67] = descHasContact;
  out[68] = descHasMedical;
  out[69] = descHasPersonality;
  out[70] = descHasUrgency;
  out[71] = descHasHousetrained;
  out[72] = descHasFeeMention;
  out[73] = completeness;
  out[74] = f32(log1pAge * isCat);
  out[75] = f32(log1pAge * sterilYes);
  out[76] = f32(log1pAge * vaccYes);
  out[77] = f32(log1pAge * dewormYes);
  out[78] = f32(log1pAge * isMixedBreed);
  out[79] = f32(log1pPhoto * log1pDesc);
  out[80] = f32(medYesCount / (1.0 + log1pAge));

  return out;
}

/**
 * Exact 1-to-1 TypeScript port of Python `src/features.py:build_pawpularity_features`.
 * Produces a 20-element Float32Array with zero NaNs/Infs.
 */
export function extractPawpularityFeatures(raw: PawpularityRawFlags): Float32Array {
  const input = raw ?? {};
  const f32 = Math.fround;
  const out = new Float32Array(20);

  let activeSum = 0.0;
  for (let i = 0; i < PAWPULARITY_RAW_FLAGS.length; i++) {
    const key = PAWPULARITY_RAW_FLAGS[i];
    const v = f32(clamp(toFiniteNumber(input[key], 0), 0.0, 1.0));
    out[i] = v;
    activeSum += v;
  }

  const eyes = out[1];
  const face = out[2];
  const near = out[3];
  const group = out[6];
  const collage = out[7];
  const human = out[8];
  const occlusion = out[9];
  const info = out[10];
  const blur = out[11];

  out[12] =
    eyes === 1.0 && face === 1.0 && blur === 0.0 && occlusion === 0.0 && info === 0.0
      ? 1.0
      : 0.0;
  out[13] = f32(blur + occlusion + info + collage);
  out[14] = f32(face * (1.0 - eyes));
  out[15] = f32(eyes * (1.0 - face));
  out[16] = f32(blur * face);
  out[17] = f32(group * near);
  out[18] = f32(activeSum);
  out[19] = f32(human * occlusion);

  return out;
}

export function estimateMonthlyCareMyr(raw: RawAdoptionInput): number {
  const input = raw ?? {};
  const petType = toFiniteNumber(input.Type, 1);
  const msize = toFiniteNumber(input.MaturitySize, 2);
  const mc = MALAYSIA_CARE_COST_MODEL.monthly_care_myr;
  if (petType === 2) return mc.cat;
  if (msize <= 1) return mc.dog_small;
  if (msize === 2) return mc.dog_medium;
  return mc.dog_large;
}

export function estimateMedicalVoucherGapMyr(raw: RawAdoptionInput): number {
  const input = raw ?? {};
  const v = MALAYSIA_CARE_COST_MODEL.one_time_medical_voucher_myr;
  const petType = toFiniteNumber(input.Type, 1);
  const age = clamp(toFiniteNumber(input.Age, 12), 0.0, 240.0);
  const dewormNeed = toFiniteNumber(input.Dewormed, 3) !== 1;
  const vaccNeed = toFiniteNumber(input.Vaccinated, 3) !== 1 && age >= 2;
  const sterilNeed = toFiniteNumber(input.Sterilized, 3) !== 1 && age >= 6;
  const sterilCost = petType === 2 ? v.sterilization_cat : v.sterilization_dog;
  return (
    (dewormNeed ? v.deworming : 0) +
    (vaccNeed ? v.vaccination : 0) +
    (sterilNeed ? sterilCost : 0)
  );
}

export function computeCareCostEstimates(
  raw: RawAdoptionInput,
  intrinsicProb: number
): {
  expectedDays: number;
  monthlyCareMyr: number;
  medicalVoucherGapMyr: number;
  totalCareCostGapMyr: number;
} {
  const p = clamp(toFiniteNumber(intrinsicProb, 0.28), 0.0, 1.0);
  const expectedDays = Math.max(
    1.0,
    EXPECTED_DAYS_MAP.intercept_days + EXPECTED_DAYS_MAP.slope_days * p
  );
  const monthlyCareMyr = estimateMonthlyCareMyr(raw);
  const medicalVoucherGapMyr = estimateMedicalVoucherGapMyr(raw);
  const totalCareCostGapMyr = (expectedDays / 30.0) * monthlyCareMyr + medicalVoucherGapMyr;
  return {
    expectedDays,
    monthlyCareMyr,
    medicalVoucherGapMyr,
    totalCareCostGapMyr,
  };
}
