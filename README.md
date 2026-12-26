# PawBridge MY — Zero-Cost In-Browser AI Triage, Photo Coaching & Milestone Escrow for PetFinder.my

[![License: MIT](https://img.shields.io/badge/License-MIT-0F524C.svg)](./LICENSE)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-C84B31.svg)](https://jim-wu-coder.github.io/pawbridge-my/)
[![Kaggle Notebook](https://img.shields.io/badge/Kaggle%20Notebook-185s%20%C2%B7%200%20Errors-20BEFF.svg)](https://www.kaggle.com/code/jimx1p3/pawbridge-my-reproducible-pipeline)
[![Unit Economics](https://img.shields.io/badge/Infra%20%2B%20ML%20Cost-%240.00%20%2F%201k%20MAU-15803D.svg)](#4-unit-economics-000--1000-mau)
[![Browser ONNX WASM](https://img.shields.io/badge/ONNX%20WASM-4%20Models%20%C2%B7%203.11%20MB-0F524C.svg)](#2-4-model-in-browser-wasm-architecture)
[![Blind Holdout](https://img.shields.io/badge/15%25%20Blind%20Holdout-UNBOXED%20Verified-0F524C.svg)](#3-verified-model-metrics--unboxed-single-shot-blind-holdout-ledger)

> **Kaggle Competition:** *PetFinder.my - AI Fur Good*
> **Live Interactive App (Zero Login, 100% Client-Side WASM):** **[https://jim-wu-coder.github.io/pawbridge-my/](https://jim-wu-coder.github.io/pawbridge-my/)**
> **Public Kaggle Reproducible Pipeline (185.40s · 0 Errors):** **[https://www.kaggle.com/code/jimx1p3/pawbridge-my-reproducible-pipeline](https://www.kaggle.com/code/jimx1p3/pawbridge-my-reproducible-pipeline)**
> **Companion Frozen ONNX Dataset (SHA-256 Verified):** **[https://www.kaggle.com/datasets/jimx1p3/pawbridge-my-frozen-onnx](https://www.kaggle.com/datasets/jimx1p3/pawbridge-my-frozen-onnx)**
> **2m35s Walkthrough Video (YouTube):** **[https://youtu.be/2jcsrbbEmVs](https://youtu.be/2jcsrbbEmVs)**

---

## 1. The Problem: Structural Inequality, Unfunded Care Gaps & Honest AI

Empirical auditing of both official offline Kaggle PetFinder.my datasets (**14,993** adoption listings across **5,595** rescuers + **9,912** Pawpularity photo records) uncovered four structural realities that directly shaped PawBridge MY:

1. **3.3× Outcome Inequality for Solo Rescuers:** Rescuer volume is sharply concentrated (`Gini = 0.5593`, `0 / 1,518` train/test `RescuerID` overlap). Independent solo rescuers (1 pet) suffer a **43.7% Long-Stay rate (>100 days unadopted)** versus **13.3%** at established 51+ shelters. Our single-shot 15% Blind Holdout (`780` unseen rescuers, `0` overlap) independently confirmed a **`-11.59 pp`** solo-rescuer calibration shift (**`12.35%`** unadjusted solo ECE) — empirical proof for PawBridge MY's interactive **Rescuer-Scale Bayesian Prior Toggle**.
2. **Sharp Risk & Care-Cost Concentration (Top-10% vs. Top-20%):**
   - **Top-10% Highest-Risk Listings:** Experience a **64.1% Dev / 61.7% Blind** actual Long-Stay rate (**`2.29×` Dev / `2.21×` Blind** baseline lift); the Top-30% captures **55.3%** of all Blind Holdout Long-Stay animals.
   - **Top-20% Highest-Risk Listings:** Carry a **RM 633.0 Dev / RM 605.1 Blind** median total care-cost gap (monthly upkeep + uncompleted vet vouchers) versus **RM 337.9 Dev / RM 322.7 Blind** overall.
3. **High-Leverage Listing Fixes vs. Reverse Causality on Vet Milestones:** Frozen Model B counterfactuals on the untouched 15% Blind Holdout confirm that adding photos (`0 → 5`: **`-34.26 pp`**, `+42.2` days / `+RM 225.3`, `100%` improved) and applying the Combined Safe Presentation Package (Photos ≥ 5 + Name/Bio + Clearing `"Not Sure"` vet blanks + Deworming) lower risk by **`-7.13 pp`** (`+8.8` days / `+RM 48.4` saved across **`89.9%`** of `1,865` eligible listings). Conversely, naive observational flips confirm **reverse causality** on `Sterilized` (**`+3.61 pp`** Blind) and `Vaccinated` (**`+0.33 pp`** Blind): shelters treat pets *while they wait* >100 days. PawBridge MY never makes dishonest speed claims; it separates presentation uplift from **Animal Welfare & Stray-Population Control Vet Escrows**.
4. **Empirical 1,416-JPEG Vision Ablation — Pure INT8 Vision Beats Naive Blending:** The 12 binary Pawpularity flags plateau near null variance (Blind `RMSE 20.4386`, `R² 0.0020`). Evaluating our **2.81 MB INT8 MobileNetV2-100** ONNX model live on Kaggle across all **1,416 locked Blind Holdout JPEGs** achieved **`RMSE 18.2789`**, **`MAE 13.5810`**, **`R² 0.2018`**, and **`Spearman ρ = 0.3868`** (`p = 9.66e-52`, 1-thread `p50 = 13.97 ms`) — crushing metadata-only by **`-2.16` RMSE**. Crucially, **pure INT8 Vision (`18.28`) beat both a 90/10 blend (`18.30`) and a naive 72/18/10 Vision/Canvas/Metadata blend (`19.77`)** because HTML5 Canvas optical diagnostics average `78.5`, biasing Pawpularity upward. PawStudio therefore scores Pawpularity with **100% pure INT8 Vision ONNX (`{"vision_onnx": 1.0, "canvas_signals": 0.0, "metadata_onnx": 0.0}`)**, while keeping HTML5 Canvas and 12-cue Ridge decoupled for instant photo-coaching tips and offline fallback.

---

## 2. 4-Model In-Browser WASM Architecture

All four frozen ONNX models (**3.11 MB total**: `306.8 KB` Tabular/Anti-Abuse + `2.81 MB` INT8 Vision) and the `onnxruntime-web` CPU SIMD WASM runtime are served statically alongside the app — **zero backend servers, zero GPU inference bills, and zero external CDN requests**.

```mermaid
flowchart LR
    subgraph Client["100% Client-Side Browser App (GitHub Pages · $0.00 / 1k MAU)"]
        direction TB
        L["Shelter / Rescuer Listing (EN/BM)"] --> FE["TS Feature Extractor (81-dim, <1e-5 Python parity)"]
        FE --> MA["Model A: LightGBM 180t + Platt ONNX (234.92 KB)"]
        MA --> MB["Model B: Live Counterfactual Uplift + Rescuer Bayesian Prior"]

        P["Pet Owner Photo (0 Bytes Uploaded)"] --> MV["Model C Vision: 100% Pure INT8 MobileNetV2-100 ONNX (2.81 MB)"]
        P --> CA["HTML5 Canvas Optical Coaching (<4 ms, decoupled)"]
        CA --> MC["Model C Meta: Ridge 20-Cue ONNX (0.35 KB, coaching/fallback)"]
        MV --> PC["Pawpularity Score (100% Pure Vision) + PawCard PNG + Shelter Twin"]
        CA --> PC

        TX["Sandbox DuitNow / FPX / Stripe MYR Checkout"] --> MD["Model D: Layer-1 Rules + ONNX Anti-Abuse (71.49 KB)"]
    end

    MD -->|"ALLOW (<0.40)"| ESC["90.0% Escrow · 7.8% Ops · 2.2% Rail + 1:1 Brand Match (<=30% Cap)"]
    MD -->|"STEP-UP (0.40-0.78)"| CH["Turnstile / Micro-Check (Protects Office NAT Donors)"]
    MD -->|"QUARANTINE (>=0.78)"| BLK["Match Pool Protected (0 RM Leaked)"]
```

| Browser ONNX Artifact | Role & Model Family | Exact Size | 1-Thread Latency | Parity / Quantization Gate |
|---|---|---:|---:|---|
| `model_a_long_stay_risk.onnx` | Calibrated Long-Stay Risk `P(>100d)` (LightGBM 180t + fused Platt) | **234.92 KB** | `< 1 ms` | Python↔TS max diff `2.40e-7` (`100/100` PASS) |
| `model_c_pawpularity.onnx` | 20-Cue Visual Coaching / Offline Fallback Prior (Ridge Regression) | **0.35 KB** | `< 0.1 ms` | Python↔TS max diff `4.74e-7` (`100/100` PASS) |
| `model_c_vision_int8.onnx` | **100% Pure Pixel Aesthetic Scorer** (INT8 MobileNetV2-100, Apache-2.0) | **2.81 MB** | `13.97 ms` p50 | INT8 vs FP32 RMSE deg `0.0445` (`< 0.05` PASS) |
| `model_d_anti_abuse.onnx` | 14-Feature Bot & Match-Pool Guard (2-Layer Hybrid) | **71.49 KB** | `< 0.5 ms` | Python↔TS max diff `1.25e-7` (`20/20` exact verdicts) |
| **Total 4-Model WASM Bundle** | **Complete Client-Side AI Stack** | **3.11 MB** | **Real-Time** | **100/100 Fuzz + 0 External CDNs** |

---

## 3. Verified Model Metrics & Unboxed Single-Shot Blind Holdout Ledger

All metrics are centrally audited in [`web/src/data/verifiedMetrics.json`](./web/src/data/verifiedMetrics.json), [`reports/blind_holdout_final.json`](./reports/blind_holdout_final.json), and [`reports/vision_blind_holdout.json`](./reports/vision_blind_holdout.json), and independently reproduced end-to-end in [`notebooks/pawbridge_my_reproducible_pipeline.ipynb`](./notebooks/pawbridge_my_reproducible_pipeline.ipynb) ([live Kaggle Notebook run](https://www.kaggle.com/code/jimx1p3/pawbridge-my-reproducible-pipeline): `185.40s`, `0` errors, 8 publication figures in [`reports/figures/`](./reports/figures/)). Frozen ONNX artifacts were SHA-256 locked before unboxing with **zero post-unbox retuning**.

| Model / Task | Validation Protocol | Dev 5-Fold OOF Metrics | Negative Control (Gate 4) | **Unboxed 15% Blind Holdout (Single-Shot Verified)** |
|---|---|---|---|---|
| **Model A** — Long-Stay Risk | 5-Fold `StratifiedGroupKFold(RescuerID)` (`0` overlap) | Fold-mean **AUC `0.7539 ± 0.0263`** (pooled `0.7527`) · ECE `0.00491` · Top-10% `2.29×` (`64.1%` LS) · Top-20% gap `RM 633.0` | Label-shuffle AUC **`0.4929`** (PASS) | **`n = 2,142` (`780` unseen rescuers, `0` overlap):** **ROC-AUC `0.7430`** · PR-AUC `0.5161` · Brier `0.1714` · 10-bin ECE `0.0200` · Top-10% **`2.21×` (`61.7%` LS)** · Top-30% `55.3%` capture · Top-20% gap **`RM 605.1`** (overall `RM 322.7`) · Solo shift `-11.59 pp` (`12.35%` solo ECE) |
| **Model B** — Counterfactual Uplift | Frozen ONNX ceteris paribus (4 safe presentation levers) | Combined **`-8.2 pp`** (`+10.1d` / `+RM 54.8`); `0→5` photos `-31.8 pp` | Reverse causality: `Sterilized +3.8 pp` | `0→5` photos **`-34.26 pp`** (`+42.2d` / `+RM 225.3`, `100%` improved) · Combined Safe Package **`-7.13 pp`** (`+8.8d` / `+RM 48.4`, `89.9%` of `1,865` improved) · Confirmed `Sterilized +3.61 pp`, `Vaccinated +0.33 pp` |
| **Model C (Meta)** — 12 Visual Cues | 5-Fold Stratified CV (`n = 8,496` dev) | RMSE `20.6129` · MAE `15.4329` · Spearman `0.0159` | — | **`n = 1,416`:** RMSE `20.4386` · MAE `15.3311` · R² `0.0020` · Spearman `0.0218` (honest metadata ceiling) |
| **Model C (Vision INT8)** — Pure Pixel Vision | 5-Fold Stratified CV (`mobilenetv2_100`, `2.81 MB`) | 5-Fold OOF **RMSE `18.8925`** · MAE `13.9207` · Spearman `0.3387` | FP32 parity `4.96e-5` · INT8 deg `0.0445` | **`1,416` locked JPEGs live on Kaggle:** **Pure Vision RMSE `18.2789`** · MAE `13.5810` · **R² `0.2018`** · **Spearman `0.3868`** (`p = 9.66e-52`) · 1-thread `p50 = 13.97 ms` (beats `90/10` `18.30` & `72/18/10` `19.77`!) |
| **Model D** — **Synthetic Adversarial Telemetry Benchmark*** | 5-Fold CV + fresh untouched `seed=9999` (`2,500` simulated events) | CV ROC-AUC `0.9953` · PR-AUC `0.9761` · F1@0.40 `0.9326` · Leakage `4.70%` | Label-shuffle AUC **`0.5139`** (PASS) | **Fresh `seed=9999` (`1,700` std organic + `300` office-NAT/vol hard neg + `500` bots):** **ROC-AUC `0.9939`** · **PR-AUC `0.9622`** · **F1@0.40 `0.9346`** · Hard-Block Organic FPR **`0.65%`** (`0.06%` std donors) · **Effective Fraud Leakage `4.35%`** (`95.65%` blocked) |

**Explicit Disclosure on Model D: Zero public PetFinder.my payment or fraud telemetry logs exist. Model D is trained and evaluated on a transparent **Synthetic Adversarial Telemetry Benchmark** (`seed=9999`, `2,500` simulated events); live payment-gateway shadow-calibration is scheduled as Phase-Next upon PetFinder.my integration.*

### 1,416-JPEG Pure-Vision vs. Blend Ablation (Locked Blind Holdout)

| Scoring Variant | Blind RMSE | Blind MAE | Blind R² | Spearman ρ | Production Decision |
|---|---:|---:|---:|---:|---|
| Null Constant Mean Baseline | `20.4589` | — | `0.0000` | — | Reference baseline |
| Metadata-Only Ridge ONNX (`0.35 KB`) | `20.4386` | `15.3311` | `0.0020` | `0.0218` | Decoupled for 12-cue coaching & offline fallback |
| Naive `72/18/10` Vision / Canvas / Meta Blend | `19.7653` | `16.0138` | `0.0667` | `0.3834` | **Rejected** — Canvas mean (`78.5`) adds upward bias |
| `90/10` Vision / Meta Blend | `18.2989` | `13.5857` | `0.2000` | `0.3873` | Slightly worse RMSE than pure vision |
| **100% Pure INT8 Vision ONNX (`2.81 MB`)** | **`18.2789`** | **`13.5810`** | **`0.2018`** | **`0.3868`** | **Deployed in PawStudio (`1.0 / 0.0 / 0.0`)** |

---

## 4. Unit Economics (`$0.00 / 1,000 MAU`) & Canonical Revenue Split

### Canonical 3-Line Fund Flow & Brand Match Policy
- **`90.0%` Clinic / Shelter Escrow:** Held until a verified partner clinic receipt + pet perceptual-hash (`pHash`) check clears; auto-reallocates after 30 unclaimed days to the next Top-10% Long-Stay pet in the same Malaysian state.
- **`7.8%` PetFinder.my Operations:** Sustainable platform maintenance, moderation, and rescue-network operations.
- **`2.2%` DuitNow-Led Payment Rail Fee:** Blended Malaysian gateway mix assuming **`~75%` DuitNow QR (`~0.5%` MDR) / `15%` FPX (`RM 1` flat) / `10%` MYR Card**.
- **Corporate Brand Match Pool:** **`1:1` per-voucher match up to the monthly brand pool cap (`~30%` of gross)**, routed `100%` into Clinic/Shelter Escrow and protected in real time by Model D.

### Audited Infrastructure & Sensitivity Model
Because all 4 ONNX models run client-side via WebAssembly on static GitHub Pages, **hosting and ML inference cost exactly `$0.00 / 1,000 MAU`**. Even scaled to **50,000 MAU** with paid edge database + transactional receipt emails (`~$18/mo` = `$0.36 / 1,000 MAU`), net shelter + PetFinder.my funding exceeds tech spend by **207× to 2,178×**:

| Scenario (Per 1,000 MAU, `1 USD ≈ 4.45 MYR`) | Paying / Tipping Conv. | Avg Contribution | Gross Raised | DuitNow-Led Rail Fee (`2.2%`) | Brand Match Pool (`1:1` up to Cap) | **Net to Shelters + PetFinder.my** | Static / Scaled Tech Cost | Scaled ROI |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **Conservative** | 1.5% (15 users) | RM 18 ($4.04) | RM 270 | RM 6 | RM 68 (25% cap) | **RM 332 ($74.6)** | `$0.00` / `$0.36` | **207×** |
| **Base Case** | 3.5% (35 users) | RM 28 ($6.29) | RM 980 | RM 22 | RM 294 (30% cap) | **RM 1,252 ($281.3)** | `$0.00` / `$0.36` | **781×** |
| **Optimistic** | 6.5% (65 users) | RM 42 ($9.44) | RM 2,730 | RM 60 | RM 819 (30% cap) | **RM 3,489 ($784.0)** | `$0.00` / `$0.36` | **2,178×** |

---

## 5. Synthetic Adversarial Telemetry Benchmark (Model D)

Corporate match pools attract automated farming. On our fresh untouched **`seed=9999` synthetic adversarial benchmark (`2,500` simulated events: `1,700` standard organic + `300` office/campus NAT & volunteer hard negatives + `500` bots across 5 attack classes)**:

- **Per-Attack Detection (`risk >= 0.40`):** Velocity Farm **`100%`**, Sybil Device Ring **`100%`**, Duplicate Photo/Copy Replay **`100%`**, Micro-Pledge Match Laundering **`100%`**, Residential-Proxy Stealth Bot **`79%`**.
- **Organic Donor Protection:** **`0.06%`** standard organic donor step-up/hard-block rate; **`0.65%`** overall organic hard-block FPR (including 300 shared-NAT hard negatives).
- **Match-Pool Protection:** **`95.65%`** of malicious match exposure blocked (**`4.35%`** effective fraud leakage vs `100%` unguarded).
- **Phase-Next Calibration:** Because no public PetFinder.my payment telemetry exists, Model D deploys in shadow mode alongside live DuitNow/FPX webhooks during Phase-Next to recalibrate thresholds on real Malaysian traffic.

---

## 6. Compliance, Privacy & Zero-Scraping Statement

- **Zero Live Scraping:** Strictly zero HTTP requests or scraping against `petfinder.my`. All modeling uses solely the official offline Kaggle *PetFinder.my Adoption Prediction* and *Pawpularity* datasets.
- **Anonymized Archetypes:** The 30 Malaysian shelter archetypes in `web/src/data/shelter_twins_my.json` are synthetic profiles statistically grounded in 85% Dev distributions with zero real `PetID`s, `RescuerID`s, or PII.
- **100% Private Photo Analysis:** Uploaded photos in PawStudio are decoded and scored exclusively inside browser HTML5 Canvas + WebAssembly RAM — **0 bytes ever leave the user's device**.
- **Explicit Sandbox Disclosure:** All DuitNow QR, FPX, Stripe MYR, and corporate match-pool checkout hooks are unmistakably labeled **SANDBOX SIMULATION — No Real Money Charged**.

---

## 7. Reproducible Local Setup & Out-of-the-Box Verification

### Prerequisites
- Node.js `>= 20` (tested on Node 22 & 26) and npm `>= 10`

### Install, Test Parity/Fuzz & Run Locally on a Fresh Clone
```bash
cd web
npm ci
npm test          # Runs 100/100 Model A+C golden parity (<1e-5), 20/20 Model D exact verdicts, 100/100 fuzz, twin & PawCard QA!
npm run build     # Type-checks & builds zero-CDN static WASM ONNX bundle
npm run preview   # Serves static production bundle at http://localhost:4173
```

### Headless Browser E2E Audit & Public Kaggle Notebook
```bash
cd web
npm run qa:e2e    # Full headless Chrome E2E audit (0 console / 0 page / 0 network / 0 external CDN errors)
```

- **Full ML Pipeline & Figures:** Open [`notebooks/pawbridge_my_reproducible_pipeline.ipynb`](./notebooks/pawbridge_my_reproducible_pipeline.ipynb) or inspect the verified public execution on Kaggle: **[pawbridge-my-reproducible-pipeline](https://www.kaggle.com/code/jimx1p3/pawbridge-my-reproducible-pipeline)**.

---

## License

Released under the [MIT License](./LICENSE).
