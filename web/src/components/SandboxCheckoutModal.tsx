import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  CreditCard,
  Lock,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  AntiAbuseDecision,
  AntiAbuseTelemetryInput,
  CheckoutContext,
  Lang,
} from '../types';
import { onnxEngine } from '../ml/onnxEngine';
import { t } from '../i18n';

interface SandboxCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  context: CheckoutContext;
  lang: Lang;
}

interface MilestoneOption {
  id: string;
  label: string;
  labelBm: string;
  amount: number;
  category: 'vet' | 'care' | 'tip';
}

const MILESTONE_OPTIONS: MilestoneOption[] = [
  { id: 'deworm', label: 'Deworming Voucher', labelBm: 'Baucar Ubat Cacing', amount: 15, category: 'vet' },
  { id: 'vaccine', label: 'Core Vaccination', labelBm: 'Vaksinasi Asas', amount: 45, category: 'vet' },
  { id: 'cat_spay', label: 'Cat Spay / Neuter', labelBm: 'Pemandulan Kucing', amount: 95, category: 'vet' },
  { id: 'dog_spay', label: 'Dog Spay / Neuter', labelBm: 'Pemandulan Anjing', amount: 160, category: 'vet' },
  { id: 'care_pack', label: '7-Day Care Pack', labelBm: 'Pek Penjagaan 7 Hari', amount: 30, category: 'care' },
  { id: 'tip_5', label: 'PawStudio Tip (RM 5)', labelBm: 'Tip PawStudio (RM 5)', amount: 5, category: 'tip' },
  { id: 'tip_10', label: 'PawStudio Tip (RM 10)', labelBm: 'Tip PawStudio (RM 10)', amount: 10, category: 'tip' },
  { id: 'tip_20', label: 'PawStudio Tip (RM 20)', labelBm: 'Tip PawStudio (RM 20)', amount: 20, category: 'tip' },
];

type PaymentRail = 'duitnow' | 'fpx' | 'stripe';
type TelemetryMode = 'organic' | 'office_nat' | 'bot_attack';

const TELEMETRY_PROFILES: Record<TelemetryMode, { label: string; input: AntiAbuseTelemetryInput }> = {
  organic: {
    label: 'Standard Organic Donor (DuitNow/FPX)',
    input: {
      inter_event_sec: 84.5,
      dwell_time_sec: 96.2,
      events_per_ip24_10m: 2,
      accounts_per_device_24h: 1,
      account_age_hours: 240,
      target_rescuer_concentration: 0.18,
      phash_min_hamming_dist: 29,
      text_max_jaccard_sim: 0.08,
      pledge_amount_myr: 45,
      is_min_pledge_split: 0,
      interaction_entropy: 0.78,
      offpeak_sync_score: 0.12,
      verified_payment_rail: 1,
      prior_clean_sessions: 4,
    },
  },
  office_nat: {
    label: 'Office Wi-Fi Shared NAT (Borderline Step-Up)',
    input: {
      inter_event_sec: 12.0,
      dwell_time_sec: 16.0,
      events_per_ip24_10m: 14,
      accounts_per_device_24h: 3,
      account_age_hours: 18,
      target_rescuer_concentration: 0.82,
      phash_min_hamming_dist: 18,
      text_max_jaccard_sim: 0.45,
      pledge_amount_myr: 10,
      is_min_pledge_split: 0,
      interaction_entropy: 0.28,
      offpeak_sync_score: 0.58,
      verified_payment_rail: 0,
      prior_clean_sessions: 1,
    },
  },
  bot_attack: {
    label: 'Match-Laundering Bot Burst (Quarantine)',
    input: {
      inter_event_sec: 0.6,
      dwell_time_sec: 0.9,
      events_per_ip24_10m: 44,
      accounts_per_device_24h: 11,
      account_age_hours: 2.1,
      target_rescuer_concentration: 0.94,
      phash_min_hamming_dist: 24,
      text_max_jaccard_sim: 0.72,
      pledge_amount_myr: 2,
      is_min_pledge_split: 1,
      interaction_entropy: 0.12,
      offpeak_sync_score: 0.86,
      verified_payment_rail: 0,
      prior_clean_sessions: 0,
    },
  },
};

export const SandboxCheckoutModal: React.FC<SandboxCheckoutModalProps> = ({
  isOpen,
  onClose,
  context,
  lang,
}) => {
  const copy = t(lang);
  const defaultId =
    context.defaultMilestoneId ??
    (context.isPawStudioTip ? 'tip_10' : context.species === 'Cat' ? 'vaccine' : 'vaccine');

  const [selectedId, setSelectedId] = useState<string>(defaultId);
  const [coverFees, setCoverFees] = useState<boolean>(true);
  const [rail, setRail] = useState<PaymentRail>('duitnow');
  const [telemetryMode, setTelemetryMode] = useState<TelemetryMode>('organic');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [decision, setDecision] = useState<AntiAbuseDecision | null>(null);
  const [receiptId, setReceiptId] = useState<string | null>(null);
  const receiptRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      setSelectedId(
        context.defaultMilestoneId ?? (context.isPawStudioTip ? 'tip_10' : 'vaccine')
      );
      setDecision(null);
      setReceiptId(null);
    }
  }, [isOpen, context.defaultMilestoneId, context.isPawStudioTip, context.petName]);

  const milestone =
    MILESTONE_OPTIONS.find((m) => m.id === selectedId) ?? MILESTONE_OPTIONS[1];

  const breakdown = useMemo(() => {
    const base = milestone.amount;
    const feeCoverExtra = coverFees ? Number((base * 0.08).toFixed(2)) : 0;
    const totalCharged = Number((base + feeCoverExtra).toFixed(2));

    // Realistic Malaysian payment gateway costs
    let gatewayFee = 0;
    if (rail === 'duitnow') gatewayFee = Number(Math.max(0.1, totalCharged * 0.005).toFixed(2));
    else if (rail === 'fpx') gatewayFee = Number(Math.min(1.0, totalCharged * 0.15).toFixed(2));
    else gatewayFee = Number((totalCharged * 0.03 + 1.0).toFixed(2));

    const platformOps = coverFees
      ? Number(Math.max(0.25, feeCoverExtra - gatewayFee).toFixed(2))
      : Number((base * 0.078).toFixed(2));
    const escrowAmount = coverFees
      ? base
      : Number(Math.max(0, totalCharged - gatewayFee - platformOps).toFixed(2));

    const escrowPct = Math.round((escrowAmount / totalCharged) * 100);
    const opsPct = Math.round((platformOps / totalCharged) * 100);
    const gwPct = Math.max(1, 100 - escrowPct - opsPct);

    // 1:1 Corporate Brand Match capped at RM 25 per verified organic pledge
    const potentialMatch = Number(Math.min(base, 25).toFixed(2));

    return {
      base,
      feeCoverExtra,
      totalCharged,
      gatewayFee,
      platformOps,
      escrowAmount,
      escrowPct,
      opsPct,
      gwPct,
      potentialMatch,
    };
  }, [milestone.amount, coverFees, rail]);

  if (!isOpen) return null;

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      const profile = TELEMETRY_PROFILES[telemetryMode];
      const payload: AntiAbuseTelemetryInput = {
        ...profile.input,
        pledge_amount_myr: breakdown.base,
        verified_payment_rail: rail === 'duitnow' || rail === 'fpx' ? 1 : profile.input.verified_payment_rail,
      };
      const result = await onnxEngine.evaluateAntiAbuse(payload);
      setDecision(result);
      const stamp = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 12);
      setReceiptId(`PB-MY-SBX-${stamp}-${Math.floor(1000 + Math.random() * 9000)}`);
      requestAnimationFrame(() => receiptRef.current?.scrollIntoView({ behavior: "instant", block: "end" }));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-5 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Verified Milestone Checkout Sandbox"
      data-testid="sandbox-checkout-modal"
    >
      <div className="relative my-auto w-full max-w-3xl overflow-hidden rounded-2xl border border-[#DFD5C5] bg-[#FAF7F2] shadow-2xl">
        {/* Unmistakable Sandbox Banner */}
        <div className="flex items-center justify-between gap-2 bg-amber-500 px-4 py-2.5 text-slate-950">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold tracking-wide uppercase">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{copy.checkout.sandboxBanner}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            data-testid="close-sandbox-modal-btn"
            className="rounded-lg p-1 text-slate-950 hover:bg-black/10 transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[84vh] overflow-y-auto p-4 sm:p-5 space-y-3.5">
          {/* Recipient Pet Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-4 border border-[#E5DCCD]">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#0F524C]">
                {copy.checkout.title}
              </p>
              <h3 className="font-editorial text-xl font-bold text-slate-900">
                {context.petName}
                <span className="ml-2 text-sm font-sans font-medium text-slate-500">
                  {context.species} · {context.stateName}
                </span>
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">{context.rescuerTierLabel}</p>
            </div>
            <div className="rounded-xl bg-[#FDF2EE] border border-[#F3C8BC] px-3 py-1.5 text-right">
              <div className="text-[11px] font-semibold text-[#A43820]">Long-Stay Risk</div>
              <div className="font-mono text-lg font-bold text-[#C84B31] tabular-nums">
                {context.riskPct.toFixed(1)}%
              </div>
            </div>
          </div>

          {/* Step 1: Select Concrete MYR Milestone */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
              1. Select Verified MYR Milestone or PawStudio Tip
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {MILESTONE_OPTIONS.map((opt) => {
                const active = opt.id === selectedId;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`milestone-opt-${opt.id}`}
                    onClick={() => {
                      setSelectedId(opt.id);
                      setDecision(null);
                    }}
                    className={`rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                      active
                        ? 'border-[#0F524C] bg-[#E6F3F1] ring-1 ring-[#0F524C]'
                        : 'border-[#E5DCCD] bg-white hover:border-[#0F524C]/40'
                    }`}
                  >
                    <div className="font-mono text-sm font-bold text-[#0F524C] tabular-nums">
                      RM {opt.amount}
                    </div>
                    <div className="text-xs font-semibold text-slate-800 leading-tight mt-0.5">
                      {lang === 'bm' ? opt.labelBm : opt.label}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Payment Rail + Optional +8% Fee Coverage */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                2. Malaysian Payment Rail (Mock)
              </label>
              <div className="space-y-2">
                {[
                  {
                    id: 'duitnow' as const,
                    name: 'DuitNow QR',
                    sub: '0.5% MDR · Instant verified MY rail',
                    icon: <QrCode className="h-4 w-4 text-[#0F524C]" />,
                  },
                  {
                    id: 'fpx' as const,
                    name: 'FPX Online Banking',
                    sub: 'Maybank2u / CIMB / Public Bank · RM 1 flat',
                    icon: <Building2 className="h-4 w-4 text-[#0F524C]" />,
                  },
                  {
                    id: 'stripe' as const,
                    name: 'Stripe MYR Card',
                    sub: '3.0% + RM 1.00 · Visa / Mastercard',
                    icon: <CreditCard className="h-4 w-4 text-[#0F524C]" />,
                  },
                ].map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    data-testid={`rail-${r.id}`}
                    onClick={() => {
                      setRail(r.id);
                      setDecision(null);
                    }}
                    className={`w-full flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-all cursor-pointer ${
                      rail === r.id
                        ? 'border-[#0F524C] bg-[#E6F3F1]'
                        : 'border-[#E5DCCD] bg-white hover:bg-[#F4EFE6]'
                    }`}
                  >
                    {r.icon}
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900">{r.name}</div>
                      <div className="text-[11px] text-slate-600 truncate">{r.sub}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                  3. Fee Coverage &amp; Anti-Abuse Session Test
                </label>
                <label className="flex items-start gap-2.5 rounded-xl border border-[#E5DCCD] bg-white p-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={coverFees}
                    onChange={(e) => {
                      setCoverFees(e.target.checked);
                      setDecision(null);
                    }}
                    data-testid="cover-fees-checkbox"
                    className="mt-0.5 h-4 w-4 rounded accent-[#0F524C]"
                  />
                  <span className="text-xs text-slate-700 leading-snug">
                    <strong className="text-slate-900">Add +8% fee coverage</strong> (+RM{' '}
                    {breakdown.feeCoverExtra.toFixed(2)}) so{' '}
                    <strong>100% of RM {breakdown.base}</strong> goes directly to Clinic/Shelter
                    Escrow.
                  </span>
                </label>
              </div>

              <div className="rounded-xl border border-[#E5DCCD] bg-white p-3">
                <label
                  htmlFor="sandbox-telemetry-mode"
                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5"
                >
                  Live Model D Session Telemetry
                </label>
                <select
                  id="sandbox-telemetry-mode"
                  data-testid="sandbox-telemetry-select"
                  value={telemetryMode}
                  onChange={(e) => {
                    setTelemetryMode(e.target.value as TelemetryMode);
                    setDecision(null);
                  }}
                  className="w-full rounded-lg border border-[#D9CEBC] bg-[#FAF7F2] px-2.5 py-1.5 text-xs font-medium text-slate-800"
                >
                  {Object.entries(TELEMETRY_PROFILES).map(([key, prof]) => (
                    <option key={key} value={key}>
                      {prof.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Transparent Money Split Bar */}
          <div className="rounded-xl border border-[#E5DCCD] bg-white p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-800">Transparent Money Split</span>
              <span className="font-mono font-bold text-[#0F524C] tabular-nums">
                Total: RM {breakdown.totalCharged.toFixed(2)}
              </span>
            </div>
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                style={{ width: `${breakdown.escrowPct}%` }}
                className="bg-[#0F524C]"
                title="Clinic / Shelter Escrow"
              />
              <div
                style={{ width: `${breakdown.opsPct}%` }}
                className="bg-[#D97706]"
                title="PetFinder.my Platform Ops"
              />
              <div
                style={{ width: `${breakdown.gwPct}%` }}
                className="bg-slate-400"
                title="Payment Gateway"
              />
            </div>
            <div className="grid grid-cols-3 gap-2 text-[11px]">
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#0F524C] shrink-0" />
                <span className="text-slate-700">
                  Escrow <strong>RM {breakdown.escrowAmount.toFixed(2)}</strong> ({breakdown.escrowPct}%)
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#D97706] shrink-0" />
                <span className="text-slate-700">
                  PetFinder Ops <strong>RM {breakdown.platformOps.toFixed(2)}</strong> ({breakdown.opsPct}%)
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-slate-400 shrink-0" />
                <span className="text-slate-700">
                  Gateway <strong>RM {breakdown.gatewayFee.toFixed(2)}</strong> ({breakdown.gwPct}%)
                </span>
              </div>
            </div>
            <p className="text-[11px] text-slate-700 border-t border-[#F0E9DC] pt-2 leading-relaxed">
              <strong>Canonical Platform Split:</strong>{' '}
              <span className="font-mono">90.0%</span> Clinic/Shelter Escrow ·{' '}
              <span className="font-mono">7.8%</span> PetFinder.my Ops ·{' '}
              <span className="font-mono">2.2%</span> DuitNow-led Rail Fee (~75% DuitNow QR / 15%
              FPX / 10% Card). <strong>Brand Match:</strong> 1:1 per-voucher match up to monthly
              brand pool cap (~30% of gross).
            </p>
            <p className="text-[11px] text-slate-600 pt-1 leading-relaxed">
              <Lock className="inline h-3 w-3 mr-1 text-[#0F524C]" />
              {copy.checkout.reallocationRule}
            </p>
          </div>

          {/* Action CTA */}
          <button
            type="button"
            disabled={submitting}
            onClick={handleConfirm}
            data-testid="confirm-sandbox-pledge-btn"
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#0F524C] px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#0A3D39] disabled:opacity-60 transition-colors cursor-pointer"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>{submitting ? 'Running Model D ONNX WASM...' : copy.checkout.confirmBtn}</span>
          </button>

          {/* Live Model D Verdict + Verifiable Sandbox Receipt */}
          {decision && (
            <div
              ref={receiptRef}
              data-testid="sandbox-receipt-card"
              className={`rounded-xl border p-4 space-y-3 ${
                decision.verdict === 'ALLOW'
                  ? 'border-emerald-300 bg-emerald-50/80'
                  : decision.verdict === 'STEP_UP_CHALLENGE'
                    ? 'border-amber-300 bg-amber-50/90'
                    : 'border-rose-300 bg-rose-50/90'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {decision.verdict === 'ALLOW' ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                  ) : (
                    <ShieldAlert className="h-5 w-5 text-rose-700" />
                  )}
                  <span className="text-sm font-extrabold tracking-tight text-slate-900">
                    Model D Verdict: {decision.verdict}
                  </span>
                </div>
                <span className="font-mono text-xs font-semibold rounded-full bg-white/90 px-2.5 py-0.5 border border-slate-200 tabular-nums">
                  Risk {(decision.hybridRiskScore * 100).toFixed(2)}% · {decision.latencyMs.toFixed(2)} ms ·{' '}
                  {decision.backend}
                </span>
              </div>

              {decision.verdict === 'ALLOW' ? (
                <div className="space-y-2 text-xs text-slate-800">
                  <div className="flex items-center gap-1.5 font-bold text-emerald-800">
                    <Sparkles className="h-4 w-4" />
                    <span>
                      1:1 Per-Voucher Brand Match UNLOCKED (+RM {breakdown.potentialMatch.toFixed(2)} under monthly pool cap ~30% gross → Total Shelter Impact RM{' '}
                      {(breakdown.escrowAmount + breakdown.potentialMatch).toFixed(2)}!)
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-white/90 p-3 border border-emerald-200 font-mono text-[11px]">
                    <div>
                      <span className="text-slate-500 block">SANDBOX RECEIPT ID</span>
                      <span className="font-bold text-slate-900">{receiptId}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">ESCROW LOCK</span>
                      <span className="font-bold text-[#0F524C]">
                        Clinic Receipt + pHash Required
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">BENEFICIARY</span>
                      <span className="font-bold text-slate-900">
                        {context.petName} ({context.stateName})
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">PAYMENT RAIL</span>
                      <span className="font-bold text-slate-900 uppercase">
                        {rail} (SANDBOX RM 0.00 REAL)
                      </span>
                    </div>
                  </div>
                </div>
              ) : decision.verdict === 'STEP_UP_CHALLENGE' ? (
                <p className="text-xs text-amber-950 leading-relaxed">
                  <strong>Gentle Step-Up Triggered (0.40–0.78):</strong> Donor pledge is NOT blocked
                  (protecting shared office/campus Wi-Fi users), but the{' '}
                  <strong>RM {breakdown.potentialMatch.toFixed(2)} Corporate Match Pool</strong> is
                  held pending a 1-click Cloudflare Turnstile or DuitNow micro-verification check.
                </p>
              ) : (
                <p className="text-xs text-rose-950 leading-relaxed">
                  <strong>Quarantine Block (&gt;= 0.78):</strong> Corporate Match Pool{' '}
                  <strong>RM {breakdown.potentialMatch.toFixed(2)} PROTECTED</strong> from automated
                  farming.{' '}
                  {decision.layer1Reasons.length > 0 && (
                    <span className="font-mono">
                      Layer-1 rules: {decision.layer1Reasons.join(', ')}
                    </span>
                  )}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
