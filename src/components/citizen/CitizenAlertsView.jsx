import { useEffect, useRef, useState } from 'react';
import { Bell, BellRing, MapPin, Radio } from 'lucide-react';
import { useCrisis } from '../../context/CrisisContext';
import { haversineDistanceKm } from '../../utils/mapHelpers';
import ThreatBadge from '../common/ThreatBadge';

export default function CitizenAlertsView({ userLocation }) {
  const { alerts } = useCrisis();
  const [pushPermission, setPushPermission] = useState(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported',
  );
  const [nearbyOnly, setNearbyOnly] = useState(false);
  const seenIdsRef = useRef(new Set(alerts.map((a) => a.id)));

  useEffect(() => {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
      seenIdsRef.current = new Set(alerts.map((a) => a.id));
      return;
    }
    for (const alrt of alerts) {
      if (!seenIdsRef.current.has(alrt.id)) {
        seenIdsRef.current.add(alrt.id);
        try {
          new Notification(`RESQ Alert (${alrt.severity})`, {
            body: `${alrt.title} — ${alrt.targetArea}`,
          });
        } catch {
          // ignore browser notification errors
        }
      }
    }
  }, [alerts]);

  const requestPush = async () => {
    if (typeof Notification === 'undefined') {
      setPushPermission('unsupported');
      return;
    }
    const perm = await Notification.requestPermission();
    setPushPermission(perm);
  };

  const enrichedAlerts = alerts
    .map((a) => {
      const distanceKm = userLocation
        ? haversineDistanceKm(userLocation.lat, userLocation.lng, a.centerLat, a.centerLng)
        : null;
      return { ...a, distanceKm };
    })
    .filter((a) => {
      if (!nearbyOnly || a.distanceKm === null) return true;
      return a.distanceKm <= Math.max(a.radiusKm || 5, 6);
    });

  return (
    <div className="space-y-5">
      <section className="flex flex-col gap-3 rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-500/20 text-red-400">
            <Bell className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-lg font-extrabold text-white">Emergency Alerts &amp; Updates</h1>
            <p className="text-xs text-slate-400">
              Live incident advisories, shelter updates, evacuation notices, and incident resolutions.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {userLocation && (
            <button
              type="button"
              onClick={() => setNearbyOnly((v) => !v)}
              className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                nearbyOnly
                  ? 'border-blue-500 bg-blue-600 text-white'
                  : 'border-slate-700 bg-slate-900 text-slate-300'
              }`}
            >
              {nearbyOnly ? 'Showing Nearby Only' : 'Filter Nearby Alerts'}
            </button>
          )}

          {pushPermission !== 'unsupported' && (
            <button
              type="button"
              onClick={requestPush}
              disabled={pushPermission === 'granted'}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/15 px-3 py-2 text-xs font-semibold text-sky-300 disabled:opacity-60"
            >
              <BellRing className="h-3.5 w-3.5" />
              <span>
                {pushPermission === 'granted'
                  ? 'Browser Push Enabled'
                  : pushPermission === 'denied'
                    ? 'Push Blocked by Browser'
                    : 'Enable Browser Notifications'}
              </span>
            </button>
          )}
        </div>
      </section>

      <div className="space-y-3">
        {enrichedAlerts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-700 p-8 text-center text-sm text-slate-400">
            No alerts match your current location filter.
          </div>
        ) : (
          enrichedAlerts.map((alrt) => (
            <article
              key={alrt.id}
              className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-lg"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Radio className="h-4 w-4 text-red-400" />
                  <h2 className="text-sm font-bold text-white">{alrt.title}</h2>
                </div>
                <ThreatBadge level={alrt.severity} />
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">{alrt.message}</p>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-amber-400" />
                  {alrt.targetArea} (Radius {alrt.radiusKm} km)
                  {alrt.distanceKm !== null ? ` · ${alrt.distanceKm.toFixed(1)} km from you` : ''}
                </span>
                <span>{new Date(alrt.createdAt).toLocaleString()}</span>
              </div>
            </article>
          ))
        )}
      </div>
    </div>
  );
}
