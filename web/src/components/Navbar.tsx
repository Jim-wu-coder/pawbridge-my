import React from 'react';
import {
  Activity,
  Camera,
  HeartHandshake,
  ShieldCheck,
  TrendingUp,
  Cpu,
  Globe,
} from 'lucide-react';
import type { ActiveTab, Lang } from '../types';
import type { EngineStatus } from '../ml/onnxEngine';
import verifiedMetrics from '../data/verifiedMetrics.json';
import { t } from '../i18n';

interface NavbarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  lang: Lang;
  onToggleLang: () => void;
  engineStatus: EngineStatus;
  onOpenSandbox: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  onSelectTab,
  lang,
  onToggleLang,
  engineStatus,
  onOpenSandbox,
}) => {
  const copy = t(lang);

  const navItems: Array<{ id: ActiveTab; label: string; icon: React.ReactNode }> = [
    { id: 'triage', label: copy.tabs.triage, icon: <Activity className="h-4 w-4" /> },
    { id: 'pawstudio', label: copy.tabs.pawstudio, icon: <Camera className="h-4 w-4" /> },
    { id: 'antiabuse', label: copy.tabs.antiabuse, icon: <ShieldCheck className="h-4 w-4" /> },
    { id: 'economics', label: copy.tabs.economics, icon: <TrendingUp className="h-4 w-4" /> },
  ];

  const badgeColor =
    engineStatus.backend === 'wasm-onnx'
      ? 'bg-[#E6F3F1] text-[#0F524C] border-[#B6DBD5]'
      : engineStatus.backend === 'fallback'
        ? 'bg-amber-50 text-amber-800 border-amber-200'
        : 'bg-slate-100 text-slate-600 border-slate-200';

  const badgeLabel =
    engineStatus.backend === 'wasm-onnx'
      ? `${copy.wasmReady} · ${verifiedMetrics.bundle.model_count} Models · ${verifiedMetrics.bundle.total_mb.toFixed(2)} MB`
      : engineStatus.backend === 'fallback'
        ? copy.wasmFallback
        : copy.wasmLoading;

  return (
    <header className="sticky top-0 z-40 border-b border-[#E5DCCD] bg-[#FAF7F2]/95 backdrop-blur-md">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        {/* Top Row: Brand + Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F524C] shadow-sm"
              aria-hidden="true"
            >
              <svg viewBox="0 0 64 64" className="h-7 w-7">
                <path
                  d="M12 45c6-13 34-13 40 0"
                  fill="none"
                  stroke="#F4B942"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
                <circle cx="23" cy="24" r="4.3" fill="#FAF7F2" />
                <circle cx="32" cy="19.5" r="4.6" fill="#FAF7F2" />
                <circle cx="41" cy="24" r="4.3" fill="#FAF7F2" />
                <path
                  d="M23 34c0-4.2 18-4.2 18 0 0 3.2-3.8 5.4-9 5.4S23 37.2 23 34z"
                  fill="#E76F51"
                />
              </svg>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-editorial text-xl font-bold tracking-tight text-[#0F524C]">
                  PawBridge MY
                </span>
                <span className="hidden sm:inline-flex items-center rounded-full bg-[#0F524C]/10 px-2 py-0.5 text-[11px] font-semibold text-[#0F524C]">
                  $0.00 / 1k MAU
                </span>
              </div>
              <p className="truncate text-xs text-slate-600">{copy.brandSubtitle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              data-testid="wasm-status-badge"
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${badgeColor}`}
              title={`4-Model WASM ONNX Bundle (${verifiedMetrics.bundle.total_mb.toFixed(2)} MB = ${verifiedMetrics.bundle.tabular_antiabuse_kb.toFixed(1)} KB Tabular/Anti-Abuse + ${verifiedMetrics.bundle.vision_int8_mb.toFixed(2)} MB INT8 Vision): ${engineStatus.loadedModels.join(', ') || 'initializing'}`}
            >
              <Cpu className="h-3.5 w-3.5 shrink-0" />
              <span className="tabular-nums">{badgeLabel}</span>
            </div>

            <button
              type="button"
              onClick={onToggleLang}
              data-testid="lang-toggle-btn"
              className="inline-flex items-center gap-1 rounded-full border border-[#D9CEBC] bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-[#F4EFE6] transition-colors cursor-pointer"
              aria-label="Toggle English / Bahasa Melayu"
            >
              <Globe className="h-3.5 w-3.5 text-[#0F524C]" />
              <span>{lang === 'en' ? 'EN / BM' : 'BM / EN'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenSandbox}
              data-testid="header-sandbox-btn"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#C84B31] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[#B03D25] transition-colors cursor-pointer"
            >
              <HeartHandshake className="h-3.5 w-3.5" />
              <span>{copy.sandboxCta}</span>
            </button>
          </div>
        </div>

        {/* Navigation Tab Bar */}
        <nav
          aria-label="Primary Views"
          className="grid grid-cols-2 gap-1.5 pb-2.5 sm:flex sm:items-center sm:gap-2"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`nav-tab-${item.id}`}
                onClick={() => onSelectTab(item.id)}
                className={`inline-flex items-center justify-center sm:justify-start gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-[#0F524C] text-white shadow-sm'
                    : 'bg-white/80 text-slate-700 border border-[#E5DCCD] hover:bg-[#F4EFE6] hover:text-[#0F524C]'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
};
