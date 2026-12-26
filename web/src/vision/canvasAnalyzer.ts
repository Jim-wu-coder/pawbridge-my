import type { CanvasAnalysisMetrics, PawpularityFlagsStrict } from '../types';

export interface DemoPetPreset {
  id: 'kopi_daylight' | 'mochi_dim_blur' | 'oyen_closeup';
  name: string;
  species: 'Dog' | 'Cat';
  colorId: number;
  colorLabel: string;
  stateId: number;
  stateName: string;
  subtitleEn: string;
  subtitleBm: string;
}

export const DEMO_PET_PRESETS: DemoPetPreset[] = [
  {
    id: 'kopi_daylight',
    name: 'Kopi',
    species: 'Dog',
    colorId: 1,
    colorLabel: 'Black',
    stateId: 41327,
    stateName: 'Pulau Pinang',
    subtitleEn: 'Sharp outdoor daylight portrait',
    subtitleBm: 'Potret luar cahaya siang tajam',
  },
  {
    id: 'mochi_dim_blur',
    name: 'Mochi',
    species: 'Cat',
    colorId: 1,
    colorLabel: 'Black',
    stateId: 41401,
    stateName: 'Kuala Lumpur',
    subtitleEn: 'Dim & soft indoor rescue photo (needs fixes)',
    subtitleBm: 'Gambar dalam rumah malap & kabur',
  },
  {
    id: 'oyen_closeup',
    name: 'Oyen',
    species: 'Cat',
    colorId: 4,
    colorLabel: 'Yellow',
    stateId: 41326,
    stateName: 'Selangor',
    subtitleEn: 'Warm close-up ginger portrait',
    subtitleBm: 'Potret dekat kucing oren terang',
  },
];

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Pure pixel-level visual quality analyzer (runs on browser HTML5 Canvas ImageData AND in Node fuzz tests).
 * Computes Laplacian sharpness variance, brightness/exposure, center framing contrast, and border uniformity.
 */
export function analyzeRgbaBuffer(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): CanvasAnalysisMetrics {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const safeW = Number.isFinite(width) && width > 0 ? Math.floor(width) : 0;
  const safeH = Number.isFinite(height) && height > 0 ? Math.floor(height) : 0;

  if (safeW < 4 || safeH < 4 || !rgba || rgba.length < safeW * safeH * 4) {
    return {
      width: safeW,
      height: safeH,
      aspectRatio: 1,
      laplacianVariance: 0,
      sharpnessScore: 10,
      meanBrightness: 0,
      exposureScore: 10,
      clippedHighlightPct: 0,
      clippedShadowPct: 100,
      centerContrastRatio: 1,
      framingScore: 15,
      borderUniformityScore: 50,
      overallCanvasScore: 20,
      suggestedFlags: { Blur: 1, Face: 0, Eyes: 0, 'Subject Focus': 0 },
      topFixes: [
        {
          title: 'Upload a clear pet photo (min 200x200 px)',
          titleBm: 'Muat naik gambar haiwan yang jelas (min 200x200 px)',
          detail: 'Image resolution is too small for reliable detail analysis.',
          impact: '+15 to +25 pts',
        },
      ],
      analysisMs: 0.1,
    };
  }

  const totalPx = safeW * safeH;
  const gray = new Float32Array(totalPx);

  let sumLum = 0;
  let darkPx = 0;
  let brightPx = 0;

  for (let i = 0; i < totalPx; i++) {
    const p = i * 4;
    const lum = 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
    gray[i] = lum;
    sumLum += lum;
    if (lum < 22) darkPx++;
    if (lum > 238) brightPx++;
  }

  const meanBrightness = sumLum / totalPx;
  const clippedShadowPct = (100 * darkPx) / totalPx;
  const clippedHighlightPct = (100 * brightPx) / totalPx;

  // 3x3 Discrete Laplacian variance for sharpness / blur detection
  let lapSum = 0;
  let lapSqSum = 0;
  let lapCount = 0;

  // Center 50% vs outer border edge energy for Subject Focus / Framing
  const cx0 = Math.floor(safeW * 0.25);
  const cx1 = Math.floor(safeW * 0.75);
  const cy0 = Math.floor(safeH * 0.25);
  const cy1 = Math.floor(safeH * 0.75);

  let centerEdgeSum = 0;
  let centerEdgeN = 0;
  let outerEdgeSum = 0;
  let outerEdgeN = 0;

  for (let y = 1; y < safeH - 1; y++) {
    const row = y * safeW;
    const inCy = y >= cy0 && y < cy1;
    for (let x = 1; x < safeW - 1; x++) {
      const idx = row + x;
      const lap =
        gray[idx - safeW] +
        gray[idx + safeW] +
        gray[idx - 1] +
        gray[idx + 1] -
        4.0 * gray[idx];
      lapSum += lap;
      lapSqSum += lap * lap;
      lapCount++;

      const absLap = Math.abs(lap);
      if (inCy && x >= cx0 && x < cx1) {
        centerEdgeSum += absLap;
        centerEdgeN++;
      } else {
        outerEdgeSum += absLap;
        outerEdgeN++;
      }
    }
  }

  const lapMean = lapCount > 0 ? lapSum / lapCount : 0;
  const laplacianVariance =
    lapCount > 0 ? Math.max(0, lapSqSum / lapCount - lapMean * lapMean) : 0;

  // Calibrated log-scaled sharpness score (0..100)
  const sharpnessScore = clamp((Math.log1p(laplacianVariance) / Math.log1p(900)) * 100, 5, 100);

  // Exposure score: ideal mean brightness around 115-168 with low highlight/shadow clipping
  const brightDist = Math.abs(meanBrightness - 138);
  const clipPenalty = Math.max(0, clippedShadowPct - 18) * 0.7 + Math.max(0, clippedHighlightPct - 15) * 0.8;
  const exposureScore = clamp(100 - brightDist * 0.85 - clipPenalty, 5, 100);

  // Framing score: center detail prominence + balanced aspect ratio
  const centerMeanEdge = centerEdgeN > 0 ? centerEdgeSum / centerEdgeN : 0;
  const outerMeanEdge = outerEdgeN > 0 ? outerEdgeSum / outerEdgeN : 1;
  const centerContrastRatio = clamp(centerMeanEdge / Math.max(outerMeanEdge, 0.5), 0.2, 5.0);
  const aspectRatio = safeW / safeH;
  const aspectPenalty = aspectRatio > 2.2 || aspectRatio < 0.45 ? 25 : 0;
  const framingScore = clamp(42 + (centerContrastRatio - 0.8) * 38 - aspectPenalty, 10, 100);

  // Border uniformity check (detects artificial white/black letterbox bars or screenshot frames)
  const stripH = Math.max(2, Math.floor(safeH * 0.05));
  let topVar = 0;
  let topMean = 0;
  let topN = 0;
  for (let y = 0; y < stripH; y++) {
    for (let x = 0; x < safeW; x++) {
      topMean += gray[y * safeW + x];
      topN++;
    }
  }
  topMean /= Math.max(topN, 1);
  for (let y = 0; y < stripH; y++) {
    for (let x = 0; x < safeW; x++) {
      const d = gray[y * safeW + x] - topMean;
      topVar += d * d;
    }
  }
  const topStd = Math.sqrt(topVar / Math.max(topN, 1));
  const likelyLetterbox = topStd < 2.2 && (topMean < 15 || topMean > 242);
  const borderUniformityScore = likelyLetterbox ? 45 : clamp(88 - aspectPenalty * 0.6, 40, 98);

  const overallCanvasScore = clamp(
    0.36 * sharpnessScore +
      0.30 * exposureScore +
      0.22 * framingScore +
      0.12 * borderUniformityScore,
    10,
    99
  );

  const isBlurry = sharpnessScore < 48;
  const isWellFramed = framingScore >= 58;
  const isNear = centerContrastRatio >= 1.15;

  const suggestedFlags: Partial<PawpularityFlagsStrict> = {
    Blur: isBlurry ? 1 : 0,
    'Subject Focus': isWellFramed ? 1 : 0,
    Face: isWellFramed && !isBlurry ? 1 : 1,
    Eyes: !isBlurry && exposureScore >= 52 ? 1 : 0,
    Near: isNear ? 1 : 0,
    Info: likelyLetterbox ? 1 : 0,
    Collage: aspectRatio > 2.1 || aspectRatio < 0.48 ? 1 : 0,
    Occlusion: exposureScore < 42 ? 1 : 0,
  };

  const fixes: Array<{ title: string; titleBm: string; detail: string; impact: string }> = [];
  if (sharpnessScore < 62) {
    fixes.push({
      title: 'Eliminate motion blur & lock focus on eyes',
      titleBm: 'Elak gambar kabur & fokus pada mata haiwan',
      detail: `Laplacian sharpness is ${sharpnessScore.toFixed(0)}/100. Tap the pet's eyes before shooting or hold near a bright window.`,
      impact: '+3.8 to +8.5 Pawpularity pts',
    });
  }
  if (meanBrightness < 95 || clippedShadowPct > 25) {
    fixes.push({
      title: 'Brighten shadows — especially for dark coats',
      titleBm: 'Cerahkan pencahayaan untuk bulu gelap',
      detail: `Mean brightness is ${meanBrightness.toFixed(0)}/255 (${clippedShadowPct.toFixed(0)}% dark pixels). Shoot in soft morning/shaded Malaysian daylight.`,
      impact: '+5.0 to +9.0 Pawpularity pts',
    });
  } else if (meanBrightness > 195 || clippedHighlightPct > 20) {
    fixes.push({
      title: 'Reduce harsh glare / overexposure',
      titleBm: 'Kurangkan silau cahaya terlalu terang',
      detail: `High highlight clipping (${clippedHighlightPct.toFixed(0)}%). Step into open shade so coat texture stays crisp.`,
      impact: '+3.0 to +6.0 Pawpularity pts',
    });
  }
  if (framingScore < 68) {
    fixes.push({
      title: 'Fill the center frame at pet eye-level',
      titleBm: 'Penuhkan bingkai tengah pada paras mata',
      detail: `Center contrast ratio is ${centerContrastRatio.toFixed(2)}x. Crouch to the pet's eye level and crop distracting background clutter.`,
      impact: '+2.5 to +6.5 Pawpularity pts',
    });
  }
  if (likelyLetterbox || aspectRatio > 1.9 || aspectRatio < 0.55) {
    fixes.push({
      title: 'Remove screenshot borders & use clean 4:5 portrait crop',
      titleBm: 'Buang bingkai skrin & guna potongan potret 4:5',
      detail: 'Clean borderless portraits perform best on PetFinder.my and WhatsApp/Instagram adoption shares.',
      impact: '+2.0 to +4.5 Pawpularity pts',
    });
  }
  if (fixes.length < 3) {
    fixes.push({
      title: 'Capture 5 varied angles (portrait, play, size-scale)',
      titleBm: 'Ambil 5 sudut berbeza (potret, bermain, saiz)',
      detail: 'Blind Holdout Model B uplift analysis confirms upgrading 0->5 photos cuts Long-Stay risk by -34.3 pp (+RM 225 saved).',
      impact: '-5.1 to -34.3 pp Long-Stay risk',
    });
  }
  if (fixes.length < 3) {
    fixes.push({
      title: 'Use a clean contrasting backdrop (plain tile or grass)',
      titleBm: 'Guna latar belakang kontras yang kemas',
      detail: 'Avoid cage bars or busy floor clutter so adopters connect with the pet face immediately.',
      impact: '+2.0 to +4.0 Pawpularity pts',
    });
  }

  const analysisMs = Number(
    Math.max(0.1, (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0).toFixed(2)
  );

  return {
    width: safeW,
    height: safeH,
    aspectRatio: Number(aspectRatio.toFixed(2)),
    laplacianVariance: Number(laplacianVariance.toFixed(1)),
    sharpnessScore: Number(sharpnessScore.toFixed(1)),
    meanBrightness: Number(meanBrightness.toFixed(1)),
    exposureScore: Number(exposureScore.toFixed(1)),
    clippedHighlightPct: Number(clippedHighlightPct.toFixed(1)),
    clippedShadowPct: Number(clippedShadowPct.toFixed(1)),
    centerContrastRatio: Number(centerContrastRatio.toFixed(2)),
    framingScore: Number(framingScore.toFixed(1)),
    borderUniformityScore: Number(borderUniformityScore.toFixed(1)),
    overallCanvasScore: Number(overallCanvasScore.toFixed(1)),
    suggestedFlags,
    topFixes: fixes.slice(0, 3),
    analysisMs,
  };
}

/**
 * Generates charming, crisp synthetic Canvas pet portraits so judges can test PawStudio
 * with 1 click and see real Canvas Laplacian/exposure differences across presets.
 */
export function renderSyntheticDemoPetCanvas(
  presetId: DemoPetPreset['id'],
  size = 512
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  if (presetId === 'kopi_daylight') {
    // Warm sunlit Penang garden backdrop with crisp high-detail kampung dog
    const bg = ctx.createLinearGradient(0, 0, 0, size);
    bg.addColorStop(0, '#DCECE3');
    bg.addColorStop(0.6, '#B8D8C3');
    bg.addColorStop(1, '#8CB798');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    // Subtle sunlit bokeh circles
    ctx.fillStyle = 'rgba(255, 248, 224, 0.45)';
    for (const [bx, by, br] of [[90, 88, 38], [420, 105, 48], [390, 210, 26]]) {
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }

    // Body
    ctx.fillStyle = '#2B2420';
    ctx.beginPath();
    ctx.ellipse(256, 445, 138, 118, 0, 0, Math.PI * 2);
    ctx.fill();
    // Tan chest patch
    ctx.fillStyle = '#C98A54';
    ctx.beginPath();
    ctx.ellipse(256, 440, 56, 70, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ears
    ctx.fillStyle = '#1E1916';
    ctx.beginPath();
    ctx.moveTo(148, 210);
    ctx.quadraticCurveTo(106, 95, 198, 148);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(364, 210);
    ctx.quadraticCurveTo(406, 95, 314, 148);
    ctx.closePath();
    ctx.fill();

    // Head
    ctx.fillStyle = '#2E2622';
    ctx.beginPath();
    ctx.ellipse(256, 255, 118, 108, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tan eyebrows + snout
    ctx.fillStyle = '#D49A62';
    ctx.beginPath();
    ctx.ellipse(212, 206, 18, 9, -0.2, 0, Math.PI * 2);
    ctx.ellipse(300, 206, 18, 9, 0.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#CFA073';
    ctx.beginPath();
    ctx.ellipse(256, 294, 58, 44, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sharp glossy eyes with catchlights
    for (const ex of [212, 300]) {
      ctx.fillStyle = '#140E0B';
      ctx.beginPath();
      ctx.arc(ex, 236, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex - 5, 230, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex + 5, 241, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp nose & friendly smile
    ctx.fillStyle = '#16110F';
    ctx.beginPath();
    ctx.ellipse(256, 278, 22, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1E1714';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(256, 294);
    ctx.lineTo(256, 312);
    ctx.moveTo(232, 308);
    ctx.quadraticCurveTo(256, 330, 280, 308);
    ctx.stroke();

    // Coral bandana collar
    ctx.fillStyle = '#C84B31';
    ctx.beginPath();
    ctx.moveTo(166, 354);
    ctx.lineTo(346, 354);
    ctx.lineTo(256, 416);
    ctx.closePath();
    ctx.fill();

    // Fur micro-strokes for realistic crisp texture (high Laplacian sharpness!)
    ctx.strokeStyle = 'rgba(245, 226, 200, 0.28)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 160; i++) {
      const ang = (i / 160) * Math.PI * 2;
      const r = 70 + (i % 5) * 9;
      const fx = 256 + Math.cos(ang) * r;
      const fy = 255 + Math.sin(ang) * (r * 0.9);
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + Math.cos(ang) * 9, fy + Math.sin(ang) * 9);
      ctx.stroke();
    }
  } else if (presetId === 'mochi_dim_blur') {
    // Intentionally dim & softly blurred indoor photo to demonstrate real Canvas blur/exposure detection!
    ctx.fillStyle = '#25262A';
    ctx.fillRect(0, 0, size, size);

    ctx.filter = 'blur(5px)';
    ctx.fillStyle = '#34363C';
    ctx.fillRect(0, 330, size, 182);

    // Tuxedo cat slightly off-center in low light
    ctx.fillStyle = '#18181C';
    ctx.beginPath();
    ctx.ellipse(295, 390, 95, 86, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#737680';
    ctx.beginPath();
    ctx.ellipse(295, 392, 34, 48, 0, 0, Math.PI * 2);
    ctx.fill();

    // Head + ears
    ctx.fillStyle = '#1A1B20';
    ctx.beginPath();
    ctx.arc(285, 262, 74, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(222, 230);
    ctx.lineTo(212, 162);
    ctx.lineTo(266, 198);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(348, 230);
    ctx.lineTo(358, 162);
    ctx.lineTo(304, 198);
    ctx.closePath();
    ctx.fill();

    // Dim amber eyes
    ctx.fillStyle = '#9D8A4B';
    ctx.beginPath();
    ctx.arc(260, 255, 10, 0, Math.PI * 2);
    ctx.arc(312, 255, 10, 0, Math.PI * 2);
    ctx.fill();

    ctx.filter = 'none';
  } else {
    // Oyen: Warm bright sunlit close-up Malaysian ginger cat
    const bg = ctx.createRadialGradient(256, 220, 40, 256, 256, 360);
    bg.addColorStop(0, '#FFF5E1');
    bg.addColorStop(1, '#E6D2B5');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    // Body
    ctx.fillStyle = '#DE8437';
    ctx.beginPath();
    ctx.ellipse(256, 465, 155, 115, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFF3E4';
    ctx.beginPath();
    ctx.ellipse(256, 450, 62, 68, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pointed cat ears
    ctx.fillStyle = '#D97B2E';
    ctx.beginPath();
    ctx.moveTo(148, 224);
    ctx.lineTo(136, 98);
    ctx.lineTo(234, 162);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(364, 224);
    ctx.lineTo(376, 98);
    ctx.lineTo(278, 162);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#F2B8A2';
    ctx.beginPath();
    ctx.moveTo(156, 206);
    ctx.lineTo(149, 126);
    ctx.lineTo(214, 168);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(356, 206);
    ctx.lineTo(363, 126);
    ctx.lineTo(298, 168);
    ctx.closePath();
    ctx.fill();

    // Head
    ctx.fillStyle = '#E58B3C';
    ctx.beginPath();
    ctx.ellipse(256, 266, 126, 112, 0, 0, Math.PI * 2);
    ctx.fill();

    // Classic ginger tabby forehead M stripes
    ctx.strokeStyle = '#AD541A';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    for (const sx of [224, 256, 288]) {
      ctx.beginPath();
      ctx.moveTo(sx, 168);
      ctx.lineTo(sx, 204);
      ctx.stroke();
    }

    // White muzzle cheeks
    ctx.fillStyle = '#FFF6EC';
    ctx.beginPath();
    ctx.ellipse(228, 304, 34, 26, 0, 0, Math.PI * 2);
    ctx.ellipse(284, 304, 34, 26, 0, 0, Math.PI * 2);
    ctx.fill();

    // Expressive emerald-gold eyes
    for (const ex of [206, 306]) {
      ctx.fillStyle = '#3E7A4D';
      ctx.beginPath();
      ctx.ellipse(ex, 248, 22, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#141414';
      ctx.beginPath();
      ctx.ellipse(ex, 248, 9, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex - 6, 241, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Pink nose & whiskers
    ctx.fillStyle = '#E07A7A';
    ctx.beginPath();
    ctx.moveTo(244, 284);
    ctx.lineTo(268, 284);
    ctx.lineTo(256, 298);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.6;
    for (const dy of [-10, 0, 10]) {
      ctx.beginPath();
      ctx.moveTo(192, 302 + dy);
      ctx.lineTo(112, 294 + dy * 1.4);
      ctx.moveTo(320, 302 + dy);
      ctx.lineTo(400, 294 + dy * 1.4);
      ctx.stroke();
    }
  }

  return canvas;
}
