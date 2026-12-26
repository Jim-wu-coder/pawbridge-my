import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Download,
  HeartHandshake,
  Lock,
  Sparkles,
  Timer,
  Upload,
  Wand2,
} from 'lucide-react';
import lookupData from '../data/lookup_tables.json';
import twinsData from '../data/shelter_twins_my.json';
import type {
  CanvasAnalysisMetrics,
  CheckoutContext,
  Lang,
  PawpularityFlagsStrict,
  ShelterTwinArchetype,
} from '../types';
import { PAWPULARITY_RAW_FLAGS } from '../ml/featureExtractor';
import { onnxEngine } from '../ml/onnxEngine';
import { visionEngine } from '../ml/visionEngine';
import {
  analyzeRgbaBuffer,
  DEMO_PET_PRESETS,
  renderSyntheticDemoPetCanvas,
  type DemoPetPreset,
} from '../vision/canvasAnalyzer';
import { renderPawCardCanvas, type PawCardMode } from '../vision/pawCardRenderer';
import { matchShelterTwin } from '../vision/twinMatcher';
import verifiedMetrics from '../data/verifiedMetrics.json';
import { t } from '../i18n';

interface PawStudioViewProps {
  lang: Lang;
  onOpenCheckout: (ctx: CheckoutContext) => void;
}

const ARCHETYPES = twinsData.archetypes as ShelterTwinArchetype[];
const COLORS = lookupData.colors as Array<{ id: number; name: string }>;
const STATES = lookupData.states as Array<{ id: number; name: string }>;

const DEFAULT_FLAGS: PawpularityFlagsStrict = {
  'Subject Focus': 1,
  Eyes: 1,
  Face: 1,
  Near: 1,
  Action: 0,
  Accessory: 0,
  Group: 0,
  Collage: 0,
  Human: 0,
  Occlusion: 0,
  Info: 0,
  Blur: 0,
};

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

export const PawStudioView: React.FC<PawStudioViewProps> = ({
  lang,
  onOpenCheckout,
}) => {
  const copy = t(lang);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sourceCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [petName, setPetName] = useState<string>('Kopi');
  const [species, setSpecies] = useState<'Dog' | 'Cat'>('Dog');
  const [colorId, setColorId] = useState<number>(1);
  const [stateId, setStateId] = useState<number>(41327);
  const [activePreset, setActivePreset] = useState<string>('kopi_daylight');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string>('');
  const [pawCardPreviewUrl, setPawCardPreviewUrl] = useState<string>('');
  const [cardMode, setCardMode] = useState<PawCardMode>('adoption_poster');

  const [canvasMetrics, setCanvasMetrics] = useState<CanvasAnalysisMetrics | null>(null);
  const [flags, setFlags] = useState<PawpularityFlagsStrict>(DEFAULT_FLAGS);
  const [metaScore, setMetaScore] = useState<number>(38.5);
  const [finalScore, setFinalScore] = useState<number>(52.0);
  const [modelCLatencyMs, setModelCLatencyMs] = useState<number>(0);
  const [modelCBackend, setModelCBackend] = useState<'wasm-onnx' | 'fallback'>('wasm-onnx');
  const [visionMode, setVisionMode] = useState<string>('canvas+metadata');
  const [visionRawScore, setVisionRawScore] = useState<number | null>(null);
  const [visionLatencyMs, setVisionLatencyMs] = useState<number | null>(null);
  const [rgbaSnapshot, setRgbaSnapshot] = useState<{
    rgba: Uint8ClampedArray;
    width: number;
    height: number;
  } | null>(null);

  const colorName = COLORS.find((c) => c.id === colorId)?.name ?? 'Black';
  const stateName = STATES.find((s) => s.id === stateId)?.name ?? 'Selangor';

  // Match user's pet to highest-need distinct Malaysian Shelter Twin (with Name Collision Guard)
  const matchedTwin = useMemo<ShelterTwinArchetype>(
    () =>
      matchShelterTwin(ARCHETYPES, {
        petName,
        species,
        colorId,
        stateId,
      }),
    [petName, species, colorId, stateId]
  );

  const processCanvasSource = useCallback((canvas: HTMLCanvasElement) => {
    sourceCanvasRef.current = canvas;
    setPhotoPreviewUrl(canvas.toDataURL('image/png'));

    // Downscale to <= 256px for ultra-fast (<5ms) optical Canvas analysis
    const maxDim = 256;
    const scale = Math.min(1, maxDim / Math.max(canvas.width || 1, canvas.height || 1));
    const aw = Math.max(16, Math.round(canvas.width * scale));
    const ah = Math.max(16, Math.round(canvas.height * scale));
    const off = document.createElement('canvas');
    off.width = aw;
    off.height = ah;
    const octx = off.getContext('2d');
    if (!octx) return;
    octx.drawImage(canvas, 0, 0, aw, ah);
    const imgData = octx.getImageData(0, 0, aw, ah);
    const metrics = analyzeRgbaBuffer(imgData.data, aw, ah);

    setCanvasMetrics(metrics);
    setRgbaSnapshot({ rgba: imgData.data, width: aw, height: ah });
    setFlags((prev) => ({
      ...prev,
      ...metrics.suggestedFlags,
    }));
  }, []);

  const loadDemoPreset = useCallback(
    (preset: DemoPetPreset) => {
      setUploadError(null);
      setActivePreset(preset.id);
      setPetName(preset.name);
      setSpecies(preset.species);
      setColorId(preset.colorId);
      setStateId(preset.stateId);
      const canvas = renderSyntheticDemoPetCanvas(preset.id, 512);
      processCanvasSource(canvas);
    },
    [processCanvasSource]
  );

  // Initialize with Kopi demo portrait on mount
  useEffect(() => {
    loadDemoPreset(DEMO_PET_PRESETS[0]);
  }, [loadDemoPreset]);

  // Run REAL Model C ONNX + pluggable VisionEngine whenever flags or image update
  useEffect(() => {
    if (!canvasMetrics || !rgbaSnapshot) return;
    let cancelled = false;
    (async () => {
      const resC = await onnxEngine.predictPawpularityMetadata(flags);
      const vis = await visionEngine.scorePhoto({
        rgba: rgbaSnapshot.rgba,
        width: rgbaSnapshot.width,
        height: rgbaSnapshot.height,
        canvasMetrics,
        metadataOnnxScore: resC.value,
      });
      if (!cancelled) {
        setMetaScore(resC.value);
        setFinalScore(vis.finalScore);
        setModelCLatencyMs(resC.latencyMs);
        setModelCBackend(resC.backend);
        setVisionMode(vis.mode);
        setVisionRawScore(vis.visionRawScore);
        setVisionLatencyMs(vis.visionLatencyMs);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [flags, canvasMetrics, rgbaSnapshot]);

  // Re-render high-res PawCard preview whenever parameters change
  useEffect(() => {
    if (!sourceCanvasRef.current || !canvasMetrics) return;
    const cardCanvas = renderPawCardCanvas({
      sourceCanvas: sourceCanvasRef.current,
      mode: cardMode,
      petName,
      species,
      stateName,
      colorName,
      pawpularityScore: finalScore,
      sharpnessScore: canvasMetrics.sharpnessScore,
      twin: matchedTwin,
    });
    setPawCardPreviewUrl(cardCanvas.toDataURL('image/png'));
  }, [cardMode, petName, species, stateName, colorName, finalScore, canvasMetrics, matchedTwin]);

  const handleFileSelected = (file: File | null | undefined) => {
    if (!file) return;
    setUploadError(null);

    if (file.size === 0) {
      setUploadError('Empty file detected (0 bytes). Please upload a valid JPG, PNG, or WebP photo.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError(
        `File exceeds 15 MB limit (${(file.size / (1024 * 1024)).toFixed(1)} MB). Please select a smaller pet photo.`
      );
      return;
    }
    const allowedMime = file.type.startsWith('image/');
    const allowedExt = /\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name);
    if (!allowedMime && !allowedExt) {
      setUploadError(
        `Unsupported file format ("${file.name}"). Please upload a valid JPG, PNG, or WebP pet image.`
      );
      return;
    }

    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      if (img.naturalWidth < 16 || img.naturalHeight < 16) {
        setUploadError('Image dimensions are too small (<16px). Please upload a clearer photo.');
        return;
      }
      const maxEdge = 960;
      const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(16, Math.round(img.naturalWidth * scale));
      c.height = Math.max(16, Math.round(img.naturalHeight * scale));
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, c.width, c.height);
        setActivePreset('custom_upload');
        processCanvasSource(c);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setUploadError(
        `Could not decode "${file.name}" as a valid image. File may be corrupted or not an image — your previous analysis remains safe.`
      );
    };
    img.src = url;
  };

  const handleDownloadPawCard = () => {
    if (!pawCardPreviewUrl) return;
    const link = document.createElement('a');
    link.download = `pawbridge-${(petName || 'pet').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${cardMode}.png`;
    link.href = pawCardPreviewUrl;
    link.click();
  };

  const toggleFlag = (key: (typeof PAWPULARITY_RAW_FLAGS)[number]) => {
    setFlags((prev) => ({
      ...prev,
      [key]: prev[key] === 1 ? 0 : 1,
    }));
  };

  return (
    <div className="space-y-6" data-testid="view-pawstudio">
      {/* Header Banner */}
      <section className="card-editorial p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#C84B31]">
              {copy.pawstudio.eyebrow}
            </p>
            <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
              {copy.pawstudio.title}
            </h1>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
              {copy.pawstudio.subtitle}
            </p>
          </div>
          <div className="flex flex-col items-start sm:items-end gap-1.5">
            <span
              data-testid="privacy-zero-upload-badge"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F3F1] border border-[#B6DBD5] px-3 py-1 text-xs font-bold text-[#0F524C]"
            >
              <Lock className="h-3.5 w-3.5" />
              {copy.pawstudio.privacyBadge}
            </span>
            <span
              data-testid="pawstudio-vision-mode-badge"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#F4EFE6] border border-[#DFD5C5] px-3 py-0.5 font-mono text-[11px] text-slate-700"
            >
              <Wand2 className="h-3 w-3 text-[#C84B31]" />
              Engine: {visionMode === 'pure-vision-onnx' ? '100% Pure INT8 Vision ONNX' : visionMode} (
              {visionMode === 'pure-vision-onnx'
                ? `MobileNetV2-100 ${verifiedMetrics.model_c_vision.size_mb.toFixed(2)} MB LIVE · Blind RMSE ${verifiedMetrics.model_c_vision.blind_pure_vision_rmse.toFixed(2)} vs ${verifiedMetrics.model_c_vision.blind_metadata_only_rmse.toFixed(2)} meta`
                : 'Canvas + Ridge offline fallback'}
              )
            </span>
          </div>
        </div>
      </section>

      {/* Main 2-Column PawStudio Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column (6 cols): Upload + Demo Selector + Canvas Audit + 12 Cues */}
        <div className="lg:col-span-6 space-y-5">
          {/* Upload + 3 Built-In Synthetic Demo Pets */}
          <section className="card-editorial p-5 space-y-4">
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFileSelected(e.dataTransfer.files?.[0]);
              }}
              className="rounded-xl border-2 border-dashed border-[#CBBCA6] bg-[#FAF7F2] p-4 text-center hover:border-[#0F524C] transition-colors"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                data-testid="pawstudio-file-input"
                className="hidden"
                onChange={(e) => {
                  handleFileSelected(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0F524C] px-4 py-2 text-xs font-bold text-white hover:bg-[#0A3D39] cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Choose Pet Photo
                </button>
                <span className="text-xs text-slate-600">{copy.pawstudio.dropHint}</span>
              </div>
            </div>

            {uploadError && (
              <div
                data-testid="pawstudio-upload-error"
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900"
              >
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-700 mt-0.5" />
                <span>{uploadError}</span>
              </div>
            )}

            {/* 3 Built-In Synthetic Demo Portraits */}
            <div>
              <div className="text-xs font-bold text-slate-700 mb-2">
                {copy.pawstudio.demoPrompt}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {DEMO_PET_PRESETS.map((preset) => {
                  const active = activePreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`demo-pet-${preset.id}`}
                      onClick={() => loadDemoPreset(preset)}
                      className={`rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                        active
                          ? 'border-[#0F524C] bg-[#E6F3F1] ring-1 ring-[#0F524C]'
                          : 'border-[#E5DCCD] bg-white hover:bg-[#F4EFE6]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900">{preset.name}</span>
                        <span className="text-[10px] font-semibold text-[#0F524C]">
                          {preset.species}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                        {lang === 'bm' ? preset.subtitleBm : preset.subtitleEn}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pet Details for PawCard & Shelter Twin Matching */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1 border-t border-[#EFE8DC]">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Pet Name
                </label>
                <input
                  type="text"
                  value={petName}
                  onChange={(e) => setPetName(e.target.value)}
                  className="w-full rounded-lg border border-[#D9CEBC] bg-[#FAF7F2] px-2 py-1 text-xs font-medium"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Species
                </label>
                <select
                  value={species}
                  onChange={(e) => setSpecies(e.target.value as 'Dog' | 'Cat')}
                  className="w-full rounded-lg border border-[#D9CEBC] bg-[#FAF7F2] px-2 py-1 text-xs font-medium"
                >
                  <option value="Dog">Dog</option>
                  <option value="Cat">Cat</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Coat Color
                </label>
                <select
                  value={colorId}
                  onChange={(e) => setColorId(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#D9CEBC] bg-[#FAF7F2] px-2 py-1 text-xs font-medium"
                >
                  {COLORS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Your State
                </label>
                <select
                  value={stateId}
                  onChange={(e) => setStateId(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#D9CEBC] bg-[#FAF7F2] px-2 py-1 text-xs font-medium"
                >
                  {STATES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* Optical Canvas Audit + Pawpularity ONNX Score + Top 3 Fixes */}
          {canvasMetrics && (
            <section className="card-editorial p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE8DC] pb-3">
                <div className="flex items-center gap-2">
                  <Camera className="h-4 w-4 text-[#0F524C]" />
                  <h2 className="font-editorial text-lg font-bold text-slate-900">
                    {copy.pawstudio.canvasAuditTitle}
                  </h2>
                </div>
                <span
                  data-testid="pawstudio-latency-badge"
                  className="inline-flex items-center gap-1 rounded-full bg-[#E6F3F1] border border-[#B6DBD5] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#0F524C] tabular-nums"
                >
                  <Timer className="h-3 w-3" />
                  Canvas {canvasMetrics.analysisMs}ms +{' '}
                  {visionLatencyMs !== null ? `Vision ${visionLatencyMs.toFixed(1)}ms + ` : ''}
                  ONNX {modelCLatencyMs.toFixed(2)}ms ({modelCBackend})
                </span>
              </div>

              <div className="flex flex-col sm:flex-row gap-4 items-center">
                {photoPreviewUrl && (
                  <img
                    src={photoPreviewUrl}
                    alt={petName}
                    className="h-28 w-28 rounded-2xl object-cover border border-[#DFD5C5] shrink-0 shadow-xs"
                  />
                )}
                <div className="flex-1 w-full grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl bg-[#FDF2EE] border border-[#F2C3B5] p-2.5">
                    <div className="text-[11px] font-semibold text-[#9C331C]">
                      Pawpularity Score
                    </div>
                    <div
                      data-testid="pawpularity-final-score"
                      className="font-mono text-2xl font-extrabold text-[#C84B31] tabular-nums"
                    >
                      {finalScore.toFixed(1)}
                      <span className="text-xs font-normal text-slate-500"> / 100</span>
                    </div>
                    <div className="text-[10px] text-slate-600 font-mono">
                      {visionRawScore !== null
                        ? `100% Pure Vision ONNX · Ridge tip ${metaScore.toFixed(1)}`
                        : `Fallback: Canvas + Ridge (${metaScore.toFixed(1)})`}
                    </div>
                  </div>
                  <div className="rounded-xl surface-sand p-2.5">
                    <div className="text-[11px] font-semibold text-slate-600">
                      Laplacian Sharpness
                    </div>
                    <div className="font-mono text-xl font-extrabold text-[#0F524C] tabular-nums">
                      {canvasMetrics.sharpnessScore.toFixed(0)}/100
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono">
                      Var {canvasMetrics.laplacianVariance}
                    </div>
                  </div>
                  <div className="rounded-xl surface-sand p-2.5">
                    <div className="text-[11px] font-semibold text-slate-600">
                      Exposure Balance
                    </div>
                    <div className="font-mono text-base font-bold text-slate-900 tabular-nums">
                      {canvasMetrics.exposureScore.toFixed(0)}/100
                    </div>
                    <div className="text-[10px] text-slate-500">
                      Lum {canvasMetrics.meanBrightness.toFixed(0)}/255
                    </div>
                  </div>
                  <div className="rounded-xl surface-sand p-2.5">
                    <div className="text-[11px] font-semibold text-slate-600">
                      Center Framing
                    </div>
                    <div className="font-mono text-base font-bold text-slate-900 tabular-nums">
                      {canvasMetrics.framingScore.toFixed(0)}/100
                    </div>
                    <div className="text-[10px] text-slate-500">
                      Contrast {canvasMetrics.centerContrastRatio}×
                    </div>
                  </div>
                </div>
              </div>

              {/* Empirical 1,416-JPEG Blend Ablation Disclosure */}
              <div
                data-testid="pawstudio-ablation-note"
                className="rounded-xl bg-[#E6F3F1]/75 border border-[#B6DBD5] px-3.5 py-2.5 text-[11px] text-slate-700 leading-relaxed"
              >
                <strong className="text-[#0F524C]">1,416-JPEG Blind Ablation (18.28 vs 19.77):</strong>{' '}
                Pure INT8 Vision ONNX (
                <span className="font-mono font-bold">
                  RMSE {verifiedMetrics.model_c_vision.blind_pure_vision_rmse.toFixed(2)} · R²{' '}
                  {verifiedMetrics.model_c_vision.blind_pure_vision_r2.toFixed(3)} · ρ{' '}
                  {verifiedMetrics.model_c_vision.blind_pure_vision_spearman.toFixed(3)}
                </span>
                ) beat naive 72/18/10 blending (
                <span className="font-mono">
                  {verifiedMetrics.model_c_vision.blind_blend_72_18_10_rmse.toFixed(2)}
                </span>
                ) because Canvas optical checks average{' '}
                <span className="font-mono">
                  {verifiedMetrics.model_c_vision.canvas_optical_mean_score.toFixed(1)}
                </span>
                . Score uses <strong>100% Pure INT8 Vision ONNX</strong>; HTML5 Canvas &amp; 12-cue
                Ridge stay decoupled for instant coaching tips &amp; offline fallback.
              </div>

              {/* Top 3 Actionable Photo Improvements */}
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Top 3 Actionable Photo Improvements
                </div>
                {canvasMetrics.topFixes.map((fix, i) => (
                  <div
                    key={i}
                    className="flex items-start justify-between gap-2 rounded-xl bg-[#FAF7F2] border border-[#E5DCCD] p-2.5"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900">
                        {i + 1}. {lang === 'bm' ? fix.titleBm : fix.title}
                      </div>
                      <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                        {fix.detail}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-800">
                      {fix.impact}
                    </span>
                  </div>
                ))}
              </div>

              {/* Interactive 12-Cue Inspector */}
              <div className="space-y-2 pt-2 border-t border-[#EFE8DC]">
                <div className="text-xs font-bold text-slate-700">
                  {copy.pawstudio.cueInspectorTitle}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {PAWPULARITY_RAW_FLAGS.map((cue) => {
                    const on = flags[cue] === 1;
                    const isPenalty = cue === 'Blur' || cue === 'Occlusion' || cue === 'Info' || cue === 'Collage';
                    return (
                      <button
                        key={cue}
                        type="button"
                        data-testid={`cue-toggle-${cue.replace(/\s+/g, '-').toLowerCase()}`}
                        onClick={() => toggleFlag(cue)}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold border transition-colors cursor-pointer ${
                          on
                            ? isPenalty
                              ? 'bg-[#FDF2EE] text-[#B33920] border-[#EFA894]'
                              : 'bg-[#0F524C] text-white border-[#0F524C]'
                            : 'bg-white text-slate-600 border-[#DFD5C5] hover:bg-[#F4EFE6]'
                        }`}
                      >
                        {on ? '✓ ' : ''}
                        {cue}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          )}
        </div>

        {/* Right Column (6 cols): PawCard Studio + Matched Shelter Twin */}
        <div className="lg:col-span-6 space-y-5">
          {/* Matched Malaysian Shelter Twin Card */}
          <section
            data-testid="matched-shelter-twin-card"
            className="card-editorial p-5 border-l-4 border-l-[#C84B31] space-y-3.5"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-[#C84B31] flex items-center gap-1">
                  <Sparkles className="h-3.5 w-3.5" />
                  {copy.pawstudio.twinTitle}
                </p>
                <h2
                  data-testid="matched-twin-heading"
                  className="font-editorial text-xl font-bold text-slate-900 mt-0.5"
                >
                  Meet {petName || 'Your Pet'}&apos;s Twin:{' '}
                  <span data-testid="matched-twin-name">{matchedTwin.name}</span>{' '}
                  <span className="text-sm font-sans font-medium text-slate-500">
                    ({matchedTwin.twin_id})
                  </span>
                </h2>
              </div>
              <span className="rounded-full bg-[#FDF2EE] border border-[#F2C3B5] px-2.5 py-1 font-mono text-xs font-extrabold text-[#C84B31] tabular-nums">
                {Math.round(matchedTwin.capacity_adjusted_risk * 100)}% Risk
              </span>
            </div>

            <div className="flex flex-wrap gap-2 text-xs">
              <span className="rounded-lg surface-sand px-2.5 py-1 font-semibold text-slate-800">
                {matchedTwin.species} · {matchedTwin.color_name} Coat
              </span>
              <span className="rounded-lg surface-sand px-2.5 py-1 font-semibold text-slate-800">
                {matchedTwin.state_name} · {matchedTwin.age_months}m old
              </span>
              <span className="rounded-lg surface-sand px-2.5 py-1 font-mono font-bold text-[#0F524C]">
                Care Gap: RM {Math.round(matchedTwin.total_care_gap_myr)}
              </span>
            </div>

            <p className="text-xs text-slate-700 leading-relaxed italic">
              &ldquo;{lang === 'bm' ? matchedTwin.bio_bm : matchedTwin.bio_en}&rdquo;
            </p>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-slate-500 flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#0F524C]" />
                {matchedTwin.rescuer_tier_label}
              </span>
              <button
                type="button"
                data-testid="sponsor-twin-btn"
                onClick={() =>
                  onOpenCheckout({
                    petName: matchedTwin.name,
                    twinId: matchedTwin.twin_id,
                    species: matchedTwin.species,
                    stateName: matchedTwin.state_name,
                    rescuerTierLabel: matchedTwin.rescuer_tier_label,
                    riskPct: matchedTwin.capacity_adjusted_risk * 100,
                    isPawStudioTip: true,
                    defaultMilestoneId: 'tip_10',
                  })
                }
                className="inline-flex items-center gap-2 rounded-xl bg-[#C84B31] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#AD3B23] transition-colors cursor-pointer"
              >
                <HeartHandshake className="h-4 w-4" />
                <span>{copy.pawstudio.sponsorTwinBtn}</span>
              </button>
            </div>
          </section>

          {/* Downloadable High-Res PawCard PNG Studio */}
          <section className="card-editorial p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-editorial text-lg font-bold text-slate-900">
                {copy.pawstudio.pawCardTitle}
              </h2>
              <div className="inline-flex rounded-xl border border-[#DFD5C5] bg-[#FAF7F2] p-0.5">
                <button
                  type="button"
                  data-testid="pawcard-mode-poster"
                  onClick={() => setCardMode('adoption_poster')}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                    cardMode === 'adoption_poster'
                      ? 'bg-[#0F524C] text-white'
                      : 'text-slate-700 hover:text-[#0F524C]'
                  }`}
                >
                  Adoption Poster (QR)
                </button>
                <button
                  type="button"
                  data-testid="pawcard-mode-parent"
                  onClick={() => setCardMode('pet_parent_card')}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                    cardMode === 'pet_parent_card'
                      ? 'bg-[#0F524C] text-white'
                      : 'text-slate-700 hover:text-[#0F524C]'
                  }`}
                >
                  Proud Pet Parent
                </button>
              </div>
            </div>

            {pawCardPreviewUrl && (
              <div className="flex justify-center rounded-xl bg-[#F3EDE3] p-3 border border-[#E5DCCD]">
                <img
                  src={pawCardPreviewUrl}
                  alt="Generated PawCard Preview"
                  data-testid="pawcard-preview-img"
                  className="max-h-[430px] w-auto rounded-xl shadow-md border border-[#DFD5C5]"
                />
              </div>
            )}

            <button
              type="button"
              data-testid="download-pawcard-btn"
              onClick={handleDownloadPawCard}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F524C] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#0A3D39] transition-colors cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>Download High-Res PawCard PNG (900×1125)</span>
            </button>
          </section>
        </div>
      </div>
    </div>
  );
};
