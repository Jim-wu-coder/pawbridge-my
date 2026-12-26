import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  Copy,
  HeartHandshake,
  Info,
  SlidersHorizontal,
  Sparkles,
  Stethoscope,
  Timer,
} from 'lucide-react';
import lookupData from '../data/lookup_tables.json';
import twinsData from '../data/shelter_twins_my.json';
import type {
  AdoptionListingForm,
  CheckoutContext,
  Lang,
  RescuerTierKey,
  ShelterTwinArchetype,
} from '../types';
import {
  applyRescuerScalePrior,
  computeCareCostEstimates,
  extractAdoptionFeatures,
} from '../ml/featureExtractor';
import { onnxEngine } from '../ml/onnxEngine';
import { t } from '../i18n';

interface ShelterTriageViewProps {
  lang: Lang;
  onOpenCheckout: (ctx: CheckoutContext) => void;
}

const ARCHETYPES = twinsData.archetypes as ShelterTwinArchetype[];
const BREEDS = lookupData.breeds as Array<{ id: number; type: number; name: string }>;
const COLORS = lookupData.colors as Array<{ id: number; name: string }>;
const STATES = lookupData.states as Array<{ id: number; name: string }>;
const STATE_MAP = lookupData.state_id_to_name as Record<string, string>;
const BREED_MAP = lookupData.breed_id_to_name as Record<string, string>;
const PRIORS = lookupData.rescuer_scale_bayesian_priors as Record<
  RescuerTierKey,
  {
    label: string;
    label_bm: string;
    log_odds_shift: number;
    empirical_actual_ls: number;
    empirical_pred_ls: number;
  }
>;

const PRIOR_BUTTONS: Array<{
  key: RescuerTierKey;
  shortEn: string;
  shortBm: string;
  rateNote: string;
}> = [
  { key: 'unspecified', shortEn: 'Intrinsic', shortBm: 'Intrinsik', rateNote: '28.0% base' },
  { key: 'solo_1', shortEn: 'Solo (1 pet)', shortBm: 'Solo (1)', rateNote: '43.5% LS (+0.45)' },
  { key: 'micro_2_5', shortEn: 'Small (2–5)', shortBm: 'Kecil (2–5)', rateNote: '30.6% LS (+0.06)' },
  { key: 'foster_6_20', shortEn: 'Foster (6–20)', shortBm: 'Foster (6–20)', rateNote: '19.9% LS (-0.30)' },
  {
    key: 'established_shelter_51plus',
    shortEn: 'Shelter (51+)',
    shortBm: 'Pusat (51+)',
    rateNote: '13.6% LS (-0.67)',
  },
];

export const ShelterTriageView: React.FC<ShelterTriageViewProps> = ({
  lang,
  onOpenCheckout,
}) => {
  const copy = t(lang);
  const initialTwin = ARCHETYPES[0]; // Kopi — Penang black mixed dog solo rescuer

  const [selectedTwinId, setSelectedTwinId] = useState<string>(initialTwin.twin_id);
  const [form, setForm] = useState<AdoptionListingForm>({ ...initialTwin.listing_input });
  const [rescuerTier, setRescuerTier] = useState<RescuerTierKey>(initialTwin.rescuer_tier);

  // Counterfactual presentation levers
  const [leverPhotos5, setLeverPhotos5] = useState<boolean>(true);
  const [leverBioName, setLeverBioName] = useState<boolean>(true);
  const [leverClearUnsure, setLeverClearUnsure] = useState<boolean>(true);
  const [leverDeworm, setLeverDeworm] = useState<boolean>(false);

  // Live ONNX predictions
  const [intrinsicProb, setIntrinsicProb] = useState<number>(initialTwin.model_a_intrinsic_risk);
  const [cfIntrinsicProb, setCfIntrinsicProb] = useState<number>(
    initialTwin.uplift_preview.upgraded_intrinsic_risk
  );
  const [latencyMs, setLatencyMs] = useState<number>(0);
  const [backend, setBackend] = useState<'wasm-onnx' | 'fallback'>('wasm-onnx');
  const [copiedEmbed, setCopiedEmbed] = useState<boolean>(false);

  const filteredBreeds = useMemo(
    () => BREEDS.filter((b) => b.type === form.Type),
    [form.Type]
  );

  // Build counterfactual listing from modifiable presentation levers
  const counterfactualForm = useMemo<AdoptionListingForm>(() => {
    const next: AdoptionListingForm = { ...form };
    if (leverPhotos5) {
      next.PhotoAmt = Math.max(Number(next.PhotoAmt) || 0, 5);
    }
    if (leverBioName) {
      const nm = (next.Name || '').trim();
      if (!nm || /^(no name|unnamed|puppy|kitten|dog|cat|stray|\d+)$/i.test(nm)) {
        next.Name = next.Type === 2 ? 'Manja' : 'Buddy';
      }
      const desc = (next.Description || '').trim();
      if (desc.length < 240 || !/whatsapp|contact/i.test(desc)) {
        next.Description =
          `${desc ? desc + ' ' : ''}Friendly, gentle, affectionate rescue pet. Vet-checked and ` +
          `${next.Type === 2 ? 'litter-trained' : 'house-trained'}. Loving temperament with clear ` +
          `daily routine. Contact via WhatsApp to arrange a meet-and-greet.`;
      }
    }
    if (leverClearUnsure) {
      if (next.Vaccinated === 3) next.Vaccinated = next.Age >= 6 ? 1 : 2;
      if (next.Dewormed === 3) next.Dewormed = 1;
      if (next.Sterilized === 3) next.Sterilized = 2;
    }
    if (leverDeworm) {
      next.Dewormed = 1;
    }
    return next;
  }, [form, leverPhotos5, leverBioName, leverClearUnsure, leverDeworm]);

  // Run REAL Model A ONNX in browser on every form or counterfactual change
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [baseRes, cfRes] = await Promise.all([
        onnxEngine.predictLongStayRisk(form),
        onnxEngine.predictLongStayRisk(counterfactualForm),
      ]);
      if (!cancelled) {
        setIntrinsicProb(baseRes.value);
        setCfIntrinsicProb(cfRes.value);
        setLatencyMs(Number((baseRes.latencyMs + cfRes.latencyMs).toFixed(2)));
        setBackend(baseRes.backend);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [form, counterfactualForm]);

  const adjustedProb = useMemo(
    () => applyRescuerScalePrior(intrinsicProb, rescuerTier),
    [intrinsicProb, rescuerTier]
  );
  const cfAdjustedProb = useMemo(
    () => applyRescuerScalePrior(cfIntrinsicProb, rescuerTier),
    [cfIntrinsicProb, rescuerTier]
  );

  const careEst = useMemo(
    () => computeCareCostEstimates(form, intrinsicProb),
    [form, intrinsicProb]
  );
  const deltaIntrinsic = cfIntrinsicProb - intrinsicProb;
  const estDaysSaved = Math.max(0, -deltaIntrinsic * 123.2);
  const estMyrSaved = (estDaysSaved / 30.0) * careEst.monthlyCareMyr;

  const completenessScore = useMemo(() => {
    const f = extractAdoptionFeatures(form);
    return Math.round(f[73]);
  }, [form]);

  const riskBadge =
    adjustedProb >= 0.55
      ? { label: 'CRITICAL PRIORITY', cls: 'bg-[#FDF2EE] text-[#B33920] border-[#F2C3B5]' }
      : adjustedProb >= 0.38
        ? { label: 'HIGH PRIORITY', cls: 'bg-amber-50 text-amber-900 border-amber-200' }
        : { label: 'STANDARD WATCH', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' };

  const handleLoadTwin = (twinId: string) => {
    setSelectedTwinId(twinId);
    const found = ARCHETYPES.find((a) => a.twin_id === twinId);
    if (found) {
      setForm({ ...found.listing_input });
      setRescuerTier(found.rescuer_tier);
    }
  };

  const stateName = STATE_MAP[String(form.State)] ?? 'Malaysia';
  const breedName = BREED_MAP[String(form.Breed1)] ?? (form.Type === 2 ? 'Domestic Short Hair' : 'Mixed Breed');
  const speciesLabel = form.Type === 2 ? 'Cat' : 'Dog';
  const safePetName = (form.Name || '').trim() || (form.Type === 2 ? 'Unnamed Cat' : 'Unnamed Dog');

  const checklist = useMemo(() => {
    const f = extractAdoptionFeatures(form);
    return [
      { ok: f[50] >= 5, text: `Upload at least 5 daylight photos (currently ${Math.round(f[50])})` },
      { ok: f[56] === 1, text: 'Give a warm, memorable real pet name (avoid "Unnamed/Stray")' },
      { ok: f[59] >= 180, text: `Write a structured EN/BM bio >= 180 chars (currently ${Math.round(f[59])})` },
      { ok: f[34] === 1, text: 'Resolve all "Not Sure" vet intake fields (Vacc / Deworm / Spay)' },
      { ok: f[67] === 1, text: 'Include clear WhatsApp / adoption contact note in bio' },
    ];
  }, [form]);

  const embedSnippet = `<iframe src="https://jim-wu-coder.github.io/pawbridge-my/?widget=1&pet=${encodeURIComponent(
    safePetName
  )}&state=${encodeURIComponent(stateName)}&risk=${Math.round(
    adjustedProb * 100
  )}&gap=${Math.round(
    careEst.totalCareCostGapMyr
  )}" width="340" height="210" style="border:0;border-radius:16px;" loading="lazy" title="PawBridge MY Micro-Sponsorship"></iframe>`;

  const handleCopyEmbed = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(embedSnippet).catch(() => {});
    }
    setCopiedEmbed(true);
    setTimeout(() => setCopiedEmbed(false), 1800);
  };

  const openSponsorModal = (milestoneId?: string) => {
    onOpenCheckout({
      petName: safePetName,
      twinId: selectedTwinId,
      species: speciesLabel,
      stateName,
      rescuerTierLabel: PRIORS[rescuerTier]?.label ?? 'Malaysian Rescuer',
      riskPct: adjustedProb * 100,
      defaultMilestoneId: milestoneId,
    });
  };

  return (
    <div className="space-y-6" data-testid="view-triage">
      {/* Section Header + Archetype Quick Loader */}
      <section className="card-editorial p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#C84B31]">
              {copy.triage.eyebrow}
            </p>
            <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
              {copy.triage.title}
            </h1>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
              {copy.triage.subtitle}
            </p>
          </div>

          <div className="w-full lg:w-96 shrink-0">
            <label
              htmlFor="archetype-selector"
              className="block text-xs font-bold text-slate-700 mb-1.5"
            >
              {copy.triage.loadArchetype}
            </label>
            <select
              id="archetype-selector"
              data-testid="archetype-selector"
              value={selectedTwinId}
              onChange={(e) => handleLoadTwin(e.target.value)}
              className="w-full rounded-xl border border-[#D4C7B3] bg-[#FAF7F2] px-3 py-2.5 text-sm font-medium text-slate-900 focus:border-[#0F524C] focus:outline-none"
            >
              {ARCHETYPES.map((a) => (
                <option key={a.twin_id} value={a.twin_id}>
                  {a.twin_id} · {a.name} ({a.species}, {a.age_months}m, {a.state_name} —{' '}
                  {Math.round(a.capacity_adjusted_risk * 100)}% risk)
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Main 2-Column Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column (5 cols): Editable Pet Listing Form */}
        <section className="lg:col-span-5 card-editorial p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#EFE8DC] pb-3">
            <h2 className="font-editorial text-lg font-bold text-slate-900">
              {copy.triage.listingFormTitle}
            </h2>
            <span className="rounded-full bg-[#F4EFE6] px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-700">
              Completeness {completenessScore}/100
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Pet Name</label>
              <input
                type="text"
                data-testid="input-pet-name"
                value={form.Name}
                onChange={(e) => setForm({ ...form, Name: e.target.value })}
                placeholder="e.g. Kopi or leave blank"
                className="w-full rounded-lg border border-[#D9CEBC] bg-[#FAF7F2] px-2.5 py-1.5 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Species</label>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: 1, label: 'Dog' },
                  { id: 2, label: 'Cat' },
                ].map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        Type: sp.id,
                        Breed1: sp.id === 2 ? 266 : 307,
                      })
                    }
                    className={`rounded-lg py-1.5 text-xs font-bold border transition-colors cursor-pointer ${
                      form.Type === sp.id
                        ? 'bg-[#0F524C] text-white border-[#0F524C]'
                        : 'bg-white text-slate-700 border-[#D9CEBC]'
                    }`}
                  >
                    {sp.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Age (months)
              </label>
              <input
                type="number"
                min={0}
                max={240}
                data-testid="input-pet-age"
                value={form.Age}
                onChange={(e) => setForm({ ...form, Age: Number(e.target.value) })}
                className="w-full rounded-lg border border-[#D9CEBC] bg-[#FAF7F2] px-2.5 py-1.5 text-sm font-mono text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Malaysian State
              </label>
              <select
                value={form.State}
                onChange={(e) => setForm({ ...form, State: Number(e.target.value) })}
                className="w-full rounded-lg border border-[#D9CEBC] bg-[#FAF7F2] px-2.5 py-1.5 text-sm text-slate-900"
              >
                {STATES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Primary Breed
              </label>
              <select
                value={form.Breed1}
                onChange={(e) => setForm({ ...form, Breed1: Number(e.target.value) })}
                className="w-full rounded-lg border border-[#D9CEBC] bg-[#FAF7F2] px-2.5 py-1.5 text-sm text-slate-900"
              >
                {filteredBreeds.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Primary Coat Color
              </label>
              <select
                value={form.Color1}
                onChange={(e) => setForm({ ...form, Color1: Number(e.target.value) })}
                className="w-full rounded-lg border border-[#D9CEBC] bg-[#FAF7F2] px-2.5 py-1.5 text-sm text-slate-900"
              >
                {COLORS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Maturity Size
              </label>
              <select
                value={form.MaturitySize}
                onChange={(e) => setForm({ ...form, MaturitySize: Number(e.target.value) })}
                className="w-full rounded-lg border border-[#D9CEBC] bg-[#FAF7F2] px-2.5 py-1.5 text-sm text-slate-900"
              >
                <option value={1}>Small</option>
                <option value={2}>Medium</option>
                <option value={3}>Large</option>
                <option value={4}>Extra Large</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Photos ({form.PhotoAmt})
              </label>
              <input
                type="range"
                min={0}
                max={12}
                data-testid="input-photo-amt"
                value={form.PhotoAmt}
                onChange={(e) => setForm({ ...form, PhotoAmt: Number(e.target.value) })}
                className="w-full"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Qty</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={form.Quantity}
                  onChange={(e) => setForm({ ...form, Quantity: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#D9CEBC] bg-[#FAF7F2] px-2 py-1 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Fee RM</label>
                <input
                  type="number"
                  min={0}
                  max={3000}
                  value={form.Fee}
                  onChange={(e) => setForm({ ...form, Fee: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#D9CEBC] bg-[#FAF7F2] px-2 py-1 text-sm font-mono"
                />
              </div>
            </div>
          </div>

          {/* Medical Status Row */}
          <div className="grid grid-cols-3 gap-2 pt-1">
            {[
              { field: 'Vaccinated' as const, label: 'Vaccinated' },
              { field: 'Dewormed' as const, label: 'Dewormed' },
              { field: 'Sterilized' as const, label: 'Sterilized' },
            ].map((med) => (
              <div key={med.field}>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  {med.label}
                </label>
                <select
                  value={form[med.field]}
                  onChange={(e) => setForm({ ...form, [med.field]: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#D9CEBC] bg-[#FAF7F2] px-2 py-1.5 text-xs font-medium text-slate-900"
                >
                  <option value={1}>Yes</option>
                  <option value={2}>No</option>
                  <option value={3}>Not Sure</option>
                </select>
              </div>
            ))}
          </div>

          {/* Description EN/BM */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              EN / BM Listing Description
            </label>
            <textarea
              rows={3}
              data-testid="input-pet-desc"
              value={form.Description}
              onChange={(e) => setForm({ ...form, Description: e.target.value })}
              placeholder="Describe personality, vet status, and contact info..."
              className="w-full rounded-lg border border-[#D9CEBC] bg-[#FAF7F2] px-3 py-2 text-xs text-slate-800 leading-relaxed"
            />
          </div>
        </section>

        {/* Right Column (7 cols): Live Diagnosis + Bayesian Prior + Uplift Simulator */}
        <div className="lg:col-span-7 space-y-5">
          {/* Card A: Real ONNX Diagnosis */}
          <section className="card-editorial p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE8DC] pb-3">
              <div>
                <h2 className="font-editorial text-lg font-bold text-slate-900">
                  {copy.triage.diagnosisTitle}
                </h2>
                <p className="text-xs text-slate-500">
                  {safePetName} · {breedName} · {stateName}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  data-testid="triage-latency-badge"
                  className="inline-flex items-center gap-1 rounded-full bg-[#E6F3F1] border border-[#B6DBD5] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#0F524C] tabular-nums"
                >
                  <Timer className="h-3 w-3" />
                  {latencyMs.toFixed(2)} ms · {backend}
                </span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${riskBadge.cls}`}
                >
                  {riskBadge.label}
                </span>
              </div>
            </div>

            {/* 4 Key KPI Tiles */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl surface-sand p-3">
                <div className="text-[11px] font-semibold text-slate-600">
                  {copy.triage.intrinsicRisk}
                </div>
                <div
                  data-testid="triage-intrinsic-risk"
                  className="font-mono text-2xl font-extrabold text-slate-900 tabular-nums mt-0.5"
                >
                  {(intrinsicProb * 100).toFixed(1)}%
                </div>
                <div className="text-[11px] text-slate-500">ECE 0.49% Dev · 2.00% Blind</div>
              </div>

              <div className="rounded-xl bg-[#FDF2EE] border border-[#F2C3B5] p-3">
                <div className="text-[11px] font-semibold text-[#9C331C]">
                  {copy.triage.adjustedRisk}
                </div>
                <div
                  data-testid="triage-adjusted-risk"
                  className="font-mono text-2xl font-extrabold text-[#C84B31] tabular-nums mt-0.5"
                >
                  {(adjustedProb * 100).toFixed(1)}%
                </div>
                <div className="text-[11px] text-[#9C331C]">With scale prior</div>
              </div>

              <div className="rounded-xl surface-sand p-3">
                <div className="text-[11px] font-semibold text-slate-600">
                  {copy.triage.expectedDays}
                </div>
                <div className="font-mono text-2xl font-extrabold text-[#0F524C] tabular-nums mt-0.5">
                  {careEst.expectedDays.toFixed(0)}d
                </div>
                <div className="text-[11px] text-slate-500">
                  RM {careEst.monthlyCareMyr}/mo upkeep
                </div>
              </div>

              <div className="rounded-xl surface-sand p-3">
                <div className="text-[11px] font-semibold text-slate-600">
                  {copy.triage.careGap}
                </div>
                <div className="font-mono text-2xl font-extrabold text-slate-900 tabular-nums mt-0.5">
                  RM {Math.round(careEst.totalCareCostGapMyr)}
                </div>
                <div className="text-[11px] text-slate-500">
                  incl. RM {Math.round(careEst.medicalVoucherGapMyr)} vet
                </div>
              </div>
            </div>

            {/* Rescuer-Scale Bayesian Prior Toggle */}
            <div className="rounded-xl border border-[#E5DCCD] bg-[#FAF7F2] p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[#0F524C]" />
                  {copy.triage.rescuerPriorTitle}
                </span>
                <span className="font-mono text-[11px] text-[#0F524C] font-semibold">
                  log-odds shift: {PRIORS[rescuerTier]?.log_odds_shift >= 0 ? '+' : ''}
                  {PRIORS[rescuerTier]?.log_odds_shift.toFixed(2)}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                {PRIOR_BUTTONS.map((btn) => {
                  const active = rescuerTier === btn.key;
                  return (
                    <button
                      key={btn.key}
                      type="button"
                      data-testid={`prior-btn-${btn.key}`}
                      onClick={() => setRescuerTier(btn.key)}
                      className={`rounded-lg border px-2 py-1.5 text-left transition-all cursor-pointer ${
                        active
                          ? 'bg-[#0F524C] text-white border-[#0F524C]'
                          : 'bg-white text-slate-700 border-[#D9CEBC] hover:bg-[#F3EDE3]'
                      }`}
                    >
                      <div className="text-[11px] font-bold leading-tight">
                        {lang === 'bm' ? btn.shortBm : btn.shortEn}
                      </div>
                      <div
                        className={`text-[10px] font-mono mt-0.5 ${
                          active ? 'text-teal-100' : 'text-slate-500'
                        }`}
                      >
                        {btn.rateNote}
                      </div>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                {copy.triage.rescuerPriorNote}
              </p>
            </div>
          </section>

          {/* Card B: Counterfactual Uplift Simulator */}
          <section className="card-editorial p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-editorial text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#C84B31]" />
                  {copy.triage.upliftTitle}
                </h2>
                <p className="text-xs text-slate-600">{copy.triage.upliftSubtitle}</p>
              </div>
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-right">
                <div className="text-[10px] font-bold uppercase text-emerald-800">
                  Live ONNX Counterfactual Lift
                </div>
                <div
                  data-testid="uplift-delta-readout"
                  className="font-mono text-sm font-extrabold text-emerald-700 tabular-nums"
                >
                  {(deltaIntrinsic * 100).toFixed(1)} pp · +{estDaysSaved.toFixed(1)}d · RM{' '}
                  {estMyrSaved.toFixed(0)} saved
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {[
                {
                  id: 'lever-photos',
                  checked: leverPhotos5,
                  onChange: setLeverPhotos5,
                  title: 'Upgrade Photos → 5 Daylight Angles',
                  stat: 'Blind: -34.3 pp (0→5) / -5.1 pp (1–4→5)',
                },
                {
                  id: 'lever-bio',
                  checked: leverBioName,
                  onChange: setLeverBioName,
                  title: 'Add Real Name + Structured EN/BM Bio',
                  stat: 'Blind: -5.2 pp · +RM 34.9 saved',
                },
                {
                  id: 'lever-unsure',
                  checked: leverClearUnsure,
                  onChange: setLeverClearUnsure,
                  title: 'Clear "Not Sure" Vet Intake Blanks',
                  stat: 'Blind: -4.7 pp transparency lift',
                },
                {
                  id: 'lever-deworm',
                  checked: leverDeworm,
                  onChange: setLeverDeworm,
                  title: 'Complete Starter Deworming (RM 15)',
                  stat: 'Blind: -0.3 pp + direct welfare',
                },
              ].map((lv) => (
                <label
                  key={lv.id}
                  className={`flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer transition-colors ${
                    lv.checked
                      ? 'border-[#0F524C] bg-[#E6F3F1]/70'
                      : 'border-[#E5DCCD] bg-[#FAF7F2]'
                  }`}
                >
                  <input
                    type="checkbox"
                    data-testid={lv.id}
                    checked={lv.checked}
                    onChange={(e) => lv.onChange(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded accent-[#0F524C]"
                  />
                  <div>
                    <div className="text-xs font-bold text-slate-900">{lv.title}</div>
                    <div className="text-[11px] text-slate-600 mt-0.5">{lv.stat}</div>
                  </div>
                </label>
              ))}
            </div>

            {/* Visual Before -> After Risk Bar */}
            <div className="space-y-2 rounded-xl bg-[#FAF7F2] border border-[#E5DCCD] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
                <span className="text-slate-600">
                  Baseline Adjusted Risk:{' '}
                  <strong className="font-mono text-[#C84B31]">
                    {(adjustedProb * 100).toFixed(1)}%
                  </strong>
                </span>
                <span className="text-slate-600">
                  After Presentation Fixes:{' '}
                  <strong className="font-mono text-emerald-700">
                    {(cfAdjustedProb * 100).toFixed(1)}%
                  </strong>
                </span>
              </div>
              <div className="space-y-1.5">
                <div className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className="h-full bg-[#C84B31] transition-all duration-300"
                    style={{ width: `${Math.max(4, Math.min(100, adjustedProb * 100))}%` }}
                  />
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className="h-full bg-[#0F524C] transition-all duration-300"
                    style={{ width: `${Math.max(4, Math.min(100, cfAdjustedProb * 100))}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Causal Integrity Callout */}
            <div className="rounded-xl border border-amber-300/80 bg-amber-50/75 p-3.5 flex gap-3">
              <Stethoscope className="h-5 w-5 text-amber-800 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-xs font-extrabold text-amber-950">
                  {copy.triage.causalBannerTitle}
                </h3>
                <p className="text-[11px] text-amber-900 leading-relaxed">
                  {copy.triage.causalBannerBody}
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Bottom Row: 1-Click Embeddable Micro-Sponsorship Widget + PetFinder Checklist */}
      <section className="card-editorial p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 className="font-editorial text-xl font-bold text-slate-900 flex items-center gap-2">
            <Code2 className="h-5 w-5 text-[#0F524C]" />
            {copy.triage.widgetTitle}
          </h2>
          <span className="inline-flex items-center gap-1 text-xs text-slate-600">
            <Info className="h-3.5 w-3.5 text-[#0F524C]" />
            Zero scraping of live petfinder.my — shelters embed voluntarily
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Live Embeddable Widget Preview */}
          <div className="lg:col-span-5 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Live Micro-Sponsorship Widget Preview
            </div>
            <div className="rounded-2xl border-2 border-[#0F524C]/25 bg-gradient-to-br from-[#FAF7F2] to-[#EBF4F2] p-4 shadow-sm space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="inline-block rounded-full bg-[#0F524C] px-2 py-0.5 text-[10px] font-bold text-white">
                    PAWBRIDGE VERIFIED ESCROW
                  </span>
                  <h3 className="font-editorial text-lg font-bold text-slate-900 mt-1">
                    Help {safePetName} in {stateName}
                  </h3>
                  <p className="text-xs text-slate-600">
                    {speciesLabel} · {form.Age}m · Est. RM {Math.round(careEst.totalCareCostGapMyr)}{' '}
                    care gap
                  </p>
                </div>
                <div className="rounded-lg bg-white px-2.5 py-1 border border-[#DFD5C5] text-right">
                  <div className="text-[10px] font-semibold text-slate-500">Urgency</div>
                  <div className="font-mono text-sm font-extrabold text-[#C84B31]">
                    {Math.round(adjustedProb * 100)}%
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'deworm', lbl: 'RM 15 Deworm' },
                  { id: 'vaccine', lbl: 'RM 45 Vaccine' },
                  {
                    id: form.Type === 2 ? 'cat_spay' : 'dog_spay',
                    lbl: form.Type === 2 ? 'RM 95 Spay' : 'RM 160 Spay',
                  },
                ].map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => openSponsorModal(chip.id)}
                    className="rounded-full border border-[#0F524C]/30 bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F524C] hover:bg-[#0F524C] hover:text-white transition-colors cursor-pointer"
                  >
                    {chip.lbl}
                  </button>
                ))}
              </div>

              <button
                type="button"
                data-testid="triage-sponsor-btn"
                onClick={() => openSponsorModal('vaccine')}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#C84B31] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#AD3B23] transition-colors cursor-pointer"
              >
                <HeartHandshake className="h-4 w-4" />
                <span>{copy.triage.sponsorBtn}</span>
              </button>
            </div>
          </div>

          {/* Copy-Paste iframe Snippet */}
          <div className="lg:col-span-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Copy-Paste &lt;iframe&gt; Snippet
              </span>
              <button
                type="button"
                onClick={handleCopyEmbed}
                className="inline-flex items-center gap-1 rounded-lg border border-[#D9CEBC] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F524C] hover:bg-[#F4EFE6] cursor-pointer"
              >
                <Copy className="h-3 w-3" />
                {copiedEmbed ? 'Copied!' : 'Copy HTML'}
              </button>
            </div>
            <pre className="rounded-xl border border-[#DFD5C5] bg-slate-900 p-3.5 text-[11px] font-mono text-teal-200 overflow-x-auto whitespace-pre-wrap break-all leading-relaxed">
              {embedSnippet}
            </pre>
            <p className="text-[11px] text-slate-500">
              Drop into any shelter microsite, Linktree, or adoption bio. Funds lock into clinic
              escrow with 30-day auto-reallocation protection.
            </p>
          </div>

          {/* PetFinder-Ready Listing Checklist */}
          <div className="lg:col-span-3 space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <ClipboardCheck className="h-3.5 w-3.5 text-[#0F524C]" />
              PetFinder-Ready Checklist
            </div>
            <ul className="space-y-2 rounded-xl surface-sand p-3.5">
              {checklist.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2 text-xs">
                  {item.ok ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="h-4 w-4 text-[#C84B31] shrink-0 mt-0.5" />
                  )}
                  <span className={item.ok ? 'text-slate-700' : 'text-slate-900 font-semibold'}>
                    {item.text}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
};
