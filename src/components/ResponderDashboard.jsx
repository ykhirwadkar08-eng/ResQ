import { useMemo, useState } from 'react';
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

export default function ResponderDashboard() {
  const {
    incidents,
    resources,
    shelters,
    isLiteMode,
    updateIncidentStatus,
    updateIncidentPriority,
    assignResourceToIncident,
    updateResourceStatus,
  } = useCrisis();

  const [triageFilter, setTriageFilter] = useState('All Active');
  const [unitFilter, setUnitFilter] = useState('All Units');
  const [selectedIncidentId, setSelectedIncidentId] = useState(() => {
    const firstActive = incidents.find((inc) => inc.status !== 'Resolved');
    return firstActive?.id || incidents[0]?.id || '';
  });
  const [enlargedPhoto, setEnlargedPhoto] = useState(null);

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

  const cardClass = isLiteMode
    ? 'rounded-lg border-2 border-white bg-black p-4'
    : 'rounded-xl border border-slate-800 bg-slate-900 p-4 shadow-lg shadow-black/25';

  const panelClass = isLiteMode
    ? 'rounded-lg border-2 border-white bg-black p-5'
    : 'rounded-xl border border-slate-800 bg-slate-900 p-5 shadow-lg shadow-black/30';

  return (
    <div className="space-y-6">
      {/* 1. Top Command KPI Strip (4 Cards) */}
      <section aria-label="Command KPI strip" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className={cardClass}>
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-400">
            <span>Active Incidents</span>
            <Siren className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-3xl font-bold text-white">{activeIncidents.length}</span>
            <span className="text-xs text-slate-400">
              {incidents.length - activeIncidents.length} Resolved
            </span>
          </div>
        </div>

        <div
          className={`${cardClass} ${
            criticalActiveCount > 0
              ? isLiteMode
                ? 'border-red-500'
                : 'border-red-500/80 ring-1 ring-red-500/40 animate-pulse'
              : ''
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-400">
            <span>Critical Alerts</span>
            <AlertTriangle className="h-4 w-4 text-red-500" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-3xl font-bold text-red-400">{criticalActiveCount}</span>
            <span className="text-xs font-medium text-red-400">
              {criticalActiveCount > 0 ? 'Immediate Action' : 'All Clear'}
            </span>
          </div>
        </div>

        <div className={cardClass}>
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-400">
            <span>Fleet Readiness</span>
            <Truck className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-xl font-bold text-white sm:text-2xl">
              {availableUnitsCount} / {resources.length} Units Available
            </span>
          </div>
        </div>

        <div className={cardClass}>
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-400">
            <span>Total Shelter Beds Open</span>
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-3xl font-bold text-emerald-400">{totalOpenBeds}</span>
            <span className="text-xs text-slate-400">{shelters.length} Relief Hubs</span>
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
                    className={`cursor-pointer rounded-xl border p-4 transition-all ${
                      isSelected
                        ? isLiteMode
                          ? 'border-2 border-amber-400 bg-black ring-2 ring-amber-400'
                          : 'border-amber-400/80 bg-slate-950/90 ring-2 ring-amber-400/60'
                        : isLiteMode
                          ? 'border border-white bg-black hover:border-amber-400'
                          : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-white">
                            {inc.id}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold ${typeMeta.badge}`}
                          >
                            <TypeIcon className="h-3 w-3" />
                            {inc.type}
                          </span>
                          <span className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                            {inc.status}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                            <Clock className="h-3 w-3" />
                            {formatRelativeTime(inc.timestamp)}
                          </span>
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
                  className={`rounded-lg border p-3.5 transition-all ${
                    isNearestMatch
                      ? isLiteMode
                        ? 'border-2 border-emerald-400 bg-black'
                        : 'border-emerald-400/70 bg-emerald-950/20 shadow-[0_0_18px_rgba(16,185,129,0.18)]'
                      : isLiteMode
                        ? 'border border-white bg-black'
                        : 'border-slate-800 bg-slate-950/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-white">
                          {unit.unitCode}
                        </span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-medium text-slate-300">
                          {unit.type}
                        </span>
                        {isNearestMatch && unit.distanceKm !== null && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/60 bg-emerald-400/20 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                            <Sparkles className="h-3 w-3" />
                            ★ Nearest Match ({unit.distanceKm.toFixed(1)} km)
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-400">{unit.stationName}</p>
                    </div>

                    <div className="flex flex-col items-end gap-1">
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-bold ${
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
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-400">
                          <Navigation className="h-3 w-3" />
                          {unit.distanceKm.toFixed(1)} km
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Unit Action Row */}
                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5">
                    <span className="text-[11px] text-slate-400">
                      {unit.assignedIncidentId
                        ? `Assigned to ${unit.assignedIncidentId}`
                        : 'Standing by at base'}
                    </span>

                    {canDispatch && (
                      <button
                        type="button"
                        onClick={() =>
                          assignResourceToIncident(unit.id, selectedIncident.id)
                        }
                        className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-1 text-xs font-bold text-white transition-colors hover:bg-red-500"
                      >
                        Dispatch to {selectedIncident.id}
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
                </div>
              );
            })}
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
