import { useState } from 'react';
import {
  Activity,
  Ambulance,
  Car,
  CheckCircle2,
  Flame,
  Pause,
  Play,
  RotateCcw,
  Waves,
} from 'lucide-react';
import { useCrisis } from '../../context/CrisisContext';

const STATUS_BADGE = {
  DISPATCHED: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
  EN_ROUTE: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  ARRIVED: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  ON_SCENE: 'border-teal-500/40 bg-teal-500/15 text-teal-200',
};

export default function DemoControlPanel({ compact = false }) {
  const {
    simulationState,
    adminTriggerDemoIncident,
    adminPauseSimulation,
    adminResumeSimulation,
    adminCompleteActiveDispatches,
    adminAdvanceDispatchStatus,
    adminResetSimulation,
  } = useCrisis();

  const [busy, setBusy] = useState('');
  const [feedback, setFeedback] = useState('');

  const dispatches = simulationState?.dispatches || [];
  const paused = Boolean(simulationState?.paused);

  const runAction = async (key, fn, successMsg) => {
    setBusy(key);
    setFeedback('');
    try {
      const res = await fn();
      if (typeof successMsg === 'function') {
        setFeedback(successMsg(res));
      } else {
        setFeedback(successMsg);
      }
    } catch (err) {
      setFeedback(err.message || 'Simulation action failed.');
    } finally {
      setBusy('');
    }
  };

  return (
    <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/95 p-4 shadow-xl">
      <div className="flex flex-col gap-3 border-b border-slate-800/90 pb-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500/20 to-indigo-600/20 text-sky-400 ring-1 ring-blue-500/30">
            <Activity className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-white">Demo Control Panel</h2>
              <span className="rounded-full border border-amber-400/40 bg-amber-400/10 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-amber-300">
                SIMULATED MOVEMENT — DEMO MODE
              </span>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                  paused
                    ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                    : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                }`}
              >
                {paused ? 'Paused' : `${dispatches.length} Active Unit${dispatches.length === 1 ? '' : 's'}`}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Trigger shared incidents with automatic dispatch, pause/resume live map routing, or complete &amp; reset.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={() =>
              runAction(
                'Fire',
                () => adminTriggerDemoIncident('Fire'),
                (res) =>
                  `Simulated Fire ${res.incidentCode}: auto-dispatched ${res.autoDispatch?.dispatched?.map((d) => d.unitCode).join(', ') || '0 units (shortage)'}.`,
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/25 disabled:opacity-50"
          >
            <Flame className="h-3.5 w-3.5 text-rose-400" />
            <span>{busy === 'Fire' ? 'Dispatching...' : 'Simulate Fire Incident'}</span>
          </button>

          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={() =>
              runAction(
                'Medical',
                () => adminTriggerDemoIncident('Medical'),
                (res) =>
                  `Simulated Medical ${res.incidentCode}: auto-dispatched ${res.autoDispatch?.dispatched?.map((d) => d.unitCode).join(', ') || '0 units (shortage)'}.`,
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-blue-500/40 bg-blue-500/15 px-3 py-1.5 text-xs font-semibold text-blue-200 transition hover:bg-blue-500/25 disabled:opacity-50"
          >
            <Ambulance className="h-3.5 w-3.5 text-sky-400" />
            <span>{busy === 'Medical' ? 'Dispatching...' : 'Simulate Medical Emergency'}</span>
          </button>

          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={() =>
              runAction(
                'Accident',
                () => adminTriggerDemoIncident('Accident'),
                (res) =>
                  `Simulated Accident ${res.incidentCode}: auto-dispatched ${res.autoDispatch?.dispatched?.map((d) => d.unitCode).join(', ') || '0 units (shortage)'}.`,
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-50"
          >
            <Car className="h-3.5 w-3.5 text-amber-400" />
            <span>{busy === 'Accident' ? 'Dispatching...' : 'Simulate Accident'}</span>
          </button>

          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={() =>
              runAction(
                'Flood',
                () => adminTriggerDemoIncident('Flood'),
                (res) =>
                  `Simulated Flood ${res.incidentCode}: auto-dispatched ${res.autoDispatch?.dispatched?.map((d) => d.unitCode).join(', ') || '0 units (shortage)'}.`,
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25 disabled:opacity-50"
          >
            <Waves className="h-3.5 w-3.5 text-cyan-400" />
            <span>{busy === 'Flood' ? 'Dispatching...' : 'Simulate Flood'}</span>
          </button>

          {paused ? (
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() => runAction('resume', adminResumeSimulation, 'Vehicle movement resumed.')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/30 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Resume Vehicle Movement</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() => runAction('pause', adminPauseSimulation, 'Vehicle movement paused.')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-600 bg-slate-800/80 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 disabled:opacity-50"
            >
              <Pause className="h-3.5 w-3.5" />
              <span>Pause Vehicle Movement</span>
            </button>
          )}

          <button
            type="button"
            disabled={Boolean(busy) || dispatches.length === 0}
            onClick={() =>
              runAction(
                'complete',
                adminCompleteActiveDispatches,
                (res) => `Completed ${res.completedCount} active dispatches and returned vehicles to base.`,
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-40"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Complete Active Dispatches</span>
          </button>

          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={() =>
              runAction('reset', adminResetSimulation, 'Simulation reset to clean baseline state.')
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:bg-slate-800 disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Simulation</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="mt-2.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
          {feedback}
        </div>
      )}

      {!compact && dispatches.length > 0 && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {dispatches.map((d) => (
            <div
              key={d.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#070f23]/90 px-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-white">{d.unitCode}</span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                      STATUS_BADGE[d.vehicleStatus] || STATUS_BADGE.DISPATCHED
                    }`}
                  >
                    {d.vehicleStatus}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[11px] text-slate-400">
                  → {d.incidentCode} · {d.progressPct}% · Sim ETA {d.simulatedEtaMinutes} min (
                  {d.remainingDistanceKm} / {d.totalDistanceKm} km)
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {d.vehicleStatus !== 'ON_SCENE' && (
                  <button
                    type="button"
                    onClick={() =>
                      runAction(
                        `onscene-${d.id}`,
                        () => adminAdvanceDispatchStatus(d.id, 'ON_SCENE'),
                        `${d.unitCode} marked On Scene.`,
                      )
                    }
                    className="rounded-lg border border-teal-500/40 bg-teal-500/15 px-2 py-1 text-[10px] font-semibold text-teal-200 hover:bg-teal-500/25"
                  >
                    On Scene
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    runAction(
                      `avail-${d.id}`,
                      () => adminAdvanceDispatchStatus(d.id, 'AVAILABLE'),
                      `${d.unitCode} returned AVAILABLE.`,
                    )
                  }
                  className="rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] font-semibold text-slate-300 hover:bg-slate-700"
                >
                  Release
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
