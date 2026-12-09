import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  Home,
  Menu,
  Radio,
  Search,
  ShieldAlert,
  Sparkles,
  Truck,
  User,
  Users,
  X,
} from 'lucide-react';
import AiAssistantPanel from './components/AiAssistantPanel';
import AlertsUpdatesPanel from './components/AlertsUpdatesPanel';
import CitizenPortal from './components/CitizenPortal';
import CrisisAnalytics from './components/CrisisAnalytics';
import OverviewDashboard from './components/OverviewDashboard';
import ResponderDashboard from './components/ResponderDashboard';
import SafetyHub from './components/SafetyHub';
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

  const {
    incidents,
    activeIncidentsCount,
    isLiteMode,
    toggleLiteMode,
  } = useCrisis();

  const criticalCount = incidents.filter(
    (inc) => inc.priority === 'Critical' && inc.status !== 'Resolved',
  ).length;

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
            <div className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-blue-400/50 bg-gradient-to-br from-blue-600/40 to-sky-500/20 text-sky-300 shadow-lg shadow-blue-500/20">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <span className="block text-base font-extrabold tracking-wide text-white">
                RESQ-AI
              </span>
              <span className="block text-[10px] font-medium text-slate-400">
                AI-Powered Emergency Response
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
                    ? 'bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-lg shadow-blue-600/25'
                    : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {showDot && (
                  <span className="h-2 w-2 rounded-full bg-red-500 shadow-[0_0_8px_#ef4444]" />
                )}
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
          className={`flex w-full items-center justify-between rounded-lg border px-3 py-1.5 text-[11px] font-semibold transition-colors ${
            isLiteMode
              ? 'border-amber-400 bg-amber-400/15 text-amber-300'
              : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
          }`}
        >
          <span>Low-Bandwidth Lite Mode</span>
          <span>{isLiteMode ? 'ON' : 'OFF'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div
      className={`min-h-screen bg-[radial-gradient(ellipse_at_top_right,_#11224d_0%,_#060d1f_55%,_#040814_100%)] text-slate-100 antialiased ${
        disasterMode ? 'ring-2 ring-inset ring-red-500/50' : ''
      }`}
    >
      <div className="flex min-h-screen">
        {/* Desktop Fixed Sidebar */}
        <aside className="hidden w-60 shrink-0 border-r border-slate-800/80 bg-[#070f24]/95 backdrop-blur-xl lg:block">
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
          <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#071026]/85 backdrop-blur-md">
            <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  aria-label="Open navigation menu"
                  className="rounded-lg border border-slate-700/80 bg-slate-900/80 p-2 text-slate-300 hover:text-white lg:hidden"
                >
                  <Menu className="h-4 w-4" />
                </button>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-base font-bold tracking-tight text-white sm:text-xl">
                    {currentNav.title}
                  </h1>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-400">
                    <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                    Live Monitoring
                  </span>
                  {disasterMode && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-red-500/50 bg-red-500/20 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-red-300">
                      <Activity className="h-3 w-3" />
                      Disaster Protocol Active
                    </span>
                  )}
                </div>
              </div>

              {/* Search, Notification Bell & User */}
              <div className="flex flex-1 items-center justify-end gap-2.5 sm:flex-initial">
                <div className="relative w-full max-w-xs sm:w-64 md:w-72">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search incidents, locations, or resources..."
                    className="w-full rounded-xl border border-slate-700/60 bg-slate-900/75 py-2 pl-9 pr-3 text-xs text-slate-100 placeholder-slate-400 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => handleNavigate('alerts')}
                  aria-label="Open Alerts and Updates"
                  className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-700/60 bg-slate-900/80 text-slate-300 transition-colors hover:border-blue-500/50 hover:text-white"
                >
                  <Bell className="h-4 w-4" />
                  {activeIncidentsCount > 0 && (
                    <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-red-500" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleNavigate('teams')}
                  aria-label="Commander Profile"
                  title="Command Operations Lead"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-blue-400/40 bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-md shadow-blue-900/40"
                >
                  <User className="h-4 w-4" />
                </button>
              </div>
            </div>
          </header>

          {/* Active Workspace Content */}
          <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6">
            {activeView === 'dashboard' && (
              <OverviewDashboard
                searchQuery={searchQuery}
                onNavigate={handleNavigate}
                disasterMode={disasterMode}
              />
            )}
            {activeView === 'incidents' && <CitizenPortal />}
            {activeView === 'resources' && <SafetyHub />}
            {activeView === 'teams' && <ResponderDashboard />}
            {activeView === 'ai' && (
              <AiAssistantPanel onNavigate={handleNavigate} />
            )}
            {activeView === 'alerts' && (
              <AlertsUpdatesPanel
                disasterMode={disasterMode}
                onToggleDisasterMode={() => setDisasterMode((p) => !p)}
              />
            )}
            {activeView === 'analytics' && <CrisisAnalytics />}
          </main>
        </div>
      </div>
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
