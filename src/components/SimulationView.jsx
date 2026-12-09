import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { Circle, MapContainer, Marker, Polyline, Popup } from 'react-leaflet';
import {
  Activity,
  AlertTriangle,
  Ambulance,
  Clock,
  Flame,
  Hospital,
  MapPin,
  Pause,
  Play,
  Radio,
  RotateCcw,
  ShieldAlert,
  Truck,
  Zap,
} from 'lucide-react';
import DarkTileLayer from './DarkTileLayer';
import { haversineDistanceKm, PUNE_CENTER } from '../utils/mapHelpers';

const SCENARIOS = {
  swargate: {
    id: 'swargate',
    label: 'Swargate Multi-Vehicle Pileup & Fire',
    type: 'Fire & Trauma',
    severity: 'Critical',
    locationName: 'Swargate Junction, Pune',
    incident: [18.5018, 73.8636],
    description:
      'Multi-vehicle collision near Swargate Bus Terminus with fuel tank ignition and 6+ trauma casualties.',
    vehicles: [
      {
        id: 'AMB-101',
        kind: 'ambulance',
        label: 'AMB-101',
        stationName: 'Shivajinagar EMS Base',
        targetHospitalId: 'ruby-hall',
        toSceneWaypoints: [
          [18.5308, 73.8475],
          [18.5225, 73.8528],
          [18.5135, 73.8576],
          [18.5018, 73.8636],
        ],
        toHospitalWaypoints: [
          [18.5018, 73.8636],
          [18.5125, 73.8695],
          [18.5245, 73.8742],
          [18.5335, 73.8772],
        ],
      },
      {
        id: 'AMB-104',
        kind: 'ambulance',
        label: 'AMB-104',
        stationName: 'Kothrud Trauma Unit',
        targetHospitalId: 'sahyadri',
        toSceneWaypoints: [
          [18.5074, 73.8077],
          [18.5062, 73.8285],
          [18.5042, 73.8472],
          [18.5018, 73.8636],
        ],
        toHospitalWaypoints: [
          [18.5018, 73.8636],
          [18.5078, 73.8522],
          [18.5126, 73.8442],
          [18.5158, 73.8384],
        ],
      },
      {
        id: 'FIRE-201',
        kind: 'fire',
        label: 'FIRE-201',
        stationName: 'Kasba Peth Fire Station',
        toSceneWaypoints: [
          [18.5208, 73.8562],
          [18.5142, 73.8595],
          [18.5082, 73.8618],
          [18.5018, 73.8636],
        ],
      },
      {
        id: 'FIRE-205',
        kind: 'fire',
        label: 'FIRE-205',
        stationName: 'Kondhwa Fire Brigade',
        toSceneWaypoints: [
          [18.4745, 73.8842],
          [18.4835, 73.8765],
          [18.4932, 73.8698],
          [18.5018, 73.8636],
        ],
      },
    ],
  },
  hadapsar: {
    id: 'hadapsar',
    label: 'Hadapsar Flash Flood & Medical Surge',
    type: 'Flood & Medical',
    severity: 'Critical',
    locationName: 'Hadapsar Gadital, Pune',
    incident: [18.5089, 73.9259],
    description:
      'Sudden stormwater surge submerging Hadapsar arterial junction with stranded commuters needing urgent medical evacuation.',
    vehicles: [
      {
        id: 'AMB-101',
        kind: 'ambulance',
        label: 'AMB-101',
        stationName: 'Koregaon Park EMS',
        targetHospitalId: 'jehangir',
        toSceneWaypoints: [
          [18.5362, 73.894],
          [18.5268, 73.9045],
          [18.5175, 73.9162],
          [18.5089, 73.9259],
        ],
        toHospitalWaypoints: [
          [18.5089, 73.9259],
          [18.5172, 73.9085],
          [18.5248, 73.8915],
          [18.5305, 73.8768],
        ],
      },
      {
        id: 'AMB-104',
        kind: 'ambulance',
        label: 'AMB-104',
        stationName: 'Viman Nagar ALS',
        targetHospitalId: 'sassoon',
        toSceneWaypoints: [
          [18.5679, 73.9143],
          [18.5485, 73.9182],
          [18.5282, 73.9225],
          [18.5089, 73.9259],
        ],
        toHospitalWaypoints: [
          [18.5089, 73.9259],
          [18.5162, 73.9078],
          [18.5228, 73.8902],
          [18.5284, 73.8744],
        ],
      },
      {
        id: 'FIRE-201',
        kind: 'fire',
        label: 'FIRE-201',
        stationName: 'Magarpatta Rescue Base',
        toSceneWaypoints: [
          [18.5152, 73.9345],
          [18.5128, 73.9312],
          [18.5105, 73.9284],
          [18.5089, 73.9259],
        ],
      },
      {
        id: 'FIRE-205',
        kind: 'fire',
        label: 'FIRE-205',
        stationName: 'Wanowrie Fire & Flood Unit',
        toSceneWaypoints: [
          [18.4935, 73.9005],
          [18.4988, 73.9092],
          [18.5041, 73.9178],
          [18.5089, 73.9259],
        ],
      },
    ],
  },
};

const INITIAL_HOSPITALS = [
  {
    id: 'ruby-hall',
    name: 'Ruby Hall Clinic (Sassoon Rd)',
    lat: 18.5335,
    lng: 73.8772,
    availableBeds: 18,
    totalBeds: 45,
    unitLabel: 'ICU & Trauma Beds',
    tags: ['Level-1 Trauma', 'Cardiac ICU'],
  },
  {
    id: 'jehangir',
    name: 'Jehangir Hospital (Bund Garden)',
    lat: 18.5305,
    lng: 73.8768,
    availableBeds: 12,
    totalBeds: 38,
    unitLabel: 'Beds',
    tags: ['Emergency ER', 'Neuro Trauma'],
  },
  {
    id: 'sahyadri',
    name: 'Sahyadri Super Speciality Hospital (Deccan)',
    lat: 18.5158,
    lng: 73.8384,
    availableBeds: 9,
    totalBeds: 30,
    unitLabel: 'Beds',
    tags: ['Burn Unit', 'Critical Care'],
  },
  {
    id: 'sassoon',
    name: 'Sassoon General Hospital (Station Rd)',
    lat: 18.5284,
    lng: 73.8744,
    availableBeds: 24,
    totalBeds: 60,
    unitLabel: 'Emergency Beds',
    tags: ['Mass Casualty', '24x7 Trauma'],
  },
];

function interpolatePath(waypoints, progress) {
  if (!waypoints || waypoints.length === 0) return PUNE_CENTER;
  if (waypoints.length === 1 || progress <= 0) return waypoints[0];
  if (progress >= 1) return waypoints[waypoints.length - 1];

  const totalSegments = waypoints.length - 1;
  const scaled = progress * totalSegments;
  const segIndex = Math.min(totalSegments - 1, Math.floor(scaled));
  const localT = scaled - segIndex;
  const [lat1, lng1] = waypoints[segIndex];
  const [lat2, lng2] = waypoints[segIndex + 1];
  return [lat1 + (lat2 - lat1) * localT, lng1 + (lng2 - lng1) * localT];
}

function createVehicleIcon(vehicle) {
  const isAmb = vehicle.kind === 'ambulance';
  const ringColor = isAmb ? '#22d3ee' : '#f97316';
  const bg = isAmb ? '#083344' : '#431407';
  const badgeText = isAmb ? 'AMB' : 'FIRE';
  const pulse =
    vehicle.status === 'EN ROUTE TO SCENE' || vehicle.status === 'TRANSPORTING TO HOSPITAL';

  return L.divIcon({
    className: 'aegis-sim-vehicle-icon',
    iconSize: [44, 44],
    iconAnchor: [22, 22],
    popupAnchor: [0, -18],
    html: `
      <div style="position:relative;width:44px;height:44px;display:flex;align-items:center;justify-content:center;">
        ${
          pulse
            ? `<span style="position:absolute;width:36px;height:36px;border-radius:9999px;background:${ringColor};opacity:0.32;animation:ping 1.4s cubic-bezier(0,0,0.2,1) infinite;"></span>`
            : ''
        }
        <div style="position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:3px 6px;border-radius:8px;background:${bg};border:2px solid ${ringColor};box-shadow:0 0 14px ${ringColor}80;color:#ffffff;font-family:monospace;line-height:1;">
          <span style="font-size:9px;font-weight:800;letter-spacing:0.04em;">${vehicle.label}</span>
          <span style="font-size:7px;color:${ringColor};margin-top:1px;">${badgeText}</span>
        </div>
      </div>
    `,
  });
}

function createHospitalIcon(hasIncoming) {
  const border = hasIncoming ? '#fbbf24' : '#10b981';
  return L.divIcon({
    className: 'aegis-sim-hospital-icon',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
    html: `
      <div style="width:28px;height:28px;border-radius:8px;background:#064e3b;border:2px solid ${border};display:flex;align-items:center;justify-content:center;color:#ecfdf5;font-weight:900;font-family:sans-serif;font-size:13px;box-shadow:0 0 12px ${border}77;">
        H
      </div>
    `,
  });
}

function createIncidentIcon() {
  return L.divIcon({
    className: 'aegis-sim-incident-icon',
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -16],
    html: `
      <div style="position:relative;width:32px;height:32px;display:flex;align-items:center;justify-content:center;">
        <span style="position:absolute;width:28px;height:28px;border-radius:9999px;background:#ef4444;opacity:0.45;animation:ping 1.2s infinite;"></span>
        <span style="position:relative;width:14px;height:14px;border-radius:9999px;background:#ef4444;border:2px solid #ffffff;box-shadow:0 0 14px #ef4444;"></span>
      </div>
    `,
  });
}

function buildInitialVehicles(scenarioKey) {
  const scenario = SCENARIOS[scenarioKey];
  return scenario.vehicles.map((v) => ({
    ...v,
    lat: v.toSceneWaypoints[0][0],
    lng: v.toSceneWaypoints[0][1],
    phase: 'toScene', // 'toScene' | 'onScene' | 'toHospital' | 'completed'
    progress: 0,
    onSceneTicks: 0,
    status: 'STANDBY',
    etaSeconds: 20,
  }));
}

function formatSimTime(seconds) {
  const mins = String(Math.floor(seconds / 60)).padStart(2, '0');
  const secs = String(seconds % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export default function SimulationView() {
  const [scenarioKey, setScenarioKey] = useState('swargate');
  const [isRunning, setIsRunning] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [elapsedTicks, setElapsedTicks] = useState(0);
  const [vehicles, setVehicles] = useState(() => buildInitialVehicles('swargate'));
  const [hospitals, setHospitals] = useState(() =>
    INITIAL_HOSPITALS.map((h) => ({ ...h, flashBadge: null })),
  );
  const [eventFeed, setEventFeed] = useState([
    {
      id: 'init-1',
      time: '00:00',
      level: 'info',
      text: 'Simulation Engine armed. Press "Start Emergency Simulation" to dispatch units.',
    },
  ]);

  const hospitalsRef = useRef(hospitals);
  hospitalsRef.current = hospitals;

  const scenario = SCENARIOS[scenarioKey];

  const appendEvent = (timeLabel, level, text) => {
    setEventFeed((prev) => [
      { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, time: timeLabel, level, text },
      ...prev.slice(0, 24),
    ]);
  };

  const resetSimulation = (nextScenarioKey = scenarioKey) => {
    setIsRunning(false);
    setElapsedTicks(0);
    setVehicles(buildInitialVehicles(nextScenarioKey));
    setHospitals(INITIAL_HOSPITALS.map((h) => ({ ...h, flashBadge: null })));
    setEventFeed([
      {
        id: `reset-${Date.now()}`,
        time: '00:00',
        level: 'info',
        text: `Scenario loaded: ${SCENARIOS[nextScenarioKey].label}. Ready for dispatch.`,
      },
    ]);
  };

  const handleScenarioChange = (key) => {
    setScenarioKey(key);
    resetSimulation(key);
  };

  const handleStart = () => {
    if (!isRunning && elapsedTicks === 0) {
      setVehicles((prev) =>
        prev.map((v) => ({
          ...v,
          status: 'EN ROUTE TO SCENE',
        })),
      );
      appendEvent(
        '00:00',
        'alert',
        `CRITICAL ${scenario.type} triggered at ${scenario.locationName}. Dispatching AMB-101, AMB-104, FIRE-201, FIRE-205.`,
      );
    }
    setIsRunning(true);
  };

  useEffect(() => {
    if (!isRunning) return undefined;

    const timer = setInterval(() => {
      const stepDelta = speed === 2 ? 0.025 : 0.0125;

      setElapsedTicks((prevTicks) => {
        const nextTicks = prevTicks + 1;
        const simSec = Math.floor((nextTicks * 250 * speed) / 1000);
        const timeStr = formatSimTime(simSec);

        setVehicles((prevVehicles) =>
          prevVehicles.map((v) => {
            if (v.phase === 'completed') return v;

            if (v.phase === 'toScene') {
              const nextProg = Math.min(1, v.progress + stepDelta);
              const [lat, lng] = interpolatePath(v.toSceneWaypoints, nextProg);
              const remainingEta = Math.max(0, Math.ceil(((1 - nextProg) / stepDelta) * 0.25));

              if (nextProg >= 1) {
                if (v.kind === 'fire') {
                  appendEvent(
                    timeStr,
                    'dispatch',
                    `${v.label} arrived ON SCENE at ${scenario.locationName} — suppression & extrication active.`,
                  );
                  return {
                    ...v,
                    lat,
                    lng,
                    progress: 1,
                    phase: 'completed',
                    status: 'ON SCENE',
                    etaSeconds: 0,
                  };
                }
                appendEvent(
                  timeStr,
                  'dispatch',
                  `${v.label} reached ${scenario.locationName}. Stabilizing patient for hospital transport.`,
                );
                return {
                  ...v,
                  lat,
                  lng,
                  progress: 1,
                  phase: 'onScene',
                  onSceneTicks: 0,
                  status: 'ON SCENE',
                  etaSeconds: 0,
                };
              }

              return {
                ...v,
                lat,
                lng,
                progress: nextProg,
                status: 'EN ROUTE TO SCENE',
                etaSeconds: remainingEta,
              };
            }

            if (v.phase === 'onScene') {
              const nextOnScene = v.onSceneTicks + 1;
              if (nextOnScene >= (speed === 2 ? 3 : 6)) {
                const targetHosp = hospitalsRef.current.find((h) => h.id === v.targetHospitalId);
                appendEvent(
                  timeStr,
                  'transport',
                  `${v.label} departed scene — TRANSPORTING TO HOSPITAL (${targetHosp?.name || 'Pune Hospital'}).`,
                );
                return {
                  ...v,
                  phase: 'toHospital',
                  progress: 0,
                  status: 'TRANSPORTING TO HOSPITAL',
                  etaSeconds: Math.ceil((1 / stepDelta) * 0.25),
                };
              }
              return { ...v, onSceneTicks: nextOnScene };
            }

            if (v.phase === 'toHospital') {
              const nextProg = Math.min(1, v.progress + stepDelta);
              const [lat, lng] = interpolatePath(v.toHospitalWaypoints, nextProg);
              const remainingEta = Math.max(0, Math.ceil(((1 - nextProg) / stepDelta) * 0.25));

              if (nextProg >= 1) {
                const hospId = v.targetHospitalId;
                const targetHosp = hospitalsRef.current.find((h) => h.id === hospId);
                setHospitals((prevHosp) =>
                  prevHosp.map((h) =>
                    h.id === hospId
                      ? {
                          ...h,
                          availableBeds: Math.max(0, h.availableBeds - 1),
                          flashBadge: `-1 Bed Reserved (${v.label} Arrived)`,
                        }
                      : h,
                  ),
                );
                appendEvent(
                  timeStr,
                  'hospital',
                  `🏥 ${v.label} arrived at ${targetHosp?.name || hospId}. -1 Bed Reserved; patient admitted to Trauma ER.`,
                );
                return {
                  ...v,
                  lat,
                  lng,
                  progress: 1,
                  phase: 'completed',
                  status: 'AT HOSPITAL',
                  etaSeconds: 0,
                };
              }

              return {
                ...v,
                lat,
                lng,
                progress: nextProg,
                status: 'TRANSPORTING TO HOSPITAL',
                etaSeconds: remainingEta,
              };
            }

            return v;
          }),
        );

        return nextTicks;
      });
    }, 250);

    return () => clearInterval(timer);
  }, [isRunning, speed, scenario.locationName, scenario.type]);

  const simSeconds = Math.floor((elapsedTicks * 250 * speed) / 1000);

  const incomingByHospital = useMemo(() => {
    const map = {};
    vehicles.forEach((v) => {
      if (
        v.kind === 'ambulance' &&
        v.targetHospitalId &&
        (v.status === 'EN ROUTE TO SCENE' || v.status === 'TRANSPORTING TO HOSPITAL')
      ) {
        map[v.targetHospitalId] = map[v.targetHospitalId] || [];
        map[v.targetHospitalId].push(v.label);
      }
    });
    return map;
  }, [vehicles]);

  return (
    <div className="space-y-5">
      {/* Top Simulation Control Bar */}
      <section className="rounded-2xl border border-white/10 bg-slate-900/85 p-4 shadow-xl backdrop-blur-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-500/15 text-emerald-400">
              <Radio className="h-5 w-5 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-white sm:text-lg">
                  Pune Live Emergency Dispatch Simulation
                </h1>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-ping" />
                  LIVE SIM
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Real-time multi-unit vehicle routing, ETA telemetry &amp; hospital bed reservation
              </p>
            </div>
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select Simulation Scenario"
              value={scenarioKey}
              onChange={(e) => handleScenarioChange(e.target.value)}
              className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-200 focus:border-emerald-500 focus:outline-none"
            >
              {Object.values(SCENARIOS).map((sc) => (
                <option key={sc.id} value={sc.id}>
                  {sc.label}
                </option>
              ))}
            </select>

            {!isRunning ? (
              <button
                type="button"
                onClick={handleStart}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-3.5 py-2 text-xs font-bold text-white shadow-lg shadow-emerald-600/25 transition hover:brightness-110"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>
                  {elapsedTicks > 0 ? '▶ Resume Simulation' : '▶ Start Emergency Simulation'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsRunning(false)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/50 bg-amber-500/20 px-3.5 py-2 text-xs font-bold text-amber-300 hover:bg-amber-500/30"
              >
                <Pause className="h-3.5 w-3.5" />
                <span>⏸ Pause</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => resetSimulation(scenarioKey)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-300 hover:border-slate-500 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>🔄 Reset</span>
            </button>

            <div
              role="group"
              aria-label="Simulation speed"
              className="inline-flex items-center rounded-xl border border-slate-700 bg-slate-950 p-0.5 text-xs font-bold"
            >
              {[1, 2].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSpeed(s)}
                  className={`rounded-lg px-2.5 py-1.5 transition ${
                    speed === s ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {s}x
                </button>
              ))}
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 font-mono text-xs font-bold text-cyan-300">
              <Clock className="h-3.5 w-3.5" />
              {formatSimTime(simSeconds)}
            </span>
          </div>
        </div>
      </section>

      {/* Main 12-Column Grid: Map + Hospitals Panel */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left/Center: Live Leaflet Simulation Map + Unit Telemetry */}
        <section className="space-y-4 rounded-2xl border border-white/10 bg-slate-900/80 p-4 shadow-xl lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-rose-400" />
              <span className="text-sm font-bold text-white">{scenario.locationName}</span>
              <span className="rounded-full border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-rose-300">
                {scenario.severity} • {scenario.type}
              </span>
            </div>
            <span className="font-mono text-[11px] text-slate-400">
              250ms GPS Tick • 4 Active Units
            </span>
          </div>

          <div className="relative h-[400px] w-full overflow-hidden rounded-xl border border-white/10 lg:h-[440px]">
            <MapContainer
              center={PUNE_CENTER}
              zoom={13}
              scrollWheelZoom
              className="h-full w-full"
            >
              <DarkTileLayer />

              {/* Active Emergency Hazard Ring */}
              <Circle
                center={scenario.incident}
                radius={420}
                pathOptions={{
                  color: '#ef4444',
                  fillColor: '#ef4444',
                  fillOpacity: 0.2,
                  weight: 2,
                }}
              />

              {/* Incident Marker */}
              <Marker position={scenario.incident} icon={createIncidentIcon()}>
                <Popup>
                  <div className="text-xs">
                    <p className="font-bold text-rose-600">{scenario.label}</p>
                    <p className="mt-1 text-slate-700">{scenario.description}</p>
                  </div>
                </Popup>
              </Marker>

              {/* Dashed Route Polylines */}
              {vehicles.map((v) => (
                <Polyline
                  key={`line-scene-${v.id}`}
                  positions={v.toSceneWaypoints}
                  pathOptions={{
                    color: v.kind === 'ambulance' ? '#22d3ee' : '#f97316',
                    weight: 2.5,
                    opacity: 0.65,
                    dashArray: '6 8',
                  }}
                />
              ))}
              {vehicles
                .filter((v) => v.kind === 'ambulance' && v.toHospitalWaypoints)
                .map((v) => (
                  <Polyline
                    key={`line-hosp-${v.id}`}
                    positions={v.toHospitalWaypoints}
                    pathOptions={{
                      color: '#10b981',
                      weight: 2.5,
                      opacity: v.phase === 'toHospital' || v.phase === 'completed' ? 0.9 : 0.3,
                      dashArray: '4 6',
                    }}
                  />
                ))}

              {/* Hospital Markers */}
              {hospitals.map((hosp) => (
                <Marker
                  key={hosp.id}
                  position={[hosp.lat, hosp.lng]}
                  icon={createHospitalIcon(Boolean(incomingByHospital[hosp.id]?.length))}
                >
                  <Popup>
                    <div className="text-xs">
                      <p className="font-bold text-emerald-700">{hosp.name}</p>
                      <p className="mt-1 font-semibold">
                        {hosp.availableBeds} / {hosp.totalBeds} {hosp.unitLabel} Available
                      </p>
                    </div>
                  </Popup>
                </Marker>
              ))}

              {/* Live Moving Vehicle Markers */}
              {vehicles.map((v) => (
                <Marker key={v.id} position={[v.lat, v.lng]} icon={createVehicleIcon(v)}>
                  <Popup>
                    <div className="text-xs">
                      <p className="font-bold">{v.label}</p>
                      <p>Status: {v.status}</p>
                      <p>Station: {v.stationName}</p>
                      {v.etaSeconds > 0 && <p>ETA: {v.etaSeconds}s</p>}
                    </div>
                  </Popup>
                </Marker>
              ))}
            </MapContainer>
          </div>

          {/* Live Unit Telemetry Cards */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {vehicles.map((v) => {
              const isAmb = v.kind === 'ambulance';
              const statusColor =
                v.status === 'TRANSPORTING TO HOSPITAL'
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : v.status === 'EN ROUTE TO SCENE'
                    ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300'
                    : v.status === 'ON SCENE'
                      ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                      : v.status === 'AT HOSPITAL'
                        ? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-300'
                        : 'border-slate-700 bg-slate-950 text-slate-400';
              return (
                <div
                  key={v.id}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/75 px-3 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`flex h-8 w-8 items-center justify-center rounded-lg border ${
                        isAmb
                          ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300'
                          : 'border-orange-500/40 bg-orange-500/15 text-orange-300'
                      }`}
                    >
                      {isAmb ? <Ambulance className="h-4 w-4" /> : <Flame className="h-4 w-4" />}
                    </span>
                    <div>
                      <p className="font-mono font-bold text-white">{v.label}</p>
                      <p className="text-[10px] text-slate-400">{v.stationName}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className={`inline-block rounded-md border px-2 py-0.5 text-[10px] font-bold ${statusColor}`}>
                      {v.status}
                    </span>
                    <p className="mt-1 font-mono text-[10px] text-slate-400">
                      {v.etaSeconds > 0 ? `ETA ${v.etaSeconds}s` : 'ARRIVED'}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right: Nearby Pune Hospitals — Live Bed Availability */}
        <section className="space-y-3 rounded-2xl border border-white/10 bg-slate-900/80 p-4 shadow-xl lg:col-span-5">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div className="flex items-center gap-2">
              <Hospital className="h-5 w-5 text-emerald-400" />
              <div>
                <h2 className="text-sm font-bold text-white">
                  Nearby Hospitals — Live Bed Availability
                </h2>
                <p className="text-[11px] text-slate-400">
                  Auto-updates on ambulance arrival &amp; ER intake
                </p>
              </div>
            </div>
            <span className="rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
              4 PUNE ERs
            </span>
          </div>

          <div className="space-y-3">
            {hospitals.map((hosp) => {
              const pct = Math.round((hosp.availableBeds / hosp.totalBeds) * 100);
              const barColor =
                pct > 40 ? 'bg-emerald-500' : pct >= 20 ? 'bg-amber-500' : 'bg-rose-500';
              const textColor =
                pct > 40 ? 'text-emerald-400' : pct >= 20 ? 'text-amber-400' : 'text-rose-400';
              const distKm = haversineDistanceKm(
                scenario.incident[0],
                scenario.incident[1],
                hosp.lat,
                hosp.lng,
              ).toFixed(1);
              const incoming = incomingByHospital[hosp.id] || [];

              return (
                <div
                  key={hosp.id}
                  className="rounded-xl border border-white/10 bg-slate-950/80 p-3.5 transition-all"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-bold text-white sm:text-sm">{hosp.name}</h3>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {hosp.tags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] font-medium text-slate-300"
                          >
                            {tag}
                          </span>
                        ))}
                        <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-400">
                          <MapPin className="h-3 w-3 text-cyan-400" />
                          {distKm} km
                        </span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className={`font-mono text-sm font-extrabold ${textColor}`}>
                        {hosp.availableBeds} / {hosp.totalBeds}
                      </p>
                      <p className="text-[10px] text-slate-400">{hosp.unitLabel}</p>
                    </div>
                  </div>

                  {/* Capacity Bar */}
                  <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                      style={{ width: `${Math.max(4, pct)}%` }}
                    />
                  </div>

                  {/* Incoming / Flash Reservation Badges */}
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    {incoming.length > 0 ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/40 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-bold text-cyan-300">
                        <Activity className="h-3 w-3 animate-pulse" />
                        Incoming Ambulance: {incoming.join(', ')}
                      </span>
                    ) : (
                      <span className="text-[10px] text-slate-500">ER Intake Ready</span>
                    )}

                    {hosp.flashBadge && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-bold text-amber-300 animate-pulse">
                        <Zap className="h-3 w-3" />
                        {hosp.flashBadge}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Bottom Live Simulation Event Feed */}
      <section className="rounded-2xl border border-white/10 bg-slate-900/80 p-4 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-amber-400" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">
              Live Simulation Event Feed
            </h2>
          </div>
          <span className="font-mono text-[11px] text-slate-400">
            {eventFeed.length} events logged
          </span>
        </div>
        <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
          {eventFeed.map((ev) => {
            const dotColor =
              ev.level === 'alert'
                ? 'bg-rose-500'
                : ev.level === 'hospital'
                  ? 'bg-amber-400'
                  : ev.level === 'transport'
                    ? 'bg-emerald-400'
                    : ev.level === 'dispatch'
                      ? 'bg-cyan-400'
                      : 'bg-slate-400';
            return (
              <div
                key={ev.id}
                className="flex items-start gap-2.5 rounded-lg border border-white/5 bg-slate-950/70 px-3 py-2 text-xs"
              >
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${dotColor}`} />
                <span className="font-mono text-[11px] font-bold text-slate-400">[{ev.time}]</span>
                <span className="text-slate-200">{ev.text}</span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
