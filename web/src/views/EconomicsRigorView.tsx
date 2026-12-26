import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Cpu,
  FlaskConical,
  Lock,
  Scale,
  Server,
  ShieldCheck,
} from 'lucide-react';
import type { Lang } from '../types';
import verifiedMetrics from '../data/verifiedMetrics.json';
import { t } from '../i18n';

interface EconomicsRigorViewProps {
  lang: Lang;
}

const USD_TO_MYR = 4.45;
const MEDIAN_TOP20_CARE_GAP_MYR = 605.1;

export const EconomicsRigorView: React.FC<EconomicsRigorViewProps> = ({ lang }) => {
  const copy = t(lang);

  const [mau, setMau] = useState<number>(10000);
  const [conversionPct, setConversionPct] = useState<number>(3.5);
  const [avgContributionMyr, setAvgContributionMyr] = useState<number>(28);
  const [matchMultiplier, setMatchMultiplier] = useState<number>(0.3);
  const [activePreset, setActivePreset] = useState<"conservative" | "base" | "optimistic" | "custom">("base");

  const applyPreset = (preset: 'conservative' | 'base' | 'optimistic') => {
    setActivePreset(preset);
    if (preset === 'conservative') {
      setConversionPct(1.5);
      setAvgContributionMyr(18);
      setMatchMultiplier(0.25);
    } else if (preset === 'base') {
      setConversionPct(3.5);
      setAvgContributionMyr(28);
      setMatchMultiplier(0.3);
    } else {
      setConversionPct(6.5);
      setAvgContributionMyr(42);
      setMatchMultiplier(0.3);
    }
  };

  const econ = useMemo(() => {
    const payingUsers = Math.round((mau * conversionPct) / 100);
    const grossMyr = payingUsers * avgContributionMyr;
    const grossUsd = grossMyr / USD_TO_MYR;

    // Canonical donor gross split: 90.0% Clinic/Shelter Escrow · 7.8% PetFinder.my Ops · 2.2% DuitNow-led Rail Fee
    // (~75% DuitNow QR / 15% FPX / 10% Card), plus 1:1 per-voucher brand match up to monthly pool cap (~30% of gross, 100% to Escrow)
    const railFeesMyr = grossMyr * 0.022;
    const netPetfinderOpsMyr = grossMyr * 0.078;
    const matchAddedMyr = grossMyr * matchMultiplier;
    const netShelterEscrowMyr = grossMyr * 0.9 + matchAddedMyr;
    const netTotalMyr = Math.max(0, netShelterEscrowMyr + netPetfinderOpsMyr);
    const netUsd = netTotalMyr / USD_TO_MYR;

    // Static GitHub Pages + Client WASM ONNX = $0.00 / 1k MAU
    // Scaled 50k MAU paid edge DB + transactional receipts = $0.36 / 1k MAU
    const scaledTechUsd = (mau / 1000) * 0.36;
    const scaledTechMyr = scaledTechUsd * USD_TO_MYR;
    const scaledRoi = scaledTechUsd > 0 ? netUsd / scaledTechUsd : 0;
    const petsFullyFunded = netShelterEscrowMyr / MEDIAN_TOP20_CARE_GAP_MYR;

    return {
      payingUsers,
      grossMyr,
      grossUsd,
      railFeesMyr,
      matchAddedMyr,
      netTotalMyr,
      netShelterEscrowMyr,
      netPetfinderOpsMyr,
      netUsd,
      scaledTechUsd,
      scaledTechMyr,
      scaledRoi,
      petsFullyFunded,
    };
  }, [mau, conversionPct, avgContributionMyr, matchMultiplier]);

  const totalFlowMyr = Math.max(1, econ.netShelterEscrowMyr + econ.netPetfinderOpsMyr + econ.railFeesMyr + econ.scaledTechMyr);
  const shelterPct = (econ.netShelterEscrowMyr / totalFlowMyr) * 100;
  const opsPct = (econ.netPetfinderOpsMyr / totalFlowMyr) * 100;
  const railPct = (econ.railFeesMyr / totalFlowMyr) * 100;
  const techPct = Math.max(0.4, (econ.scaledTechMyr / totalFlowMyr) * 100);

  return (
    <div className="space-y-6" data-testid="view-economics">
      {/* Header */}
      <section className="card-editorial p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#C84B31]">
              {copy.economics.eyebrow}
            </p>
            <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
              {copy.economics.title}
            </h1>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
              {copy.economics.subtitle}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['conservative', 'Conservative (1.5%)'],
                ['base', 'Base Case (3.5%)'],
                ['optimistic', 'Optimistic (6.5%)'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                data-testid={`econ-preset-${key}`}
                onClick={() => applyPreset(key)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${activePreset === key ? "border-[#0F524C] bg-[#0F524C] text-white shadow-xs" : "border-[#D9CEBC] bg-[#FAF7F2] text-[#0F524C] hover:bg-[#E6F3F1]"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive Unit Economics Simulator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Controls (5 cols) */}
        <section className="lg:col-span-5 card-editorial p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#EFE8DC] pb-3">
            <h2 className="font-editorial text-lg font-bold text-slate-900 flex items-center gap-2">
              <Coins className="h-4 w-4 text-[#0F524C]" />
              Monthly Fundraising Assumptions
            </h2>
            <span className="font-mono text-[11px] text-slate-500">1 USD = RM 4.45</span>
          </div>

          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <label htmlFor="slider-mau" className="font-bold text-slate-700">
                  Monthly Active Users (MAU)
                </label>
                <span data-testid="econ-mau-val" className="font-mono font-extrabold text-[#0F524C] tabular-nums">
                  {mau.toLocaleString()} MAU
                </span>
              </div>
              <input
                id="slider-mau"
                data-testid="slider-econ-mau"
                type="range"
                min={1000}
                max={100000}
                step={1000}
                value={mau}
                onChange={(e) => setMau(Number(e.target.value))}
                className="w-full"
              />
              <div className="flex justify-between text-[10px] font-mono text-slate-400">
                <span>1,000</span>
                <span>50,000</span>
                <span>100,000</span>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <label htmlFor="slider-conv" className="font-bold text-slate-700">
                  Paying / Tipping Conversion Rate
                </label>
                <span className="font-mono font-extrabold text-[#0F524C] tabular-nums">
                  {conversionPct.toFixed(1)}% ({econ.payingUsers.toLocaleString()} donors)
                </span>
              </div>
              <input
                id="slider-conv"
                data-testid="slider-econ-conv"
                type="range"
                min={1.5}
                max={6.5}
                step={0.1}
                value={conversionPct}
                onChange={(e) => setConversionPct(Number(e.target.value))}
                className="w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <label htmlFor="slider-avg-myr" className="font-bold text-slate-700">
                  Avg Contribution (MYR)
                </label>
                <span className="font-mono font-extrabold text-[#0F524C] tabular-nums">
                  RM {avgContributionMyr} (~${(avgContributionMyr / USD_TO_MYR).toFixed(2)})
                </span>
              </div>
              <input
                id="slider-avg-myr"
                data-testid="slider-econ-avg"
                type="range"
                min={10}
                max={60}
                step={1}
                value={avgContributionMyr}
                onChange={(e) => setAvgContributionMyr(Number(e.target.value))}
                className="w-full"
              />
            </div>

            <div>
              <div className="flex justify-between items-baseline gap-2 text-xs mb-1">
                <label htmlFor="slider-match" className="font-bold text-slate-700">
                  1:1 Brand Match Pool Cap (~30% gross)
                </label>
                <span className="font-mono font-extrabold text-[#0F524C] tabular-nums shrink-0">
                  {matchMultiplier.toFixed(2)}× (+RM {Math.round(econ.matchAddedMyr).toLocaleString()})
                </span>
              </div>
              <input
                id="slider-match"
                data-testid="slider-econ-match"
                type="range"
                min={0}
                max={0.5}
                step={0.05}
                value={matchMultiplier}
                onChange={(e) => setMatchMultiplier(Number(e.target.value))}
                className="w-full"
              />
            </div>
          </div>

          <div className="rounded-xl bg-[#E6F3F1] border border-[#B6DBD5] p-3.5 space-y-1">
            <div className="text-xs font-extrabold text-[#0F524C] flex items-center gap-1.5">
              <Server className="h-4 w-4" />
              Zero-Cost Browser-First Infrastructure Advantage
            </div>
            <p className="text-[11px] text-slate-700 leading-relaxed">
              Static GitHub Pages + client-side{' '}
              <strong className="font-mono">
                {verifiedMetrics.bundle.total_mb.toFixed(2)} MB
              </strong>{' '}
              {verifiedMetrics.bundle.model_count}-model ONNX WASM (
              <strong className="font-mono">
                {verifiedMetrics.bundle.tabular_antiabuse_kb.toFixed(1)} KB
              </strong>{' '}
              Tabular/Anti-Abuse +{' '}
              <strong className="font-mono">
                {verifiedMetrics.bundle.vision_int8_mb.toFixed(2)} MB
              </strong>{' '}
              INT8 Vision) = <strong className="font-mono">$0.00 / 1,000 MAU</strong> hosting &amp;
              ML inference. Even at 50k MAU paid edge DB + email receipts, tech spend stays at just{' '}
              <strong className="font-mono">$0.36 / 1,000 MAU</strong> (~RM 1.60).
            </p>
          </div>
        </section>

        {/* Live Outputs & Visual Breakdown (7 cols) */}
        <section className="lg:col-span-7 card-editorial p-5 space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl surface-sand p-3">
              <div className="text-[11px] font-semibold text-slate-600">Gross Raised / Mo</div>
              <div
                data-testid="econ-gross-myr"
                className="font-mono text-xl font-extrabold text-slate-900 tabular-nums mt-0.5"
              >
                RM {Math.round(econ.grossMyr).toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-500 font-mono">
                ${Math.round(econ.grossUsd).toLocaleString()} USD
              </div>
            </div>

            <div className="rounded-xl bg-[#E6F3F1] border border-[#B6DBD5] p-3">
              <div className="text-[11px] font-semibold text-[#0F524C]">Net Shelter + Ops</div>
              <div
                data-testid="econ-net-myr"
                className="font-mono text-xl font-extrabold text-[#0F524C] tabular-nums mt-0.5"
              >
                RM {Math.round(econ.netTotalMyr).toLocaleString()}
              </div>
              <div className="text-[11px] text-[#0F524C] font-mono">
                ${Math.round(econ.netUsd).toLocaleString()} USD
              </div>
            </div>

            <div className="rounded-xl surface-sand p-3">
              <div className="text-[11px] font-semibold text-slate-600">Tech Cost / Mo</div>
              <div className="font-mono text-xl font-extrabold text-emerald-700 tabular-nums mt-0.5">
                $0.00
              </div>
              <div className="text-[10px] text-slate-500 font-mono">
                Scaled: ${econ.scaledTechUsd.toFixed(2)}/mo
              </div>
            </div>

            <div className="rounded-xl bg-[#FDF2EE] border border-[#F2C3B5] p-3">
              <div className="text-[11px] font-semibold text-[#9C331C]">Scaled Funds / Tech</div>
              <div
                data-testid="econ-roi-val"
                className="font-mono text-xl font-extrabold text-[#C84B31] tabular-nums mt-0.5"
              >
                {Math.round(econ.scaledRoi).toLocaleString()}×
              </div>
              <div className="text-[10px] text-[#9C331C]">
                ~{econ.petsFullyFunded.toFixed(1)} Top-20% pets/mo
              </div>
            </div>
          </div>

          {/* Stacked Bar Flow Breakdown */}
          <div className="rounded-xl border border-[#E5DCCD] bg-[#FAF7F2] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-bold text-slate-800">
              <span>Canonical Split: 90.0% Clinic/Shelter Escrow · 7.8% PetFinder.my Ops · 2.2% DuitNow-led Rail</span>
              <span className="font-mono text-[#0F524C]">
                ~75% DuitNow / 15% FPX / 10% Card
              </span>
            </div>
            <div className="flex h-5 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                style={{ width: `${shelterPct}%` }}
                className="bg-[#0F524C] transition-all duration-300"
                title="Direct Shelter & Vet Clinic Escrow"
              />
              <div
                style={{ width: `${opsPct}%` }}
                className="bg-[#D97706] transition-all duration-300"
                title="PetFinder.my Operations"
              />
              <div
                style={{ width: `${railPct}%` }}
                className="bg-slate-400 transition-all duration-300"
                title="DuitNow / FPX / Stripe Fees"
              />
              <div
                style={{ width: `${techPct}%` }}
                className="bg-[#C84B31] transition-all duration-300"
                title="Scaled Tech Cost ($0.36/1k MAU)"
              />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <div>
                <span className="inline-block h-2 w-2 rounded-full bg-[#0F524C] mr-1.5" />
                <strong>Shelter Escrow:</strong> RM {Math.round(econ.netShelterEscrowMyr).toLocaleString()}
              </div>
              <div>
                <span className="inline-block h-2 w-2 rounded-full bg-[#D97706] mr-1.5" />
                <strong>PetFinder Ops:</strong> RM {Math.round(econ.netPetfinderOpsMyr).toLocaleString()}
              </div>
              <div>
                <span className="inline-block h-2 w-2 rounded-full bg-slate-400 mr-1.5" />
                <strong>Rail Fees:</strong> RM {Math.round(econ.railFeesMyr).toLocaleString()}
              </div>
              <div>
                <span className="inline-block h-2 w-2 rounded-full bg-[#C84B31] mr-1.5" />
                <strong>Scaled Tech:</strong> RM {econ.scaledTechMyr.toFixed(1)} ($0 static)
              </div>
            </div>
          </div>

          {/* Per 1,000 MAU Sensitivity Reference Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E5DCCD] text-[10px] text-slate-500 uppercase whitespace-nowrap">
                  <th className="py-2 pr-2">Scenario (per 1k MAU)</th>
                  <th className="py-2 pr-2 text-right">Conv</th>
                  <th className="py-2 pr-2 text-right">Gross MYR</th>
                  <th className="py-2 pr-2 text-right">Net MYR</th>
                  <th className="py-2 pr-2 text-right">Static / Scaled Tech</th>
                  <th className="py-2 pr-1 text-right">Scaled ROI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE8DC] font-mono tabular-nums">
                <tr>
                  <td className="py-2 pr-2 font-sans font-semibold text-slate-800">Conservative</td>
                  <td className="py-2 pr-2 text-right">1.5%</td>
                  <td className="py-2 pr-2 text-right">RM 270</td>
                  <td className="py-2 pr-2 text-right font-bold text-[#0F524C]">RM 332</td>
                  <td className="py-2 pr-2 text-right">$0.00 / $0.36</td>
                  <td className="py-2 pr-1 text-right font-bold text-emerald-700">207×</td>
                </tr>
                <tr className="bg-[#FAF7F2]">
                  <td className="py-2 pr-2 font-sans font-bold text-slate-900">Base Case</td>
                  <td className="py-2 pr-2 text-right">3.5%</td>
                  <td className="py-2 pr-2 text-right">RM 980</td>
                  <td className="py-2 pr-2 text-right font-bold text-[#0F524C]">RM 1,252</td>
                  <td className="py-2 pr-2 text-right">$0.00 / $0.36</td>
                  <td className="py-2 pr-1 text-right font-bold text-emerald-700">781×</td>
                </tr>
                <tr>
                  <td className="py-2 pr-2 font-sans font-semibold text-slate-800">Optimistic</td>
                  <td className="py-2 pr-2 text-right">6.5%</td>
                  <td className="py-2 pr-2 text-right">RM 2,730</td>
                  <td className="py-2 pr-2 text-right font-bold text-[#0F524C]">RM 3,489</td>
                  <td className="py-2 pr-2 text-right">$0.00 / $0.36</td>
                  <td className="py-2 pr-1 text-right font-bold text-emerald-700">2,178×</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Scientific Rigor & Model Verification Ledger */}
      <section className="card-editorial p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE8DC] pb-3">
          <div>
            <h2 className="font-editorial text-xl font-bold text-slate-900 flex items-center gap-2">
              <FlaskConical className="h-5 w-5 text-[#0F524C]" />
              Audited ML Validation &amp; Scientific Rigor Ledger
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Zero target leakage, zero RescuerID leakage, zero scraping, full MIT open-source
              reproducibility.
            </p>
          </div>
          <span
            data-testid="blind-holdout-badge"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0F524C] px-3.5 py-1 font-mono text-xs font-bold text-emerald-200 shadow-xs"
          >
            {verifiedMetrics.blind_holdout.unboxed ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
            ) : (
              <Lock className="h-3.5 w-3.5" />
            )}
            {verifiedMetrics.blind_holdout.status_label}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl surface-sand p-4 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F524C]">
              <Scale className="h-4 w-4" />
              Model A &amp; B (Blind Holdout)
            </div>
            <div className="font-mono text-xl font-extrabold text-slate-900">
              AUC {verifiedMetrics.blind_holdout.model_a_auc.toFixed(4)}{' '}
              <span className="text-[11px] font-semibold text-slate-500">
                (Dev {verifiedMetrics.model_a.oof_fold_mean_auc.toFixed(4)})
              </span>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              {verifiedMetrics.blind_holdout.adoption_rows.toLocaleString()} rows ·{' '}
              {verifiedMetrics.blind_holdout.adoption_unique_rescuers} unseen rescuers (0 overlap).
              PR-AUC <strong>{verifiedMetrics.blind_holdout.model_a_pr_auc.toFixed(4)}</strong>,
              Brier {verifiedMetrics.blind_holdout.model_a_brier.toFixed(4)}, ECE{' '}
              <strong>{verifiedMetrics.blind_holdout.model_a_ece.toFixed(4)}</strong>, Top-10%{' '}
              <strong>{verifiedMetrics.blind_holdout.model_a_top10_lift_x.toFixed(2)}×</strong> (
              {verifiedMetrics.blind_holdout.model_a_top10_long_stay_pct.toFixed(1)}% LS), Top-20%
              care gap <strong>RM {verifiedMetrics.blind_holdout.model_a_top20_median_care_gap_myr.toFixed(1)}</strong>{' '}
              (Dev RM {verifiedMetrics.model_a.top20_median_care_gap_myr.toFixed(0)}). Model B safe
              package: <strong>{verifiedMetrics.model_b.blind_combined_delta_pp.toFixed(2)} pp</strong>{' '}
              (0→5 photos {verifiedMetrics.model_b.blind_photos_0_to_5_pp.toFixed(2)} pp).
            </p>
          </div>

          <div className="rounded-xl surface-sand p-4 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F524C]">
              <Cpu className="h-4 w-4" />
              Model C · Pure INT8 Vision
            </div>
            <div className="font-mono text-xl font-extrabold text-slate-900">
              RMSE {verifiedMetrics.model_c_vision.blind_pure_vision_rmse.toFixed(2)}{' '}
              <span className="text-[11px] font-semibold text-emerald-700">
                R² {verifiedMetrics.model_c_vision.blind_pure_vision_r2.toFixed(3)}
              </span>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              All {verifiedMetrics.blind_holdout.pawpularity_rows.toLocaleString()} locked Blind
              Holdout JPEGs live on Kaggle:{' '}
              <strong>Spearman {verifiedMetrics.model_c_vision.blind_pure_vision_spearman.toFixed(3)}</strong>{' '}
              (p = {verifiedMetrics.model_c_vision.blind_pure_vision_spearman_p}), MAE{' '}
              {verifiedMetrics.model_c_vision.blind_pure_vision_mae.toFixed(2)}, 1-thread p50{' '}
              <strong>{verifiedMetrics.model_c_vision.int8_1thread_p50_ms.toFixed(2)} ms</strong>.
              Pure Vision (18.28) beat metadata-only ({verifiedMetrics.model_c_vision.blind_metadata_only_rmse.toFixed(2)})
              and naive 72/18/10 blend ({verifiedMetrics.model_c_vision.blind_blend_72_18_10_rmse.toFixed(2)}).
            </p>
          </div>

          <div className="rounded-xl surface-sand p-4 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F524C]">
              <ShieldCheck className="h-4 w-4" />
              Model D · Synthetic Benchmark
            </div>
            <div className="font-mono text-xl font-extrabold text-slate-900">
              AUC {verifiedMetrics.model_d.holdout_roc_auc.toFixed(4)}{' '}
              <span className="text-[11px] font-semibold text-[#C84B31]">
                {verifiedMetrics.model_d.holdout_effective_fraud_leakage_pct.toFixed(2)}% leak
              </span>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              <strong>Synthetic Adversarial Telemetry Benchmark</strong> (seed=9999, 2,500 simulated
              events — zero public payment logs exist): PR-AUC{' '}
              {verifiedMetrics.model_d.holdout_pr_auc.toFixed(4)}, F1@0.40{' '}
              <strong>{verifiedMetrics.model_d.holdout_f1_at_040.toFixed(4)}</strong>, Hard-Block FPR{' '}
              <strong>{verifiedMetrics.model_d.holdout_organic_hard_block_fpr_pct.toFixed(2)}%</strong>{' '}
              ({verifiedMetrics.model_d.holdout_std_organic_hard_block_fpr_pct.toFixed(2)}% std
              donors), {verifiedMetrics.model_d.holdout_malicious_blocked_pct.toFixed(2)}% blocked.
              Live gateway shadow-calibration in Phase-Next.
            </p>
          </div>

          <div className="rounded-xl surface-sand p-4 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F524C]">
              <CheckCircle2 className="h-4 w-4" />
              4-Model WASM &amp; Controls
            </div>
            <div
              data-testid="econ-bundle-footprint"
              className="font-mono text-xl font-extrabold text-slate-900"
            >
              {verifiedMetrics.bundle.total_mb.toFixed(2)} MB{' '}
              <span className="text-[11px] font-semibold text-[#0F524C]">
                {verifiedMetrics.model_c_vision.engine_status}
              </span>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              {verifiedMetrics.bundle.tabular_antiabuse_kb.toFixed(1)} KB Tabular/Anti-Abuse +{' '}
              {verifiedMetrics.bundle.vision_int8_mb.toFixed(2)} MB INT8 Vision. Gate 4 shuffle
              controls: <strong>{verifiedMetrics.model_a.gate4_shuffle_auc.toFixed(4)}</strong> /{' '}
              <strong>{verifiedMetrics.model_d.gate4_shuffle_auc.toFixed(4)}</strong>. Python↔TS
              parity <strong>{verifiedMetrics.parity_and_fuzz.max_abs_diff_gate}</strong> (100/100 +
              20/20 + 100/100 fuzz).
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
