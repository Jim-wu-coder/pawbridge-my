import React, { useEffect, useState } from 'react';
import { Navbar } from './components/Navbar';
import { SandboxCheckoutModal } from './components/SandboxCheckoutModal';
import { ShelterTriageView } from './views/ShelterTriageView';
import { PawStudioView } from './views/PawStudioView';
import { AntiAbuseView } from './views/AntiAbuseView';
import { EconomicsRigorView } from './views/EconomicsRigorView';
import { onnxEngine, type EngineStatus } from './ml/onnxEngine';
import type { ActiveTab, CheckoutContext, Lang } from './types';

const DEFAULT_CHECKOUT: CheckoutContext = {
  petName: 'Kopi',
  twinId: 'MY-TWIN-01',
  species: 'Dog',
  stateName: 'Pulau Pinang',
  rescuerTierLabel: 'Solo Independent Rescuer (1 pet)',
  riskPct: 67.7,
  defaultMilestoneId: 'vaccine',
};

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('triage');
  const [lang, setLang] = useState<Lang>('en');
  const [engineStatus, setEngineStatus] = useState<EngineStatus>(onnxEngine.getStatus());
  const [checkoutOpen, setCheckoutOpen] = useState<boolean>(false);
  const [checkoutCtx, setCheckoutCtx] = useState<CheckoutContext>(DEFAULT_CHECKOUT);

  useEffect(() => {
    let mounted = true;
    onnxEngine.init().then((st) => {
      if (mounted) setEngineStatus(st);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const handleOpenCheckout = (ctx: CheckoutContext) => {
    setCheckoutCtx(ctx);
    setCheckoutOpen(true);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF7F2] text-slate-900">
      <Navbar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        lang={lang}
        onToggleLang={() => setLang((prev) => (prev === 'en' ? 'bm' : 'en'))}
        engineStatus={engineStatus}
        onOpenSandbox={() => handleOpenCheckout(DEFAULT_CHECKOUT)}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 py-6">
        {activeTab === 'triage' && (
          <ShelterTriageView lang={lang} onOpenCheckout={handleOpenCheckout} />
        )}
        {activeTab === 'pawstudio' && (
          <PawStudioView lang={lang} onOpenCheckout={handleOpenCheckout} />
        )}
        {activeTab === 'antiabuse' && <AntiAbuseView lang={lang} />}
        {activeTab === 'economics' && <EconomicsRigorView lang={lang} />}
      </main>

      <footer className="border-t border-[#E5DCCD] bg-[#F4EFE6]/80 py-4 text-center text-xs text-slate-600">
        <div className="mx-auto max-w-7xl px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>
            <strong className="font-editorial text-[#0F524C]">PawBridge MY</strong> · Kaggle{' '}
            <em>PetFinder.my - AI Fur Good</em> · MIT Open Source
          </span>
          <span className="font-mono text-[11px] text-slate-500">
            100% Client-Side ONNX WASM · 0 External CDNs · 0 Scraping · Sandbox Simulation Only
          </span>
        </div>
      </footer>

      <SandboxCheckoutModal
        isOpen={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        context={checkoutCtx}
        lang={lang}
      />
    </div>
  );
};

export default App;
