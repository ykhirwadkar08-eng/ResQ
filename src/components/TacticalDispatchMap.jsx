import { useEffect, useMemo, useState } from 'react';
import {
  MapContainer,
  Marker,
  Polyline,
  Popup,
  useMap,
} from 'react-leaflet';
import { Crosshair, Layers, Map as MapIcon, Navigation, RotateCcw } from 'lucide-react';
import DarkTileLayer from './DarkTileLayer';
import {
  createIncidentIcon,
  createShelterIcon,
  createUnitIcon,
  haversineDistanceKm,
  PUNE_CENTER,
} from '../utils/mapHelpers';

function MapCameraController({ viewRequest }) {
  const map = useMap();

  useEffect(() => {
    if (!viewRequest) return;
    map.flyTo(viewRequest.center, viewRequest.zoom, { duration: 0.65 });
  }, [map, viewRequest]);

  return null;
}

/** Interactive tactical dispatch map for the Responder Command workspace. */
export default function TacticalDispatchMap({
  incidents,
  allIncidents,
  resources,
  shelters,
  selectedIncident,
  nearestMatchUnitId,
  isLiteMode,
  onSelectIncident,
  onDispatchUnit,
}) {
  const [showIncidents, setShowIncidents] = useState(true);
  const [showUnits, setShowUnits] = useState(true);
  const [showShelters, setShowShelters] = useState(false);
  const [showRoutes, setShowRoutes] = useState(true);
  const [viewRequest, setViewRequest] = useState(null);

  const incidentById = useMemo(
    () => new Map(allIncidents.map((inc) => [inc.id, inc])),
    [allIncidents],
  );

  const assignedVectors = useMemo(() => {
    if (!showRoutes) return [];
    return resources
      .filter((unit) => unit.assignedIncidentId)
      .map((unit) => {
        const inc = incidentById.get(unit.assignedIncidentId);
        if (!inc) return null;
        return {
          id: `${unit.id}-${inc.id}`,
          positions: [
            [unit.lat, unit.lng],
            [inc.lat, inc.lng],
          ],
          unitCode: unit.unitCode,
          incidentId: inc.id,
        };
      })
      .filter(Boolean);
  }, [resources, incidentById, showRoutes]);

  const nearestMatchUnit = useMemo(
    () => resources.find((u) => u.id === nearestMatchUnitId) || null,
    [resources, nearestMatchUnitId],
  );

  const nearestVector = useMemo(() => {
    if (
      !showRoutes ||
      !selectedIncident ||
      selectedIncident.status === 'Resolved' ||
      !nearestMatchUnit
    ) {
      return null;
    }
    return [
      [nearestMatchUnit.lat, nearestMatchUnit.lng],
      [selectedIncident.lat, selectedIncident.lng],
    ];
  }, [showRoutes, selectedIncident, nearestMatchUnit]);

  const handleFocusSelected = () => {
    if (!selectedIncident) return;
    setViewRequest({
      center: [selectedIncident.lat, selectedIncident.lng],
      zoom: 14,
      nonce: Date.now(),
    });
  };

  const handleResetView = () => {
    setViewRequest({
      center: PUNE_CENTER,
      zoom: 12,
      nonce: Date.now(),
    });
  };

  const panelClass = isLiteMode
    ? 'rounded-lg border-2 border-white bg-black p-5'
    : 'rounded-xl border border-slate-800 bg-slate-900 p-5 shadow-lg shadow-black/30';

  const layerToggleClass = (active) =>
    `inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
      active
        ? 'border-sky-500/50 bg-sky-500/15 text-sky-300'
        : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
    }`;

  return (
    <section aria-label="Tactical dispatch map" className={panelClass}>
      <div className="flex flex-col gap-3 border-b border-slate-800 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <MapIcon className="h-5 w-5 text-sky-400" />
            <h2 className="text-base font-bold text-white sm:text-lg">
              Pune Tactical Operations Map
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            {isLiteMode
              ? 'Map tiles disabled in Lite Mode. Showing live tactical coordinates and dispatch distances.'
              : 'Click any incident marker to select it for triage, or click an available unit to dispatch directly.'}
          </p>
        </div>

        {!isLiteMode && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <Layers className="h-3.5 w-3.5" />
              Layers:
            </span>
            <button
              type="button"
              onClick={() => setShowIncidents((v) => !v)}
              className={layerToggleClass(showIncidents)}
            >
              Incidents ({incidents.length})
            </button>
            <button
              type="button"
              onClick={() => setShowUnits((v) => !v)}
              className={layerToggleClass(showUnits)}
            >
              Units ({resources.length})
            </button>
            <button
              type="button"
              onClick={() => setShowRoutes((v) => !v)}
              className={layerToggleClass(showRoutes)}
            >
              Vectors
            </button>
            <button
              type="button"
              onClick={() => setShowShelters((v) => !v)}
              className={layerToggleClass(showShelters)}
            >
              Shelters ({shelters.length})
            </button>

            <div className="mx-1 hidden h-4 w-px bg-slate-800 sm:block" />

            <button
              type="button"
              disabled={!selectedIncident}
              onClick={handleFocusSelected}
              className="inline-flex items-center gap-1 rounded-md border border-amber-400/40 bg-amber-400/10 px-2.5 py-1 text-[11px] font-semibold text-amber-300 transition-colors hover:bg-amber-400/20 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Crosshair className="h-3.5 w-3.5" />
              Focus {selectedIncident?.id || 'Incident'}
            </button>
            <button
              type="button"
              onClick={handleResetView}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-semibold text-slate-300 transition-colors hover:border-slate-500 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Pune View
            </button>
          </div>
        )}
      </div>

      {isLiteMode ? (
        <div className="mt-4 space-y-3">
          {selectedIncident ? (
            <div className="rounded-md border border-amber-400 p-3 text-xs">
              <p className="font-bold text-amber-300">
                Focused Incident: {selectedIncident.id} · {selectedIncident.location} (
                {selectedIncident.lat}, {selectedIncident.lng})
              </p>
              <div className="mt-2 grid gap-2 sm:grid-cols-3">
                {resources.slice(0, 6).map((unit) => {
                  const dist = haversineDistanceKm(
                    selectedIncident.lat,
                    selectedIncident.lng,
                    unit.lat,
                    unit.lng,
                  );
                  return (
                    <div
                      key={unit.id}
                      className="flex items-center justify-between rounded border border-white/40 px-2.5 py-1.5"
                    >
                      <span className="font-mono font-bold text-white">
                        {unit.unitCode} ({unit.status})
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-emerald-400">
                        <Navigation className="h-3 w-3" />
                        {dist.toFixed(1)} km
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-400">
              Select an incident below to view coordinates and unit distances.
            </p>
          )}
        </div>
      ) : (
        <>
          <div className="mt-4 h-[360px] w-full overflow-hidden rounded-lg border border-slate-800 sm:h-[400px]">
            <MapContainer
              center={PUNE_CENTER}
              zoom={12}
              scrollWheelZoom
              className="h-full w-full"
            >
              <DarkTileLayer />
              <MapCameraController viewRequest={viewRequest} />

              {/* Assigned Unit -> Incident Dispatch Vectors */}
              {assignedVectors.map((vec) => (
                <Polyline
                  key={vec.id}
                  positions={vec.positions}
                  pathOptions={{
                    color: '#38bdf8',
                    weight: 2.5,
                    opacity: 0.75,
                  }}
                />
              ))}

              {/* Recommended Nearest Match Unit -> Selected Incident Vector */}
              {nearestVector && (
                <Polyline
                  positions={nearestVector}
                  pathOptions={{
                    color: '#34d399',
                    weight: 3,
                    dashArray: '6 6',
                    opacity: 0.9,
                  }}
                />
              )}

              {/* Incident Markers */}
              {showIncidents &&
                incidents.map((inc) => {
                  const isSelected = selectedIncident?.id === inc.id;
                  return (
                    <Marker
                      key={inc.id}
                      position={[inc.lat, inc.lng]}
                      icon={createIncidentIcon(inc.priority, isSelected)}
                      eventHandlers={{
                        click: () => onSelectIncident(inc.id),
                      }}
                    >
                      <Popup>
                        <div className="min-w-[190px] text-xs">
                          <p className="font-bold text-red-600">
                            {inc.id} · {inc.priority} {inc.type}
                          </p>
                          <p className="mt-0.5 font-semibold text-slate-900">{inc.title}</p>
                          <p className="mt-0.5 text-slate-600">{inc.location}</p>
                          <p className="mt-1 font-medium text-slate-800">
                            Status: {inc.status} · {inc.assignedUnitIds.length} unit(s)
                          </p>
                        </div>
                      </Popup>
                    </Marker>
                  );
                })}

              {/* Emergency Unit Markers */}
              {showUnits &&
                resources.map((unit) => {
                  const isNearest = unit.id === nearestMatchUnitId;
                  const dist = selectedIncident
                    ? haversineDistanceKm(
                        selectedIncident.lat,
                        selectedIncident.lng,
                        unit.lat,
                        unit.lng,
                      )
                    : null;
                  const canDispatch =
                    unit.status === 'Available' &&
                    selectedIncident &&
                    selectedIncident.status !== 'Resolved';

                  return (
                    <Marker
                      key={unit.id}
                      position={[unit.lat, unit.lng]}
                      icon={createUnitIcon(unit.unitCode, unit.status, isNearest)}
                    >
                      <Popup>
                        <div className="min-w-[190px] text-xs">
                          <p className="font-bold text-blue-700">
                            {unit.unitCode} · {unit.type}
                            {isNearest ? ' (★ Nearest Match)' : ''}
                          </p>
                          <p className="text-slate-700">{unit.stationName}</p>
                          <p className="mt-1 font-medium text-slate-900">
                            Status: {unit.status}
                            {unit.assignedIncidentId
                              ? ` → ${unit.assignedIncidentId}`
                              : ''}
                          </p>
                          {dist !== null && (
                            <p className="mt-0.5 font-mono text-slate-700">
                              Distance to {selectedIncident.id}: {dist.toFixed(1)} km
                            </p>
                          )}
                          {canDispatch && (
                            <button
                              type="button"
                              onClick={() => onDispatchUnit(unit.id, selectedIncident.id)}
                              className="mt-2 w-full rounded bg-red-600 px-2.5 py-1 text-center text-[11px] font-bold text-white hover:bg-red-500"
                            >
                              Dispatch to {selectedIncident.id}
                            </button>
                          )}
                        </div>
                      </Popup>
                    </Marker>
                  );
                })}

              {/* Shelter Overlay Markers */}
              {showShelters &&
                shelters.map((shelter) => {
                  const pct =
                    shelter.totalCapacity > 0
                      ? (shelter.currentOccupancy / shelter.totalCapacity) * 100
                      : 100;
                  const free = Math.max(0, shelter.totalCapacity - shelter.currentOccupancy);
                  return (
                    <Marker
                      key={shelter.id}
                      position={[shelter.lat, shelter.lng]}
                      icon={createShelterIcon(pct)}
                    >
                      <Popup>
                        <div className="min-w-[180px] text-xs">
                          <p className="font-bold text-emerald-700">{shelter.name}</p>
                          <p className="mt-0.5 text-slate-700">{shelter.address}</p>
                          <p className="mt-1 font-semibold text-slate-900">
                            {free} beds open ({shelter.currentOccupancy}/{shelter.totalCapacity})
                          </p>
                        </div>
                      </Popup>
                    </Marker>
                  );
                })}
            </MapContainer>
          </div>

          {/* Map Legend */}
          <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] font-medium text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
              Critical / Active Incident
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-sky-600" />
              Available Unit
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-amber-600" />
              Dispatched Unit
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-4 bg-sky-400" />
              Active Dispatch Route
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-emerald-400" />
              Nearest Recommended Unit
            </span>
          </div>
        </>
      )}
    </section>
  );
}
