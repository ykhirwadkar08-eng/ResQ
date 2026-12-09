import { useMemo, useState } from 'react';
import { Circle, MapContainer, Marker, Polyline, Popup } from 'react-leaflet';
import { Crosshair, Layers } from 'lucide-react';
import { useCrisis } from '../../context/CrisisContext';
import {
  createIncidentIcon,
  createShelterIcon,
  createUnitIcon,
  createUserLocationIcon,
  createVehicleMarkerIcon,
  PUNE_CENTER,
} from '../../utils/mapHelpers';
import DarkTileLayer from '../DarkTileLayer';
import ThreatBadge, { getEffectiveThreat } from '../common/ThreatBadge';

export default function CitizenCrisisMap({ userLocation, onUserLocation, onTrackIncident }) {
  const { incidents, myReports, resources, shelters, hazardZones, simulationState, isLiteMode } =
    useCrisis();
  const [showUnits, setShowUnits] = useState(true);
  const [showShelters, setShowShelters] = useState(true);
  const [showZones, setShowZones] = useState(true);
  const [geoMsg, setGeoMsg] = useState('');

  const myIncidentIdSet = useMemo(() => new Set(myReports.map((r) => r.id)), [myReports]);
  const myDispatches = useMemo(
    () => (simulationState?.dispatches || []).filter((d) => myIncidentIdSet.has(d.incidentId)),
    [simulationState?.dispatches, myIncidentIdSet],
  );
  const myDispatchResourceIds = useMemo(
    () => new Set(myDispatches.map((d) => d.resourceId)),
    [myDispatches],
  );

  const activeIncidents = incidents.filter(
    (inc) => inc.status !== 'RESOLVED' && inc.status !== 'REJECTED',
  );
  const safeShelters = shelters.filter((s) => s.availabilityStatus === 'open' && s.availableBeds > 0);

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      setGeoMsg('Geolocation unavailable in this browser.');
      return;
    }
    setGeoMsg('Locating...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onUserLocation?.({
          lat: Number(pos.coords.latitude.toFixed(4)),
          lng: Number(pos.coords.longitude.toFixed(4)),
        });
        setGeoMsg('Showing your live location.');
      },
      () => setGeoMsg('Location permission declined.'),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  return (
    <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl">
      <div className="flex flex-col gap-3 border-b border-slate-800 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-lg font-extrabold text-white">Live Crisis Map</h1>
          <p className="text-xs text-slate-400">
            Real-time active incidents, AI threat levels, hazard zones, response units, and safe shelter zones.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase text-slate-400">
            <Layers className="h-3.5 w-3.5" />
            Layers:
          </span>
          <button
            type="button"
            onClick={() => setShowUnits((v) => !v)}
            className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
              showUnits
                ? 'border-blue-500/50 bg-blue-500/20 text-blue-300'
                : 'border-slate-700 bg-slate-900 text-slate-400'
            }`}
          >
            Units ({resources.length})
          </button>
          <button
            type="button"
            onClick={() => setShowShelters((v) => !v)}
            className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
              showShelters
                ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-300'
                : 'border-slate-700 bg-slate-900 text-slate-400'
            }`}
          >
            Shelters ({shelters.length})
          </button>
          <button
            type="button"
            onClick={() => setShowZones((v) => !v)}
            className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
              showZones
                ? 'border-amber-400/50 bg-amber-400/15 text-amber-300'
                : 'border-slate-700 bg-slate-900 text-slate-400'
            }`}
          >
            Hazard &amp; Safe Zones
          </button>
          <button
            type="button"
            onClick={handleLocateMe}
            className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1 text-xs font-semibold text-sky-300 hover:bg-sky-500/25"
          >
            <Crosshair className="h-3.5 w-3.5" />
            <span>My Location</span>
          </button>
        </div>
      </div>

      {geoMsg && <p className="mt-2 text-xs text-sky-300">{geoMsg}</p>}

      {isLiteMode ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {activeIncidents.map((inc) => {
            const threat = getEffectiveThreat(inc);
            return (
              <div
                key={inc.id}
                className="rounded-xl border border-slate-700 bg-slate-950 p-3.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-white">
                    {inc.incidentCode} · {inc.category}
                  </span>
                  <ThreatBadge level={threat.level} source={threat.source} />
                </div>
                <p className="mt-1 font-semibold text-slate-200">{inc.title}</p>
                <p className="mt-0.5 text-slate-400">
                  {inc.location} · Status: {inc.status}
                </p>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="mt-4 h-[460px] w-full overflow-hidden rounded-xl border border-slate-700/60">
          <MapContainer center={PUNE_CENTER} zoom={12} scrollWheelZoom className="h-full w-full">
            <DarkTileLayer />

            {showZones &&
              hazardZones.map((hz) => (
                <Circle
                  key={`hz-${hz.incidentId}`}
                  center={[hz.lat, hz.lng]}
                  radius={hz.radiusKm * 1000}
                  pathOptions={{
                    color: hz.threatLevel === 'CRITICAL' ? '#ef4444' : '#f97316',
                    fillColor: hz.threatLevel === 'CRITICAL' ? '#ef4444' : '#f97316',
                    fillOpacity: 0.16,
                    weight: 1.5,
                    dashArray: '5 5',
                  }}
                />
              ))}

            {showZones &&
              safeShelters.map((s) => (
                <Circle
                  key={`safe-${s.id}`}
                  center={[s.lat, s.lng]}
                  radius={450}
                  pathOptions={{
                    color: '#10b981',
                    fillColor: '#10b981',
                    fillOpacity: 0.1,
                    weight: 1,
                  }}
                />
              ))}

            {userLocation && (
              <Marker
                position={[userLocation.lat, userLocation.lng]}
                icon={createUserLocationIcon()}
              >
                <Popup>
                  <div className="text-xs">
                    <p className="font-bold text-sky-700">Your Current Location</p>
                    <p className="font-mono text-slate-600">
                      {userLocation.lat}, {userLocation.lng}
                    </p>
                  </div>
                </Popup>
              </Marker>
            )}

            {activeIncidents.map((inc) => {
              const threat = getEffectiveThreat(inc);
              return (
                <Marker
                  key={inc.id}
                  position={[inc.lat, inc.lng]}
                  icon={createIncidentIcon(threat.level, false, inc.status)}
                >
                  <Popup>
                    <div className="min-w-[205px] space-y-1 text-xs">
                      <p className="font-bold text-slate-900">
                        {inc.incidentCode} · {inc.category}
                      </p>
                      <p className="font-semibold text-slate-800">{inc.title}</p>
                      <p className="text-slate-600">Threat Level: {threat.level} ({threat.source})</p>
                      <p className="text-slate-600">Location: {inc.location}</p>
                      <p className="font-medium text-slate-800">Status: {inc.status}</p>
                      <p className="text-[11px] text-slate-500">
                        Reported: {new Date(inc.createdAt).toLocaleString()}
                      </p>
                      <button
                        type="button"
                        onClick={() => onTrackIncident?.(inc.id)}
                        className="mt-1 w-full rounded bg-blue-600 px-2 py-1 text-[11px] font-bold text-white hover:bg-blue-500"
                      >
                        Track Progress
                      </button>
                    </div>
                  </Popup>
                </Marker>
              );
            })}

            {myDispatches.map((d) =>
              Array.isArray(d.routeCoords) && d.routeCoords.length >= 2 ? (
                <Polyline
                  key={`cit-route-${d.id}`}
                  positions={d.routeCoords}
                  pathOptions={{
                    color: d.vehicleRole === 'FIRE_ENGINE' ? '#ef4444' : '#38bdf8',
                    weight: 3.5,
                    opacity: 0.9,
                  }}
                />
              ) : null,
            )}

            {myDispatches.map((d) => (
              <Marker
                key={`cit-veh-${d.id}`}
                position={[d.currentLat, d.currentLng]}
                icon={createVehicleMarkerIcon(d)}
              >
                <Popup>
                  <div className="min-w-[205px] space-y-1 text-xs">
                    <p className="font-bold text-slate-900">
                      Responding to Your Report ({d.incidentCode})
                    </p>
                    <p className="font-semibold text-blue-700">
                      {d.unitCode} · {d.resourceType}
                    </p>
                    <p className="text-slate-700">Dispatch Status: {d.vehicleStatus}</p>
                    <p className="font-semibold text-emerald-700">
                      Simulated ETA: {d.simulatedEtaMinutes} min ({d.progressPct}% ·{' '}
                      {d.remainingDistanceKm} km left)
                    </p>
                    <p className="text-[10px] font-bold text-amber-700">
                      SIMULATED MOVEMENT — DEMO MODE
                    </p>
                  </div>
                </Popup>
              </Marker>
            ))}

            {showUnits &&
              resources
                .filter((unit) => !myDispatchResourceIds.has(unit.id))
                .map((unit) => (
                  <Marker
                    key={unit.id}
                    position={[unit.lat, unit.lng]}
                    icon={createUnitIcon(unit.unitCode, unit.status)}
                  >
                  <Popup>
                    <div className="text-xs">
                      <p className="font-bold text-blue-700">
                        {unit.unitCode} · {unit.type}
                      </p>
                      <p className="text-slate-700">{unit.stationName}</p>
                      <p className="mt-1 font-medium text-slate-900">Status: {unit.status}</p>
                    </div>
                  </Popup>
                </Marker>
              ))}

            {showShelters &&
              shelters.map((shelter) => {
                const pct =
                  shelter.totalCapacity > 0
                    ? (shelter.currentOccupancy / shelter.totalCapacity) * 100
                    : 100;
                return (
                  <Marker
                    key={shelter.id}
                    position={[shelter.lat, shelter.lng]}
                    icon={createShelterIcon(pct, shelter.availabilityStatus)}
                  >
                    <Popup>
                      <div className="min-w-[185px] text-xs">
                        <p className="font-bold text-emerald-700">{shelter.name}</p>
                        <p className="text-slate-600">{shelter.address}</p>
                        <p className="mt-1 font-semibold text-slate-900">
                          {shelter.availableBeds} beds open ({shelter.availabilityStatus.toUpperCase()})
                        </p>
                      </div>
                    </Popup>
                  </Marker>
                );
              })}
          </MapContainer>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-red-500" /> Critical Threat
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-orange-500" /> High Threat
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-yellow-500" /> Medium Threat
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-green-500" /> Low Threat
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-blue-600" /> Response Unit
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" /> Safe Shelter
        </span>
      </div>
    </section>
  );
}
