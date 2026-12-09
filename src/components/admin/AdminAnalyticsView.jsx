import { useMemo } from 'react';
import { Circle, MapContainer, Popup } from 'react-leaflet';
import { BarChart3, MapPin } from 'lucide-react';
import { useCrisis } from '../../context/CrisisContext';
import { PUNE_CENTER, PUNE_ZONE_COORDS } from '../../utils/mapHelpers';
import DarkTileLayer from '../DarkTileLayer';
import { getEffectiveThreat } from '../common/ThreatBadge';

export default function AdminAnalyticsView() {
  const { incidents, resources, shelters, isLiteMode } = useCrisis();

  const validIncidents = useMemo(
    () => incidents.filter((i) => i.status !== 'REJECTED'),
    [incidents],
  );

  const stageCounts = useMemo(() => {
    const total = validIncidents.length || 1;
    return ['REPORTED', 'UNDER_REVIEW', 'VERIFIED', 'DISPATCHED', 'RESPONDING', 'RESOLVED'].map(
      (st) => {
        const count = validIncidents.filter((i) => i.status === st).length;
        return { status: st, count, pct: Math.round((count / total) * 100) };
      },
    );
  }, [validIncidents]);

  const zoneRisk = useMemo(() => {
    const map = new Map();
    for (const [name, coords] of Object.entries(PUNE_ZONE_COORDS)) {
      map.set(name, { zone: name, active: 0, critical: 0, resolved: 0, ...coords });
    }
    for (const inc of validIncidents) {
      const zone = inc.location.replace(/,\s*Pune$/i, '').trim();
      const entry = map.get(zone) || { zone, active: 0, critical: 0, resolved: 0, lat: inc.lat, lng: inc.lng };
      if (inc.status === 'RESOLVED') {
        entry.resolved += 1;
      } else {
        entry.active += 1;
        if (getEffectiveThreat(inc).level === 'CRITICAL') entry.critical += 1;
      }
      map.set(zone, entry);
    }
    return Array.from(map.values())
      .map((z) => ({
        ...z,
        risk: z.critical > 0 || z.active >= 2 ? 'High Risk' : z.active === 1 ? 'Moderate' : 'Stable',
      }))
      .sort((a, b) => b.critical * 2 + b.active - (a.critical * 2 + a.active));
  }, [validIncidents]);

  const shelterBeds = useMemo(() => {
    const cap = shelters.reduce((s, x) => s + x.totalCapacity, 0);
    const occ = shelters.reduce((s, x) => s + x.currentOccupancy, 0);
    return { cap, occ, open: Math.max(0, cap - occ) };
  }, [shelters]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl">
          <h2 className="flex items-center gap-2 border-b border-slate-800 pb-3 text-base font-bold text-white">
            <BarChart3 className="h-4 w-4 text-sky-400" />
            6-Stage Incident Pipeline (DB Records)
          </h2>
          <div className="mt-4 space-y-3 text-xs">
            {stageCounts.map((s) => (
              <div key={s.status}>
                <div className="mb-1 flex justify-between">
                  <span className="font-semibold text-slate-200">{s.status.replace('_', ' ')}</span>
                  <span className="font-mono text-slate-300">
                    {s.count} ({s.pct}%)
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-800">
                  <div className="h-full rounded-full bg-blue-500" style={{ width: `${s.pct}%` }} />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs">
            <div>
              <span className="text-slate-400">Total Fleet Units</span>
              <p className="text-lg font-extrabold text-white">{resources.length}</p>
            </div>
            <div>
              <span className="text-slate-400">Open Shelter Beds</span>
              <p className="text-lg font-extrabold text-emerald-400">
                {shelterBeds.open} / {shelterBeds.cap}
              </p>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl">
          <h2 className="flex items-center gap-2 border-b border-slate-800 pb-3 text-base font-bold text-white">
            <MapPin className="h-4 w-4 text-red-400" />
            Zone Risk Heatmap
          </h2>

          {!isLiteMode && (
            <div className="mt-4 h-[250px] w-full overflow-hidden rounded-xl border border-slate-700/60">
              <MapContainer center={PUNE_CENTER} zoom={11} scrollWheelZoom className="h-full w-full">
                <DarkTileLayer />
                {zoneRisk.map((z) => {
                  const color =
                    z.risk === 'High Risk' ? '#ef4444' : z.risk === 'Moderate' ? '#fbbf24' : '#10b981';
                  return (
                    <Circle
                      key={z.zone}
                      center={[z.lat, z.lng]}
                      radius={z.risk === 'High Risk' ? 1900 : z.risk === 'Moderate' ? 1400 : 950}
                      pathOptions={{ color, fillColor: color, fillOpacity: 0.3, weight: 1.5 }}
                    >
                      <Popup>
                        <div className="text-xs">
                          <p className="font-bold text-slate-900">{z.zone} ({z.risk})</p>
                          <p className="text-slate-700">
                            {z.active} active · {z.critical} critical · {z.resolved} resolved
                          </p>
                        </div>
                      </Popup>
                    </Circle>
                  );
                })}
              </MapContainer>
            </div>
          )}

          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {zoneRisk.slice(0, 8).map((z) => (
              <div
                key={z.zone}
                className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs"
              >
                <span className="truncate font-semibold text-white">{z.zone}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    z.risk === 'High Risk'
                      ? 'bg-red-500/20 text-red-300'
                      : z.risk === 'Moderate'
                        ? 'bg-amber-400/20 text-amber-300'
                        : 'bg-emerald-400/15 text-emerald-300'
                  }`}
                >
                  {z.risk}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
