import { useMemo, useState } from 'react';
import { Circle, MapContainer, Marker, Polyline, Popup } from 'react-leaflet';
import { Layers } from 'lucide-react';
import { useCrisis } from '../../context/CrisisContext';
import {
  createBaseStationIcon,
  createIncidentIcon,
  createShelterIcon,
  createTeamIcon,
  createUnitIcon,
  createVehicleMarkerIcon,
  createVolunteerIcon,
  PUNE_CENTER,
} from '../../utils/mapHelpers';
import DarkTileLayer from '../DarkTileLayer';
import { getEffectiveThreat } from '../common/ThreatBadge';
import DemoControlPanel from './DemoControlPanel';

const VEHICLE_FILTERS = [
  { id: 'ALL', label: 'All Vehicles' },
  { id: 'AMBULANCE', label: 'Ambulances' },
  { id: 'FIRE_ENGINE', label: 'Fire Engines' },
  { id: 'POLICE', label: 'Police' },
  { id: 'RESCUE', label: 'Rescue Teams' },
];

function matchesVehicleFilter(item, filter) {
  if (filter === 'ALL') return true;
  const role = String(item.vehicleRole || '').toUpperCase();
  const cat = String(item.category || '').toLowerCase();
  const type = String(item.resourceType || item.type || '').toLowerCase();
  if (filter === 'AMBULANCE') return role === 'AMBULANCE' || cat.includes('medical') || type.includes('ambulance');
  if (filter === 'FIRE_ENGINE') return role === 'FIRE_ENGINE' || (cat.includes('fire') && !type.includes('rescue'));
  if (filter === 'POLICE') return role === 'POLICE' || cat.includes('police');
  if (filter === 'RESCUE') return role === 'RESCUE' || role === 'DISASTER_RESPONSE' || type.includes('rescue') || cat.includes('disaster');
  return true;
}

export default function AdminCrisisMapView({ compact = false, onSelectIncident }) {
  const {
    incidents,
    resources,
    responseTeams,
    volunteers,
    shelters,
    hazardZones,
    simulationState,
    isLiteMode,
  } = useCrisis();

  const [vehicleFilter, setVehicleFilter] = useState('ALL');

  const [layers, setLayers] = useState({
    incidents: true,
    threatZones: true,
    vehicles: true,
    shelters: true,
    teams: true,
    volunteers: true,
    routes: true,
    safeZones: true,
  });

  const toggle = (key) => setLayers((prev) => ({ ...prev, [key]: !prev[key] }));

  const activeIncidents = useMemo(
    () => incidents.filter((i) => i.status !== 'RESOLVED' && i.status !== 'REJECTED'),
    [incidents],
  );

  const activeDispatches = useMemo(
    () => (simulationState?.dispatches || []).filter((d) => matchesVehicleFilter(d, vehicleFilter)),
    [simulationState?.dispatches, vehicleFilter],
  );

  const ambientPatrols = useMemo(
    () => (simulationState?.ambientPatrols || []).filter((p) => matchesVehicleFilter(p, vehicleFilter)),
    [simulationState?.ambientPatrols, vehicleFilter],
  );

  const activeDispatchResourceIds = useMemo(
    () =>
      new Set([
        ...(simulationState?.dispatches || []).map((d) => d.resourceId),
        ...(simulationState?.ambientPatrols || []).map((p) => p.resourceId),
      ]),
    [simulationState?.dispatches, simulationState?.ambientPatrols],
  );

  const filteredBaseResources = useMemo(
    () =>
      resources.filter(
        (r) => !activeDispatchResourceIds.has(r.id) && matchesVehicleFilter(r, vehicleFilter),
      ),
    [resources, activeDispatchResourceIds, vehicleFilter],
  );

  const dispatchVectors = useMemo(() => {
    if (!layers.routes) return [];
    const incById = new Map(incidents.map((i) => [i.id, i]));
    const vectors = [];

    for (const d of activeDispatches) {
      if (Array.isArray(d.routeCoords) && d.routeCoords.length >= 2) {
        vectors.push({
          id: `sim-route-${d.id}`,
          positions: d.routeCoords,
          color:
            d.vehicleRole === 'FIRE_ENGINE'
              ? '#ef4444'
              : d.vehicleRole === 'AMBULANCE'
                ? '#38bdf8'
                : d.vehicleRole === 'POLICE'
                  ? '#93c5fd'
                  : '#34d399',
          dashed: false,
        });
      }
    }

    for (const res of filteredBaseResources) {
      if (res.assignedIncidentId && incById.has(res.assignedIncidentId)) {
        const target = incById.get(res.assignedIncidentId);
        vectors.push({
          id: `v-r-${res.id}`,
          positions: [[res.lat, res.lng], [target.lat, target.lng]],
          color: '#38bdf8',
          dashed: true,
        });
      }
    }
    for (const tm of responseTeams) {
      if (tm.assignedIncidentId && incById.has(tm.assignedIncidentId)) {
        const target = incById.get(tm.assignedIncidentId);
        vectors.push({
          id: `v-t-${tm.id}`,
          positions: [[tm.lat, tm.lng], [target.lat, target.lng]],
          color: '#818cf8',
          dashed: true,
        });
      }
    }
    return vectors;
  }, [incidents, activeDispatches, filteredBaseResources, responseTeams, layers.routes]);

  const safeShelters = useMemo(
    () => shelters.filter((s) => s.availabilityStatus === 'open' && s.availableBeds > 0),
    [shelters],
  );

  return (
    <div className="space-y-4">
      {!compact && <DemoControlPanel />}
      <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-4 shadow-xl">
        <div className="mb-3 flex flex-col gap-2 border-b border-slate-800 pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <Layers className="h-4 w-4 text-sky-400" />
            <h2 className="text-sm font-bold text-white">Operational Command Map (8 Layers)</h2>
            <span className="rounded-full border border-amber-400/40 bg-amber-400/10 px-2 py-0.5 text-[10px] font-bold text-amber-300">
              SIMULATED MOVEMENT — DEMO MODE
            </span>
          </div>

        <div className="flex flex-wrap gap-1.5 text-[11px]">
          {[
            ['incidents', `Incidents (${activeIncidents.length})`],
            ['threatZones', 'Threat Zones'],
            ['vehicles', `Vehicles (${resources.length})`],
            ['teams', `Teams (${responseTeams.length})`],
            ['volunteers', `Volunteers (${volunteers.length})`],
            ['shelters', `Shelters (${shelters.length})`],
            ['routes', 'Dispatch Routes'],
            ['safeZones', 'Safe Zones'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => toggle(key)}
              className={`rounded-lg border px-2 py-1 font-semibold ${
                layers[key]
                  ? 'border-blue-500/50 bg-blue-500/20 text-blue-200'
                  : 'border-slate-800 bg-slate-950 text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {isLiteMode ? (
        <div className="rounded-xl border border-amber-400/40 bg-slate-950 p-4 text-xs text-amber-200">
          Lite Mode enabled — Map tiles disabled. Active incidents: {activeIncidents.length}, Available units:{' '}
          {resources.filter((r) => r.status === 'Available').length}.
        </div>
      ) : (
        <div className={`${compact ? 'h-[360px]' : 'h-[500px]'} w-full overflow-hidden rounded-xl border border-slate-700/60`}>
          <MapContainer center={PUNE_CENTER} zoom={12} scrollWheelZoom className="h-full w-full">
            <DarkTileLayer />

            {layers.threatZones &&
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

            {layers.safeZones &&
              safeShelters.map((s) => (
                <Circle
                  key={`sz-${s.id}`}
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

            {dispatchVectors.map((v) => (
              <Polyline
                key={v.id}
                positions={v.positions}
                pathOptions={{
                  color: v.color,
                  weight: v.dashed ? 2 : 3.5,
                  opacity: v.dashed ? 0.6 : 0.9,
                  dashArray: v.dashed ? '5 6' : undefined,
                }}
              />
            ))}

            {layers.incidents &&
              activeIncidents.map((inc) => {
                const threat = getEffectiveThreat(inc);
                return (
                  <Marker
                    key={inc.id}
                    position={[inc.lat, inc.lng]}
                    icon={createIncidentIcon(threat.level, false, inc.status)}
                    eventHandlers={{
                      click: () => onSelectIncident?.(inc.id),
                    }}
                  >
                    <Popup>
                      <div className="min-w-[190px] text-xs">
                        <p className="font-bold text-slate-900">
                          {inc.incidentCode} · {threat.level} ({threat.source})
                        </p>
                        <p className="font-semibold text-slate-800">{inc.title}</p>
                        <p className="text-slate-600">{inc.location} · {inc.status}</p>
                      </div>
                    </Popup>
                  </Marker>
                );
              })}

            {layers.vehicles &&
              activeDispatches.map((d) => (
                <Marker
                  key={`base-${d.id}`}
                  position={[d.baseLat, d.baseLng]}
                  icon={createBaseStationIcon(d.unitCode)}
                >
                  <Popup>
                    <div className="text-xs">
                      <p className="font-bold text-slate-900">Base Station · {d.unitCode}</p>
                      <p className="text-slate-600">{d.stationName}</p>
                    </div>
                  </Popup>
                </Marker>
              ))}

            {layers.vehicles &&
              activeDispatches.map((d) => (
                <Marker
                  key={`sim-${d.id}`}
                  position={[d.currentLat, d.currentLng]}
                  icon={createVehicleMarkerIcon(d)}
                >
                  <Popup>
                    <div className="min-w-[220px] space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">{d.unitCode}</span>
                        <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-800">
                          {d.vehicleStatus}
                        </span>
                      </div>
                      <p className="text-slate-700">{d.resourceType}</p>
                      <p className="font-semibold text-slate-800">
                        Assigned: {d.incidentCode} · {d.incidentTitle}
                      </p>
                      <p className="text-slate-600">
                        Simulated Location: {d.currentLat.toFixed(4)}, {d.currentLng.toFixed(4)}
                      </p>
                      <p className="text-slate-600">Destination: {d.incidentLocation}</p>
                      <p className="font-semibold text-blue-700">
                        Simulated ETA: {d.simulatedEtaMinutes} min ({d.simulatedEtaSeconds}s)
                      </p>
                      <p className="text-slate-700">
                        Route Progress: {d.progressPct}% ({d.remainingDistanceKm} / {d.totalDistanceKm} km)
                      </p>
                      <p className="text-[10px] font-bold uppercase text-amber-700">
                        SIMULATED MOVEMENT — DEMO MODE
                      </p>
                    </div>
                  </Popup>
                </Marker>
              ))}

            {layers.vehicles &&
              ambientPatrols.map((p) => (
                <Marker
                  key={`patrol-${p.id}`}
                  position={[p.currentLat, p.currentLng]}
                  icon={createVehicleMarkerIcon(p)}
                >
                  <Popup>
                    <div className="min-w-[200px] space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">{p.unitCode}</span>
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                          PATROL
                        </span>
                      </div>
                      <p className="text-slate-700">{p.resourceType}</p>
                      <p className="text-slate-600">Base: {p.stationName}</p>
                      <p className="text-slate-600">
                        Simulated Location: {p.currentLat.toFixed(4)}, {p.currentLng.toFixed(4)}
                      </p>
                      <p className="text-[10px] font-bold uppercase text-amber-700">
                        AMBIENT PATROL — DEMO SHOW
                      </p>
                    </div>
                  </Popup>
                </Marker>
              ))}

            {layers.vehicles &&
              filteredBaseResources.map((res) => (
                <Marker
                  key={res.id}
                  position={[res.lat, res.lng]}
                  icon={createUnitIcon(res.unitCode, res.status)}
                >
                  <Popup>
                    <div className="text-xs">
                      <p className="font-bold text-blue-700">{res.unitCode} ({res.type})</p>
                      <p className="text-slate-700">{res.stationName}</p>
                      <p className="font-medium text-slate-900">
                        {res.status}{res.assignedIncidentCode ? ` → ${res.assignedIncidentCode}` : ''}
                      </p>
                    </div>
                  </Popup>
                </Marker>
              ))}

            {layers.teams &&
              responseTeams.map((tm) => (
                <Marker
                  key={tm.id}
                  position={[tm.lat, tm.lng]}
                  icon={createTeamIcon(tm.teamCode)}
                >
                  <Popup>
                    <div className="text-xs">
                      <p className="font-bold text-indigo-700">{tm.teamCode} · {tm.name}</p>
                      <p className="text-slate-700">Lead: {tm.leadName} ({tm.memberCount} members)</p>
                      <p className="font-medium text-slate-900">Status: {tm.status}</p>
                    </div>
                  </Popup>
                </Marker>
              ))}

            {layers.volunteers &&
              volunteers.map((v) => {
                const initials = v.fullName
                  .split(' ')
                  .map((p) => p[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase();
                return (
                  <Marker
                    key={v.id}
                    position={[v.lat, v.lng]}
                    icon={createVolunteerIcon(initials)}
                  >
                    <Popup>
                      <div className="text-xs">
                        <p className="font-bold text-teal-700">{v.fullName}</p>
                        <p className="text-slate-600">{v.skills.join(', ')}</p>
                        <p className="font-medium text-slate-900">{v.availability}</p>
                      </div>
                    </Popup>
                  </Marker>
                );
              })}

            {layers.shelters &&
              shelters.map((s) => {
                const pct = s.totalCapacity > 0 ? (s.currentOccupancy / s.totalCapacity) * 100 : 100;
                return (
                  <Marker
                    key={s.id}
                    position={[s.lat, s.lng]}
                    icon={createShelterIcon(pct, s.availabilityStatus)}
                  >
                    <Popup>
                      <div className="text-xs">
                        <p className="font-bold text-emerald-700">{s.name}</p>
                        <p className="text-slate-700">
                          {s.availableBeds} beds open · {s.availabilityStatus.toUpperCase()}
                        </p>
                      </div>
                    </Popup>
                  </Marker>
                );
              })}
          </MapContainer>
        </div>
      )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="mr-1 font-semibold uppercase tracking-wider text-slate-400">
              Vehicle Filter:
            </span>
            {VEHICLE_FILTERS.map((vf) => (
              <button
                key={vf.id}
                type="button"
                onClick={() => setVehicleFilter(vf.id)}
                className={`rounded-lg border px-2.5 py-1 font-semibold ${
                  vehicleFilter === vf.id
                    ? 'border-sky-500/50 bg-sky-500/20 text-sky-200'
                    : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
                }`}
              >
                {vf.label}
              </button>
            ))}
          </div>
          <span className="text-[11px] text-slate-400">
            {activeDispatches.length} active simulated vehicle{activeDispatches.length === 1 ? '' : 's'}
          </span>
        </div>
      </section>
    </div>
  );
}
