import React, { useEffect, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Lock,
  ShieldCheck,
  Sliders,
  Sparkles,
  Timer,
} from 'lucide-react';
import scenariosData from '../data/anti_abuse_scenarios.json';
import verifiedMetrics from '../data/verifiedMetrics.json';
import type {
  AntiAbuseDecision,
  AntiAbuseTelemetryStrict,
  Lang,
} from '../types';
import { onnxEngine } from '../ml/onnxEngine';
import { sanitizeAntiAbuseTelemetry } from '../ml/antiAbuseEngine';
import { t } from '../i18n';

interface AntiAbuseViewProps {
  lang: Lang;
}

interface ScenarioItem {
  case_id: number;
  scenario_title: string;
  ground_truth_class: string;
  ground_truth_is_abuse: number;
  input_features: AntiAbuseTelemetryStrict;
  expected_verdict: string;
}

const SCENARIOS = scenariosData.scenarios as ScenarioItem[];

const SLIDER_SPECS: Array<{
  key: keyof AntiAbuseTelemetryStrict;
  label: string;
  min: number;
  max: number;
  step: number;
  unit?: string;
}> = [
  { key: 'inter_event_sec', label: 'Inter-Event Gap', min: 0.1, max: 200, step: 0.5, unit: 's' },
  { key: 'dwell_time_sec', label: 'Page Dwell Time', min: 0.2, max: 200, step: 0.5, unit: 's' },
  { key: 'events_per_ip24_10m', label: 'Events / IP (/24, 10m)', min: 1, max: 80, step: 1 },
  { key: 'accounts_per_device_24h', label: 'Accounts / Device (24h)', min: 1, max: 20, step: 1 },
  { key: 'account_age_hours', label: 'Account Age', min: 0.5, max: 500, step: 1, unit: 'h' },
  { key: 'target_rescuer_concentration', label: 'Target Concentration', min: 0, max: 1, step: 0.02 },
  { key: 'phash_min_hamming_dist', label: 'Photo pHash Distance', min: 0, max: 40, step: 1 },
  { key: 'text_max_jaccard_sim', label: 'Bio Text Similarity', min: 0, max: 1, step: 0.02 },
  { key: 'pledge_amount_myr', label: 'Pledge Amount (MYR)', min: 1, max: 200, step: 1, unit: ' RM' },
  { key: 'is_min_pledge_split', label: 'RM 1–3 Split Pattern', min: 0, max: 1, step: 1 },
  { key: 'interaction_entropy', label: 'Interaction Entropy', min: 0, max: 1, step: 0.02 },
  { key: 'offpeak_sync_score', label: 'Off-Peak Sync Score', min: 0, max: 1, step: 0.02 },
  { key: 'verified_payment_rail', label: 'Verified MY Rail (DuitNow/FPX)', min: 0, max: 1, step: 1 },
  { key: 'prior_clean_sessions', label: 'Prior Clean Sessions', min: 0, max: 20, step: 1 },
];

const SHORT_SCENARIO_LABELS: Record<string, string> = {
  organic_standard: 'Standard Organic Donor',
  organic_hard_negative: 'Office-NAT Hard Negative',
  velocity_farm: 'Velocity Farm Bot',
  sybil_ring: 'Sybil Device Ring',
  duplicate_replay: 'Duplicate Photo/Copy Replay',
  match_laundering: 'Micro-Pledge Laundering',
  stealth_bot: 'Residential-Proxy Stealth Bot',
};

export const AntiAbuseView: React.FC<AntiAbuseViewProps> = ({ lang }) => {
  const copy = t(lang);
  const [selectedClass, setSelectedClass] = useState<string>(SCENARIOS[0].ground_truth_class);
  const [telemetry, setTelemetry] = useState<AntiAbuseTelemetryStrict>(
    sanitizeAntiAbuseTelemetry(SCENARIOS[0].input_features)
  );
  const [decision, setDecision] = useState<AntiAbuseDecision | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await onnxEngine.evaluateAntiAbuse(telemetry);
      if (!cancelled) setDecision(res);
    })();
    return () => {
      cancelled = true;
    };
  }, [telemetry]);

  const handlePickScenario = (sc: ScenarioItem) => {
    setSelectedClass(sc.ground_truth_class);
    setTelemetry(sanitizeAntiAbuseTelemetry(sc.input_features));
  };

  const verdictUi =
    decision?.verdict === 'QUARANTINE_BLOCK'
      ? {
          bg: 'bg-rose-50 border-rose-300',
          badge: 'bg-rose-700 text-white',
          icon: <AlertOctagon className="h-6 w-6 text-rose-700" />,
          poolText: 'BLOCKED — Corporate Match Pool Protected (RM 0 leaked)',
          poolCls: 'text-rose-900 bg-rose-100/90 border-rose-200',
        }
      : decision?.verdict === 'STEP_UP_CHALLENGE'
        ? {
            bg: 'bg-amber-50 border-amber-300',
            badge: 'bg-amber-600 text-white',
            icon: <AlertTriangle className="h-6 w-6 text-amber-700" />,
            poolText: 'HELD PENDING TURNSTILE / MICRO-CHECK (No Hard Ban on Organic User)',
            poolCls: 'text-amber-950 bg-amber-100/90 border-amber-200',
          }
        : {
            bg: 'bg-emerald-50 border-emerald-300',
            badge: 'bg-emerald-700 text-white',
            icon: <CheckCircle2 className="h-6 w-6 text-emerald-700" />,
            poolText: 'UNLOCKED — 1:1 Corporate Brand Match Released Instantly',
            poolCls: 'text-emerald-950 bg-emerald-100/80 border-emerald-200',
          };

  return (
    <div className="space-y-6" data-testid="view-antiabuse">
      {/* Header */}
      <section className="card-editorial p-5 sm:p-6">
        <p className="text-[11px] font-bold uppercase tracking-widest text-[#C84B31]">
          {copy.antiabuse.eyebrow}
        </p>
        <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
          {copy.antiabuse.title}
        </h1>
        <p className="text-sm text-slate-600 mt-1.5 max-w-3xl leading-relaxed">
          {copy.antiabuse.subtitle}
        </p>
        <div
          data-testid="antiabuse-synthetic-disclosure"
          className="mt-3 inline-flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50/90 px-3 py-2 text-[11px] text-amber-950"
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-700 mt-0.5" />
          <span>
            <strong>Explicit Disclosure — Synthetic Adversarial Telemetry Benchmark:</strong> Zero
            public PetFinder.my payment/fraud logs exist; Model D is benchmarked on fresh unseen{' '}
            <code className="font-mono font-bold">seed=9999</code> (2,500 simulated events) with{' '}
            <strong>live payment-gateway shadow-calibration planned in Phase-Next</strong>.
          </span>
        </div>

        {/* 7 Scenario Cards */}
        <div className="mt-4">
          <div className="text-xs font-bold text-slate-700 mb-2">
            {copy.antiabuse.scenariosTitle}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
            {SCENARIOS.map((sc) => {
              const active = selectedClass === sc.ground_truth_class;
              const isOrganic = sc.ground_truth_is_abuse === 0;
              return (
                <button
                  key={sc.ground_truth_class}
                  type="button"
                  data-testid={`scenario-${sc.ground_truth_class}`}
                  onClick={() => handlePickScenario(sc)}
                  className={`rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                    active
                      ? 'border-[#0F524C] bg-[#0F524C] text-white shadow-sm'
                      : 'border-[#E5DCCD] bg-[#FAF7F2] text-slate-800 hover:bg-[#EFE8DC]'
                  }`}
                >
                  <span
                    className={`inline-block rounded-full px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${
                      active
                        ? 'bg-white/20 text-white'
                        : isOrganic
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {isOrganic ? 'Organic' : 'Attack'}
                  </span>
                  <div className="text-[11px] font-bold leading-snug mt-1">
                    {SHORT_SCENARIO_LABELS[sc.ground_truth_class] ?? sc.scenario_title}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main 2-Column Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left (7 cols): 14 Telemetry Sliders */}
        <section className="lg:col-span-7 card-editorial p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#EFE8DC] pb-3">
            <h2 className="font-editorial text-lg font-bold text-slate-900 flex items-center gap-2">
              <Sliders className="h-4 w-4 text-[#0F524C]" />
              {copy.antiabuse.slidersTitle}
            </h2>
            <span className="font-mono text-[11px] text-slate-500">
              model_d_anti_abuse.onnx (71.5 KB)
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3">
            {SLIDER_SPECS.map((spec) => {
              const val = telemetry[spec.key];
              const isBinary = spec.max === 1 && spec.step === 1;
              return (
                <div key={spec.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor={`slider-${spec.key}`} className="font-semibold text-slate-700">
                      {spec.label}
                    </label>
                    <span className="font-mono font-bold text-[#0F524C] tabular-nums">
                      {isBinary
                        ? val >= 0.5
                          ? 'YES (1)'
                          : 'NO (0)'
                        : `${Number(val).toFixed(spec.step < 1 ? 2 : 0)}${spec.unit ?? ''}`}
                    </span>
                  </div>
                  <input
                    id={`slider-${spec.key}`}
                    data-testid={`slider-${spec.key}`}
                    type="range"
                    min={spec.min}
                    max={spec.max}
                    step={spec.step}
                    value={Math.min(spec.max, Math.max(spec.min, val))}
                    onChange={(e) =>
                      setTelemetry((prev) => ({
                        ...prev,
                        [spec.key]: Number(e.target.value),
                      }))
                    }
                    className="w-full"
                  />
                </div>
              );
            })}
          </div>
        </section>

        {/* Right (5 cols): Live Hybrid Verdict + Benchmark Cards */}
        <div className="lg:col-span-5 space-y-5">
          {decision && (
            <section
              data-testid="antiabuse-verdict-card"
              className={`rounded-2xl border-2 p-5 space-y-4 ${verdictUi.bg}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  {verdictUi.icon}
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      {copy.antiabuse.verdictTitle}
                    </div>
                    <div
                      data-testid="antiabuse-verdict-label"
                      className="text-xl font-extrabold text-slate-900"
                    >
                      {decision.verdict}
                    </div>
                  </div>
                </div>
                <span
                  data-testid="antiabuse-latency-badge"
                  className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 border border-slate-200 font-mono text-[11px] font-semibold text-slate-700 tabular-nums"
                >
                  <Timer className="h-3 w-3" />
                  {decision.latencyMs.toFixed(2)} ms · {decision.backend}
                </span>
              </div>

              {/* Risk Meter with 0.40 and 0.78 Thresholds */}
              <div className="space-y-1.5 rounded-xl bg-white/90 p-3.5 border border-slate-200/80">
                <div className="flex justify-between text-xs font-semibold">
                  <span>Hybrid Risk Score</span>
                  <span
                    data-testid="antiabuse-hybrid-score"
                    className="font-mono font-extrabold text-slate-900 tabular-nums"
                  >
                    {(decision.hybridRiskScore * 100).toFixed(2)}% (ONNX ML:{' '}
                    {(decision.mlProb * 100).toFixed(2)}%)
                  </span>
                </div>
                <div className="relative h-3 w-full rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-200 ${
                      decision.hybridRiskScore >= 0.78
                        ? 'bg-rose-600'
                        : decision.hybridRiskScore >= 0.4
                          ? 'bg-amber-500'
                          : 'bg-emerald-600'
                    }`}
                    style={{ width: `${Math.max(2, decision.hybridRiskScore * 100)}%` }}
                  />
                  {/* Threshold markers */}
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-slate-900/50"
                    style={{ left: '40%' }}
                    title="Step-Up threshold 0.40"
                  />
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-slate-900/70"
                    style={{ left: '78%' }}
                    title="Quarantine threshold 0.78"
                  />
                </div>
                <div className="flex justify-between font-mono text-[10px] text-slate-500">
                  <span>ALLOW &lt; 0.40</span>
                  <span>STEP-UP 0.40–0.78</span>
                  <span>QUARANTINE &ge; 0.78</span>
                </div>
              </div>

              {/* Layer-1 Hard Rule Inspector */}
              <div className="rounded-xl bg-white/90 p-3 border border-slate-200/80 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                  <span className="flex items-center gap-1.5">
                    <Lock className="h-3.5 w-3.5 text-[#0F524C]" />
                    Layer-1 Deterministic Hard Rules
                  </span>
                  <span
                    className={`font-mono text-[11px] px-2 py-0.5 rounded-full ${
                      decision.layer1Triggered
                        ? 'bg-rose-100 text-rose-800 font-bold'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {decision.layer1Triggered ? 'TRIGGERED (>=0.99)' : 'NONE'}
                  </span>
                </div>
                {decision.layer1Reasons.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {decision.layer1Reasons.map((r) => (
                      <span
                        key={r}
                        className="rounded-md bg-rose-100 px-2 py-0.5 font-mono text-[11px] font-bold text-rose-900"
                      >
                        {r}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-600">
                    No hard-rule tripwires fired; decision driven smoothly by calibrated LightGBM
                    ONNX risk score.
                  </p>
                )}
              </div>

              {/* Corporate Match Pool Status */}
              <div className={`rounded-xl border px-3.5 py-2.5 text-xs font-bold flex items-center gap-2 ${verdictUi.poolCls}`}>
                <Sparkles className="h-4 w-4 shrink-0" />
                <span>Match Pool: {verdictUi.poolText}</span>
              </div>
            </section>
          )}

          {/* Standardized Synthetic Adversarial Telemetry Benchmark (seed=9999) */}
          <section className="card-editorial p-5 space-y-3">
            <h2 className="font-editorial text-base font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#0F524C]" />
              {copy.antiabuse.benchmarkTitle}
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                {
                  label: 'Synthetic Holdout AUC',
                  value: verifiedMetrics.model_d.holdout_roc_auc.toFixed(4),
                  sub: `PR-AUC ${verifiedMetrics.model_d.holdout_pr_auc.toFixed(4)} · seed=9999`,
                },
                {
                  label: 'F1 @ 0.40 Step-Up',
                  value: verifiedMetrics.model_d.holdout_f1_at_040.toFixed(4),
                  sub: `Prec ${verifiedMetrics.model_d.holdout_precision_at_040.toFixed(3)} / Rec ${verifiedMetrics.model_d.holdout_recall_at_040.toFixed(3)}`,
                },
                {
                  label: 'Organic Hard-Block FPR',
                  value: `${verifiedMetrics.model_d.holdout_organic_hard_block_fpr_pct.toFixed(2)}%`,
                  sub: `${verifiedMetrics.model_d.holdout_std_organic_hard_block_fpr_pct.toFixed(2)}% std donors`,
                },
                {
                  label: 'Effective Fraud Leakage',
                  value: `${verifiedMetrics.model_d.holdout_effective_fraud_leakage_pct.toFixed(2)}%`,
                  sub: `${verifiedMetrics.model_d.holdout_malicious_blocked_pct.toFixed(2)}% malicious blocked`,
                },
              ].map((m) => (
                <div key={m.label} className="rounded-xl surface-sand p-2.5">
                  <div className="text-[10px] font-semibold text-slate-600">{m.label}</div>
                  <div className="font-mono text-lg font-extrabold text-[#0F524C] tabular-nums">
                    {m.value}
                  </div>
                  <div className="text-[10px] text-slate-500">{m.sub}</div>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              <strong>2,500 simulated events</strong> (1,700 std organic + 300 office-NAT/vol hard
              negatives + 500 bots: Velocity/Sybil/Duplicate/Laundering <strong>100%</strong> caught
              @0.40, Stealth 79%). Gate 4 shuffle:{' '}
              <strong className="font-mono">0.5139 (PASS)</strong>. Live gateway shadow-calibration
              in Phase-Next.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};
