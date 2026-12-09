import { useMemo, useState } from 'react';
import { Circle, MapContainer, Marker, Polyline, Popup } from 'react-leaflet';
import { Layers } from 'lucide-react';
import { useCrisis } from '../../context/CrisisContext';
import {
  createIncidentIcon,
  createShelterIcon,
  createTeamIcon,
  createUnitIcon,
  createVolunteerIcon,
  PUNE_CENTER,
} from '../../utils/mapHelpers';
import DarkTileLayer from '../DarkTileLayer';
import { getEffectiveThreat } from '../common/ThreatBadge';

export default function AdminCrisisMapView({ compact = false, onSelectIncident }) {
  const {
    incidents,
    resources,
    responseTeams,
    volunteers,
    shelters,
    hazardZones,
    isLiteMode,
  } = useCrisis();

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

  const dispatchVectors = useMemo(() => {
    if (!layers.routes) return [];
    const incById = new Map(incidents.map((i) => [i.id, i]));
    const vectors = [];

    for (const res of resources) {
      if (res.assignedIncidentId && incById.has(res.assignedIncidentId)) {
        const target = incById.get(res.assignedIncidentId);
        vectors.push({ id: `v-r-${res.id}`, from: [res.lat, res.lng], to: [target.lat, target.lng], color: '#38bdf8' });
      }
    }
    for (const tm of responseTeams) {
      if (tm.assignedIncidentId && incById.has(tm.assignedIncidentId)) {
        const target = incById.get(tm.assignedIncidentId);
        vectors.push({ id: `v-t-${tm.id}`, from: [tm.lat, tm.lng], to: [target.lat, target.lng], color: '#818cf8' });
      }
    }
    return vectors;
  }, [incidents, resources, responseTeams, layers.routes]);

  const safeShelters = useMemo(
    () => shelters.filter((s) => s.availabilityStatus === 'open' && s.availableBeds > 0),
    [shelters],
  );

  return (
    <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-4 shadow-xl">
      <div className="mb-3 flex flex-col gap-2 border-b border-slate-800 pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-sky-400" />
          <h2 className="text-sm font-bold text-white">Operational Command Map (8 Layers)</h2>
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
                positions={[v.from, v.to]}
                pathOptions={{ color: v.color, weight: 2.5, opacity: 0.85 }}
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
              resources.map((res) => (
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
    </section>
  );
}
