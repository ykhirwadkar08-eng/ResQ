import { useEffect, useMemo, useState } from 'react';
import { MapContainer, Marker, Polyline, Popup, useMap } from 'react-leaflet';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Layers,
  Minus,
  Navigation,
  Plus,
  ShieldCheck,
  TrendingUp,
  Truck,
  Users,
  Zap,
} from 'lucide-react';
import { useCrisis } from '../../context/CrisisContext';
import {
  createIncidentIcon,
  createUnitIcon,
  createVehicleMarkerIcon,
  PUNE_CENTER,
} from '../../utils/mapHelpers';
import DarkTileLayer from '../DarkTileLayer';
import { getEffectiveThreat } from '../common/ThreatBadge';
import DemoControlPanel from './DemoControlPanel';

function formatTimeAgo(isoString) {
  const ts = Date.parse(isoString);
  if (Number.isNaN(ts)) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function MapControlBridge({ focusTarget, zoomDelta, resetNonce }) {
  const map = useMap();

  useEffect(() => {
    if (!focusTarget) return;
    map.flyTo([focusTarget.lat, focusTarget.lng], 14, { duration: 0.6 });
  }, [map, focusTarget]);

  useEffect(() => {
    if (!zoomDelta) return;
    if (zoomDelta.dir > 0) map.zoomIn();
    else map.zoomOut();
  }, [map, zoomDelta]);

  useEffect(() => {
    if (!resetNonce) return;
    map.flyTo(PUNE_CENTER, 12, { duration: 0.6 });
  }, [map, resetNonce]);

  return null;
}

export default function CommandDashboardView({
  searchQuery = '',
  disasterMode = false,
  onOpenIncident,
  onNavigate,
}) {
  const { incidents, resources, shelters, metrics, simulationState, isLiteMode } = useCrisis();
  const simDispatches = useMemo(() => simulationState?.dispatches || [], [simulationState?.dispatches]);
  const ambientPatrols = useMemo(() => simulationState?.ambientPatrols || [], [simulationState?.ambientPatrols]);
  const simDispatchResourceIds = useMemo(
    () =>
      new Set([
        ...simDispatches.map((d) => d.resourceId),
        ...ambientPatrols.map((p) => p.resourceId),
      ]),
    [simDispatches, ambientPatrols],
  );
  const [renderNow] = useState(() => Date.now());
  const [selectedId, setSelectedId] = useState(null);
  const [focusTarget, setFocusTarget] = useState(null);
  const [zoomDelta, setZoomDelta] = useState(null);
  const [resetNonce, setResetNonce] = useState(0);
  const [showTeams, setShowTeams] = useState(true);
  const [showResolved, setShowResolved] = useState(true);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const validIncidents = useMemo(
    () => incidents.filter((i) => i.status !== 'REJECTED'),
    [incidents],
  );

  const filteredIncidents = useMemo(() => {
    if (!normalizedQuery) return validIncidents;
    return validIncidents.filter(
      (i) =>
        i.incidentCode.toLowerCase().includes(normalizedQuery) ||
        i.title.toLowerCase().includes(normalizedQuery) ||
        i.location.toLowerCase().includes(normalizedQuery) ||
        i.category.toLowerCase().includes(normalizedQuery),
    );
  }, [validIncidents, normalizedQuery]);

  const mapIncidents = useMemo(
    () =>
      filteredIncidents.filter((i) => (showResolved ? true : i.status !== 'RESOLVED')),
    [filteredIncidents, showResolved],
  );

  const m = metrics || {
    totalReported: validIncidents.length,
    activeIncidents: validIncidents.filter((i) => i.status !== 'RESOLVED').length,
    criticalIncidents: 0,
    awaitingVerification: 0,
    unitsAvailable: resources.filter((r) => r.status === 'Available').length,
    unitsDeployed: resources.filter((r) => ['Deployed', 'On Scene'].includes(r.status)).length,
    availableShelterCapacity: 0,
    activeVolunteers: 0,
    incidentsResolved: validIncidents.filter((i) => i.status === 'RESOLVED').length,
    avgResponseMinutes: null,
  };

  const totalOccupied = useMemo(
    () => shelters.reduce((sum, s) => sum + s.currentOccupancy, 0),
    [shelters],
  );
  const totalShelterCap = useMemo(
    () => shelters.reduce((sum, s) => sum + s.totalCapacity, 0),
    [shelters],
  );

  const criticalCount = validIncidents.filter(
    (i) => i.status !== 'RESOLVED' && getEffectiveThreat(i).level === 'CRITICAL',
  ).length;
  const moderateHighCount = validIncidents.filter(
    (i) => i.status !== 'RESOLVED' && getEffectiveThreat(i).level !== 'CRITICAL',
  ).length;
  const resolvedCount = validIncidents.filter((i) => i.status === 'RESOLVED').length;

  // Resolution / Containment Donut
  const containmentCount = validIncidents.filter((i) =>
    ['RESOLVED', 'DISPATCHED', 'RESPONDING'].includes(i.status),
  ).length;
  const ratePct =
    validIncidents.length > 0
      ? Math.round((containmentCount / validIncidents.length) * 100)
      : 0;
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (ratePct / 100) * circumference;

  // DB-derived Incident Trends Area Chart
  const trendPoints = useMemo(() => {
    const buckets = [
      { label: '>4h', min: 4 * 3600_000, max: Infinity, count: 0 },
      { label: '2–4h', min: 2 * 3600_000, max: 4 * 3600_000, count: 0 },
      { label: '1–2h', min: 3600_000, max: 2 * 3600_000, count: 0 },
      { label: '30–60m', min: 1800_000, max: 3600_000, count: 0 },
      { label: '0–30m', min: 0, max: 1800_000, count: 0 },
    ];
    for (const inc of validIncidents) {
      const age = Math.max(0, renderNow - Date.parse(inc.createdAt));
      for (const b of buckets) {
        if (age >= b.min && age < b.max) {
          b.count += 1;
          break;
        }
      }
    }
    const maxVal = Math.max(4, ...buckets.map((b) => b.count + 1));
    const padX = 24;
    const usableW = 340 - padX * 2;
    const usableH = 96;
    return buckets.map((b, idx) => ({
      ...b,
      x: padX + (idx / (buckets.length - 1)) * usableW,
      y: 14 + usableH - (b.count / maxVal) * usableH,
    }));
  }, [validIncidents, renderNow]);

  const linePath = trendPoints
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${trendPoints[trendPoints.length - 1].x.toFixed(1)} 110 L ${trendPoints[0].x.toFixed(1)} 110 Z`;

  const resourceBars = useMemo(() => {
    const med = resources.filter((r) => r.category === 'Medical Resources');
    const medAvail = med.filter((r) => r.status === 'Available').length;
    const fire = resources.filter((r) => r.category === 'Fire and Rescue');
    const fireAvail = fire.filter((r) => r.status === 'Available').length;
    const shelterPct =
      totalShelterCap > 0
        ? Math.round((m.availableShelterCapacity / totalShelterCap) * 100)
        : 0;

    return [
      {
        label: 'Medical Units',
        value: `${medAvail} / ${med.length} Available`,
        pct: med.length > 0 ? Math.round((medAvail / med.length) * 100) : 0,
        grad: 'from-emerald-400 to-cyan-400',
      },
      {
        label: 'Fire & Rescue',
        value: `${fireAvail} / ${fire.length} Available`,
        pct: fire.length > 0 ? Math.round((fireAvail / fire.length) * 100) : 0,
        grad: 'from-sky-400 to-blue-500',
      },
      {
        label: 'Shelter Capacity',
        value: `${shelterPct}% Open`,
        pct: shelterPct,
        grad: 'from-violet-400 to-indigo-500',
      },
    ];
  }, [resources, totalShelterCap, m.availableShelterCapacity]);

  const glassCard =
    'rounded-2xl border border-slate-700/45 bg-[#0b1630]/90 shadow-xl shadow-black/30 backdrop-blur-md';

  return (
    <div className="space-y-5">
      {/* Row 1: 4 Gradient KPI Cards matching RESQ-AI Mockup */}
      <section aria-label="Emergency command telemetry" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div
          className={`rounded-2xl border bg-gradient-to-br from-rose-950/85 via-[#2a1224] to-[#0f172a] p-4 shadow-lg ${
            disasterMode ? 'border-red-500/80 ring-1 ring-red-500/40' : 'border-red-500/30'
          }`}
        >
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-red-400/30 bg-red-500/20 text-red-400">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-300">Active Incidents</p>
              <p className="mt-0.5 text-3xl font-extrabold text-white">{m.activeIncidents}</p>
              <p className="mt-0.5 text-xs font-semibold text-red-400">
                ↑ {m.criticalIncidents} Critical · {m.awaitingVerification} Unverified
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-blue-500/30 bg-gradient-to-br from-blue-950/85 via-[#112248] to-[#0f172a] p-4 shadow-lg">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-blue-400/30 bg-blue-500/20 text-blue-300">
              <Users className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-300">Response Resources</p>
              <p className="mt-0.5 text-3xl font-extrabold text-white">{resources.length}</p>
              <p className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {m.unitsDeployed} Deployed · {m.unitsAvailable} Ready
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-950/85 via-[#0d2d30] to-[#0f172a] p-4 shadow-lg">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-emerald-400/30 bg-emerald-500/20 text-emerald-300">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-300">People Assisted</p>
              <p className="mt-0.5 text-3xl font-extrabold text-white">
                {totalOccupied.toLocaleString()}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-emerald-400">
                ↑ {m.availableShelterCapacity.toLocaleString()} Beds open · {m.activeVolunteers} Volunteers
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-violet-500/30 bg-gradient-to-br from-violet-950/85 via-[#22174a] to-[#0f172a] p-4 shadow-lg">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-violet-400/30 bg-violet-500/20 text-violet-300">
              <Zap className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-300">Avg. Response Time</p>
              <p className="mt-0.5 text-3xl font-extrabold text-white">
                {m.avgResponseMinutes !== null ? `${m.avgResponseMinutes} min` : 'N/A'}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-sky-400">
                {m.incidentsResolved} Resolved of {m.totalReported} Total
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Row 1.5: Simulated Live Dispatch Demo Control Panel */}
      <DemoControlPanel compact />

      {/* Row 2: Live Incident Map (8 cols) + Live Incident Feed (4 cols) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className={`${glassCard} flex flex-col p-4 lg:col-span-8`}>
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-blue-400" />
              <h2 className="text-sm font-bold text-white sm:text-base">Live Incident Map</h2>
            </div>
            {normalizedQuery && (
              <span className="rounded-full border border-blue-500/40 bg-blue-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-blue-300">
                Filtered: {filteredIncidents.length}
              </span>
            )}
          </div>

          {isLiteMode ? (
            <div className="rounded-xl border border-slate-700 bg-slate-950 p-4 text-xs text-amber-300">
              Lite Mode active — Map tiles disabled. Active incidents: {m.activeIncidents}.
            </div>
          ) : (
            <div className="relative h-[350px] w-full overflow-hidden rounded-xl border border-slate-700/50 sm:h-[375px]">
              <MapContainer
                center={PUNE_CENTER}
                zoom={12}
                zoomControl={false}
                scrollWheelZoom
                className="h-full w-full"
              >
                <DarkTileLayer />
                <MapControlBridge
                  focusTarget={focusTarget}
                  zoomDelta={zoomDelta}
                  resetNonce={resetNonce}
                />

                {mapIncidents.map((inc) => {
                  const threat = getEffectiveThreat(inc);
                  return (
                    <Marker
                      key={inc.id}
                      position={[inc.lat, inc.lng]}
                      icon={createIncidentIcon(
                        threat.level,
                        selectedId === inc.id,
                        inc.status,
                      )}
                      eventHandlers={{
                        click: () => setSelectedId(inc.id),
                      }}
                    >
                      <Popup>
                        <div className="min-w-[190px] text-xs">
                          <p className="font-bold text-slate-900">
                            {inc.incidentCode} · {threat.level} {inc.category}
                          </p>
                          <p className="font-semibold text-slate-800">{inc.title}</p>
                          <p className="text-slate-600">{inc.location} · {inc.status}</p>
                          <button
                            type="button"
                            onClick={() => onOpenIncident?.(inc.id)}
                            className="mt-1.5 w-full rounded bg-blue-600 px-2 py-1 font-bold text-white"
                          >
                            Open Details
                          </button>
                        </div>
                      </Popup>
                    </Marker>
                  );
                })}

                {showTeams &&
                  simDispatches.map((d) =>
                    Array.isArray(d.routeCoords) && d.routeCoords.length >= 2 ? (
                      <Polyline
                        key={`dash-route-${d.id}`}
                        positions={d.routeCoords}
                        pathOptions={{
                          color: d.vehicleRole === 'FIRE_ENGINE' ? '#ef4444' : '#38bdf8',
                          weight: 3,
                          opacity: 0.85,
                        }}
                      />
                    ) : null,
                  )}

                {showTeams &&
                  simDispatches.map((d) => (
                    <Marker
                      key={`dash-sim-${d.id}`}
                      position={[d.currentLat, d.currentLng]}
                      icon={createVehicleMarkerIcon(d)}
                    >
                      <Popup>
                        <div className="min-w-[200px] space-y-1 text-xs">
                          <p className="font-bold text-slate-900">
                            {d.unitCode} · {d.vehicleStatus}
                          </p>
                          <p className="text-slate-700">{d.resourceType}</p>
                          <p className="font-semibold text-slate-800">
                            Assigned: {d.incidentCode} → {d.incidentLocation}
                          </p>
                          <p className="font-semibold text-blue-700">
                            Simulated ETA: {d.simulatedEtaMinutes} min ({d.progressPct}%)
                          </p>
                          <p className="text-[10px] font-bold text-amber-700">
                            SIMULATED MOVEMENT — DEMO MODE
                          </p>
                        </div>
                      </Popup>
                    </Marker>
                  ))}

                {showTeams &&
                  ambientPatrols.map((p) => (
                    <Marker
                      key={`dash-patrol-${p.id}`}
                      position={[p.currentLat, p.currentLng]}
                      icon={createVehicleMarkerIcon(p)}
                    >
                      <Popup>
                        <div className="min-w-[190px] space-y-1 text-xs">
                          <p className="font-bold text-slate-900">
                            {p.unitCode} · PATROL / STANDBY
                          </p>
                          <p className="text-slate-700">{p.resourceType}</p>
                          <p className="text-slate-600">Base: {p.stationName}</p>
                          <p className="text-[10px] font-bold text-amber-700">
                            AMBIENT PATROL — DEMO SHOW
                          </p>
                        </div>
                      </Popup>
                    </Marker>
                  ))}

                {showTeams &&
                  resources
                    .filter((u) => !simDispatchResourceIds.has(u.id))
                    .map((unit) => (
                      <Marker
                        key={unit.id}
                        position={[unit.lat, unit.lng]}
                        icon={createUnitIcon(unit.resourceCode, unit.status)}
                      >
                      <Popup>
                        <div className="text-xs">
                          <p className="font-bold text-blue-700">
                            {unit.resourceCode} ({unit.category})
                          </p>
                          <p className="text-slate-700">{unit.location}</p>
                          <p className="font-medium text-slate-900">Status: {unit.status}</p>
                        </div>
                      </Popup>
                    </Marker>
                  ))}
              </MapContainer>

              {/* Floating Right Map Controls */}
              <div className="pointer-events-auto absolute right-3 top-3 z-[400] flex flex-col gap-1.5">
                <button
                  type="button"
                  title="Toggle units layer"
                  onClick={() => setShowTeams((v) => !v)}
                  className={`flex h-8 w-8 items-center justify-center rounded-lg border backdrop-blur-md ${
                    showTeams
                      ? 'border-blue-400/50 bg-blue-600/80 text-white'
                      : 'border-slate-600/60 bg-slate-900/85 text-slate-300'
                  }`}
                >
                  <Layers className="h-4 w-4" />
                </button>
                <div className="flex flex-col overflow-hidden rounded-lg border border-slate-600/60 bg-slate-900/85 backdrop-blur-md">
                  <button
                    type="button"
                    aria-label="Zoom in"
                    onClick={() => setZoomDelta({ dir: 1, nonce: Date.now() })}
                    className="flex h-8 w-8 items-center justify-center border-b border-slate-700/70 text-slate-200 hover:bg-slate-800"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Zoom out"
                    onClick={() => setZoomDelta({ dir: -1, nonce: Date.now() })}
                    className="flex h-8 w-8 items-center justify-center text-slate-200 hover:bg-slate-800"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                </div>
                <button
                  type="button"
                  title="Recenter Pune overview"
                  onClick={() => setResetNonce((n) => n + 1)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-600/60 bg-slate-900/85 text-slate-200 backdrop-blur-md hover:bg-slate-800"
                >
                  <Navigation className="h-4 w-4" />
                </button>
              </div>

              {/* Floating Bottom-Left Legend Pill */}
              <div className="pointer-events-auto absolute bottom-3 left-3 z-[400] flex flex-wrap items-center gap-3 rounded-xl border border-slate-700/70 bg-slate-950/85 px-3 py-1.5 text-[11px] font-semibold text-slate-200 backdrop-blur-md">
                <span className="inline-flex items-center gap-1.5">
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-black text-white">!</span>
                  Critical ({criticalCount})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-amber-500 text-[9px] font-black text-white">▲</span>
                  Moderate/High ({moderateHighCount})
                </span>
                <button
                  type="button"
                  onClick={() => setShowResolved((v) => !v)}
                  className={`inline-flex items-center gap-1.5 ${showResolved ? 'opacity-100' : 'opacity-45'}`}
                >
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-[11px] font-black text-white">+</span>
                  Resolved ({resolvedCount})
                </button>
                <button
                  type="button"
                  onClick={() => setShowTeams((v) => !v)}
                  className={`inline-flex items-center gap-1.5 ${showTeams ? 'opacity-100' : 'opacity-45'}`}
                >
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-blue-600 text-white">
                    <Truck className="h-2.5 w-2.5" />
                  </span>
                  Units ({resources.length})
                </button>
              </div>
            </div>
          )}
        </section>

      {/* Row 1.5: Simulated Live Dispatch Demo Control Panel */}
      <DemoControlPanel compact />

        {/* Live Incident Feed */}
        <section className={`${glassCard} flex flex-col p-4 lg:col-span-4`}>
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-sky-400" />
              <h2 className="text-sm font-bold text-white sm:text-base">Live Incident Feed</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('incidents')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-400 hover:text-blue-300"
            >
              <span>View All</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto pr-1" style={{ maxHeight: 375 }}>
            {filteredIncidents.map((inc) => {
              const isResolved = inc.status === 'RESOLVED';
              const threat = getEffectiveThreat(inc);
              const isCritical = threat.level === 'CRITICAL' && !isResolved;
              const active = selectedId === inc.id;

              const circle = isResolved
                ? 'bg-emerald-500 text-white'
                : isCritical
                  ? 'bg-red-500 text-white'
                  : 'bg-amber-500 text-slate-950';

              const pill = isResolved
                ? 'border-emerald-500/40 bg-emerald-500/20 text-emerald-300'
                : isCritical
                  ? 'border-red-500/40 bg-red-500/20 text-red-300'
                  : 'border-amber-500/40 bg-amber-500/20 text-amber-300';

              return (
                <button
                  key={inc.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(inc.id);
                    setFocusTarget({ lat: inc.lat, lng: inc.lng, nonce: Date.now() });
                  }}
                  onDoubleClick={() => onOpenIncident?.(inc.id)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-all ${
                    active
                      ? 'border-blue-400/70 bg-blue-950/50 ring-1 ring-blue-400/40'
                      : 'border-slate-800/90 bg-slate-900/55 hover:border-slate-700'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-black ${circle}`}
                    >
                      {isResolved ? '✓' : isCritical ? '!' : '▲'}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-white sm:text-sm">
                        {inc.title}
                      </p>
                      <p className="truncate text-[11px] text-slate-400">
                        {inc.incidentCode} · {inc.location}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="text-[11px] text-slate-400">
                      {formatTimeAgo(inc.createdAt)}
                    </span>
                    <span className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${pill}`}>
                      {isResolved ? 'Resolved' : threat.level}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

      {/* Row 1.5: Simulated Live Dispatch Demo Control Panel */}
      <DemoControlPanel compact />
      </div>

      {/* Row 3: Response Metrics Donut | Incident Trends Area Chart | Resource Status */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <section className={`${glassCard} p-4`}>
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-blue-400" />
              <h2 className="text-sm font-bold text-white">Response Metrics</h2>
            </div>
            <span className="text-[11px] text-slate-400">Live DB</span>
          </div>

          <div className="mt-4 flex items-center gap-4">
            <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
              <svg className="h-full w-full -rotate-90" viewBox="0 0 100 100">
                <defs>
                  <linearGradient id="cmdDonutGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#38bdf8" />
                    <stop offset="100%" stopColor="#2563eb" />
                  </linearGradient>
                </defs>
                <circle cx="50" cy="50" r={radius} fill="none" stroke="#1e293b" strokeWidth="10" />
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke="url(#cmdDonutGrad)"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-xl font-extrabold text-white">{ratePct}%</span>
                <span className="text-[10px] leading-tight text-slate-400">
                  Response
                  <br />
                  Rate
                </span>
              </div>
            </div>

            <div className="flex-1 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="inline-flex items-center gap-1.5 text-slate-300">
                  <AlertTriangle className="h-3.5 w-3.5 text-red-400" /> Handled
                </span>
                <span className="font-mono font-bold text-white">{m.totalReported}</span>
              </div>
              <div className="flex justify-between">
                <span className="inline-flex items-center gap-1.5 text-slate-300">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> Resolved
                </span>
                <span className="font-mono font-bold text-white">{m.incidentsResolved}</span>
              </div>
              <div className="flex justify-between">
                <span className="inline-flex items-center gap-1.5 text-slate-300">
                  <Clock className="h-3.5 w-3.5 text-amber-400" /> Unverified
                </span>
                <span className="font-mono font-bold text-white">{m.awaitingVerification}</span>
              </div>
              <div className="flex justify-between">
                <span className="inline-flex items-center gap-1.5 text-slate-300">
                  <Users className="h-3.5 w-3.5 text-sky-400" /> Volunteers
                </span>
                <span className="font-mono font-bold text-white">{m.activeVolunteers}</span>
              </div>
            </div>
          </div>
        </section>

      {/* Row 1.5: Simulated Live Dispatch Demo Control Panel */}
      <DemoControlPanel compact />

        <section className={`${glassCard} p-4`}>
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-sky-400" />
              <h2 className="text-sm font-bold text-white">Incident Trends</h2>
            </div>
            <span className="text-[11px] text-slate-400">By Recency</span>
          </div>

          <div className="mt-3">
            <svg viewBox="0 0 340 135" className="h-36 w-full overflow-visible">
              <defs>
                <linearGradient id="cmdTrendArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.38" />
                  <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              <path d={areaPath} fill="url(#cmdTrendArea)" />
              <path
                d={linePath}
                fill="none"
                stroke="#38bdf8"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {trendPoints.map((pt) => (
                <g key={pt.label}>
                  <circle cx={pt.x} cy={pt.y} r="3.5" fill="#ffffff" stroke="#38bdf8" strokeWidth="2" />
                  <text x={pt.x} y="128" textAnchor="middle" fill="#94a3b8" fontSize="9.5">
                    {pt.label}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        </section>

      {/* Row 1.5: Simulated Live Dispatch Demo Control Panel */}
      <DemoControlPanel compact />

        <section className={`${glassCard} p-4`}>
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
            <div className="flex items-center gap-2">
              <Truck className="h-4 w-4 text-sky-400" />
              <h2 className="text-sm font-bold text-white">Resource Status</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('resources')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-400 hover:text-blue-300"
            >
              <span>View All</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-4 space-y-4">
            {resourceBars.map((item) => (
              <div key={item.label} className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="font-semibold text-slate-200">{item.label}</span>
                  <span className="font-mono text-[11px] font-semibold text-slate-300">
                    {item.value}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800/90">
                  <div
                    className={`h-full rounded-full bg-gradient-to-r ${item.grad}`}
                    style={{ width: `${item.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

      {/* Row 1.5: Simulated Live Dispatch Demo Control Panel */}
      <DemoControlPanel compact />
      </div>
    </div>
  );
}
