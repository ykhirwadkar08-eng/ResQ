import { useMemo } from 'react';
import { Circle, MapContainer, Popup } from 'react-leaflet';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Flame,
  HeartPulse,
  MapPin,
  Radio,
  ShieldCheck,
  Truck,
  Waves,
} from 'lucide-react';
import { useCrisis } from '../context/CrisisContext';
import { PourScrollProgress } from './MotionPrimitives';
import DarkTileLayer from './DarkTileLayer';
import { PUNE_CENTER, PUNE_ZONE_COORDS } from '../utils/mapHelpers';

const CATEGORIES = [
  { key: 'Fire', label: 'Fire', icon: Flame, barClass: 'bg-red-500', textClass: 'text-red-400' },
  { key: 'Flood', label: 'Flood', icon: Waves, barClass: 'bg-sky-500', textClass: 'text-sky-400' },
  { key: 'Medical', label: 'Medical', icon: HeartPulse, barClass: 'bg-emerald-400', textClass: 'text-emerald-400' },
  { key: 'Accident', label: 'Accident', icon: AlertTriangle, barClass: 'bg-amber-400', textClass: 'text-amber-300' },
];

const FUNNEL_STAGES = [
  { key: 'Reported', barClass: 'bg-red-500', badgeClass: 'border-red-500/40 bg-red-500/15 text-red-400' },
  { key: 'Verified', barClass: 'bg-amber-400', badgeClass: 'border-amber-400/40 bg-amber-400/15 text-amber-300' },
  { key: 'Dispatched', barClass: 'bg-sky-500', badgeClass: 'border-sky-500/40 bg-sky-500/15 text-sky-400' },
  { key: 'Resolved', barClass: 'bg-emerald-400', badgeClass: 'border-emerald-400/40 bg-emerald-400/15 text-emerald-400' },
];

const UNIT_TYPES = [
  { key: 'Ambulance', label: 'Ambulances' },
  { key: 'Fire Truck', label: 'Fire Trucks' },
  { key: 'Rescue Squad', label: 'Rescue Squads' },
];

const BASE_PUNE_ZONES = [
  'Kothrud',
  'Hinjewadi IT Park',
  'Koregaon Park',
  'Hadapsar',
  'Swargate',
  'Shivajinagar',
  'Viman Nagar',
  'Baner Road',
];

function normalizeZoneName(location = '') {
  const cleaned = location.replace(/,\s*Pune$/i, '').trim();
  return cleaned || 'Pune Metro';
}

export default function CrisisAnalytics() {
  const { incidents, resources, shelters, isLiteMode } = useCrisis();

  const criticalActive = useMemo(
    () =>
      incidents.filter(
        (inc) => inc.priority === 'Critical' && inc.status !== 'Resolved',
      ),
    [incidents],
  );

  const categoryStats = useMemo(() => {
    const total = incidents.length || 1;
    return CATEGORIES.map((cat) => {
      const count = incidents.filter((inc) => inc.type === cat.key).length;
      const pct = Math.round((count / total) * 100);
      return { ...cat, count, pct };
    });
  }, [incidents]);

  const funnelStats = useMemo(() => {
    const total = incidents.length || 1;
    return FUNNEL_STAGES.map((stage) => {
      const count = incidents.filter((inc) => inc.status === stage.key).length;
      const pct = Math.round((count / total) * 100);
      return { ...stage, count, pct };
    });
  }, [incidents]);

  const fleetStats = useMemo(() => {
    return UNIT_TYPES.map((group) => {
      const units = resources.filter((res) => res.type === group.key);
      const total = units.length || 1;
      const available = units.filter((u) => u.status === 'Available').length;
      const dispatched = units.filter((u) => u.status === 'Dispatched').length;
      const onScene = units.filter((u) => u.status === 'On Scene').length;
      return {
        ...group,
        total: units.length,
        available,
        dispatched,
        onScene,
        availablePct: (available / total) * 100,
        dispatchedPct: (dispatched / total) * 100,
        onScenePct: (onScene / total) * 100,
      };
    });
  }, [resources]);

  const zoneRiskList = useMemo(() => {
    const zoneMap = new Map();
    for (const base of BASE_PUNE_ZONES) {
      const coords = PUNE_ZONE_COORDS[base] || null;
      zoneMap.set(base, {
        zone: base,
        activeCount: 0,
        criticalCount: 0,
        resolvedCount: 0,
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
      });
    }

    for (const inc of incidents) {
      const zone = normalizeZoneName(inc.location);
      const fallbackCoords = PUNE_ZONE_COORDS[zone] || null;
      const current = zoneMap.get(zone) || {
        zone,
        activeCount: 0,
        criticalCount: 0,
        resolvedCount: 0,
        lat: inc.lat ?? fallbackCoords?.lat ?? null,
        lng: inc.lng ?? fallbackCoords?.lng ?? null,
      };
      if (current.lat === null && typeof inc.lat === 'number') {
        current.lat = inc.lat;
        current.lng = inc.lng;
      }
      if (inc.status === 'Resolved') {
        current.resolvedCount += 1;
      } else {
        current.activeCount += 1;
        if (inc.priority === 'Critical') {
          current.criticalCount += 1;
        }
      }
      zoneMap.set(zone, current);
    }

    return Array.from(zoneMap.values())
      .map((entry) => {
        const score = entry.criticalCount * 2 + entry.activeCount;
        let risk = 'Stable';
        if (entry.criticalCount > 0 || entry.activeCount >= 2) {
          risk = 'High Risk';
        } else if (entry.activeCount === 1) {
          risk = 'Moderate';
        }
        return { ...entry, score, risk };
      })
      .sort((a, b) => b.score - a.score || b.activeCount - a.activeCount);
  }, [incidents]);

  const shelterSummary = useMemo(() => {
    const totalCap = shelters.reduce((sum, s) => sum + s.totalCapacity, 0);
    const totalOcc = shelters.reduce((sum, s) => sum + s.currentOccupancy, 0);
    return {
      totalCap,
      totalOcc,
      openBeds: Math.max(0, totalCap - totalOcc),
      utilizationPct: totalCap > 0 ? Math.round((totalOcc / totalCap) * 100) : 0,
    };
  }, [shelters]);

  const cardClass = isLiteMode
    ? 'rounded-lg border-2 border-white bg-black p-6'
    : 'rounded-2xl border border-slate-800/80 bg-gradient-to-b from-slate-900/95 to-slate-950/95 p-6 shadow-xl shadow-black/40';

  return (
    <div className="space-y-6">
      <PourScrollProgress isLiteMode={isLiteMode} />
      {/* 1. Live Emergency Broadcast Ticker */}
      <section
        aria-label="Live emergency broadcast ticker"
        className={
          criticalActive.length > 0
            ? isLiteMode
              ? 'rounded-lg border-2 border-red-500 bg-black p-4'
              : 'rounded-xl border border-red-500/60 bg-red-950/35 p-4 shadow-lg shadow-red-950/30'
            : isLiteMode
              ? 'rounded-lg border-2 border-emerald-400 bg-black p-4'
              : 'rounded-xl border border-emerald-400/40 bg-emerald-950/25 p-4'
        }
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            {criticalActive.length > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-white">
                <Radio className={`h-3.5 w-3.5 ${!isLiteMode ? 'animate-pulse' : ''}`} />
                Critical Broadcast
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500/20 px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                All Clear — Normal Monitoring
              </span>
            )}
            <span className="text-xs font-medium text-slate-300">
              {criticalActive.length > 0
                ? `${criticalActive.length} active critical alert${criticalActive.length > 1 ? 's' : ''} across Pune`
                : 'No active Critical-priority incidents reported'}
            </span>
          </div>

          <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium tabular-nums text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            Shelters: {shelterSummary.openBeds} beds open ({shelterSummary.utilizationPct}% full)
          </span>
        </div>

        {criticalActive.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {criticalActive.map((inc) => (
              <div
                key={inc.id}
                className={
                  isLiteMode
                    ? 'flex items-center gap-2 rounded border border-red-500 bg-black px-3 py-1.5 text-xs'
                    : 'flex items-center gap-2 rounded-lg border border-red-500/40 bg-slate-950/80 px-3 py-1.5 text-xs'
                }
              >
                <span className="font-mono font-bold text-red-400">{inc.id}</span>
                <span className="font-semibold text-white">{inc.location}</span>
                <span className="rounded bg-red-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-red-300">
                  {inc.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2. Real-Time Operational Analytics Dashboard */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Incidents by Category */}
        <section className={cardClass}>
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h2 className="text-base font-bold text-white">Incidents by Category</h2>
              <p className="text-xs text-slate-400">
                Distribution across {incidents.length} logged Pune incidents
              </p>
            </div>
            <BarChart3 className="h-4 w-4 text-amber-400" />
          </div>

          <div className="mt-4 space-y-3.5">
            {categoryStats.map((cat) => {
              const Icon = cat.icon;
              return (
                <div key={cat.key}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-200">
                      <Icon className={`h-3.5 w-3.5 ${cat.textClass}`} />
                      {cat.label}
                    </span>
                    <span className="font-mono tabular-nums text-slate-300">
                      {cat.count} <span className="text-slate-500">({cat.pct}%)</span>
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${cat.barClass}`}
                      style={{ width: `${cat.pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Resolution Funnel */}
        <section className={cardClass}>
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h2 className="text-base font-bold text-white">Resolution Funnel</h2>
              <p className="text-xs text-slate-400">
                Incident lifecycle from initial SOS to resolution
              </p>
            </div>
            <Activity className="h-4 w-4 text-emerald-400" />
          </div>

          <div className="mt-4 space-y-3.5">
            {funnelStats.map((stage, idx) => (
              <div key={stage.key}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-slate-500">
                      0{idx + 1}
                    </span>
                    <span
                      className={`rounded border px-2 py-0.5 text-[11px] font-bold ${stage.badgeClass}`}
                    >
                      {stage.key}
                    </span>
                  </div>
                  <span className="font-mono text-slate-300">
                    {stage.count} <span className="text-slate-500">({stage.pct}%)</span>
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${stage.barClass}`}
                    style={{ width: `${stage.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Fleet Utilization Breakdown */}
        <section className={cardClass}>
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h2 className="text-base font-bold text-white">
                Fleet Utilization Breakdown
              </h2>
              <p className="text-xs text-slate-400">
                Unit readiness across {resources.length} emergency vehicles &amp; squads
              </p>
            </div>
            <Truck className="h-4 w-4 text-sky-400" />
          </div>

          <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" />
              Available
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" />
              Dispatched
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-sky-500" />
              On Scene
            </span>
          </div>

          <div className="mt-4 space-y-4">
            {fleetStats.map((group) => (
              <div key={group.key}>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">{group.label}</span>
                  <span className="font-mono text-slate-400">
                    {group.available} Avail · {group.dispatched} Disp · {group.onScene} Scene
                  </span>
                </div>
                <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-800">
                  {group.available > 0 && (
                    <div
                      className="h-full bg-emerald-400 transition-all duration-300"
                      style={{ width: `${group.availablePct}%` }}
                      title={`Available: ${group.available}`}
                    />
                  )}
                  {group.dispatched > 0 && (
                    <div
                      className="h-full bg-amber-400 transition-all duration-300"
                      style={{ width: `${group.dispatchedPct}%` }}
                      title={`Dispatched: ${group.dispatched}`}
                    />
                  )}
                  {group.onScene > 0 && (
                    <div
                      className="h-full bg-sky-500 transition-all duration-300"
                      style={{ width: `${group.onScenePct}%` }}
                      title={`On Scene: ${group.onScene}`}
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Zone Risk Heatmap List & Map */}
        <section className={cardClass}>
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h2 className="text-base font-bold text-white">Zone Risk Heatmap</h2>
              <p className="text-xs text-slate-400">
                Pune zones ranked by active incident density &amp; critical severity
              </p>
            </div>
            <MapPin className="h-4 w-4 text-red-400" />
          </div>

          {!isLiteMode && (
            <div className="mt-4 h-[230px] w-full overflow-hidden rounded-lg border border-slate-800">
              <MapContainer
                center={PUNE_CENTER}
                zoom={11}
                scrollWheelZoom
                className="h-full w-full"
              >
                <DarkTileLayer />
                {zoneRiskList
                  .filter((item) => item.lat !== null && item.lng !== null)
                  .map((item) => {
                    const color =
                      item.risk === 'High Risk'
                        ? '#ef4444'
                        : item.risk === 'Moderate'
                          ? '#fbbf24'
                          : '#10b981';
                    const radius =
                      item.risk === 'High Risk'
                        ? 1700 + item.score * 250
                        : item.risk === 'Moderate'
                          ? 1350
                          : 950;
                    return (
                      <Circle
                        key={item.zone}
                        center={[item.lat, item.lng]}
                        radius={radius}
                        pathOptions={{
                          color,
                          fillColor: color,
                          fillOpacity: item.risk === 'High Risk' ? 0.35 : 0.22,
                          weight: 1.5,
                        }}
                      >
                        <Popup>
                          <div className="text-xs">
                            <p className="font-bold text-slate-900">
                              {item.zone} · {item.risk}
                            </p>
                            <p className="mt-0.5 text-slate-700">
                              {item.activeCount} active · {item.criticalCount} critical ·{' '}
                              {item.resolvedCount} resolved
                            </p>
                          </div>
                        </Popup>
                      </Circle>
                    );
                  })}
              </MapContainer>
            </div>
          )}

          <div className="mt-4 space-y-2">
            {zoneRiskList.map((item) => {
              const badgeStyle =
                item.risk === 'High Risk'
                  ? 'border-red-500/50 bg-red-500/15 text-red-400'
                  : item.risk === 'Moderate'
                    ? 'border-amber-400/50 bg-amber-400/15 text-amber-300'
                    : 'border-emerald-400/40 bg-emerald-400/10 text-emerald-400';

              return (
                <div
                  key={item.zone}
                  className={
                    isLiteMode
                      ? 'flex items-center justify-between gap-3 rounded-md border border-white px-3 py-2'
                      : 'flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2'
                  }
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">
                      {item.zone}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {item.activeCount} active · {item.criticalCount} critical · {item.resolvedCount} resolved
                    </p>
                  </div>

                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badgeStyle}`}
                  >
                    {item.risk}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
