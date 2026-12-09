import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Flame,
  HeartPulse,
  Image as ImageIcon,
  MapPin,
  Navigation,
  Radio,
  ShieldCheck,
  Siren,
  Sparkles,
  Truck,
  Waves,
  X,
  Zap,
} from 'lucide-react';
import { useCrisis } from '../context/CrisisContext';
import { haversineDistanceKm } from '../utils/mapHelpers';
import TacticalDispatchMap from './TacticalDispatchMap';

const TRIAGE_FILTERS = ['All Active', 'Critical', 'Unassigned', 'Resolved'];
const UNIT_FILTERS = ['All Units', 'Available', 'Deployed'];

const MATCHING_UNIT_TYPE = {
  Fire: 'Fire Truck',
  Medical: 'Ambulance',
  Accident: 'Ambulance',
  Flood: 'Rescue Squad',
};

const INCIDENT_TYPE_META = {
  Fire: { icon: Flame, badge: 'border-red-500/40 bg-red-500/15 text-red-400' },
  Flood: { icon: Waves, badge: 'border-sky-500/40 bg-sky-500/15 text-sky-400' },
  Medical: { icon: HeartPulse, badge: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400' },
  Accident: { icon: AlertTriangle, badge: 'border-amber-400/40 bg-amber-400/15 text-amber-300' },
};

function formatRelativeTime(isoString) {
  const ts = Date.parse(isoString);
  if (Number.isNaN(ts)) return 'Unknown time';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

function formatLogClock(isoString) {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '--:--:--';
  return date.toLocaleTimeString('en-IN', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export default function ResponderDashboard() {
  const {
    incidents,
    resources,
    shelters,
    activityLogs,
    isLiteMode,
    updateIncidentStatus,
    updateIncidentPriority,
    assignResourceToIncident,
    reallocateUnit,
    updateResourceStatus,
    simulateShortageCrisis,
  } = useCrisis();

  const logEndRef = useRef(null);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [activityLogs.length]);

  const [triageFilter, setTriageFilter] = useState('All Active');
  const [unitFilter, setUnitFilter] = useState('All Units');
  const [selectedIncidentId, setSelectedIncidentId] = useState(() => {
    const firstActive = incidents.find((inc) => inc.status !== 'Resolved');
    return firstActive?.id || incidents[0]?.id || '';
  });
  const [enlargedPhoto, setEnlargedPhoto] = useState(null);
  const [showGuide, setShowGuide] = useState(true);
  const [reallocationToast, setReallocationToast] = useState(null);

  // KPI metrics
  const activeIncidents = useMemo(
    () => incidents.filter((inc) => inc.status !== 'Resolved'),
    [incidents],
  );
  const criticalActiveCount = useMemo(
    () => activeIncidents.filter((inc) => inc.priority === 'Critical').length,
    [activeIncidents],
  );
  const availableUnitsCount = useMemo(
    () => resources.filter((res) => res.status === 'Available').length,
    [resources],
  );
  const totalOpenBeds = useMemo(
    () =>
      shelters.reduce(
        (sum, shelter) => sum + Math.max(0, shelter.totalCapacity - shelter.currentOccupancy),
        0,
      ),
    [shelters],
  );

  // S.H.I.E.L.D. Global Threat Level & Shortage Analysis
  const unassignedCriticalCount = useMemo(
    () =>
      activeIncidents.filter(
        (inc) => inc.priority === 'Critical' && inc.assignedUnitIds.length === 0,
      ).length,
    [activeIncidents],
  );

  const fleetBreakdown = useMemo(() => {
    const types = ['Ambulance', 'Fire Truck', 'Rescue Squad'];
    return types.map((unitType) => {
      const ofType = resources.filter((r) => r.type === unitType);
      const available = ofType.filter((r) => r.status === 'Available').length;
      return {
        type: unitType,
        available,
        deployed: ofType.length - available,
        total: ofType.length,
      };
    });
  }, [resources]);

  const shortageTypes = useMemo(
    () => fleetBreakdown.filter((b) => b.total > 0 && b.available === 0).map((b) => b.type),
    [fleetBreakdown],
  );

  const threatLevel = useMemo(() => {
    if (
      criticalActiveCount >= 2 ||
      unassignedCriticalCount > 0 ||
      availableUnitsCount === 0
    ) {
      const reasons = [];
      if (criticalActiveCount >= 2) reasons.push(`${criticalActiveCount} active Critical incidents`);
      if (unassignedCriticalCount > 0)
        reasons.push(`${unassignedCriticalCount} Critical incident with 0 assigned units`);
      if (availableUnitsCount === 0) reasons.push('0 available fleet units');
      return {
        level: 'CRITICAL',
        reason: reasons.join(' • '),
      };
    }
    const availableRatio = resources.length > 0 ? availableUnitsCount / resources.length : 1;
    if (criticalActiveCount === 1 || availableRatio <= 0.35) {
      const reasons = [];
      if (criticalActiveCount === 1) reasons.push('1 active Critical incident');
      if (availableRatio <= 0.35)
        reasons.push(`Fleet availability at ${Math.round(availableRatio * 100)}% (≤35%)`);
      return {
        level: 'ELEVATED',
        reason: reasons.join(' • '),
      };
    }
    return {
      level: 'NORMAL',
      reason: 'All sectors within nominal response capacity',
    };
  }, [criticalActiveCount, unassignedCriticalCount, availableUnitsCount, resources.length]);

  // Filtered incidents for triage queue
  const filteredIncidents = useMemo(() => {
    switch (triageFilter) {
      case 'Critical':
        return activeIncidents.filter((inc) => inc.priority === 'Critical');
      case 'Unassigned':
        return activeIncidents.filter((inc) => inc.assignedUnitIds.length === 0);
      case 'Resolved':
        return incidents.filter((inc) => inc.status === 'Resolved');
      case 'All Active':
      default:
        return activeIncidents;
    }
  }, [activeIncidents, incidents, triageFilter]);

  // Derive currently selected incident safely
  const selectedIncident = useMemo(
    () =>
      incidents.find((inc) => inc.id === selectedIncidentId) ||
      activeIncidents[0] ||
      null,
    [incidents, selectedIncidentId, activeIncidents],
  );

  // Smart Proximity Engine for Fleet Allocation
  const { sortedUnits, nearestMatchUnitId } = useMemo(() => {
    const filtered = resources.filter((unit) => {
      if (unitFilter === 'Available') return unit.status === 'Available';
      if (unitFilter === 'Deployed') return unit.status !== 'Available';
      return true;
    });

    const preferredType = selectedIncident
      ? MATCHING_UNIT_TYPE[selectedIncident.type]
      : null;

    const enriched = filtered.map((unit) => {
      const distanceKm = selectedIncident
        ? haversineDistanceKm(
            selectedIncident.lat,
            selectedIncident.lng,
            unit.lat,
            unit.lng,
          )
        : null;
      const isAvailable = unit.status === 'Available';
      const isTypeMatch = Boolean(preferredType && unit.type === preferredType);
      return {
        ...unit,
        distanceKm,
        isAvailable,
        isTypeMatch,
      };
    });

    // Find the closest available matching unit across all available resources
    let bestId = null;
    if (selectedIncident && preferredType) {
      let minDist = Infinity;
      for (const unit of resources) {
        if (unit.status === 'Available' && unit.type === preferredType) {
          const dist = haversineDistanceKm(
            selectedIncident.lat,
            selectedIncident.lng,
            unit.lat,
            unit.lng,
          );
          if (dist < minDist) {
            minDist = dist;
            bestId = unit.id;
          }
        }
      }
    }

    if (selectedIncident) {
      enriched.sort((a, b) => {
        // Group 1: Available & matching type
        // Group 2: Available & non-matching type
        // Group 3: Deployed units
        const rank = (u) => {
          if (u.isAvailable && u.isTypeMatch) return 0;
          if (u.isAvailable) return 1;
          return 2;
        };
        const rankDiff = rank(a) - rank(b);
        if (rankDiff !== 0) return rankDiff;
        return (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity);
      });
    }

    return { sortedUnits: enriched, nearestMatchUnitId: bestId };
  }, [resources, unitFilter, selectedIncident]);

  const kpiBaseClass = isLiteMode
    ? 'rounded-lg border-2 border-white bg-black p-6'
    : 'rounded-2xl border border-slate-800/80 border-t-2 p-6 shadow-xl shadow-black/40';

  const panelClass = isLiteMode
    ? 'rounded-lg border-2 border-white bg-black p-6'
    : 'rounded-2xl border border-slate-800/80 bg-gradient-to-b from-slate-900/95 to-slate-950/95 p-6 shadow-xl shadow-black/40';

  return (
    <div className="space-y-6">
      {/* Reallocation Confirmation Toast */}
      {reallocationToast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-xl border border-amber-400/50 bg-slate-900/95 px-4 py-3 text-xs font-semibold text-amber-200 shadow-2xl backdrop-blur-md"
        >
          <Zap className="h-4 w-4 text-amber-400" />
          <span>{reallocationToast}</span>
          <button
            type="button"
            onClick={() => setReallocationToast(null)}
            className="ml-2 rounded p-0.5 text-slate-400 hover:text-white"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* S.H.I.E.L.D. Emergency Command Centre Header */}
      <section
        aria-label="S.H.I.E.L.D. Emergency Command Centre"
        className={
          isLiteMode
            ? 'rounded-lg border-2 border-white bg-black p-4'
            : `rounded-2xl border p-5 shadow-xl shadow-black/40 ${
                threatLevel.level === 'CRITICAL'
                  ? 'border-red-500/60 bg-gradient-to-r from-red-950/50 via-slate-900/95 to-slate-950'
                  : threatLevel.level === 'ELEVATED'
                    ? 'border-amber-500/50 bg-gradient-to-r from-amber-950/40 via-slate-900/95 to-slate-950'
                    : 'border-emerald-500/40 bg-gradient-to-r from-emerald-950/30 via-slate-900/95 to-slate-950'
              }`
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-extrabold uppercase tracking-[0.2em] text-cyan-300">
                S.H.I.E.L.D. EMERGENCY COMMAND CENTRE
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 font-mono text-xs font-extrabold uppercase tracking-wider ${
                  threatLevel.level === 'CRITICAL'
                    ? 'animate-pulse border-red-400 bg-red-500/25 text-red-200'
                    : threatLevel.level === 'ELEVATED'
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                }`}
              >
                THREAT: {threatLevel.level}
              </span>
            </div>
            <p className="text-xs text-slate-300">
              Trigger: <span className="font-medium text-white">{threatLevel.reason}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {fleetBreakdown.map((b) => (
              <div
                key={b.type}
                className="rounded-lg border border-white/10 bg-slate-950/70 px-3 py-1.5 text-[11px]"
              >
                <span className="font-semibold text-slate-300">{b.type}s: </span>
                <span
                  className={`font-mono font-bold ${
                    b.available === 0 ? 'text-red-400' : 'text-emerald-400'
                  }`}
                >
                  {b.available} Avail
                </span>
                <span className="text-slate-500"> / </span>
                <span className="font-mono text-amber-300">{b.deployed} Dep</span>
              </div>
            ))}
            <button
              type="button"
              onClick={simulateShortageCrisis}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/50 bg-rose-500/20 px-3 py-1.5 text-xs font-bold text-rose-200 transition-colors hover:bg-rose-500/30"
            >
              🔥 Simulate Shortage
            </button>
          </div>
        </div>

        {(shortageTypes.length > 0 || unassignedCriticalCount > 0) && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/10 px-3.5 py-2 text-xs font-semibold text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
            <span>
              ⚠️ RESOURCE SHORTAGE:{' '}
              {shortageTypes.length > 0
                ? `All ${shortageTypes.join(', ')}s deployed — Reallocate from a lower-priority incident.`
                : `${unassignedCriticalCount} Critical incident(s) unassigned — Dispatch or reallocate immediately.`}
            </span>
          </div>
        )}
      </section>

      {/* Dismissible 3-Step Quick Guide */}
      {showGuide && (
        <div
          className={
            isLiteMode
              ? 'flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 border-white bg-black px-4 py-3 text-xs'
              : 'flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-500/30 bg-gradient-to-r from-indigo-950/60 via-slate-900/90 to-emerald-950/40 px-5 py-3 text-xs shadow-lg shadow-black/30'
          }
        >
          <div className="flex flex-wrap items-center gap-2 sm:gap-4">
            <span className="rounded-full bg-indigo-500/20 px-2.5 py-0.5 font-bold uppercase tracking-wider text-indigo-300">
              How AegisResponse Works
            </span>
            <span className="font-medium text-slate-200">
              <strong className="text-rose-400">1.</strong> Citizen Reports SOS
            </span>
            <span className="text-slate-500">→</span>
            <span className="font-medium text-slate-200">
              <strong className="text-amber-300">2.</strong> Command Dispatches Nearest Unit
            </span>
            <span className="text-slate-500">→</span>
            <span className="font-medium text-slate-200">
              <strong className="text-emerald-400">3.</strong> Track Live Help &amp; Safe Path
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowGuide(false)}
            aria-label="Dismiss quick guide"
            className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 1. Top Command KPI Strip (4 Cards) */}
      <section aria-label="Command KPI strip" className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <div
          className={`${kpiBaseClass} ${
            !isLiteMode
              ? 'border-t-amber-500 bg-gradient-to-b from-amber-500/15 via-slate-900 to-slate-950'
              : ''
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span>Active Incidents</span>
            <Siren className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="font-mono text-3xl font-bold tabular-nums text-white">
              {activeIncidents.length}
            </span>
            <span className="font-mono text-xs tabular-nums text-amber-300/80">
              {incidents.length - activeIncidents.length} Resolved
            </span>
          </div>
        </div>

        <div
          className={`${kpiBaseClass} ${
            !isLiteMode
              ? `border-t-rose-500 bg-gradient-to-b from-rose-500/20 via-slate-900 to-slate-950 ${
                  criticalActiveCount > 0 ? 'ring-1 ring-rose-500/40 animate-pulse' : ''
                }`
              : criticalActiveCount > 0
                ? 'border-rose-500'
                : ''
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span>Critical Alerts</span>
            <AlertTriangle className="h-4 w-4 text-rose-500" />
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="font-mono text-3xl font-bold tabular-nums text-rose-400">
              {criticalActiveCount}
            </span>
            <span className="text-xs font-medium text-rose-400">
              {criticalActiveCount > 0 ? 'Immediate Action' : 'All Clear'}
            </span>
          </div>
        </div>

        <div
          className={`${kpiBaseClass} ${
            !isLiteMode
              ? 'border-t-cyan-400 bg-gradient-to-b from-cyan-500/15 via-slate-900 to-slate-950'
              : ''
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span>Fleet Readiness</span>
            <Truck className="h-4 w-4 text-cyan-400" />
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="font-mono text-2xl font-bold tabular-nums text-white">
              {availableUnitsCount} / {resources.length} Units
            </span>
            <span className="text-xs font-medium text-cyan-400">Available</span>
          </div>
        </div>

        <div
          className={`${kpiBaseClass} ${
            !isLiteMode
              ? 'border-t-emerald-400 bg-gradient-to-b from-emerald-500/15 via-slate-900 to-slate-950'
              : ''
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span>Open Shelter Beds</span>
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="font-mono text-3xl font-bold tabular-nums text-emerald-400">
              {totalOpenBeds}
            </span>
            <span className="font-mono text-xs tabular-nums text-emerald-300/80">
              {shelters.length} Relief Hubs
            </span>
          </div>
        </div>
      </section>

      {/* Live Tactical Dispatch Map */}
      <TacticalDispatchMap
        incidents={filteredIncidents}
        allIncidents={incidents}
        resources={resources}
        shelters={shelters}
        selectedIncident={selectedIncident}
        nearestMatchUnitId={nearestMatchUnitId}
        isLiteMode={isLiteMode}
        onSelectIncident={setSelectedIncidentId}
        onDispatchUnit={assignResourceToIncident}
      />

      {/* Main 2-Column Command Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* 2. Left/Main Column — Incident Triage Queue */}
        <section className={`${panelClass} lg:col-span-7`}>
          <div className="flex flex-col gap-3 border-b border-slate-800 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-base font-bold text-white sm:text-lg">
                Incident Triage Queue
              </h1>
              <p className="text-xs text-slate-400">
                Select an incident card to rank nearest matching units for dispatch
              </p>
            </div>

            {/* Filter Pills */}
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Incident filters">
              {TRIAGE_FILTERS.map((filter) => {
                const isActive = triageFilter === filter;
                return (
                  <button
                    key={filter}
                    type="button"
                    onClick={() => setTriageFilter(filter)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                      isActive
                        ? isLiteMode
                          ? 'border-2 border-white bg-white text-black'
                          : 'bg-red-600 text-white'
                        : isLiteMode
                          ? 'border border-slate-600 text-slate-300 hover:border-white'
                          : 'border border-slate-700 bg-slate-950 text-slate-400 hover:text-white'
                    }`}
                  >
                    {filter}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {filteredIncidents.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-800 p-8 text-center text-sm text-slate-400">
                No incidents match the <span className="font-semibold text-white">{triageFilter}</span> filter.
              </div>
            ) : (
              filteredIncidents.map((inc) => {
                const isSelected = selectedIncident?.id === inc.id;
                const typeMeta = INCIDENT_TYPE_META[inc.type] || INCIDENT_TYPE_META.Accident;
                const TypeIcon = typeMeta.icon;
                const assignedUnits = resources.filter((res) =>
                  inc.assignedUnitIds.includes(res.id),
                );

                const priorityLeftBorder =
                  inc.priority === 'Critical'
                    ? 'border-l-4 border-l-red-500'
                    : inc.priority === 'High'
                      ? 'border-l-4 border-l-amber-400'
                      : 'border-l-4 border-l-sky-400';

                return (
                  <div
                    key={inc.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedIncidentId(inc.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedIncidentId(inc.id);
                      }
                    }}
                    className={`cursor-pointer rounded-xl border p-4 transition-all ${priorityLeftBorder} ${
                      isSelected
                        ? isLiteMode
                          ? 'border-2 border-amber-400 bg-black ring-2 ring-amber-400'
                          : 'border-amber-400/70 bg-slate-950/90 ring-2 ring-amber-400/50 shadow-lg shadow-black/40'
                        : isLiteMode
                          ? 'border border-white bg-black hover:border-amber-400'
                          : 'border-white/10 bg-slate-950/60 hover:border-white/20 hover:bg-slate-950/80'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold tabular-nums text-white">
                            {inc.id}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${typeMeta.badge}`}
                          >
                            <TypeIcon className="h-3 w-3" />
                            {inc.type}
                          </span>
                          <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
                            {inc.status}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-slate-400">
                            <Clock className="h-3 w-3" />
                            {formatRelativeTime(inc.timestamp)}
                          </span>
                          {inc.status !== 'Resolved' && inc.assignedUnitIds.length === 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-red-500/60 bg-red-500/20 px-2.5 py-0.5 text-[11px] font-bold text-red-200">
                              ⚠️ NO RESOURCE ASSIGNED — Needs Unit
                            </span>
                          )}
                          {inc.resourceStripped && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/60 bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-200">
                              ⚠️ Unit Reallocated Away
                            </span>
                          )}
                        </div>

                        <h2 className="mt-2 text-sm font-bold text-white sm:text-base">
                          {inc.title}
                        </h2>
                        <p className="mt-1 text-xs leading-relaxed text-slate-400">
                          {inc.description}
                        </p>
                        <p className="mt-2 flex items-center gap-1 text-xs font-medium text-slate-300">
                          <MapPin className="h-3.5 w-3.5 text-amber-400" />
                          {inc.location}
                        </p>
                      </div>

                      {/* Citizen Photo Thumbnail */}
                      {inc.imageUrl && !isLiteMode && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEnlargedPhoto({
                              src: inc.imageUrl,
                              title: `${inc.id} — ${inc.title}`,
                            });
                          }}
                          title="Click to enlarge citizen photo"
                          className="group relative h-20 w-24 shrink-0 overflow-hidden rounded-lg border border-slate-700 bg-slate-900"
                        >
                          <img
                            src={inc.imageUrl}
                            alt={`Evidence for ${inc.id}`}
                            className="h-full w-full object-cover transition-transform group-hover:scale-105"
                          />
                          <span className="absolute bottom-1 right-1 rounded bg-black/75 p-1 text-white">
                            <ImageIcon className="h-3 w-3" />
                          </span>
                        </button>
                      )}
                    </div>

                    {/* Controls & Assigned Units Row */}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <label
                          htmlFor={`priority-${inc.id}`}
                          className="sr-only"
                        >
                          Priority for {inc.id}
                        </label>
                        <select
                          id={`priority-${inc.id}`}
                          value={inc.priority}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            e.stopPropagation();
                            updateIncidentPriority(inc.id, e.target.value);
                          }}
                          className={`rounded-md border px-2 py-1 text-xs font-bold focus:outline-none ${
                            inc.priority === 'Critical'
                              ? 'border-red-500/50 bg-red-500/15 text-red-400'
                              : inc.priority === 'High'
                                ? 'border-amber-400/50 bg-amber-400/15 text-amber-300'
                                : 'border-slate-700 bg-slate-900 text-slate-300'
                          }`}
                        >
                          <option value="Critical" className="bg-slate-900 text-red-400">
                            Critical
                          </option>
                          <option value="High" className="bg-slate-900 text-amber-300">
                            High
                          </option>
                          <option value="Moderate" className="bg-slate-900 text-slate-200">
                            Moderate
                          </option>
                        </select>

                        {assignedUnits.length > 0 ? (
                          assignedUnits.map((unit) => (
                            <span
                              key={unit.id}
                              className="inline-flex items-center gap-1 rounded border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-sky-300"
                            >
                              <Truck className="h-3 w-3" />
                              {unit.unitCode}
                            </span>
                          ))
                        ) : (
                          <span className="text-[11px] italic text-slate-500">
                            No units assigned
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {inc.status === 'Reported' && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              updateIncidentStatus(inc.id, 'Verified');
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-amber-400/50 bg-amber-400/15 px-2.5 py-1 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-400/25"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Verify Report
                          </button>
                        )}
                        {inc.status !== 'Resolved' && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              updateIncidentStatus(inc.id, 'Resolved');
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-400/50 bg-emerald-400/15 px-2.5 py-1 text-xs font-semibold text-emerald-300 transition-colors hover:bg-emerald-400/25"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                            Mark Resolved
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* 3. Right Column — Smart Resource & Fleet Allocation Panel */}
        <section className={`${panelClass} lg:col-span-5`}>
          <div className="border-b border-slate-800 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-white sm:text-lg">
                  Smart Resource &amp; Fleet Allocation
                </h2>
                <p className="text-xs text-slate-400">
                  {selectedIncident
                    ? `Proximity-ranked for ${selectedIncident.id} (${selectedIncident.type})`
                    : 'Select an active incident to calculate unit proximity'}
                </p>
              </div>
              <Radio className="h-4 w-4 text-sky-400" />
            </div>

            {/* Unit Filter Tabs */}
            <div className="mt-3 flex gap-1.5" role="tablist" aria-label="Unit status filters">
              {UNIT_FILTERS.map((tab) => {
                const isActive = unitFilter === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setUnitFilter(tab)}
                    className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                      isActive
                        ? isLiteMode
                          ? 'border-2 border-white bg-white text-black'
                          : 'bg-slate-800 text-white'
                        : 'border border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tab}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-4 space-y-2.5">
            {sortedUnits.map((unit) => {
              const isNearestMatch = unit.id === nearestMatchUnitId;
              const canDispatch =
                unit.status === 'Available' &&
                selectedIncident &&
                selectedIncident.status !== 'Resolved';

              return (
                <div
                  key={unit.id}
                  className={`rounded-xl border p-3.5 transition-all ${
                    isNearestMatch
                      ? isLiteMode
                        ? 'border-2 border-emerald-400 bg-black'
                        : 'border-emerald-500/60 ring-1 ring-emerald-500/50 bg-emerald-950/20 shadow-[0_0_22px_rgba(16,185,129,0.2)]'
                      : isLiteMode
                        ? 'border border-white bg-black'
                        : 'border-white/10 bg-slate-950/60 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold tabular-nums text-white">
                          {unit.unitCode}
                        </span>
                        <span className="rounded-full bg-white/5 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                          {unit.type}
                        </span>
                        {isNearestMatch && unit.distanceKm !== null && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/60 bg-emerald-400/20 px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-emerald-300">
                            <Sparkles className="h-3 w-3" />
                            ★ Nearest Match ({unit.distanceKm.toFixed(1)} km)
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-400">{unit.stationName}</p>
                    </div>

                    <div className="flex flex-col items-end gap-1">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          unit.status === 'Available'
                            ? 'bg-emerald-400/15 text-emerald-400'
                            : unit.status === 'Dispatched'
                              ? 'bg-amber-400/15 text-amber-300'
                              : 'bg-sky-500/20 text-sky-300'
                        }`}
                      >
                        {unit.status}
                      </span>
                      {unit.distanceKm !== null && !isNearestMatch && (
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-slate-400">
                          <Navigation className="h-3 w-3" />
                          {unit.distanceKm.toFixed(1)} km
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Unit Action Row */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5">
                    {(() => {
                      const assignedInc = unit.assignedIncidentId
                        ? incidents.find((i) => i.id === unit.assignedIncidentId)
                        : null;
                      const priorityRank = { Critical: 3, High: 2, Moderate: 1 };
                      const selectedNeedsUnit =
                        selectedIncident &&
                        selectedIncident.status !== 'Resolved' &&
                        (selectedIncident.priority === 'Critical' ||
                          selectedIncident.priority === 'High') &&
                        selectedIncident.assignedUnitIds.length === 0;
                      const matchingType = selectedIncident
                        ? MATCHING_UNIT_TYPE[selectedIncident.type]
                        : null;
                      const noMatchingAvailable =
                        matchingType &&
                        resources.filter(
                          (r) => r.type === matchingType && r.status === 'Available',
                        ).length === 0;
                      const isLowerPriority =
                        assignedInc &&
                        selectedIncident &&
                        (priorityRank[assignedInc.priority] || 0) <
                          (priorityRank[selectedIncident.priority] || 0);
                      const canReallocate =
                        unit.status !== 'Available' &&
                        selectedNeedsUnit &&
                        noMatchingAvailable &&
                        isLowerPriority;

                      return (
                        <>
                          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-slate-400">
                            {assignedInc ? (
                              <>
                                <span>
                                  Deployed to <strong className="text-white">{assignedInc.id}</strong>
                                </span>
                                <span className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                                  {assignedInc.priority} Priority
                                </span>
                                <span className="hidden truncate text-slate-500 sm:inline max-w-[160px]">
                                  • {assignedInc.title}
                                </span>
                              </>
                            ) : (
                              <span>Standing by at base</span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {canDispatch && (
                              <button
                                type="button"
                                onClick={() =>
                                  assignResourceToIncident(unit.id, selectedIncident.id)
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-rose-600 to-orange-600 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-white shadow-lg shadow-rose-600/25 transition-all hover:from-rose-500 hover:to-orange-500"
                              >
                                Dispatch to {selectedIncident.id}
                              </button>
                            )}

                            {canReallocate && (
                              <button
                                type="button"
                                onClick={() => {
                                  reallocateUnit(unit.id, selectedIncident.id);
                                  setReallocationToast(
                                    `Reallocated ${unit.unitCode} from ${assignedInc.id} to ${selectedIncident.id}`,
                                  );
                                  setTimeout(() => setReallocationToast(null), 4000);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/70 bg-amber-500/20 px-3 py-1.5 text-xs font-bold text-amber-200 transition-colors hover:bg-amber-500/30"
                              >
                                ⚡ Reallocate from Lower Priority
                              </button>
                            )}

                            {unit.status === 'Dispatched' && (
                              <button
                                type="button"
                                onClick={() => updateResourceStatus(unit.id, 'On Scene')}
                                className="inline-flex items-center gap-1.5 rounded-md border border-amber-400/50 bg-amber-400/15 px-3 py-1 text-xs font-bold text-amber-300 transition-colors hover:bg-amber-400/25"
                              >
                                Mark On Scene
                              </button>
                            )}

                            {unit.status === 'On Scene' && (
                              <button
                                type="button"
                                onClick={() => updateResourceStatus(unit.id, 'Available')}
                                className="inline-flex items-center gap-1.5 rounded-md border border-emerald-400/50 bg-emerald-400/15 px-3 py-1 text-xs font-bold text-emerald-300 transition-colors hover:bg-emerald-400/25"
                              >
                                Release Unit
                              </button>
                            )}
                          </div>
                        </>
                      );
                    })()}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Bottom Row: Selected Incident Live Timeline + Live Command Radio Log */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Selected Incident Detail & Live Timeline */}
        <section aria-label="Selected incident timeline" className={`${panelClass} lg:col-span-5`}>
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-amber-400" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-white">
                {selectedIncident ? `${selectedIncident.id} Live Timeline` : 'Incident Timeline'}
              </h2>
            </div>
            {selectedIncident && (
              <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[11px] font-semibold text-slate-300">
                {selectedIncident.status}
              </span>
            )}
          </div>

          {selectedIncident ? (
            <div className="mt-3">
              <p className="text-xs font-semibold text-white">{selectedIncident.title}</p>
              <p className="mt-0.5 text-[11px] text-slate-400">{selectedIncident.location}</p>
              <ol className="relative ml-2 mt-4 max-h-40 space-y-3 overflow-y-auto border-l border-slate-700 pl-5 pr-1">
                {(selectedIncident.timeline || []).map((entry, idx) => {
                  const isLatest = idx === (selectedIncident.timeline || []).length - 1;
                  return (
                    <li key={`${entry.time}-${idx}`} className="relative text-xs">
                      <span
                        className={`absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full border ${
                          isLatest
                            ? 'border-amber-300 bg-amber-400 shadow-[0_0_10px_#fbbf24]'
                            : 'border-emerald-400 bg-emerald-500'
                        }`}
                      />
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-bold tabular-nums text-slate-300">
                          {entry.time}
                        </span>
                        <span className="text-slate-500">—</span>
                        <span className="font-medium text-white">{entry.event}</span>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          ) : (
            <p className="mt-4 text-xs text-slate-400">
              Select an incident from the triage queue to inspect its live timeline.
            </p>
          )}
        </section>

        {/* Live Command Radio Log */}
        <section aria-label="Live command radio log" className={`${panelClass} lg:col-span-7`}>
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-white">
              Live Command Radio Log
            </h2>
          </div>
          <span className="font-mono text-[11px] text-slate-400">
            CH-01 PUNE DISPATCH · {activityLogs.length} EVENTS
          </span>
        </div>

        <div className="mt-3 max-h-44 space-y-1.5 overflow-y-auto pr-1 font-mono text-xs">
          {activityLogs.map((entry) => {
            const levelStyle =
              entry.level === 'critical'
                ? 'text-red-400'
                : entry.level === 'dispatch'
                  ? 'text-sky-400'
                  : entry.level === 'success'
                    ? 'text-emerald-400'
                    : 'text-amber-300';
            return (
              <div
                key={entry.id}
                className={
                  isLiteMode
                    ? 'flex items-start gap-2 rounded border border-slate-700 px-2.5 py-1.5'
                    : 'flex items-start gap-2 rounded bg-slate-950/70 px-2.5 py-1.5'
                }
              >
                <span className="shrink-0 text-slate-500">
                  [{formatLogClock(entry.timestamp)}]
                </span>
                <span className={levelStyle}>{entry.message}</span>
              </div>
            );
          })}
          <div ref={logEndRef} />
        </div>
      </section>
      </div>

      {/* Photo Lightbox Modal */}
      {enlargedPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={enlargedPhoto.title}
          onClick={() => setEnlargedPhoto(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-2xl overflow-hidden rounded-xl border border-slate-700 bg-slate-900 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
              <p className="text-sm font-bold text-white">{enlargedPhoto.title}</p>
              <button
                type="button"
                onClick={() => setEnlargedPhoto(null)}
                aria-label="Close photo preview"
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={enlargedPhoto.src}
              alt={enlargedPhoto.title}
              className="max-h-[75vh] w-full object-contain bg-black"
            />
          </div>
        </div>
      )}
    </div>
  );
}
