import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  Eye,
  Home,
  Menu,
  Play,
  Presentation,
  Radio,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Truck,
  User,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import AiAssistantPanel from './components/AiAssistantPanel';
import AlertsUpdatesPanel from './components/AlertsUpdatesPanel';
import CitizenPortal from './components/CitizenPortal';
import CrisisAnalytics from './components/CrisisAnalytics';
import OverviewDashboard from './components/OverviewDashboard';
import ResponderDashboard from './components/ResponderDashboard';
import SafetyHub from './components/SafetyHub';
import { FollowTextHeading } from './components/MotionPrimitives';
import { CrisisProvider, useCrisis } from './context/CrisisContext';

const NAV_ITEMS = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    title: 'Emergency Response Dashboard',
    icon: Home,
  },
  {
    id: 'incidents',
    label: 'Incidents',
    title: 'Incident SOS & Live Tracker',
    icon: AlertTriangle,
  },
  {
    id: 'resources',
    label: 'Resources',
    title: 'Shelters & Emergency Resources',
    icon: Truck,
  },
  {
    id: 'teams',
    label: 'Response Teams',
    title: 'Responder Command & Fleet Dispatch',
    icon: Users,
  },
  {
    id: 'ai',
    label: 'AI Assistant',
    title: 'RESQ-AI Tactical Copilot',
    icon: Sparkles,
  },
  {
    id: 'alerts',
    label: 'Alerts & Updates',
    title: 'Alerts & Broadcast Updates',
    icon: Bell,
  },
  {
    id: 'analytics',
    label: 'Analytics',
    title: 'Crisis Operations Analytics',
    icon: BarChart3,
  },
];

function CommandCenterShell() {
  const [activeView, setActiveView] = useState('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [disasterMode, setDisasterMode] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [language, setLanguage] = useState('en');
  const [judgeModalOpen, setJudgeModalOpen] = useState(false);
  const [scrollDepth, setScrollDepth] = useState(0);
  const demoTimersRef = useRef([]);

  useEffect(() => {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - document.documentElement.clientHeight;
      if (max <= 0) {
        setScrollDepth(0);
        return;
      }
      setScrollDepth(Math.min(1, Math.max(0, window.scrollY / max)));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    return () => {
      demoTimersRef.current.forEach((id) => clearTimeout(id));
    };
  }, []);

  const {
    incidents,
    resources,
    shelters,
    activeIncidentsCount,
    isLiteMode,
    isMuted,
    alertFlash,
    toggleLiteMode,
    toggleMute,
    addIncident,
    updateIncidentStatus,
    assignResourceToIncident,
    updateShelterOccupancy,
    simulateNewCrisis,
    resetDemoData,
  } = useCrisis();

  const handleRunLiveScenario = () => {
    demoTimersRef.current.forEach((id) => clearTimeout(id));
    demoTimersRef.current = [];
    setJudgeModalOpen(false);

    const swargateLat = 18.5018;
    const swargateLng = 73.8636;
    const createdId = addIncident({
      type: 'Flood',
      priority: 'Critical',
      title: 'Swargate Flash Flood & Underpass Submergence',
      description:
        'Rapid waterlogging at Swargate bus terminal & underpass. Commuters stranded; immediate rescue boat & pump deployment required.',
      location: 'Swargate, Pune',
      lat: swargateLat,
      lng: swargateLng,
    });

    const t1 = setTimeout(() => {
      updateIncidentStatus(createdId, 'Verified');
    }, 3000);

    const t2 = setTimeout(() => {
      const rescueUnits = resources.filter((r) => r.type === 'Rescue Squad');
      const pool = rescueUnits.length > 0 ? rescueUnits : resources;
      const availablePool = pool.filter((r) => r.status === 'Available');
      const candidates = availablePool.length > 0 ? availablePool : pool;
      if (candidates.length > 0) {
        const nearest = [...candidates].sort((a, b) => {
          const da = Math.hypot(a.lat - swargateLat, a.lng - swargateLng);
          const db = Math.hypot(b.lat - swargateLat, b.lng - swargateLng);
          return da - db;
        })[0];
        assignResourceToIncident(nearest.id, createdId);
      }
    }, 6000);

    const t3 = setTimeout(() => {
      if (shelters.length > 0) {
        const nearestShelter = [...shelters].sort((a, b) => {
          const da = Math.hypot(a.lat - swargateLat, a.lng - swargateLng);
          const db = Math.hypot(b.lat - swargateLat, b.lng - swargateLng);
          return da - db;
        })[0];
        updateShelterOccupancy(
          nearestShelter.id,
          (nearestShelter.currentOccupancy || 0) + 18,
        );
      }
    }, 12000);

    demoTimersRef.current = [t1, t2, t3];
  };

  const criticalCount = incidents.filter(
    (inc) => inc.priority === 'Critical' && inc.status !== 'Resolved',
  ).length;
  const unassignedCriticalCount = incidents.filter(
    (inc) =>
      inc.priority === 'Critical' &&
      inc.status !== 'Resolved' &&
      inc.assignedUnitIds.length === 0,
  ).length;
  const availableUnitsCount = resources.filter((r) => r.status === 'Available').length;
  const globalThreatLevel =
    criticalCount >= 2 || unassignedCriticalCount > 0 || availableUnitsCount === 0
      ? 'CRITICAL'
      : criticalCount === 1 ||
          (resources.length > 0 && availableUnitsCount / resources.length <= 0.35)
        ? 'ELEVATED'
        : 'NORMAL';

  const currentNav =
    NAV_ITEMS.find((item) => item.id === activeView) || NAV_ITEMS[0];

  const handleNavigate = (viewId) => {
    setActiveView(viewId);
    setMobileMenuOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        {/* Brand Header */}
        <div className="flex items-center justify-between px-4 py-5">
          <div className="flex items-center gap-3">
            <div
              className={
                isLiteMode
                  ? 'flex h-10 w-10 items-center justify-center rounded-xl border-2 border-white bg-black text-rose-500'
                  : 'relative flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-orange-500 text-white shadow-lg shadow-rose-500/30'
              }
            >
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <span className="block text-base font-extrabold tracking-wide text-white">
                AegisResponse
              </span>
              <span className="block text-[10px] font-medium text-slate-400">
                RESQ-AI • Pune Safety Grid
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav aria-label="Primary sidebar navigation" className="mt-2 space-y-1 px-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            const showDot =
              item.id === 'alerts' && (criticalCount > 0 || activeIncidentsCount > 0);

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-all ${
                  isActive
                    ? isLiteMode
                      ? 'border-2 border-white bg-white text-black'
                      : 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-lg shadow-indigo-500/25'
                    : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                <span className="flex items-center gap-1.5">
                  {item.id === 'teams' && activeIncidentsCount > 0 && (
                    <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-rose-500 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums leading-none text-white">
                      {activeIncidentsCount}
                    </span>
                  )}
                  {showDot && (
                    <span className="h-2 w-2 rounded-full bg-red-500 shadow-[0_0_8px_#ef4444]" />
                  )}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Sidebar Bottom Controls */}
      <div className="space-y-2.5 border-t border-slate-800/80 p-4">
        <div className="flex items-center justify-between rounded-xl border border-slate-700/50 bg-slate-900/75 px-3 py-2.5">
          <span className="flex items-center gap-2 text-xs font-semibold text-slate-200">
            <Radio
              className={`h-4 w-4 ${
                disasterMode ? 'text-red-400 animate-pulse' : 'text-sky-400'
              }`}
            />
            <span>Disaster Mode</span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={disasterMode}
            aria-label="Toggle Disaster Mode"
            onClick={() => setDisasterMode((prev) => !prev)}
            className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
              disasterMode ? 'bg-red-500' : 'bg-blue-600'
            }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                disasterMode ? 'translate-x-5' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <button
          type="button"
          onClick={toggleLiteMode}
          aria-pressed={isLiteMode}
          className={`flex w-full items-center justify-between rounded-lg border px-3 py-1.5 text-[11px] font-semibold transition-colors ${
            isLiteMode
              ? 'border-amber-400 bg-amber-400/15 text-amber-300'
              : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <Eye className="h-3.5 w-3.5" />
            Low-Bandwidth Lite Mode
          </span>
          <span>{isLiteMode ? 'ON' : 'OFF'}</span>
        </button>
      </div>
    </div>
  );

  const rootClass = isLiteMode
    ? `min-h-screen bg-black text-white antialiased ${disasterMode ? 'ring-2 ring-inset ring-red-500' : ''}`
    : `tactical-grid-bg min-h-screen text-slate-100 antialiased selection:bg-rose-500/30 selection:text-rose-100 ${
        disasterMode ? 'ring-2 ring-inset ring-red-500/50' : ''
      }`;

  return (
    <div className={`${rootClass} relative`}>
      {/* Sunset Scroll: subtle dusk-to-night ambient lighting shift */}
      {!isLiteMode && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 -z-10 transition-opacity duration-500"
          style={{
            background: `radial-gradient(75% 45% at 50% 0%, rgba(245, 158, 11, ${0.04 * (1 - scrollDepth)}), rgba(56, 189, 248, ${0.04 + 0.03 * scrollDepth}) 48%, transparent 80%)`,
          }}
        />
      )}
      {/* 1.5s Red Edge-Glow Alert Flash on New Critical Incident */}
      {alertFlash && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-50 animate-pulse ring-4 ring-inset ring-rose-500 shadow-[inset_0_0_65px_rgba(244,63,94,0.48)]"
        />
      )}

      <div className="flex min-h-screen">
        {/* Desktop Fixed Sidebar */}
        <aside
          className={
            isLiteMode
              ? 'hidden w-60 shrink-0 border-r-2 border-white bg-black lg:block'
              : 'aegis-liquid-glass hidden w-60 shrink-0 border-r border-slate-800/80 lg:block'
          }
        >
          <div className="sticky top-0 h-screen">{sidebarContent}</div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-50 flex lg:hidden"
            role="dialog"
            aria-modal="true"
          >
            <div
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            />
            <aside className="relative z-10 h-full w-64 border-r border-slate-800 bg-[#070f24]">
              {sidebarContent}
            </aside>
          </div>
        )}

        {/* Main Content Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Command Header */}
          <header
            className={
              isLiteMode
                ? 'sticky top-0 z-40 border-b-2 border-white bg-black'
                : 'aegis-liquid-glass sticky top-0 z-40 border-b border-white/10'
            }
          >
            <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  aria-label="Open navigation menu"
                  className="rounded-lg border border-slate-700/80 bg-slate-900/80 p-2 text-slate-300 hover:text-white lg:hidden"
                >
                  <Menu className="h-4 w-4" />
                </button>
                <div className="flex items-center gap-2.5 truncate whitespace-nowrap">
                  <FollowTextHeading
                    text={currentNav.title}
                    isLiteMode={isLiteMode}
                    className="truncate text-sm font-bold tracking-tight text-white sm:text-lg"
                  />
                  <span className="hidden items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-400 sm:inline-flex">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    LIVE • PUNE
                  </span>
                  <span
                    className={`hidden items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider md:inline-flex ${
                      globalThreatLevel === 'CRITICAL'
                        ? 'animate-pulse border-red-400/60 bg-red-500/20 text-red-200'
                        : globalThreatLevel === 'ELEVATED'
                          ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                          : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                    }`}
                  >
                    THREAT: {globalThreatLevel}
                  </span>
                  {disasterMode && (
                    <span className="hidden items-center gap-1 rounded-full border border-red-500/50 bg-red-500/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-red-300 md:inline-flex">
                      <Activity className="h-3 w-3" />
                      Disaster Protocol
                    </span>
                  )}
                </div>
              </div>

              {/* Search, Utility Controls & Profile */}
              <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap sm:gap-2">
                <div className="relative hidden w-48 xl:block">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search incidents, shelters..."
                    className="w-full rounded-lg border border-slate-800 bg-slate-900/80 py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder-slate-400 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                {/* Vernacular Language Toggle */}
                <div
                  role="group"
                  aria-label="Language selector"
                  className="hidden items-center rounded-lg border border-slate-800 bg-slate-900/90 p-0.5 text-[11px] font-semibold sm:inline-flex"
                >
                  {[
                    { code: 'en', label: 'EN' },
                    { code: 'mr', label: 'मराठी' },
                    { code: 'hi', label: 'हिंदी' },
                  ].map((lang) => (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => setLanguage(lang.code)}
                      className={`rounded-md px-2 py-1 transition-colors ${
                        language === lang.code
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {lang.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setJudgeModalOpen(true)}
                  title="Open Judge Demo QR & 20-Second Auto-Pilot"
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-2.5 py-1.5 text-xs font-semibold text-indigo-300 transition-colors hover:border-indigo-400 hover:bg-indigo-500/25"
                >
                  <Presentation className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Judge Demo</span>
                </button>

                <button
                  type="button"
                  onClick={toggleMute}
                  aria-pressed={!isMuted}
                  title={isMuted ? 'Unmute emergency audio alerts' : 'Mute emergency audio alerts'}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    isMuted
                      ? 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                      : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-400 hover:border-emerald-400'
                  }`}
                >
                  {isMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                  <span className="hidden md:inline">{isMuted ? 'Muted' : 'Sound'}</span>
                </button>

                <button
                  type="button"
                  onClick={simulateNewCrisis}
                  title="Spawn a simulated critical incident in Pune"
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-xs font-semibold text-rose-400 transition-colors hover:border-rose-500/60 hover:bg-rose-500/20"
                >
                  <Zap className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Simulate</span>
                </button>

                <button
                  type="button"
                  onClick={resetDemoData}
                  title="Reset all Pune demo incidents, units, and shelters"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-400 transition-colors hover:border-slate-700 hover:text-slate-200"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Reset</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleNavigate('alerts')}
                  aria-label="Open Alerts and Updates"
                  className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-slate-900/80 text-slate-300 transition-colors hover:border-blue-500/50 hover:text-white"
                >
                  <Bell className="h-3.5 w-3.5" />
                  {activeIncidentsCount > 0 && (
                    <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-red-500" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleNavigate('teams')}
                  aria-label="Commander Profile"
                  title="Command Operations Lead"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-blue-400/40 bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-md shadow-blue-900/40"
                >
                  <User className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </header>

          {/* Active Workspace Content */}
          <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6">
            {activeView === 'dashboard' && (
              <OverviewDashboard
                searchQuery={searchQuery}
                onNavigate={handleNavigate}
                disasterMode={disasterMode}
              />
            )}
            {activeView === 'incidents' && <CitizenPortal language={language} />}
            {activeView === 'resources' && (
              <div key="view-resources" className={!isLiteMode ? 'aegis-glass-shatter' : ''}>
                <SafetyHub />
              </div>
            )}
            {activeView === 'teams' && <ResponderDashboard />}
            {activeView === 'ai' && (
              <div key="view-ai" className={!isLiteMode ? 'aegis-glass-shatter' : ''}>
                <AiAssistantPanel onNavigate={handleNavigate} />
              </div>
            )}
            {activeView === 'alerts' && (
              <AlertsUpdatesPanel
                disasterMode={disasterMode}
                onToggleDisasterMode={() => setDisasterMode((p) => !p)}
              />
            )}
            {activeView === 'analytics' && (
              <div key="view-analytics" className={!isLiteMode ? 'aegis-glass-shatter' : ''}>
                <CrisisAnalytics />
              </div>
            )}
          </main>
        </div>
      </div>
      {/* Judge Demo Modal */}
      {judgeModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="judge-demo-title"
        >
          <div className="relative w-full max-w-md rounded-2xl border border-white/15 bg-slate-900/85 p-6 text-slate-100 shadow-2xl backdrop-blur-xl">
            <button
              type="button"
              onClick={() => setJudgeModalOpen(false)}
              aria-label="Close Judge Demo modal"
              className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-300">
                <Presentation className="h-5 w-5" />
              </div>
              <div>
                <h2 id="judge-demo-title" className="text-base font-bold text-white">
                  Judge Demo & Live Auto-Pilot
                </h2>
                <p className="text-xs text-slate-400">
                  Scan to open on mobile or run the 20s scenario
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-col items-center rounded-xl border border-white/10 bg-slate-950/60 p-4">
              <div className="rounded-xl bg-white p-2.5 shadow-lg">
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(window.location.href)}`}
                  alt="QR code to open AegisResponse on mobile"
                  width={180}
                  height={180}
                  className="h-[180px] w-[180px]"
                />
              </div>
              <p className="mt-2.5 text-center text-[11px] text-slate-400">
                Point your phone camera to open AegisResponse
              </p>
            </div>

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={handleRunLiveScenario}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-500/25 transition hover:from-indigo-500 hover:to-blue-500"
              >
                <Play className="h-4 w-4 fill-current" />
                ▶️ Run 20-Second Live Scenario
              </button>
              <p className="text-center text-[11px] text-slate-400">
                t=0s Critical Flood (Swargate) → t=3s Verified → t=6s Rescue Squad Dispatched → t=12s Shelter Updated
              </p>
            </div>
          </div>
        </div>
      )}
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
