import type { Lang } from './types';

export const COPY = {
  en: {
    brandSubtitle: 'AI Fur Good · Malaysian Shelter Triage & Escrow',
    sandboxCta: 'Sandbox Checkout',
    tabs: {
      triage: 'Shelter Triage',
      pawstudio: 'PawStudio & Twin',
      antiabuse: 'Anti-Abuse Lab',
      economics: 'Economics & Rigor',
    },
    wasmReady: 'WASM ONNX Live',
    wasmLoading: 'Loading WASM...',
    wasmFallback: 'JS Fallback',
    triage: {
      eyebrow: 'MODEL A · CALIBRATED LONG-STAY RISK & UPLIFT',
      title: 'Shelter Triage & Counterfactual Uplift Workbench',
      subtitle:
        'Load any of 30 anonymized Malaysian shelter archetypes or enter a new pet listing to score Long-Stay Risk P(>100d), care-cost gap (MYR), and modifiable presentation uplift in-browser.',
      loadArchetype: 'Load Malaysian Shelter Archetype (30 Anonymized Profiles)',
      listingFormTitle: 'Pet Listing Profile (Editable — Try Any New Input)',
      diagnosisTitle: 'Live In-Browser ONNX Diagnosis',
      intrinsicRisk: 'Intrinsic Risk P(>100d)',
      adjustedRisk: 'Capacity-Adjusted Risk',
      expectedDays: 'Expected Stay',
      careGap: 'MYR Care-Cost Gap',
      rescuerPriorTitle: 'Rescuer-Scale Bayesian Prior',
      rescuerPriorNote:
        'Audit exposed a 3.3× Long-Stay gap (43.7% solo rescuers vs 13.3% 51+ shelters; 15% Blind Holdout independently confirmed -11.59 pp solo shift / 12.35% unadjusted solo ECE). Toggle scale prior so solo rescuers are never under-triaged.',
      upliftTitle: 'Counterfactual Presentation Uplift Simulator',
      upliftSubtitle: 'Toggle modifiable listing levers to re-run Model A ONNX live:',
      causalBannerTitle: 'Causal Integrity Notice — Why Vet Milestones Are Not Naive Speed Levers',
      causalBannerBody:
        'Observational & Blind Holdout audits confirmed reverse causality on Sterilized (+3.61 pp Blind / +3.8 pp Dev) & Vaccinated (+0.33 pp Blind / +0.6 pp Dev): shelters treat pets while they wait >100 days, whereas high-demand pets adopt pre-surgery. We never make dishonest speed claims; we fund vet milestones transparently as Animal Welfare & Stray-Population Control Escrows.',
      widgetTitle: '1-Click Embeddable Micro-Sponsorship Widget & Listing Checklist',
      sponsorBtn: 'Sponsor Milestone (Sandbox)',
    },
    pawstudio: {
      eyebrow: 'MODEL C · PRIVATE PHOTO COACHING & SHELTER TWIN',
      title: 'PawStudio Photo Coach & Malaysian Shelter Twin',
      subtitle:
        'Upload your pet photo (100% private — 0 bytes leave your browser) or click a Malaysian demo portrait for 100% pure INT8 Vision ONNX Pawpularity scoring (Blind RMSE 18.28), HTML5 Canvas coaching, a PawCard PNG, and a matched high-risk Shelter Twin.',
      privacyBadge: '100% Private In-Browser · 0 Bytes Uploaded',
      dropHint: 'Drop any pet photo (JPG/PNG/WebP) or click to browse',
      demoPrompt: 'Or test immediately with 1-click synthetic Canvas portraits:',
      canvasAuditTitle: 'Pure INT8 Vision Score & Canvas Optical Coaching',
      cueInspectorTitle: '12 Visual Cue Coaching Inspector (Model C Ridge Fallback)',
      pawCardTitle: 'Downloadable High-Res PawCard Studio',
      twinTitle: 'Matched Highest-Need Malaysian Shelter Twin',
      sponsorTwinBtn: 'Sponsor Twin / Leave RM 5–20 Paw-Tip',
    },
    antiabuse: {
      eyebrow: 'MODEL D · SYNTHETIC ADVERSARIAL TELEMETRY BENCHMARK',
      title: 'Anti-Abuse Telemetry Inspector',
      subtitle:
        'Test all 7 organic and adversarial scenarios or drag telemetry sliders to watch Layer-1 deterministic hard rules + live Model D ONNX WASM defend corporate match pools (synthetic benchmark — live payment-gateway shadow-calibration in Phase-Next).',
      scenariosTitle: 'Select Audited Scenario (Synthetic Adversarial Telemetry)',
      slidersTitle: 'Live Session Telemetry Controls (14 Features)',
      verdictTitle: 'Real-Time 2-Layer Hybrid Verdict',
      benchmarkTitle: 'Synthetic Adversarial Telemetry Benchmark (seed=9999 · 2,500 Events)',
    },
    economics: {
      eyebrow: 'UNIT ECONOMICS & SCIENTIFIC GOVERNANCE',
      title: 'Zero-Cost Unit Economics & Model Verification Ledger',
      subtitle:
        'Simulate Malaysian fundraising volume, DuitNow/FPX/Stripe blended rail fees, and corporate match multipliers against $0.00 / 1,000 MAU static WASM infrastructure.',
    },
    checkout: {
      sandboxBanner: 'SANDBOX SIMULATION — No Real Money Charged',
      title: 'Verified Milestone Escrow Checkout',
      confirmBtn: 'Confirm Sandbox Pledge & Run Anti-Abuse Check',
      reallocationRule:
        '30-Day Unclaimed Auto-Reallocation: If a vet clinic receipt + pet pHash check is not submitted within 30 days, escrowed MYR automatically reallocates to the next Top-10% Long-Stay pet in the same Malaysian state.',
    },
  },
  bm: {
    brandSubtitle: 'AI Fur Good · Triaj & Eskro Perlindungan Haiwan Malaysia',
    sandboxCta: 'Eskro Simulasi',
    tabs: {
      triage: 'Triaj Haiwan',
      pawstudio: 'PawStudio & Kembar',
      antiabuse: 'Makmal Anti-Salahguna',
      economics: 'Ekonomi & Sains',
    },
    wasmReady: 'WASM ONNX Aktif',
    wasmLoading: 'Memuatkan WASM...',
    wasmFallback: 'Mod Sandaran JS',
    triage: {
      eyebrow: 'MODEL A · RISIKO TINGGAL LAMA & SIMULASI PENINGKATAN',
      title: 'Meja Kerja Triaj & Peningkatan Penyenaraian',
      subtitle:
        'Muatkan mana-mana 30 profil perlindungan haiwan Malaysia atau masukkan butiran haiwan baharu untuk mengira Risiko >100 hari, jurang kos penjagaan (MYR), dan impak pembetulan penyenaraian.',
      loadArchetype: 'Muat Profil Perlindungan Malaysia (30 Profil Tanpa Nama)',
      listingFormTitle: 'Profil Penyenaraian Haiwan (Boleh Disunting)',
      diagnosisTitle: 'Diagnosis ONNX Langsung Dalam Pelayar',
      intrinsicRisk: 'Risiko Intrinsik P(>100h)',
      adjustedRisk: 'Risiko Terlaras Skala',
      expectedDays: 'Jangkaan Hari',
      careGap: 'Jurang Kos Penjagaan (MYR)',
      rescuerPriorTitle: 'Pelarasan Bayesian Skala Penyelamat',
      rescuerPriorNote:
        'Audit Hari-0 mendedahkan jurang 3.3× (43.7% penyelamat solo berbanding 13.3% pusat perlindungan 51+; bias -10.6 pp / +10.0 pp). Laraskan skala agar penyelamat solo diberi keutamaan adil.',
      upliftTitle: 'Simulator Peningkatan Penyenaraian (Counterfactual)',
      upliftSubtitle: 'Aktifkan penambahbaikan penyenaraian untuk mengira semula Model A ONNX:',
      causalBannerTitle: 'Notis Integriti Kausal — Mengapa Baucar Vet Adalah Eskro Kebajikan',
      causalBannerBody:
        'Audit mendedahkan kausaliti songsang pada Pemandulan (+3.8 pp) & Vaksinasi (+0.6 pp) kerana pusat perlindungan merawat haiwan semasa mereka menunggu. Baucar vet dibiayai secara telus sebagai Eskro Kebajikan Haiwan.',
      widgetTitle: 'Widget Tajaan Mikro 1-Klik & Senarai Semak PetFinder.my',
      sponsorBtn: 'Taja Baucar (Simulasi)',
    },
    pawstudio: {
      eyebrow: 'MODEL C · BIMBINGAN FOTO PERIBADI & KEMBAR PERLINDUNGAN',
      title: 'PawStudio & Padanan Kembar Perlindungan Malaysia',
      subtitle:
        'Muat naik foto haiwan anda (100% peribadi — 0 bait dihantar ke pelayan) atau pilih potret demo untuk skor Pawpularity ONNX, muat turun PawCard PNG, dan padanan Kembar Perlindungan.',
      privacyBadge: '100% Peribadi Dalam Pelayar · 0 Bait Dimuat Naik',
      dropHint: 'Lepaskan foto haiwan (JPG/PNG/WebP) atau klik untuk pilih',
      demoPrompt: 'Atau uji serta-merta dengan potret Canvas sintetik 1-klik:',
      canvasAuditTitle: 'Audit Optik HTML5 Canvas',
      cueInspectorTitle: 'Pemeriksa 12 Petunjuk Visual (Model C ONNX)',
      pawCardTitle: 'Studio PawCard Resolusi Tinggi (PNG)',
      twinTitle: 'Padanan Kembar Perlindungan Malaysia Keutamaan Tertinggi',
      sponsorTwinBtn: 'Taja Kembar / Tip PawStudio RM 5–20',
    },
    antiabuse: {
      eyebrow: 'MODEL D · PERTAHANAN HIBRID 2-LAPISAN ANTI-BOT',
      title: 'Pemeriksa Telemetri Anti-Penyalahgunaan',
      subtitle:
        'Uji kesemua 7 senario organik dan serangan atau laras telemetri untuk melihat Peraturan Lapisan-1 + Model D ONNX WASM melindungi dana padanan korporat.',
      scenariosTitle: 'Pilih Senario Diaudit (Telemetri Adversari Sintetik)',
      slidersTitle: 'Kawalan Telemetri Sesi Langsung (14 Ciri)',
      verdictTitle: 'Keputusan Hibrid 2-Lapisan Masa Nyata',
      benchmarkTitle: 'Penanda Aras Telemetri Adversari Sintetik (seed=9999 · 2,500 Acara)',
    },
    economics: {
      eyebrow: 'EKONOMI UNIT & KETELUSAN SAINTIFIK',
      title: 'Ekonomi Unit Kos Sifar & Lejar Pengesahan Model',
      subtitle:
        'Simulasikan kutipan dana Malaysia, caj DuitNow/FPX/Stripe dan padanan korporat berbanding kos infrastruktur statik $0.00 / 1,000 MAU.',
    },
    checkout: {
      sandboxBanner: 'SIMULASI SANDBOX — Tiada Wang Sebenar Dicas',
      title: 'Daftar Keluar Eskro Baucar Disahkan',
      confirmBtn: 'Sahkan Ikrar Sandbox & Jalankan Semakan Anti-Bot',
      reallocationRule:
        'Peraturan Pengagihan Semula 30 Hari: Jika resit klinik vet + semakan pHash tidak dihantar dalam 30 hari, dana eskro MYR diagih semula secara automatik kepada haiwan risiko tertinggi di negeri yang sama.',
    },
  },
} as const;

export function t(lang: Lang) {
  return COPY[lang];
}
