import { useState } from 'react';
import {
  BarChart3,
  Building2,
  Eye,
  Radio,
  RotateCcw,
  ShieldAlert,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import CitizenPortal from './components/CitizenPortal';
import CrisisAnalytics from './components/CrisisAnalytics';
import ResponderDashboard from './components/ResponderDashboard';
import SafetyHub from './components/SafetyHub';
import { CrisisProvider, useCrisis } from './context/CrisisContext';

const TABS = [
  { id: 'citizen', label: 'Citizen Portal', icon: Users },
  { id: 'responder', label: 'Responder Command', icon: Radio },
  { id: 'shelters', label: 'Shelters & Safety', icon: Building2 },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
];

function CommandCenterShell() {
  const [activeTab, setActiveTab] = useState('responder');
  const {
    activeIncidentsCount,
    isLiteMode,
    isMuted,
    alertFlash,
    toggleLiteMode,
    toggleMute,
    simulateNewCrisis,
    resetDemoData,
  } = useCrisis();

  const rootClass = isLiteMode
    ? 'min-h-screen bg-black text-white antialiased selection:bg-amber-400 selection:text-black'
    : 'tactical-grid-bg min-h-screen text-slate-100 antialiased selection:bg-rose-500/30 selection:text-rose-100';

  const navClass = isLiteMode
    ? 'sticky top-0 z-50 border-b-2 border-white bg-black'
    : 'sticky top-0 z-50 border-b border-white/10 bg-slate-950/80 backdrop-blur-xl shadow-lg shadow-black/40';

  return (
    <div className={rootClass}>
      {/* 1.5s Red Edge-Glow Alert Flash on New Critical Incident */}
      {alertFlash && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-50 animate-pulse ring-4 ring-inset ring-rose-500 shadow-[inset_0_0_65px_rgba(244,63,94,0.48)]"
        />
      )}

      {/* Single-Line Sticky Command Header */}
      <header className={navClass}>
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-6">
          {/* Left: Gradient Shield + Title + LIVE • PUNE */}
          <div className="flex shrink-0 items-center gap-3">
            <div
              className={
                isLiteMode
                  ? 'flex h-9 w-9 items-center justify-center rounded-lg border-2 border-white bg-black text-rose-500'
                  : 'flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-orange-500 text-white shadow-lg shadow-rose-500/30'
              }
            >
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div className="flex items-center gap-2.5 whitespace-nowrap">
              <span className="text-base font-bold tracking-tight text-white sm:text-lg">
                AegisResponse
              </span>
              <span
                className={
                  isLiteMode
                    ? 'inline-flex items-center gap-1.5 rounded border border-emerald-400 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-400'
                    : 'inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-400/10 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-400'
                }
              >
                <span className="relative flex h-1.5 w-1.5">
                  {!isLiteMode && (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  )}
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
                </span>
                LIVE • PUNE
              </span>
            </div>
          </div>

          {/* Center: Sleek Dark Pill Bar */}
          <nav
            aria-label="Role switcher"
            className={
              isLiteMode
                ? 'flex items-center gap-1 overflow-x-auto'
                : 'flex items-center gap-1 overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/90 p-1 shadow-inner shadow-black/40'
            }
          >
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                    isActive
                      ? isLiteMode
                        ? 'border-2 border-white bg-white text-black'
                        : 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-lg shadow-indigo-500/25'
                      : isLiteMode
                        ? 'border border-slate-600 text-slate-200 hover:border-white'
                        : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{tab.label}</span>
                  {tab.id === 'responder' && (
                    <span
                      className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums leading-none ${
                        activeIncidentsCount > 0
                          ? 'bg-rose-500 text-white'
                          : 'bg-slate-700 text-slate-300'
                      }`}
                    >
                      {activeIncidentsCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right: Compact Icon-Pill Controls */}
          <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
            <button
              type="button"
              onClick={toggleMute}
              aria-pressed={!isMuted}
              title={isMuted ? 'Unmute emergency audio alerts' : 'Mute emergency audio alerts'}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                isMuted
                  ? 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                  : isLiteMode
                    ? 'border-emerald-400 bg-black text-emerald-400'
                    : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-400 hover:border-emerald-400'
              }`}
            >
              {isMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              <span className="hidden xl:inline">{isMuted ? 'Muted' : 'Sound'}</span>
            </button>

            <button
              type="button"
              onClick={toggleLiteMode}
              aria-pressed={isLiteMode}
              title="Toggle high-contrast minimal Lite Mode"
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                isLiteMode
                  ? 'border-amber-400 bg-amber-400 text-black'
                  : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700 hover:text-white'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Lite</span>
            </button>

            <button
              type="button"
              onClick={simulateNewCrisis}
              title="Spawn a simulated critical incident in Pune"
              className={
                isLiteMode
                  ? 'inline-flex items-center gap-1 rounded-lg border border-rose-500 bg-black px-2.5 py-1.5 text-xs font-semibold text-rose-400 hover:bg-rose-500 hover:text-white'
                  : 'inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-xs font-semibold text-rose-400 transition-colors hover:border-rose-500/60 hover:bg-rose-500/20'
              }
            >
              <Zap className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Simulate</span>
            </button>

            <button
              type="button"
              onClick={resetDemoData}
              title="Reset all Pune demo incidents, units, and shelters"
              className={
                isLiteMode
                  ? 'inline-flex items-center gap-1 rounded-lg border border-slate-500 bg-black px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-white'
                  : 'inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-400 transition-colors hover:border-slate-700 hover:text-slate-200'
              }
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Reset</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="mx-auto max-w-[1440px] px-6 py-6">
        {activeTab === 'citizen' && <CitizenPortal />}
        {activeTab === 'responder' && <ResponderDashboard />}
        {activeTab === 'shelters' && <SafetyHub />}
        {activeTab === 'analytics' && <CrisisAnalytics />}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <CrisisProvider>
      <CommandCenterShell />
    </CrisisProvider>
  );
}
