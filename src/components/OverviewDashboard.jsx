import { useEffect, useMemo, useState } from 'react';
import { MapContainer, Marker, Popup, useMap } from 'react-leaflet';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronDown,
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
import { useCrisis } from '../context/CrisisContext';
import DarkTileLayer from './DarkTileLayer';
import { SilkPageBackdrop } from './MotionPrimitives';
import {
  createIncidentIcon,
  createUnitIcon,
  PUNE_CENTER,
} from '../utils/mapHelpers';

const TREND_SERIES = {
  '7d': [
    { label: 'Mon', count: 16 },
    { label: 'Tue', count: 26 },
    { label: 'Wed', count: 22 },
    { label: 'Thu', count: 34 },
    { label: 'Fri', count: 44 },
    { label: 'Sat', count: 29 },
    { label: 'Sun', count: 34 },
  ],
  '24h': [
    { label: '00h', count: 6 },
    { label: '04h', count: 9 },
    { label: '08h', count: 14 },
    { label: '12h', count: 21 },
    { label: '16h', count: 18 },
    { label: '20h', count: 24 },
    { label: 'Now', count: 19 },
  ],
};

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

function DashboardMapController({ focusTarget, zoomDelta, resetNonce }) {
  const map = useMap();

  useEffect(() => {
    if (!focusTarget) return;
    map.flyTo([focusTarget.lat, focusTarget.lng], 14, { duration: 0.6 });
  }, [map, focusTarget]);

  useEffect(() => {
    if (!zoomDelta) return;
    if (zoomDelta.dir > 0) {
      map.zoomIn();
    } else {
      map.zoomOut();
    }
  }, [map, zoomDelta]);

  useEffect(() => {
    if (!resetNonce) return;
    map.flyTo(PUNE_CENTER, 12, { duration: 0.6 });
  }, [map, resetNonce]);

  return null;
}

/** Primary RESQ-AI Emergency Response Dashboard matching the tactical command layout. */
export default function OverviewDashboard({ searchQuery = '', onNavigate, disasterMode }) {
  const { incidents, resources, shelters, isLiteMode } = useCrisis();

  const [selectedIncidentId, setSelectedIncidentId] = useState(null);
  const [focusTarget, setFocusTarget] = useState(null);
  const [zoomDelta, setZoomDelta] = useState(null);
  const [resetNonce, setResetNonce] = useState(0);
  const [showTeamsLayer, setShowTeamsLayer] = useState(true);
  const [showResolvedLayer, setShowResolvedLayer] = useState(true);
  const [metricsWindow, setMetricsWindow] = useState('24h');
  const [trendWindow, setTrendWindow] = useState('7d');
  const [hoveredTrendIdx, setHoveredTrendIdx] = useState(null);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredIncidents = useMemo(() => {
    if (!normalizedQuery) return incidents;
    return incidents.filter(
      (inc) =>
        inc.title.toLowerCase().includes(normalizedQuery) ||
        inc.location.toLowerCase().includes(normalizedQuery) ||
        inc.type.toLowerCase().includes(normalizedQuery) ||
        inc.id.toLowerCase().includes(normalizedQuery) ||
        inc.priority.toLowerCase().includes(normalizedQuery),
    );
  }, [incidents, normalizedQuery]);

  const mapIncidents = useMemo(
    () =>
      filteredIncidents.filter((inc) =>
        showResolvedLayer ? true : inc.status !== 'Resolved',
      ),
    [filteredIncidents, showResolvedLayer],
  );

  // KPI calculations derived live from CrisisContext
  const activeIncidents = useMemo(
    () => incidents.filter((inc) => inc.status !== 'Resolved'),
    [incidents],
  );
  const criticalCount = useMemo(
    () => activeIncidents.filter((inc) => inc.priority === 'Critical').length,
    [activeIncidents],
  );
  const moderateHighCount = useMemo(
    () => activeIncidents.filter((inc) => inc.priority !== 'Critical').length,
    [activeIncidents],
  );
  const resolvedCount = useMemo(
    () => incidents.filter((inc) => inc.status === 'Resolved').length,
    [incidents],
  );
  const deployedUnitsCount = useMemo(
    () => resources.filter((res) => res.status !== 'Available').length,
    [resources],
  );
  const totalOccupied = useMemo(
    () => shelters.reduce((sum, s) => sum + s.currentOccupancy, 0),
    [shelters],
  );
  const totalCapacity = useMemo(
    () => shelters.reduce((sum, s) => sum + s.totalCapacity, 0),
    [shelters],
  );
  const openBeds = Math.max(0, totalCapacity - totalOccupied);

  const avgResponseMin = useMemo(() => {
    const dispatchedRatio =
      activeIncidents.length > 0
        ? activeIncidents.filter((i) => i.assignedUnitIds.length > 0).length /
          activeIncidents.length
        : 1;
    return (7.8 - dispatchedRatio * 2.1).toFixed(1);
  }, [activeIncidents]);

  // Response Metrics Donut values
  const metricsSummary = useMemo(() => {
    const handled = incidents.length;
    const containmentCount = incidents.filter(
      (inc) => inc.status === 'Resolved' || inc.status === 'Dispatched',
    ).length;
    const baseRate =
      metricsWindow === '24h'
        ? handled > 0
          ? Math.round((containmentCount / handled) * 100)
          : 0
        : handled > 0
          ? Math.round(((resolvedCount + containmentCount) / (handled * 2)) * 100)
          : 0;
    return {
      ratePct: Math.min(99, Math.max(12, baseRate)),
      handled,
      resolved: resolvedCount,
      avgResolution: metricsWindow === '24h' ? '18.2 min' : '21.4 min',
      assisted: totalOccupied,
    };
  }, [incidents, metricsWindow, resolvedCount, totalOccupied]);

  // Resource Status rows
  const resourceBars = useMemo(() => {
    const groupStats = (type, label, icon, barGradient) => {
      const list = resources.filter((r) => r.type === type);
      const avail = list.filter((r) => r.status === 'Available').length;
      const deployed = list.length - avail;
      const pct = list.length > 0 ? Math.round((avail / list.length) * 100) : 0;
      return {
        label,
        icon,
        valueText:
          type === 'Rescue Squad'
            ? `${deployed} / ${list.length} Deployed`
            : `${avail} / ${list.length} Available`,
        pct: type === 'Rescue Squad' && list.length > 0 ? Math.max(25, Math.round((deployed / list.length) * 100)) : pct,
        barGradient,
      };
    };

    const shelterPct =
      totalCapacity > 0 ? Math.round((openBeds / totalCapacity) * 100) : 0;

    return [
      groupStats(
        'Ambulance',
        'Ambulances',
        Truck,
        'from-emerald-400 to-cyan-400',
      ),
      groupStats(
        'Rescue Squad',
        'Rescue Teams',
        Users,
        'from-sky-400 to-blue-500',
      ),
      {
        label: 'Shelter Capacity',
        icon: ShieldCheck,
        valueText: `${shelterPct}% Available`,
        pct: shelterPct,
        barGradient: 'from-violet-400 to-indigo-500',
      },
    ];
  }, [resources, totalCapacity, openBeds]);

  // SVG Trend chart path points
  const trendData = TREND_SERIES[trendWindow];
  const chartPoints = useMemo(() => {
    const width = 340;
    const height = 135;
    const padX = 24;
    const padTop = 14;
    const padBottom = 24;
    const usableW = width - padX * 2;
    const usableH = height - padTop - padBottom;
    const maxVal = 50;

    return trendData.map((pt, idx) => {
      const x = padX + (idx / (trendData.length - 1)) * usableW;
      const y = padTop + usableH - (pt.count / maxVal) * usableH;
      return { ...pt, x, y };
    });
  }, [trendData]);

  const linePath = chartPoints
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${chartPoints[chartPoints.length - 1].x.toFixed(1)} 111 L ${chartPoints[0].x.toFixed(1)} 111 Z`;

  const handleSelectFeedIncident = (inc) => {
    setSelectedIncidentId(inc.id);
    setFocusTarget({ lat: inc.lat, lng: inc.lng, nonce: Date.now() });
  };

  const glassCard =
    'rounded-2xl border border-slate-700/45 bg-[#0b1630]/90 shadow-xl shadow-black/30 backdrop-blur-md';

  // Donut math
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset =
    circumference - (metricsSummary.ratePct / 100) * circumference;

  return (
    <div className="relative space-y-5">
      <SilkPageBackdrop isLiteMode={isLiteMode} />
      {/* 1. Top 4 Gradient KPI Stat Cards */}
      <section
        aria-label="Key emergency telemetry"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {/* Active Incidents */}
        <div
          className={`relative overflow-hidden rounded-2xl border bg-gradient-to-br from-rose-950/85 via-[#2a1224] to-[#0f172a] p-4 shadow-lg shadow-black/30 ${
            disasterMode
              ? 'border-red-500/80 ring-1 ring-red-500/50'
              : 'border-red-500/30'
          }`}
        >
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-red-400/30 bg-red-500/20 text-red-400">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-300">Active Incidents</p>
              <p className="mt-0.5 text-3xl font-extrabold tracking-tight text-white">
                {activeIncidents.length}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-red-400">
                ↑ {criticalCount} Critical active
              </p>
            </div>
          </div>
        </div>

        {/* Response Teams */}
        <div className="relative overflow-hidden rounded-2xl border border-blue-500/30 bg-gradient-to-br from-blue-950/85 via-[#112248] to-[#0f172a] p-4 shadow-lg shadow-black/30">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-blue-400/30 bg-blue-500/20 text-blue-300">
              <Users className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-300">Response Teams</p>
              <p className="mt-0.5 text-3xl font-extrabold tracking-tight text-white">
                {resources.length}
              </p>
              <p className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {deployedUnitsCount} Deployed
              </p>
            </div>
          </div>
        </div>

        {/* People Assisted */}
        <div className="relative overflow-hidden rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-950/85 via-[#0d2d30] to-[#0f172a] p-4 shadow-lg shadow-black/30">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-emerald-400/30 bg-emerald-500/20 text-emerald-300">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-300">People Assisted</p>
              <p className="mt-0.5 text-3xl font-extrabold tracking-tight text-white">
                {totalOccupied.toLocaleString()}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-emerald-400">
                ↑ {openBeds.toLocaleString()} Shelter beds open
              </p>
            </div>
          </div>
        </div>

        {/* Avg Response Time */}
        <div className="relative overflow-hidden rounded-2xl border border-violet-500/30 bg-gradient-to-br from-violet-950/85 via-[#22174a] to-[#0f172a] p-4 shadow-lg shadow-black/30">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-violet-400/30 bg-violet-500/20 text-violet-300">
              <Zap className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-300">Avg. Response Time</p>
              <p className="mt-0.5 text-3xl font-extrabold tracking-tight text-white">
                {avgResponseMin} min
              </p>
              <p className="mt-0.5 text-xs font-semibold text-sky-400">
                ↓ -32% vs baseline
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Middle Split: Live Incident Map (Left 8 cols) + Live Incident Feed (Right 4 cols) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Live Incident Map */}
        <section className={`${glassCard} flex flex-col p-4 lg:col-span-8`}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-blue-400" />
              <h2 className="text-sm font-bold text-white sm:text-base">
                Live Incident Map
              </h2>
            </div>
            {normalizedQuery && (
              <span className="rounded-full border border-blue-500/40 bg-blue-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-blue-300">
                Filtered: {filteredIncidents.length} match(es)
              </span>
            )}
          </div>

          {isLiteMode ? (
            <div className="flex flex-1 flex-col justify-center rounded-xl border border-slate-700/60 bg-slate-950/70 p-4 text-xs text-slate-300">
              <p className="font-semibold text-amber-300">
                Lite Bandwidth Mode active — Map tiles disabled.
              </p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {mapIncidents.map((inc) => (
                  <div
                    key={inc.id}
                    className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5"
                  >
                    <p className="font-bold text-white">
                      {inc.id} · {inc.priority}
                    </p>
                    <p className="text-slate-400">
                      {inc.location} ({inc.lat}, {inc.lng})
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="relative h-[340px] w-full overflow-hidden rounded-xl border border-slate-700/50 sm:h-[370px]">
              <MapContainer
                center={PUNE_CENTER}
                zoom={12}
                zoomControl={false}
                scrollWheelZoom
                className="h-full w-full"
              >
                <DarkTileLayer />
                <DashboardMapController
                  focusTarget={focusTarget}
                  zoomDelta={zoomDelta}
                  resetNonce={resetNonce}
                />

                {mapIncidents.map((inc) => (
                  <Marker
                    key={inc.id}
                    position={[inc.lat, inc.lng]}
                    icon={createIncidentIcon(
                      inc.priority,
                      selectedIncidentId === inc.id,
                      inc.status,
                    )}
                    eventHandlers={{
                      click: () => setSelectedIncidentId(inc.id),
                    }}
                  >
                    <Popup>
                      <div className="min-w-[190px] text-xs">
                        <p className="font-bold text-slate-900">
                          {inc.id} · {inc.priority} {inc.type}
                        </p>
                        <p className="mt-0.5 font-semibold text-slate-800">{inc.title}</p>
                        <p className="mt-0.5 text-slate-600">{inc.location}</p>
                        <p className="mt-1 font-medium text-slate-800">
                          Status: {inc.status}
                        </p>
                      </div>
                    </Popup>
                  </Marker>
                ))}

                {showTeamsLayer &&
                  resources.map((unit) => (
                    <Marker
                      key={unit.id}
                      position={[unit.lat, unit.lng]}
                      icon={createUnitIcon(unit.unitCode, unit.status)}
                    >
                      <Popup>
                        <div className="text-xs">
                          <p className="font-bold text-blue-700">
                            {unit.unitCode} ({unit.type})
                          </p>
                          <p className="text-slate-700">{unit.stationName}</p>
                          <p className="mt-1 font-medium text-slate-900">
                            Status: {unit.status}
                          </p>
                        </div>
                      </Popup>
                    </Marker>
                  ))}
              </MapContainer>

              {/* Floating Right Map Controls */}
              <div className="pointer-events-auto absolute right-3 top-3 z-[400] flex flex-col gap-1.5">
                <button
                  type="button"
                  title="Toggle response teams layer"
                  onClick={() => setShowTeamsLayer((v) => !v)}
                  className={`flex h-8 w-8 items-center justify-center rounded-lg border backdrop-blur-md transition-colors ${
                    showTeamsLayer
                      ? 'border-blue-400/50 bg-blue-600/80 text-white'
                      : 'border-slate-600/60 bg-slate-900/85 text-slate-300 hover:text-white'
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
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-600/60 bg-slate-900/85 text-slate-200 backdrop-blur-md hover:bg-slate-800 hover:text-white"
                >
                  <Navigation className="h-4 w-4" />
                </button>
              </div>

              {/* Floating Bottom-Left Legend Pill */}
              <div className="pointer-events-auto absolute bottom-3 left-3 z-[400] flex flex-wrap items-center gap-3 rounded-xl border border-slate-700/70 bg-slate-950/85 px-3 py-1.5 text-[11px] font-semibold text-slate-200 backdrop-blur-md">
                <span className="inline-flex items-center gap-1.5">
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-black text-white">
                    !
                  </span>
                  Critical ({criticalCount})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-amber-500 text-[9px] font-black text-white">
                    ▲
                  </span>
                  Moderate ({moderateHighCount})
                </span>
                <button
                  type="button"
                  onClick={() => setShowResolvedLayer((v) => !v)}
                  className={`inline-flex items-center gap-1.5 transition-opacity ${
                    showResolvedLayer ? 'opacity-100' : 'opacity-45'
                  }`}
                >
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-[11px] font-black text-white">
                    +
                  </span>
                  Resolved ({resolvedCount})
                </button>
                <button
                  type="button"
                  onClick={() => setShowTeamsLayer((v) => !v)}
                  className={`inline-flex items-center gap-1.5 transition-opacity ${
                    showTeamsLayer ? 'opacity-100' : 'opacity-45'
                  }`}
                >
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-blue-600 text-white">
                    <Truck className="h-2.5 w-2.5" />
                  </span>
                  Teams ({resources.length})
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Live Incident Feed */}
        <section className={`${glassCard} flex flex-col p-4 lg:col-span-4`}>
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-sky-400" />
              <h2 className="text-sm font-bold text-white sm:text-base">
                Live Incident Feed
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('teams')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-400 transition-colors hover:text-blue-300"
            >
              <span>View All</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto pr-1" style={{ maxHeight: 370 }}>
            {filteredIncidents.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-700/70 p-6 text-center text-xs text-slate-400">
                No incidents match &ldquo;{searchQuery}&rdquo;.
              </div>
            ) : (
              filteredIncidents.map((inc) => {
                const isResolved = inc.status === 'Resolved';
                const isCritical = inc.priority === 'Critical' && !isResolved;
                const isSelected = selectedIncidentId === inc.id;

                const iconCircle = isResolved
                  ? 'bg-emerald-500 text-white'
                  : isCritical
                    ? 'bg-red-500 text-white'
                    : 'bg-amber-500 text-slate-950';

                const badgeStyle = isResolved
                  ? 'border-emerald-500/40 bg-emerald-500/20 text-emerald-300'
                  : isCritical
                    ? 'border-red-500/40 bg-red-500/20 text-red-300'
                    : 'border-amber-500/40 bg-amber-500/20 text-amber-300';

                return (
                  <button
                    key={inc.id}
                    type="button"
                    onClick={() => handleSelectFeedIncident(inc)}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-all ${
                      isSelected
                        ? 'border-blue-400/70 bg-blue-950/50 ring-1 ring-blue-400/40'
                        : 'border-slate-800/90 bg-slate-900/55 hover:border-slate-700 hover:bg-slate-800/55'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-black ${iconCircle}`}
                      >
                        {isResolved ? '✓' : isCritical ? '!' : '▲'}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-white sm:text-sm">
                          {inc.title}
                        </p>
                        <p className="truncate text-[11px] text-slate-400">
                          {inc.location}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="text-[11px] text-slate-400">
                        {formatTimeAgo(inc.timestamp)}
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${badgeStyle}`}
                      >
                        {isResolved ? 'Resolved' : inc.priority}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* 3. Bottom 3-Column Analytics Strip */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Response Metrics Donut */}
        <section className={`${glassCard} p-4`}>
          <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-blue-400" />
              <h2 className="text-sm font-bold text-white">Response Metrics</h2>
            </div>
            <label className="relative inline-flex items-center">
              <select
                aria-label="Response metrics timeframe"
                value={metricsWindow}
                onChange={(e) => setMetricsWindow(e.target.value)}
                className="appearance-none rounded-lg border border-slate-700/70 bg-slate-900/80 py-1 pl-2.5 pr-7 text-[11px] font-medium text-slate-300 focus:border-blue-500 focus:outline-none"
              >
                <option value="24h">Last 24 Hours</option>
                <option value="all">All Logged</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-2 h-3 w-3 text-slate-400" />
            </label>
          </div>

          <div className="mt-4 flex items-center gap-4">
            {/* Donut Gauge */}
            <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
              <svg className="h-full w-full -rotate-90" viewBox="0 0 100 100">
                <defs>
                  <linearGradient id="resqDonutGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#38bdf8" />
                    <stop offset="100%" stopColor="#2563eb" />
                  </linearGradient>
                </defs>
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke="#1e293b"
                  strokeWidth="10"
                />
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke="url(#resqDonutGrad)"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-xl font-extrabold text-white">
                  {metricsSummary.ratePct}%
                </span>
                <span className="text-[10px] leading-tight text-slate-400">
                  Response
                  <br />
                  Rate
                </span>
              </div>
            </div>

            {/* Key-Value Breakdown */}
            <div className="flex-1 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-slate-300">
                  <AlertTriangle className="h-3.5 w-3.5 text-red-400" />
                  Incidents Handled
                </span>
                <span className="font-mono font-bold text-white">
                  {metricsSummary.handled}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-slate-300">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  Resolved
                </span>
                <span className="font-mono font-bold text-white">
                  {metricsSummary.resolved}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-slate-300">
                  <Clock className="h-3.5 w-3.5 text-amber-400" />
                  Avg. Resolution
                </span>
                <span className="font-mono font-bold text-white">
                  {metricsSummary.avgResolution}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-slate-300">
                  <Users className="h-3.5 w-3.5 text-sky-400" />
                  People Assisted
                </span>
                <span className="font-mono font-bold text-white">
                  {metricsSummary.assisted.toLocaleString()}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Incident Trends SVG Area Chart */}
        <section className={`${glassCard} p-4`}>
          <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-sky-400" />
              <h2 className="text-sm font-bold text-white">Incident Trends</h2>
            </div>
            <label className="relative inline-flex items-center">
              <select
                aria-label="Incident trends timeframe"
                value={trendWindow}
                onChange={(e) => setTrendWindow(e.target.value)}
                className="appearance-none rounded-lg border border-slate-700/70 bg-slate-900/80 py-1 pl-2.5 pr-7 text-[11px] font-medium text-slate-300 focus:border-blue-500 focus:outline-none"
              >
                <option value="7d">Last 7 Days</option>
                <option value="24h">Last 24 Hours</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-2 h-3 w-3 text-slate-400" />
            </label>
          </div>

          <div className="mt-3">
            <svg viewBox="0 0 340 135" className="h-36 w-full overflow-visible">
              <defs>
                <linearGradient id="resqTrendArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.38" />
                  <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {[0, 10, 20, 30, 40, 50].map((tick) => {
                const y = 14 + 97 - (tick / 50) * 97;
                return (
                  <g key={tick}>
                    <line
                      x1="24"
                      x2="316"
                      y1={y}
                      y2={y}
                      stroke="#1e293b"
                      strokeDasharray="3 3"
                    />
                    <text
                      x="18"
                      y={y + 3}
                      textAnchor="end"
                      fill="#64748b"
                      fontSize="9"
                    >
                      {tick}
                    </text>
                  </g>
                );
              })}

              <path d={areaPath} fill="url(#resqTrendArea)" />
              <path
                d={linePath}
                fill="none"
                stroke="#38bdf8"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {chartPoints.map((pt, idx) => (
                <g
                  key={pt.label}
                  onMouseEnter={() => setHoveredTrendIdx(idx)}
                  onMouseLeave={() => setHoveredTrendIdx(null)}
                  className="cursor-pointer"
                >
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={hoveredTrendIdx === idx ? 5.5 : 3.5}
                    fill="#ffffff"
                    stroke="#38bdf8"
                    strokeWidth="2"
                  />
                  {hoveredTrendIdx === idx && (
                    <g>
                      <rect
                        x={pt.x - 16}
                        y={pt.y - 24}
                        width="32"
                        height="16"
                        rx="4"
                        fill="#0f172a"
                        stroke="#38bdf8"
                        strokeWidth="1"
                      />
                      <text
                        x={pt.x}
                        y={pt.y - 13}
                        textAnchor="middle"
                        fill="#ffffff"
                        fontSize="9"
                        fontWeight="bold"
                      >
                        {pt.count}
                      </text>
                    </g>
                  )}
                  <text
                    x={pt.x}
                    y="129"
                    textAnchor="middle"
                    fill="#94a3b8"
                    fontSize="9.5"
                  >
                    {pt.label}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        </section>

        {/* Resource Status */}
        <section className={`${glassCard} p-4`}>
          <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
            <div className="flex items-center gap-2">
              <Truck className="h-4 w-4 text-sky-400" />
              <h2 className="text-sm font-bold text-white">Resource Status</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('resources')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-400 transition-colors hover:text-blue-300"
            >
              <span>View All</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-4 space-y-4">
            {resourceBars.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-2 font-semibold text-slate-200">
                      <Icon className="h-4 w-4 text-slate-400" />
                      {item.label}
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-slate-300">
                      {item.valueText}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800/90">
                    <div
                      className={`h-full rounded-full bg-gradient-to-r transition-all duration-300 ${item.barGradient}`}
                      style={{ width: `${item.pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
