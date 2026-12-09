import { Clock, FileText, MapPin, Navigation, PlusCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCrisis } from '../../context/CrisisContext';
import ThreatBadge, { getEffectiveThreat } from '../common/ThreatBadge';

export default function MyReportsView({ onReportNow, onTrack }) {
  const { myReports, simulationState } = useCrisis();
  const { isAuthenticated, user } = useAuth();
  const allMyDispatches = simulationState?.dispatches || [];

  return (
    <div className="space-y-5">
      <section className="flex flex-col gap-3 rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-extrabold text-white">
            <FileText className="h-5 w-5 text-blue-400" />
            My Submitted Reports ({myReports.length})
          </h1>
          <p className="text-xs text-slate-400">
            {isAuthenticated
              ? `Showing reports linked to ${user.email} and this browser session.`
              : 'Showing reports submitted from this browser session. Sign in to sync across devices.'}
          </p>
        </div>

        <button
          type="button"
          onClick={onReportNow}
          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-500"
        >
          <PlusCircle className="h-4 w-4" />
          <span>New Emergency Report</span>
        </button>
      </section>

      {myReports.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-700 bg-[#0b1630]/60 p-10 text-center">
          <p className="text-sm font-semibold text-slate-300">
            You have not submitted any emergency reports yet.
          </p>
          <button
            type="button"
            onClick={onReportNow}
            className="mt-3 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-500"
          >
            Report an Emergency
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {myReports.map((inc) => {
            const threat = getEffectiveThreat(inc);
            return (
              <article
                key={inc.id}
                className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-lg"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-extrabold text-blue-300">
                      {inc.incidentCode}
                    </span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-xs font-semibold text-slate-200">
                      {inc.category}
                    </span>
                    <ThreatBadge level={threat.level} source={threat.source} score={threat.score} />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-xs font-bold text-sky-300">
                      {inc.status.replace('_', ' ')}
                    </span>
                    <button
                      type="button"
                      onClick={() => onTrack(inc.id)}
                      className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1 text-xs font-semibold text-white hover:border-blue-500"
                    >
                      Open Tracker
                    </button>
                  </div>
                </div>

                <h2 className="mt-3 text-base font-bold text-white">{inc.title}</h2>
                <div className="mt-1 flex flex-wrap gap-4 text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-amber-400" />
                    {inc.location}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-sky-400" />
                    {new Date(inc.createdAt).toLocaleString()}
                  </span>
                </div>

                {/* Responding Vehicles (Simulated Live Tracking for Citizen's Own Incident) */}
                {(() => {
                  const incDispatches = allMyDispatches.filter((d) => d.incidentId === inc.id);
                  if (incDispatches.length === 0) return null;
                  return (
                    <div className="mt-3 rounded-xl border border-sky-500/30 bg-sky-950/25 p-3">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-300">
                          <Navigation className="h-3.5 w-3.5" />
                          Assigned Emergency Vehicles ({incDispatches.length})
                        </span>
                        <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                          SIMULATED MOVEMENT — DEMO MODE
                        </span>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {incDispatches.map((d) => (
                          <div
                            key={d.id}
                            className="rounded-lg border border-slate-800 bg-slate-950/80 p-2.5 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono font-bold text-white">
                                {d.unitCode} · {d.resourceType}
                              </span>
                              <span className="rounded bg-blue-500/20 px-1.5 py-0.5 text-[10px] font-bold text-blue-300">
                                {d.vehicleStatus}
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] text-slate-300">
                              Simulated ETA: {d.simulatedEtaMinutes} min · {d.progressPct}% ({d.remainingDistanceKm} /{' '}
                              {d.totalDistanceKm} km)
                            </p>
                            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-400 transition-all duration-500"
                                style={{ width: `${d.progressPct}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* Response Timeline */}
                <div className="mt-3 flex flex-wrap gap-2">
                  {(inc.updates || []).map((upd) => (
                    <div
                      key={upd.id}
                      className="rounded-lg border border-slate-800 bg-slate-950/75 px-3 py-1.5 text-[11px]"
                    >
                      <span className="font-bold text-emerald-300">
                        {upd.status.replace('_', ' ')}
                      </span>{' '}
                      <span className="text-slate-400">
                        · {new Date(upd.createdAt).toLocaleTimeString()}
                      </span>
                    </div>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
