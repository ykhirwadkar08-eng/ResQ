import { useMemo, useState } from 'react';
import { CheckCircle2, Clock, MapPin, Radio, Search, Truck } from 'lucide-react';
import { useCrisis } from '../../context/CrisisContext';
import ThreatBadge, { getEffectiveThreat } from '../common/ThreatBadge';

const STAGE_ORDER = [
  { key: 'REPORTED', label: 'Reported' },
  { key: 'UNDER_REVIEW', label: 'Under Review' },
  { key: 'VERIFIED', label: 'Verified' },
  { key: 'DISPATCHED', label: 'Dispatched' },
  { key: 'RESPONDING', label: 'Responding' },
  { key: 'RESOLVED', label: 'Resolved' },
];

export default function IncidentTrackerView({ initialIncidentId = '', onSelectIncident }) {
  const { incidents } = useCrisis();
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [threatFilter, setThreatFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedId, setSelectedId] = useState(initialIncidentId);

  const visibleIncidents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return incidents
      .filter((inc) => inc.status !== 'REJECTED')
      .filter((inc) => (categoryFilter === 'ALL' ? true : inc.category === categoryFilter))
      .filter((inc) => {
        if (threatFilter === 'ALL') return true;
        return getEffectiveThreat(inc).level === threatFilter;
      })
      .filter((inc) => {
        if (!q) return true;
        return (
          inc.incidentCode.toLowerCase().includes(q) ||
          inc.title.toLowerCase().includes(q) ||
          inc.location.toLowerCase().includes(q)
        );
      });
  }, [incidents, categoryFilter, threatFilter, searchTerm]);

  const activeIncident = useMemo(
    () =>
      visibleIncidents.find((i) => i.id === (selectedId || initialIncidentId)) ||
      visibleIncidents[0] ||
      null,
    [visibleIncidents, selectedId, initialIncidentId],
  );

  // Only show timeline stages backed by actual backend status updates
  const recordedStages = useMemo(() => {
    if (!activeIncident) return [];
    const byStatus = new Map();
    for (const upd of activeIncident.updates || []) {
      byStatus.set(upd.status, upd);
    }
    return STAGE_ORDER.filter((stage) => byStatus.has(stage.key)).map((stage) => ({
      ...stage,
      update: byStatus.get(stage.key),
    }));
  }, [activeIncident]);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left List + Filters */}
      <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl lg:col-span-5">
        <h1 className="text-lg font-extrabold text-white">Live Incident Tracker</h1>
        <p className="text-xs text-slate-400">
          Search by Incident ID or filter by category and threat level.
        </p>

        <div className="mt-4 space-y-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search Incident ID (e.g. INC-101) or location..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950/80 py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-xl border border-slate-700 bg-slate-950/80 px-2.5 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
            >
              <option value="ALL">All Categories</option>
              <option value="Fire">Fire</option>
              <option value="Flood">Flood</option>
              <option value="Medical">Medical</option>
              <option value="Accident">Accident</option>
              <option value="Other">Other</option>
            </select>

            <select
              aria-label="Filter by threat level"
              value={threatFilter}
              onChange={(e) => setThreatFilter(e.target.value)}
              className="rounded-xl border border-slate-700 bg-slate-950/80 px-2.5 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
            >
              <option value="ALL">All Threat Levels</option>
              <option value="CRITICAL">CRITICAL</option>
              <option value="HIGH">HIGH</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="LOW">LOW</option>
            </select>
          </div>
        </div>

        <div className="mt-4 space-y-2.5">
          {visibleIncidents.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-700 p-6 text-center text-xs text-slate-400">
              No incidents match your filters.
            </p>
          ) : (
            visibleIncidents.map((inc) => {
              const threat = getEffectiveThreat(inc);
              const isSelected = activeIncident?.id === inc.id;
              return (
                <button
                  key={inc.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(inc.id);
                    onSelectIncident?.(inc.id);
                  }}
                  className={`w-full rounded-xl border p-3.5 text-left transition-all ${
                    isSelected
                      ? 'border-blue-400 bg-blue-950/50 ring-1 ring-blue-400/40'
                      : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-white">
                      {inc.incidentCode} · {inc.category}
                    </span>
                    <ThreatBadge level={threat.level} source={threat.source} />
                  </div>
                  <p className="mt-1.5 text-sm font-bold text-white">{inc.title}</p>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3 text-amber-400" />
                      {inc.location}
                    </span>
                    <span className="font-semibold text-sky-300">{inc.status.replace('_', ' ')}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </section>

      {/* Right Detail + Backend-Backed Response Timeline */}
      <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl lg:col-span-7">
        {!activeIncident ? (
          <p className="text-sm text-slate-400">Select an incident to view its live response progress.</p>
        ) : (
          <div className="space-y-5">
            <div className="border-b border-slate-800 pb-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-sm font-extrabold text-blue-300">
                  {activeIncident.incidentCode} · {activeIncident.category}
                </span>
                <ThreatBadge
                  level={getEffectiveThreat(activeIncident).level}
                  source={getEffectiveThreat(activeIncident).source}
                  score={getEffectiveThreat(activeIncident).score}
                />
              </div>
              <h2 className="mt-2 text-lg font-extrabold text-white">{activeIncident.title}</h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                {activeIncident.description || 'No additional description provided.'}
              </p>
              <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-amber-400" />
                  {activeIncident.location} ({activeIncident.lat}, {activeIncident.lng})
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-sky-400" />
                  Reported {new Date(activeIncident.createdAt).toLocaleString()}
                </span>
              </div>
            </div>

            {/* Recorded Status Timeline */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Verified Response Timeline (Recorded Backend Stages)
              </h3>
              <div className="mt-3 space-y-3">
                {recordedStages.map((stage, idx) => (
                  <div
                    key={stage.key}
                    className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-xs font-bold text-emerald-300">
                      {idx === recordedStages.length - 1 ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : (
                        idx + 1
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wide text-white">
                          {stage.label}
                        </span>
                        <span className="font-mono text-[11px] text-slate-400">
                          {new Date(stage.update.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-300">{stage.update.note}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* AI Assessment Explanation */}
            {activeIncident.latestAssessment && (
              <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-4 text-xs">
                <p className="font-bold text-sky-300">
                  AI Threat Intelligence Assessment (Confidence{' '}
                  {Math.round(activeIncident.latestAssessment.confidence * 100)}%)
                </p>
                <p className="mt-1 text-slate-300">{activeIncident.latestAssessment.reasoning}</p>
              </div>
            )}

            {/* Dispatched Units */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-4">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
                <Radio className="h-3.5 w-3.5 text-sky-400" />
                Assigned Response Units
              </p>
              {(activeIncident.assignments || []).filter((a) => a.assignmentStatus !== 'Released')
                .length === 0 ? (
                <p className="mt-2 text-xs text-amber-300">
                  Awaiting authorized dispatch from Emergency Command Centre.
                </p>
              ) : (
                <div className="mt-2 flex flex-wrap gap-2">
                  {activeIncident.assignments
                    .filter((a) => a.assignmentStatus !== 'Released')
                    .map((a) => (
                      <span
                        key={a.id}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-xs font-semibold text-sky-200"
                      >
                        <Truck className="h-3.5 w-3.5" />
                        {a.unitCode || a.teamCode || a.volunteerName} · {a.assignmentStatus}
                        {a.etaMinutes ? ` (~${a.etaMinutes} min)` : ''}
                      </span>
                    ))}
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
