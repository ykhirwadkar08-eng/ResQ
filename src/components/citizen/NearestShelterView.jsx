import { useEffect, useState } from 'react';
import { Circle, MapContainer, Marker, Popup } from 'react-leaflet';
import {
  AlertTriangle,
  Building2,
  Clock,
  Crosshair,
  MapPin,
  Navigation,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import { useCrisis } from '../../context/CrisisContext';
import {
  createShelterIcon,
  createUserLocationIcon,
  PUNE_CENTER,
} from '../../utils/mapHelpers';
import DarkTileLayer from '../DarkTileLayer';

const FACILITY_FILTERS = ['', 'Medical', 'Food & Water', 'Power Backup', 'Wheelchair Access'];

export default function NearestShelterView({ userLocation, onUserLocation }) {
  const { fetchSuitableShelters, hazardZones, shelters: contextShelters, isLiteMode } = useCrisis();
  const [facility, setFacility] = useState('');
  const [rankedShelters, setRankedShelters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [gpsNotice, setGpsNotice] = useState('');

  const refCoords = userLocation || { lat: PUNE_CENTER[0], lng: PUNE_CENTER[1] };

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchSuitableShelters({
      lat: refCoords.lat,
      lng: refCoords.lng,
      facility: facility || null,
    })
      .then((list) => {
        if (active) setRankedShelters(list);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchSuitableShelters, refCoords.lat, refCoords.lng, facility, contextShelters]);

  const recommended = rankedShelters.find((s) => s.suitable) || null;

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setGpsNotice('Geolocation unavailable in this browser.');
      return;
    }
    setGpsNotice('Locating...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onUserLocation?.({
          lat: Number(pos.coords.latitude.toFixed(4)),
          lng: Number(pos.coords.longitude.toFixed(4)),
        });
        setGpsNotice('Distances updated from your current location.');
      },
      () => setGpsNotice('Permission denied; using Pune city center reference.'),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  return (
    <div className="space-y-5">
      {/* Recommended Suitable Safe Shelter Banner */}
      <section className="rounded-2xl border border-emerald-500/40 bg-gradient-to-br from-emerald-950/60 via-[#0b1f2e] to-[#0b1630] p-5 shadow-xl">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
              <ShieldCheck className="h-4 w-4" />
              Recommended Nearest Safe Shelter (Excludes Active Hazard Zones)
            </p>
            {recommended ? (
              <>
                <h1 className="mt-1 text-xl font-extrabold text-white">{recommended.name}</h1>
                <p className="mt-0.5 text-xs text-slate-300">{recommended.address}</p>
                <div className="mt-2 flex flex-wrap gap-3 text-xs font-semibold text-emerald-300">
                  <span className="inline-flex items-center gap-1">
                    <Navigation className="h-3.5 w-3.5" />
                    {recommended.distanceKm} km away
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    ~{recommended.etaMinutes} min travel
                  </span>
                  <span>
                    {recommended.availableBeds} / {recommended.totalCapacity} beds available
                  </span>
                  <a href={`tel:${recommended.contact}`} className="inline-flex items-center gap-1 underline">
                    <Phone className="h-3.5 w-3.5" />
                    {recommended.contact}
                  </a>
                </div>
              </>
            ) : (
              <p className="mt-2 text-sm text-amber-300">
                {loading
                  ? 'Evaluating shelter safety and active hazard zones...'
                  : 'No shelter currently meets your selected facility and safety criteria.'}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by required facility"
              value={facility}
              onChange={(e) => setFacility(e.target.value)}
              className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
            >
              {FACILITY_FILTERS.map((f) => (
                <option key={f || 'all'} value={f}>
                  {f || 'All Facilities'}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleUseMyLocation}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/50 bg-sky-500/15 px-3 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/25"
            >
              <Crosshair className="h-3.5 w-3.5" />
              <span>Use My Location</span>
            </button>
          </div>
        </div>
        {gpsNotice && <p className="mt-2 text-xs text-sky-300">{gpsNotice}</p>}
      </section>

      {/* Shelter Map */}
      {!isLiteMode && (
        <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-4 shadow-xl">
          <div className="h-[340px] w-full overflow-hidden rounded-xl border border-slate-700/60">
            <MapContainer
              center={[refCoords.lat, refCoords.lng]}
              zoom={12}
              scrollWheelZoom
              className="h-full w-full"
            >
              <DarkTileLayer />

              {hazardZones.map((hz) => (
                <Circle
                  key={`hz-${hz.incidentId}`}
                  center={[hz.lat, hz.lng]}
                  radius={hz.radiusKm * 1000}
                  pathOptions={{
                    color: '#ef4444',
                    fillColor: '#ef4444',
                    fillOpacity: 0.18,
                    weight: 1.5,
                    dashArray: '5 5',
                  }}
                />
              ))}

              <Marker
                position={[refCoords.lat, refCoords.lng]}
                icon={createUserLocationIcon()}
              >
                <Popup>
                  <p className="text-xs font-bold text-slate-900">
                    {userLocation ? 'Your Location' : 'Reference Point (Pune Center)'}
                  </p>
                </Popup>
              </Marker>

              {rankedShelters.map((s) => {
                const pct =
                  s.totalCapacity > 0 ? (s.currentOccupancy / s.totalCapacity) * 100 : 100;
                return (
                  <Marker
                    key={s.id}
                    position={[s.lat, s.lng]}
                    icon={createShelterIcon(pct, s.availabilityStatus)}
                  >
                    <Popup>
                      <div className="min-w-[190px] text-xs">
                        <p className="font-bold text-slate-900">{s.name}</p>
                        <p className="text-slate-600">{s.address}</p>
                        <p className="mt-1 font-semibold text-slate-900">
                          {s.availableBeds} beds open · {s.distanceKm} km (~{s.etaMinutes} min)
                        </p>
                        {!s.suitable && (
                          <p className="mt-1 font-bold text-red-600">
                            Not recommended: {s.exclusionReason}
                          </p>
                        )}
                      </div>
                    </Popup>
                  </Marker>
                );
              })}
            </MapContainer>
          </div>
        </section>
      )}

      {/* Ranked Shelters Grid */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {rankedShelters.map((shelter) => (
          <article
            key={shelter.id}
            className={`flex flex-col justify-between rounded-2xl border p-4 shadow-lg ${
              shelter.id === recommended?.id
                ? 'border-emerald-400/70 bg-emerald-950/20'
                : shelter.suitable
                  ? 'border-slate-700/50 bg-[#0b1630]/90'
                  : 'border-red-500/35 bg-slate-950/75 opacity-85'
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  <h2 className="text-sm font-bold text-white">{shelter.name}</h2>
                </div>
                {shelter.isDemo && (
                  <span className="shrink-0 rounded border border-slate-600 bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                    Demo Data
                  </span>
                )}
              </div>

              <p className="mt-1.5 flex items-start gap-1 text-xs text-slate-400">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span>{shelter.address}</span>
              </p>

              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                <span className="rounded-md bg-slate-900 px-2 py-1 font-mono font-semibold text-sky-300">
                  {shelter.distanceKm ?? '—'} km
                </span>
                <span className="rounded-md bg-slate-900 px-2 py-1 font-mono font-semibold text-slate-300">
                  ~{shelter.etaMinutes ?? '—'} min
                </span>
                <span className="rounded-md bg-emerald-500/15 px-2 py-1 font-mono font-semibold text-emerald-300">
                  {shelter.availableBeds} / {shelter.totalCapacity} beds free
                </span>
              </div>

              <div className="mt-3 flex flex-wrap gap-1">
                {shelter.facilities.map((fac) => (
                  <span
                    key={fac}
                    className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-slate-300"
                  >
                    {fac}
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-4 border-t border-slate-800 pt-3">
              {shelter.suitable ? (
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-emerald-400">
                    {shelter.id === recommended?.id ? '★ Best Safe Option' : 'Safe & Open'}
                  </span>
                  <a
                    href={`tel:${shelter.contact}`}
                    className="font-semibold text-slate-200 hover:text-white"
                  >
                    {shelter.contact}
                  </a>
                </div>
              ) : (
                <p className="flex items-center gap-1.5 text-xs font-semibold text-red-400">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>Excluded: {shelter.exclusionReason}</span>
                </p>
              )}
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
