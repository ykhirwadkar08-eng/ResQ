import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  FlaskConical,
  MapPin,
  Play,
  RotateCcw,
  ShieldAlert,
  Siren,
  Truck,
  X,
  Zap,
} from 'lucide-react';
import { useCrisis } from '../../context/CrisisContext';
import { RESOURCE_CATEGORIES } from '../../utils/mapHelpers';
import ThreatBadge, { getEffectiveThreat } from '../common/ThreatBadge';
import AdminCrisisMapView from './AdminCrisisMapView';

const THREAT_THEME = {
  NORMAL: {
    container: 'border-emerald-500/60 bg-gradient-to-br from-emerald-950/75 via-[#092722] to-[#0b1630]',
    badge: 'bg-emerald-500 text-slate-950',
    text: 'text-emerald-300',
  },
  ELEVATED: {
    container: 'border-amber-400/70 bg-gradient-to-br from-amber-950/70 via-[#2c1f09] to-[#0b1630]',
    badge: 'bg-amber-400 text-slate-950',
    text: 'text-amber-300',
  },
  CRITICAL: {
    container: 'border-red-500/80 bg-gradient-to-br from-rose-950/85 via-[#2e0b16] to-[#0b1630] ring-1 ring-red-500/40',
    badge: 'bg-red-600 text-white',
    text: 'text-red-300',
  },
};

export default function ShieldCommandView({ onOpenIncident }) {
  const {
    incidents,
    resources,
    resourceMetrics,
    shortageWarnings,
    globalThreat,
    reallocationHistory,
    adminInitSimulation,
    adminSimulateCriticalIncident,
    adminResetSimulation,
    adminReallocateResource,
  } = useCrisis();

  const [simMode, setSimMode] = useState(false);
  const [simBusy, setSimBusy] = useState(false);
  const [confirmModal, setConfirmModal] = useState(null);
  const [reallocReason, setReallocReason] = useState(
    'Higher-priority incident has no suitable available resource',
  );
  const [reallocating, setReallocating] = useState(false);
  const [reallocResult, setReallocResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const threat = globalThreat || {
    level: 'NORMAL',
    reason: 'Monitoring active Pune operations.',
    activeConditions: [],
    resolutionConditions: [],
    counts: { totalActive: 0, critical: 0, high: 0, medium: 0, low: 0, unresolvedShortages: 0 },
    updatedAt: new Date().toISOString(),
  };
  const theme = THREAT_THEME[threat.level] || THREAT_THEME.NORMAL;

  const activeIncidents = useMemo(
    () => incidents.filter((i) => !['RESOLVED', 'REJECTED'].includes(i.status)),
    [incidents],
  );

  const criticalIncidents = useMemo(
    () => activeIncidents.filter((i) => getEffectiveThreat(i).level === 'CRITICAL'),
    [activeIncidents],
  );

  const priorityGroups = useMemo(() => {
    const groups = { CRITICAL: [], HIGH: [], MEDIUM: [], LOW: [] };
    for (const inc of activeIncidents) {
      const p = String(inc.adminVerifiedSeverity || inc.citizenSeverity || inc.latestAssessment?.threatLevel || 'MEDIUM').toUpperCase();
      if (groups[p]) groups[p].push(inc);
      else groups.MEDIUM.push(inc);
    }
    return groups;
  }, [activeIncidents]);

  const categoryBreakdown = useMemo(() => {
    const cats = Object.keys(RESOURCE_CATEGORIES);
    return cats.map((cat) => {
      const list = resources.filter((r) => r.category === cat);
      return {
        category: cat,
        total: list.length,
        available: list.filter((r) => r.status === 'Available').length,
        deployed: list.filter((r) => ['Deployed', 'On Scene'].includes(r.status)).length,
        reserved: list.filter((r) => r.status === 'Reserved').length,
        unavailable: list.filter((r) => r.status === 'Unavailable').length,
      };
    });
  }, [resources]);

  const stats = resourceMetrics || {
    total: resources.length,
    available: resources.filter((r) => r.status === 'Available').length,
    deployed: resources.filter((r) => ['Deployed', 'On Scene'].includes(r.status)).length,
    reserved: resources.filter((r) => r.status === 'Reserved').length,
    unavailable: resources.filter((r) => r.status === 'Unavailable').length,
    utilisationRate: 0,
  };

  const handleLoadSimulation = async () => {
    setSimBusy(true);
    setErrorMsg('');
    setReallocResult(null);
    try {
      await adminInitSimulation();
      setSimMode(true);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSimBusy(false);
    }
  };

  const handleSimulateCritical = async () => {
    setSimBusy(true);
    setErrorMsg('');
    setReallocResult(null);
    try {
      await adminSimulateCriticalIncident();
      setSimMode(true);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSimBusy(false);
    }
  };

  const handleResetSimulation = async () => {
    setSimBusy(true);
    setErrorMsg('');
    setReallocResult(null);
    try {
      await adminResetSimulation();
      setSimMode(true);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSimBusy(false);
    }
  };

  const handleConfirmReallocate = async () => {
    if (!confirmModal || reallocating) return;
    setReallocating(true);
    setErrorMsg('');
    try {
      const res = await adminReallocateResource({
        resourceId: confirmModal.cand.resourceId,
        fromIncidentId: confirmModal.cand.sourceIncidentId,
        toIncidentId: confirmModal.warning.incidentId,
        reason: reallocReason,
      });
      setReallocResult(res.summary);
      setConfirmModal(null);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setReallocating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* TOP BAR: S.H.I.E.L.D. Header & Simulation Mode Controls */}
      <section className="flex flex-col gap-3 rounded-2xl border border-slate-700/60 bg-[#0b1630]/95 p-5 shadow-xl lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <ShieldAlert className="h-6 w-6 text-blue-400" />
            <h2 className="text-lg font-extrabold tracking-wide text-white sm:text-xl">
              S.H.I.E.L.D. Command Centre
            </h2>
            {simMode && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-bold uppercase text-amber-300">
                <FlaskConical className="h-3 w-3" />
                Simulation Mode
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Strategic Hazard Intelligence &amp; Emergency Logistics Dashboard · Updated{' '}
            <span className="font-mono text-slate-300">
              {new Date(threat.updatedAt).toLocaleTimeString()}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={simBusy}
            onClick={handleLoadSimulation}
            className="inline-flex items-center gap-1.5 rounded-xl border border-blue-500/50 bg-blue-500/15 px-3 py-2 text-xs font-bold text-blue-200 hover:bg-blue-500/25 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            <span>Load Simulation Scenario</span>
          </button>

          <button
            type="button"
            disabled={simBusy}
            onClick={handleSimulateCritical}
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-bold text-white shadow-lg shadow-red-600/25 hover:bg-red-500 disabled:opacity-50"
          >
            <Zap className="h-3.5 w-3.5" />
            <span>Simulate Critical Incident</span>
          </button>

          <button
            type="button"
            disabled={simBusy}
            onClick={handleResetSimulation}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-300 hover:text-white disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Simulation</span>
          </button>
        </div>
      </section>

      {errorMsg && (
        <div className="rounded-xl border border-red-500/50 bg-red-950/40 px-4 py-3 text-xs font-semibold text-red-200">
          {errorMsg}
        </div>
      )}

      {/* A. GLOBAL THREAT STATUS (Prominent Hero Indicator) */}
      <section
        aria-label="Global threat status"
        className={`rounded-2xl border p-6 shadow-2xl transition-all ${theme.container}`}
      >
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-bold uppercase tracking-widest text-slate-300">
                Global Threat Level
              </span>
              <span className={`rounded-lg px-3 py-1 text-sm font-black tracking-wider ${theme.badge}`}>
                GLOBAL THREAT: {threat.level}
              </span>
            </div>
            <p className={`text-base font-bold sm:text-lg ${theme.text}`}>{threat.reason}</p>

            {threat.activeConditions.length > 0 && (
              <div className="pt-1 text-xs text-slate-200">
                <span className="font-bold text-white">Active Conditions: </span>
                {threat.activeConditions.join(' · ')}
              </div>
            )}
            {threat.resolutionConditions.length > 0 && (
              <div className="text-xs text-slate-300">
                <span className="font-bold text-slate-200">To Reduce Threat Level: </span>
                {threat.resolutionConditions.join(' · ')}
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl border border-white/10 bg-black/30 px-4 py-3">
              <p className="text-[11px] font-bold uppercase text-red-300">Critical</p>
              <p className="mt-1 text-2xl font-extrabold text-white">{threat.counts.critical}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/30 px-4 py-3">
              <p className="text-[11px] font-bold uppercase text-amber-300">High Priority</p>
              <p className="mt-1 text-2xl font-extrabold text-white">{threat.counts.high}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/30 px-4 py-3">
              <p className="text-[11px] font-bold uppercase text-yellow-300">Shortages</p>
              <p className="mt-1 text-2xl font-extrabold text-white">
                {threat.counts.unresolvedShortages}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Reallocation Success Result Card */}
      {reallocResult && (
        <section
          aria-label="Reallocation result"
          className="rounded-2xl border border-emerald-500/60 bg-emerald-950/35 p-5 shadow-xl text-xs"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
              <h3 className="text-sm font-extrabold uppercase tracking-wide text-emerald-300">
                Resource Reallocation Successful — {reallocResult.unitCode} Transferred
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setReallocResult(null)}
              className="text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-emerald-500/30 bg-slate-950/75 p-3">
              <p className="font-bold text-white">{reallocResult.toIncidentCode} (Destination)</p>
              <p className="mt-1 text-emerald-300">
                {reallocResult.category} requirement fulfilled · Shortage reduced from{' '}
                {reallocResult.destBeforeShortage} to {reallocResult.destAfterShortage}.
              </p>
            </div>
            <div className="rounded-xl border border-amber-400/40 bg-slate-950/75 p-3">
              <p className="font-bold text-white">{reallocResult.fromIncidentCode} (Source)</p>
              <p className="mt-1 text-amber-300">
                {reallocResult.sourceAfterShortage > 0
                  ? `Under-resourced warning generated · Shortage increased from ${reallocResult.sourceBeforeShortage} to ${reallocResult.sourceAfterShortage}.`
                  : 'Source requirement remains satisfied.'}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* THIRD SECTION: Active Critical Incidents | Resource Availability | Unresolved Shortages */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* B. Active Critical Incidents */}
        <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl lg:col-span-4">
          <h3 className="flex items-center gap-2 border-b border-slate-800 pb-3 text-sm font-bold text-white">
            <Siren className="h-4 w-4 text-red-400" />
            Active Critical Incidents ({criticalIncidents.length})
          </h3>
          <div className="mt-3 space-y-2.5 text-xs">
            {criticalIncidents.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-700 p-5 text-center text-slate-400">
                No active critical incidents.
              </p>
            ) : (
              criticalIncidents.map((inc) => {
                const assigned = (inc.assignments || [])
                  .filter((a) => a.assignmentStatus !== 'Released')
                  .map((a) => a.unitCode)
                  .filter(Boolean);
                const missing = inc.shortageSummary?.missingCategories || [];
                return (
                  <button
                    key={inc.id}
                    type="button"
                    onClick={() => onOpenIncident?.(inc.id)}
                    className="w-full rounded-xl border border-red-500/40 bg-red-950/20 p-3.5 text-left transition-colors hover:border-red-400"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-extrabold text-red-300">
                        {inc.incidentCode} · {inc.category}
                      </span>
                      <ThreatBadge level="CRITICAL" />
                    </div>
                    <p className="mt-1 font-bold text-white">{inc.title}</p>
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-400">
                      <MapPin className="h-3 w-3 text-amber-400" />
                      {inc.location} · {inc.status}
                    </p>
                    <p className="mt-1.5 text-[11px] text-slate-300">
                      Assigned: <strong>{assigned.join(', ') || 'None'}</strong>
                    </p>
                    {missing.length > 0 && (
                      <p className="mt-1 font-bold text-amber-300">
                        Missing:{' '}
                        {missing.map((m) => `${m.shortageQuantity} ${m.resourceCategory}`).join(', ')}
                      </p>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* C & G. Resource Availability & Utilisation */}
        <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl lg:col-span-4">
          <h3 className="flex items-center gap-2 border-b border-slate-800 pb-3 text-sm font-bold text-white">
            <Truck className="h-4 w-4 text-sky-400" />
            Resource Availability &amp; Utilisation
          </h3>

          <div className="mt-3 grid grid-cols-5 gap-1.5 text-center text-[11px]">
            <div className="rounded-lg bg-slate-900 p-2">
              <p className="text-slate-400">Total</p>
              <p className="font-mono text-base font-extrabold text-white">{stats.total}</p>
            </div>
            <div className="rounded-lg bg-emerald-950/40 p-2">
              <p className="text-emerald-300">Avail</p>
              <p className="font-mono text-base font-extrabold text-emerald-400">{stats.available}</p>
            </div>
            <div className="rounded-lg bg-red-950/40 p-2">
              <p className="text-red-300">Dep</p>
              <p className="font-mono text-base font-extrabold text-red-400">{stats.deployed}</p>
            </div>
            <div className="rounded-lg bg-yellow-950/30 p-2">
              <p className="text-yellow-300">Resv</p>
              <p className="font-mono text-base font-extrabold text-yellow-300">{stats.reserved}</p>
            </div>
            <div className="rounded-lg bg-slate-800/70 p-2">
              <p className="text-slate-400">Off</p>
              <p className="font-mono text-base font-extrabold text-slate-300">{stats.unavailable}</p>
            </div>
          </div>

          <div className="mt-4 space-y-3 text-xs">
            {categoryBreakdown.map((c) => {
              const total = c.total || 1;
              return (
                <div key={c.category}>
                  <div className="mb-1 flex justify-between text-[11px]">
                    <span className="font-semibold text-white">{c.category}</span>
                    <span className="font-mono text-slate-300">
                      {c.available}A / {c.deployed}D / {c.unavailable}U
                    </span>
                  </div>
                  <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-800">
                    <div className="bg-emerald-500" style={{ width: `${(c.available / total) * 100}%` }} />
                    <div className="bg-red-500" style={{ width: `${(c.deployed / total) * 100}%` }} />
                    <div className="bg-yellow-400" style={{ width: `${(c.reserved / total) * 100}%` }} />
                    <div className="bg-slate-600" style={{ width: `${(c.unavailable / total) * 100}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* D. Resource Shortage Warnings & Reallocation Recommendations */}
        <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl lg:col-span-4">
          <h3 className="flex items-center gap-2 border-b border-slate-800 pb-3 text-sm font-bold text-white">
            <AlertTriangle className="h-4 w-4 text-amber-400" />
            Unresolved Shortages ({shortageWarnings.length})
          </h3>

          <div className="mt-3 space-y-3 text-xs">
            {shortageWarnings.length === 0 ? (
              <p className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-4 text-emerald-300">
                All active incidents meet their required resource allocations.
              </p>
            ) : (
              shortageWarnings.map((w) => (
                <div
                  key={w.incidentId}
                  className="rounded-xl border border-red-500/50 bg-red-950/25 p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-extrabold text-red-300">
                      CRITICAL SHORTAGE · {w.incidentCode}
                    </span>
                    <ThreatBadge level={w.severity} />
                  </div>
                  <p className="font-bold text-white">{w.title}</p>

                  {w.gaps.map((g) => (
                    <div key={g.category} className="rounded-lg border border-slate-800 bg-slate-950/80 p-2.5 space-y-2">
                      <p className="text-slate-300">
                        <strong>{g.category}</strong>: Required {g.required} · Assigned {g.assigned} · Available {g.available} ·{' '}
                        <span className="font-bold text-red-400">Shortage: {g.shortage}</span>
                      </p>

                      {g.topRecommendation ? (
                        <div className="rounded-lg border border-amber-400/40 bg-amber-950/25 p-2.5 space-y-1.5">
                          <p className="font-bold text-amber-300">
                            RECOMMENDED REALLOCATION: Move {g.topRecommendation.unitCode}
                          </p>
                          <p className="text-[11px] text-slate-200">
                            FROM: {g.topRecommendation.sourceIncidentCode} ({g.topRecommendation.sourceSeverity}) → TO: {w.incidentCode}
                          </p>
                          <p className="text-[11px] text-amber-200">
                            Consequence: {g.topRecommendation.impactWarning}
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmModal({
                                warning: w,
                                gap: g,
                                cand: g.topRecommendation,
                              })
                            }
                            className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 font-extrabold text-slate-950 hover:bg-amber-400"
                          >
                            <ArrowRightLeft className="h-3.5 w-3.5" />
                            <span>Reallocate Resource</span>
                          </button>
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-400">
                          No compatible deployed units available for reallocation.
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* FOURTH SECTION: H. Live Operational Map */}
      <AdminCrisisMapView compact onSelectIncident={onOpenIncident} />

      {/* FIFTH SECTION: E. Recent Reallocation Activity & F. Incident Priority Overview */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl lg:col-span-6">
          <h3 className="flex items-center gap-2 border-b border-slate-800 pb-3 text-sm font-bold text-white">
            <Clock className="h-4 w-4 text-sky-400" />
            Recent Reallocation &amp; Shortage Activity
          </h3>
          <div className="mt-3 space-y-2 text-xs">
            {reallocationHistory.length === 0 ? (
              <p className="text-slate-400">No reallocation events recorded yet.</p>
            ) : (
              reallocationHistory.map((ev) => {
                const d = ev.details || {};
                let summary = ev.action;
                if (ev.action === 'RESOURCE_REALLOCATED') {
                  summary = `${d.unitCode} transferred from ${d.fromIncidentCode} to ${d.toIncidentCode}`;
                } else if (ev.action === 'SHORTAGE_CREATED') {
                  summary = `${d.incidentCode} marked under-resourced (${d.shortage} ${d.category} shortage)`;
                } else if (ev.action === 'SHORTAGE_RESOLVED') {
                  summary = `${d.incidentCode} ${d.category} shortage resolved (${d.unitCode})`;
                } else if (d.message) {
                  summary = d.message;
                } else if (d.incidentCode) {
                  summary = `Simulated ${d.incidentCode}: ${d.title || ''}`;
                }
                return (
                  <div
                    key={ev.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2"
                  >
                    <span className="text-slate-200">
                      <strong className="font-mono text-sky-300">
                        {new Date(ev.createdAt).toLocaleTimeString()}
                      </strong>{' '}
                      — {summary}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl lg:col-span-6">
          <h3 className="flex items-center gap-2 border-b border-slate-800 pb-3 text-sm font-bold text-white">
            <Activity className="h-4 w-4 text-blue-400" />
            Incident Priority Overview (Priority vs. AI Threat Level)
          </h3>
          <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
            {['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map((prio) => (
              <div key={prio} className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                <p className="font-bold text-slate-300">
                  {prio} PRIORITY ({priorityGroups[prio].length})
                </p>
                <div className="mt-2 space-y-1.5">
                  {priorityGroups[prio].length === 0 ? (
                    <p className="text-[11px] text-slate-500">None</p>
                  ) : (
                    priorityGroups[prio].map((inc) => (
                      <button
                        key={inc.id}
                        type="button"
                        onClick={() => onOpenIncident?.(inc.id)}
                        className="flex w-full items-center justify-between gap-1 rounded bg-slate-900 px-2 py-1 text-left hover:bg-slate-800"
                      >
                        <span className="truncate font-mono text-white">
                          {inc.incidentCode} · {inc.title}
                        </span>
                        <ThreatBadge level={getEffectiveThreat(inc).level} />
                      </button>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Explicit Reallocation Confirmation Modal */}
      {confirmModal && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => !reallocating && setConfirmModal(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-amber-400/50 bg-[#0b1630] p-6 shadow-2xl text-xs space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-extrabold text-white">
                Confirm Emergency Resource Reallocation
              </h3>
              <button
                type="button"
                disabled={reallocating}
                onClick={() => setConfirmModal(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <p className="text-sm font-bold text-amber-300">
                Resource Being Transferred: {confirmModal.cand.unitCode} ({confirmModal.cand.resourceName})
              </p>
              <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3">
                <p className="font-bold text-white">
                  Source Incident: {confirmModal.cand.sourceIncidentCode} — {confirmModal.cand.sourceTitle}
                </p>
                <p className="text-slate-300">
                  Required: {confirmModal.cand.sourceRequiredQty} {confirmModal.cand.category} ·
                  Projected Shortage After Transfer:{' '}
                  <strong className="text-amber-300">{confirmModal.cand.sourceShortageAfter}</strong>
                </p>
              </div>
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/20 p-3">
                <p className="font-bold text-white">
                  Destination Incident: {confirmModal.warning.incidentCode} — {confirmModal.warning.title}
                </p>
                <p className="text-slate-300">
                  Current Shortage: {confirmModal.gap.shortage} {confirmModal.gap.category} ·
                  Projected Shortage After Transfer:{' '}
                  <strong className="text-emerald-300">
                    {Math.max(0, confirmModal.gap.shortage - 1)}
                  </strong>
                </p>
              </div>
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-300">Reason for Transfer</label>
              <input
                type="text"
                value={reallocReason}
                onChange={(e) => setReallocReason(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={reallocating}
                onClick={() => setConfirmModal(null)}
                className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 font-semibold text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={reallocating}
                onClick={handleConfirmReallocate}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-5 py-2 font-extrabold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
              >
                <ArrowRightLeft className="h-3.5 w-3.5" />
                <span>{reallocating ? 'Transferring...' : 'Confirm Reallocation'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
