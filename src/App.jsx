import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Building2,
  Eye,
  Flame,
  HeartPulse,
  MapPin,
  Radio,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Truck,
  Users,
  Waves,
  Zap,
} from 'lucide-react';
import { CrisisProvider, useCrisis } from './context/CrisisContext';

const TABS = [
  { id: 'citizen', label: 'Citizen Portal', icon: Users },
  { id: 'responder', label: 'Responder Command', icon: Radio },
  { id: 'shelters', label: 'Shelters & Safety', icon: Building2 },
];

const PRIORITY_STYLES = {
  Critical: 'border-red-500/50 bg-red-500/15 text-red-400',
  High: 'border-amber-400/50 bg-amber-400/15 text-amber-300',
  Moderate: 'border-slate-600 bg-slate-800 text-slate-300',
};

const INCIDENT_TYPE_ICONS = {
  Fire: Flame,
  Flood: Waves,
  Medical: HeartPulse,
  Accident: AlertTriangle,
};

function CommandCenterShell() {
  const [activeTab, setActiveTab] = useState('responder');
  const {
    incidents,
    resources,
    shelters,
    activeIncidentsCount,
    isLiteMode,
    toggleLiteMode,
    simulateNewCrisis,
    resetDemoData,
  } = useCrisis();

  const criticalCount = incidents.filter(
    (inc) => inc.priority === 'Critical' && inc.status !== 'Resolved',
  ).length;
  const availableUnits = resources.filter((res) => res.status === 'Available').length;
  const deployedUnits = resources.length - availableUnits;
  const totalShelterCapacity = shelters.reduce((sum, s) => sum + s.totalCapacity, 0);
  const totalShelterOccupancy = shelters.reduce((sum, s) => sum + s.currentOccupancy, 0);
  const availableBeds = totalShelterCapacity - totalShelterOccupancy;

  const rootClass = isLiteMode
    ? 'min-h-screen bg-black text-white antialiased selection:bg-amber-400 selection:text-black'
    : 'min-h-screen bg-slate-950 text-slate-100 antialiased selection:bg-red-500/30 selection:text-red-100';

  const navClass = isLiteMode
    ? 'sticky top-0 z-50 border-b-2 border-white bg-black'
    : 'sticky top-0 z-50 border-b border-slate-800/90 bg-slate-950/90 backdrop-blur-md';

  const cardClass = isLiteMode
    ? 'rounded-lg border-2 border-white bg-black p-5'
    : 'rounded-xl border border-slate-800 bg-slate-900 p-5 shadow-lg shadow-black/25';

  return (
    <div className={rootClass}>
      {/* Sticky Top Command Navigation */}
      <header className={navClass}>
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Brand Logo & System Status */}
          <div className="flex items-center gap-3">
            <div
              className={
                isLiteMode
                  ? 'flex h-9 w-9 items-center justify-center rounded-md border-2 border-white bg-black text-red-500'
                  : 'flex h-9 w-9 items-center justify-center rounded-lg border border-red-500/40 bg-red-500/15 text-red-500'
              }
            >
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-white sm:text-lg">
                  AegisResponse
                </span>
                <span
                  className={
                    isLiteMode
                      ? 'inline-flex items-center gap-1.5 rounded border border-emerald-400 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-400'
                      : 'inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-400'
                  }
                >
                  <span className="relative flex h-2 w-2">
                    {!isLiteMode && (
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                    )}
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                  </span>
                  Live
                </span>
              </div>
              <p className="hidden text-xs text-slate-400 sm:block">
                Pune Emergency Operations &amp; Public Safety Grid
              </p>
            </div>
          </div>

          {/* Role Switcher Tabs */}
          <nav
            aria-label="Role switcher"
            className={
              isLiteMode
                ? 'order-3 flex w-full items-center gap-1.5 border-t border-white/30 pt-2 lg:order-2 lg:w-auto lg:border-t-0 lg:pt-0'
                : 'order-3 flex w-full items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 p-1 lg:order-2 lg:w-auto'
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
                  className={`flex flex-1 items-center justify-center gap-2 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors sm:text-sm lg:flex-initial ${
                    isActive
                      ? isLiteMode
                        ? 'border-2 border-white bg-white text-black'
                        : 'bg-slate-800 text-white shadow-sm'
                      : isLiteMode
                        ? 'border border-slate-600 text-slate-200 hover:border-white'
                        : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                  {tab.id === 'responder' && (
                    <span
                      className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none ${
                        activeIncidentsCount > 0
                          ? 'bg-red-500 text-white'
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

          {/* Utility Controls: Lite Mode & Demo Actions */}
          <div className="order-2 flex items-center gap-2 lg:order-3">
            <button
              type="button"
              onClick={toggleLiteMode}
              aria-pressed={isLiteMode}
              title="Toggle high-contrast minimal Lite Mode"
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                isLiteMode
                  ? 'border-amber-400 bg-amber-400 text-black'
                  : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-600 hover:text-white'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Lite Mode</span>
            </button>

            <div className="hidden h-5 w-px bg-slate-800 sm:block" />

            <button
              type="button"
              onClick={simulateNewCrisis}
              title="Spawn a simulated critical incident in Pune"
              className={
                isLiteMode
                  ? 'inline-flex items-center gap-1.5 rounded-md border border-red-500 bg-black px-2.5 py-1.5 text-xs font-semibold text-red-400 hover:bg-red-500 hover:text-white'
                  : 'inline-flex items-center gap-1.5 rounded-md border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-xs font-medium text-red-400 transition-colors hover:border-red-500/60 hover:bg-red-500/20'
              }
            >
              <Zap className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Simulate Crisis</span>
            </button>

            <button
              type="button"
              onClick={resetDemoData}
              title="Reset all Pune demo incidents, units, and shelters"
              className={
                isLiteMode
                  ? 'inline-flex items-center gap-1.5 rounded-md border border-slate-500 bg-black px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-white'
                  : 'inline-flex items-center gap-1.5 rounded-md border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-400 transition-colors hover:border-slate-700 hover:text-slate-200'
              }
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Reset Data</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {/* Global Telemetry Strip */}
        <section aria-label="Live telemetry summary" className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className={cardClass}>
            <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-slate-400">
              <span>Active Incidents</span>
              <Siren className="h-4 w-4 text-red-500" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-white">{activeIncidentsCount}</span>
              <span className="text-xs text-red-400">{criticalCount} Critical</span>
            </div>
          </div>

          <div className={cardClass}>
            <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-slate-400">
              <span>Total Logged</span>
              <Activity className="h-4 w-4 text-amber-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-white">{incidents.length}</span>
              <span className="text-xs text-slate-400">Pune Metro</span>
            </div>
          </div>

          <div className={cardClass}>
            <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-slate-400">
              <span>Response Units</span>
              <Truck className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-white">
                {availableUnits}/{resources.length}
              </span>
              <span className="text-xs text-amber-400">{deployedUnits} Deployed</span>
            </div>
          </div>

          <div className={cardClass}>
            <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-slate-400">
              <span>Shelter Capacity</span>
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-white">{availableBeds}</span>
              <span className="text-xs text-emerald-400">
                Open Beds ({shelters.length} Hubs)
              </span>
            </div>
          </div>
        </section>

        {/* Tab View Placeholders */}
        {activeTab === 'citizen' && (
          <section className={cardClass}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-4">
              <div>
                <h1 className="text-lg font-bold text-white">Citizen Portal</h1>
                <p className="text-sm text-slate-400">
                  Public incident reporting, live Pune hazard alerts, and emergency SOS dispatch.
                </p>
              </div>
              <span className="rounded-md border border-amber-400/40 bg-amber-400/10 px-2.5 py-1 text-xs font-semibold text-amber-300">
                {activeIncidentsCount} Active Advisories
              </span>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {incidents.slice(0, 6).map((inc) => {
                const TypeIcon = INCIDENT_TYPE_ICONS[inc.type] || AlertTriangle;
                return (
                  <div
                    key={inc.id}
                    className={
                      isLiteMode
                        ? 'rounded-md border border-white p-3.5'
                        : 'rounded-lg border border-slate-800 bg-slate-950/60 p-3.5'
                    }
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                        <TypeIcon className="h-3.5 w-3.5 text-red-400" />
                        {inc.id}
                      </span>
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold ${
                          PRIORITY_STYLES[inc.priority] || PRIORITY_STYLES.Moderate
                        }`}
                      >
                        {inc.priority}
                      </span>
                    </div>
                    <h2 className="mt-2 text-sm font-semibold text-white">{inc.title}</h2>
                    <p className="mt-1 flex items-center gap-1 text-xs text-slate-400">
                      <MapPin className="h-3 w-3 shrink-0" />
                      {inc.location}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {activeTab === 'responder' && (
          <section className={cardClass}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-4">
              <div>
                <h1 className="text-lg font-bold text-white">Responder Command</h1>
                <p className="text-sm text-slate-400">
                  Tactical dispatch queue, unit allocation, and live cross-tab synchronized state.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs font-semibold">
                <span className="rounded-md border border-red-500/40 bg-red-500/15 px-2.5 py-1 text-red-400">
                  {activeIncidentsCount} Active
                </span>
                <span className="rounded-md border border-emerald-400/40 bg-emerald-400/10 px-2.5 py-1 text-emerald-400">
                  {availableUnits} Units Ready
                </span>
              </div>
            </div>

            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <div>
                <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Incident Queue ({incidents.length})
                </h2>
                <div className="space-y-2">
                  {incidents.map((inc) => (
                    <div
                      key={inc.id}
                      className={
                        isLiteMode
                          ? 'flex items-center justify-between gap-3 rounded-md border border-white p-3'
                          : 'flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/60 p-3'
                      }
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-slate-300">
                            {inc.id}
                          </span>
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                              PRIORITY_STYLES[inc.priority] || PRIORITY_STYLES.Moderate
                            }`}
                          >
                            {inc.priority}
                          </span>
                          <span className="text-xs text-slate-400">{inc.status}</span>
                        </div>
                        <p className="mt-1 truncate text-sm font-medium text-white">
                          {inc.title}
                        </p>
                        <p className="text-xs text-slate-400">{inc.location}</p>
                      </div>
                      <span className="shrink-0 rounded bg-slate-800 px-2 py-1 text-xs font-medium text-slate-300">
                        {inc.assignedUnitIds.length} Units
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Fleet &amp; Squad Readiness ({resources.length})
                </h2>
                <div className="space-y-2">
                  {resources.map((res) => (
                    <div
                      key={res.id}
                      className={
                        isLiteMode
                          ? 'flex items-center justify-between gap-3 rounded-md border border-white p-3'
                          : 'flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/60 p-3'
                      }
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-white">
                            {res.unitCode}
                          </span>
                          <span className="text-xs text-slate-400">{res.type}</span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-400">
                          {res.stationName}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded px-2 py-0.5 text-xs font-semibold ${
                          res.status === 'Available'
                            ? 'bg-emerald-400/15 text-emerald-400'
                            : 'bg-amber-400/15 text-amber-300'
                        }`}
                      >
                        {res.status}
                        {res.assignedIncidentId ? ` · ${res.assignedIncidentId}` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}

        {activeTab === 'shelters' && (
          <section className={cardClass}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-4">
              <div>
                <h1 className="text-lg font-bold text-white">Shelters &amp; Safety</h1>
                <p className="text-sm text-slate-400">
                  Verified relief hubs across Pune with live bed availability and medical support.
                </p>
              </div>
              <span className="rounded-md border border-emerald-400/40 bg-emerald-400/10 px-2.5 py-1 text-xs font-semibold text-emerald-400">
                {availableBeds} / {totalShelterCapacity} Beds Available
              </span>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {shelters.map((shelter) => {
                const free = shelter.totalCapacity - shelter.currentOccupancy;
                const pct = Math.round((shelter.currentOccupancy / shelter.totalCapacity) * 100);
                return (
                  <div
                    key={shelter.id}
                    className={
                      isLiteMode
                        ? 'rounded-md border border-white p-3.5'
                        : 'rounded-lg border border-slate-800 bg-slate-950/60 p-3.5'
                    }
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-sm font-semibold text-white">{shelter.name}</h2>
                      <span className="shrink-0 font-mono text-xs text-emerald-400">
                        {free} free
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">{shelter.address}</p>
                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full ${
                          pct > 85 ? 'bg-red-500' : pct > 60 ? 'bg-amber-400' : 'bg-emerald-400'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                      <span>
                        {shelter.currentOccupancy} / {shelter.totalCapacity} occupied
                      </span>
                      <span>{shelter.contact}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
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
