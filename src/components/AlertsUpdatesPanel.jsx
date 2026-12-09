import {
  AlertTriangle,
  Bell,
  PhoneCall,
  Radio,
  RotateCcw,
  ShieldAlert,
  Truck,
  Zap,
} from 'lucide-react';
import { useCrisis } from '../context/CrisisContext';

const HELPLINES = [
  { label: 'National Emergency', number: '112', sub: 'Police · Fire · SOS' },
  { label: 'Fire Brigade', number: '101', sub: 'PMRDA & Pune Fire' },
  { label: 'Ambulance', number: '108', sub: 'ALS Trauma Dispatch' },
  { label: 'NDRF Disaster', number: '1078', sub: 'Flood & Urban Rescue' },
];

/** Alerts & Updates command feed with crisis simulation controls and helplines. */
export default function AlertsUpdatesPanel({ disasterMode, onToggleDisasterMode }) {
  const { incidents, resources, simulateNewCrisis, resetDemoData } = useCrisis();

  const activeAlerts = incidents.filter((inc) => inc.status !== 'Resolved');
  const deployedUnits = resources.filter((res) => res.status !== 'Available');

  return (
    <div className="space-y-5">
      {/* Control Banner */}
      <section className="flex flex-col gap-3 rounded-2xl border border-slate-700/45 bg-[#0b1630]/90 p-5 shadow-xl shadow-black/30 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-red-500/40 bg-red-500/15 text-red-400">
            <Bell className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">Alerts &amp; Broadcast Feed</h2>
            <p className="text-xs text-slate-400">
              {activeAlerts.length} active operational alerts · {deployedUnits.length} teams deployed
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleDisasterMode}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
              disasterMode
                ? 'border-red-400 bg-red-600 text-white'
                : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-red-500/50 hover:text-white'
            }`}
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>{disasterMode ? 'Disaster Mode: ON' : 'Enable Disaster Mode'}</span>
          </button>

          <button
            type="button"
            onClick={simulateNewCrisis}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-1.5 text-xs font-semibold text-red-300 transition-colors hover:bg-red-500/25"
          >
            <Zap className="h-3.5 w-3.5" />
            <span>Simulate Crisis</span>
          </button>

          <button
            type="button"
            onClick={resetDemoData}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-300 transition-colors hover:border-slate-500 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Data</span>
          </button>
        </div>
      </section>

      {/* Helplines Strip */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {HELPLINES.map((line) => (
          <a
            key={line.number}
            href={`tel:${line.number}`}
            className="flex items-center justify-between gap-2 rounded-2xl border border-slate-700/45 bg-[#0b1630]/90 p-4 transition-colors hover:border-blue-500/50"
          >
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-white">{line.label}</p>
              <p className="truncate text-[11px] text-slate-400">{line.sub}</p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-blue-600/20 px-2.5 py-1 font-mono text-sm font-extrabold text-blue-300">
              <PhoneCall className="h-3.5 w-3.5" />
              {line.number}
            </span>
          </a>
        ))}
      </section>

      {/* Active Alerts & Dispatch Activity */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-700/45 bg-[#0b1630]/90 p-5 shadow-xl shadow-black/30">
          <h3 className="flex items-center gap-2 border-b border-slate-800 pb-3 text-sm font-bold text-white">
            <Radio className="h-4 w-4 text-red-400" />
            Active Incident Broadcasts ({activeAlerts.length})
          </h3>
          <div className="mt-4 space-y-3">
            {activeAlerts.map((inc) => (
              <div
                key={inc.id}
                className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3.5"
              >
                <span
                  className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                    inc.priority === 'Critical'
                      ? 'bg-red-500/20 text-red-400'
                      : 'bg-amber-500/20 text-amber-300'
                  }`}
                >
                  <AlertTriangle className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-white">
                      {inc.id} · {inc.priority}
                    </span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                      {inc.status}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-white">{inc.title}</p>
                  <p className="mt-0.5 text-xs text-slate-400">{inc.location}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-700/45 bg-[#0b1630]/90 p-5 shadow-xl shadow-black/30">
          <h3 className="flex items-center gap-2 border-b border-slate-800 pb-3 text-sm font-bold text-white">
            <Truck className="h-4 w-4 text-sky-400" />
            Active Team Deployments ({deployedUnits.length})
          </h3>
          <div className="mt-4 space-y-3">
            {deployedUnits.length === 0 ? (
              <p className="text-xs text-slate-400">No units currently deployed.</p>
            ) : (
              deployedUnits.map((unit) => (
                <div
                  key={unit.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3.5"
                >
                  <div>
                    <p className="font-mono text-xs font-bold text-white">
                      {unit.unitCode} · {unit.type}
                    </p>
                    <p className="text-xs text-slate-400">{unit.stationName}</p>
                  </div>
                  <span className="rounded-md border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-[11px] font-bold text-sky-300">
                    {unit.status}
                    {unit.assignedIncidentId ? ` → ${unit.assignedIncidentId}` : ''}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
