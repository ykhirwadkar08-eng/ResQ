import { useMemo, useState } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Polyline, Popup } from 'react-leaflet';
import {
  Activity,
  BriefcaseMedical,
  Building2,
  Check,
  CheckCircle2,
  Flame,
  HeartPulse,
  MapPin,
  Minus,
  Navigation,
  Phone,
  PhoneCall,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Waves,
  XCircle,
} from 'lucide-react';
import { useCrisis } from '../context/CrisisContext';
import { PourScrollProgress } from './MotionPrimitives';
import DarkTileLayer from './DarkTileLayer';
import {
  createIncidentIcon,
  PUNE_CENTER,
} from '../utils/mapHelpers';

const HELPLINES = [
  {
    name: 'National Emergency',
    number: '112',
    sub: 'Police · Fire · SOS',
    icon: Siren,
    accent: 'border-red-500/50 bg-red-500/10 text-red-400 hover:border-red-400',
  },
  {
    name: 'Fire Brigade',
    number: '101',
    sub: 'PMRDA & Pune Fire',
    icon: Flame,
    accent: 'border-amber-400/50 bg-amber-400/10 text-amber-300 hover:border-amber-300',
  },
  {
    name: 'Ambulance',
    number: '108',
    sub: 'ALS Trauma Dispatch',
    icon: HeartPulse,
    accent: 'border-emerald-400/50 bg-emerald-400/10 text-emerald-400 hover:border-emerald-300',
  },
  {
    name: 'NDRF Disaster Helpline',
    number: '1078',
    sub: 'Flood & Urban Rescue',
    icon: ShieldAlert,
    accent: 'border-sky-400/50 bg-sky-400/10 text-sky-400 hover:border-sky-300',
  },
];

const SHELTER_FILTERS = [
  'All Shelters',
  'Space Available',
  'Medical',
  'Food & Water',
  'Wheelchair Access',
];

const PROTOCOL_TABS = [
  {
    id: 'flood',
    label: 'Flood',
    icon: Waves,
    dos: [
      'Move immediately to higher floors or elevated terrain away from Mula-Mutha riverbanks and underpasses.',
      'Switch off main electrical breakers and gas valves before water enters ground-level rooms.',
      'Listen to Pune Municipal Corporation (PMC) and NDRF evacuation advisories on battery radio or mobile.',
      'Carry drinking water, dry rations, and essential medicines in waterproof pouches.',
    ],
    donts: [
      'Never walk, swim, or drive through moving floodwater—just 6 inches can sweep an adult off balance.',
      'Do not touch wet electrical switches, fallen power lines, or submerged transformers.',
      'Avoid using tap water for drinking until authorities confirm municipal supply is uncontaminated.',
      'Do not return to evacuated low-lying structures until structural safety is cleared.',
    ],
  },
  {
    id: 'fire',
    label: 'Urban Fire',
    icon: Flame,
    dos: [
      'Pull the nearest fire alarm, alert neighbors, and evacuate via marked stairwells immediately.',
      'Stay low below smoke layers—crawl on hands and knees where air is cooler and clearer.',
      'Test closed doors with the back of your hand before opening; seal gaps with wet cloth if trapped.',
      'Assemble at your building’s designated open muster point and call 101 with exact floor details.',
    ],
    donts: [
      'Never use elevators during a fire emergency—power failure or shaft smoke can trap occupants.',
      'Do not open doors that feel hot to the touch or have dark smoke seeping around the frame.',
      'Never pour water on electrical transformer or oil/chemical fires; use dry chemical extinguishers.',
      'Do not re-enter a burning building to retrieve personal belongings or valuables.',
    ],
  },
  {
    id: 'earthquake',
    label: 'Earthquake',
    icon: Activity,
    dos: [
      'DROP onto hands and knees, COVER head and neck under a sturdy desk or interior wall, and HOLD ON.',
      'If outdoors, move calmly to an open ground away from buildings, flyovers, trees, and streetlights.',
      'Expect aftershocks and inspect gas lines and walls for cracks before turning utilities back on.',
      'Keep sturdy closed-toe shoes near your bed to protect feet from shattered glass.',
    ],
    donts: [
      'Do not run outside during active shaking—falling facade glass and masonry pose the highest risk.',
      'Never stand in doorways or near tall bookshelves, mirrors, and heavy hanging fixtures.',
      'Do not light matches, candles, or stoves if you smell gas or suspect a ruptured line.',
      'Avoid crowding mobile voice networks; use SMS or low-bandwidth alerts for non-emergency check-ins.',
    ],
  },
  {
    id: 'medical',
    label: 'Medical Emergency',
    icon: BriefcaseMedical,
    dos: [
      'Call 108 or 112 immediately, stating exact Pune landmark, floor number, and patient condition.',
      'Check responsiveness and breathing; begin hands-only CPR if the person is unresponsive and not breathing.',
      'Apply firm, direct pressure with a clean cloth to control severe bleeding.',
      'Keep the patient warm, still, and airway clear until trained paramedics arrive on scene.',
    ],
    donts: [
      'Do not move a trauma or accident victim with suspected neck or spinal injury unless in immediate danger.',
      'Never give food, water, or oral medication to an unconscious or semi-conscious person.',
      'Do not remove deeply embedded objects from wounds—stabilize around them instead.',
      'Avoid crowding around the patient; maintain clear access lanes for incoming ambulance stretchers.',
    ],
  },
];

const GO_BAG_ITEMS = [
  { id: 'water', label: '3L Drinking Water & Non-Perishable Energy Bars' },
  { id: 'medkit', label: 'First-Aid Kit, Prescription Meds & ORS Packets' },
  { id: 'power', label: 'Fully Charged Power Bank, Torch & Extra Batteries' },
  { id: 'docs', label: 'Waterproof Pouch with Aadhaar, Medical ID & Cash' },
  { id: 'whistle', label: 'Emergency Whistle, N95 Masks & Rain Poncho' },
];

function haversineDistanceKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getCompassDirection(lat1, lng1, lat2, lng2) {
  const dLat = lat2 - lat1;
  const dLng = lng2 - lng1;
  const angle = (Math.atan2(dLng, dLat) * 180) / Math.PI;
  const normalized = (angle + 360) % 360;
  const dirs = ['North', 'Northeast', 'East', 'Southeast', 'South', 'Southwest', 'West', 'Northwest'];
  return dirs[Math.round(normalized / 45) % 8];
}

function createCorridorMidpointIcon() {
  return L.divIcon({
    className: 'aegis-div-icon',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    html: `
      <div style="width:22px;height:22px;border-radius:9999px;background:#10b981;border:2px solid #ecfdf5;display:flex;align-items:center;justify-content:center;color:#022c22;font-size:11px;font-weight:900;box-shadow:0 0 12px rgba(16,185,129,0.8);">
        ➤
      </div>
    `,
  });
}

function createShelterStatusIcon(pct) {
  const isFull = pct >= 100;
  const isAmber = pct >= 75 && pct < 100;
  const bg = isFull ? '#dc2626' : isAmber ? '#d97706' : '#059669';
  const border = isFull ? '#fca5a5' : isAmber ? '#fde68a' : '#6ee7b7';

  return L.divIcon({
    className: 'aegis-div-icon',
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -15],
    html: `
      <div style="width:30px;height:30px;border-radius:8px;background:${bg};border:2px solid ${border};display:flex;align-items:center;justify-content:center;color:#ffffff;font-size:10px;font-weight:800;box-shadow:0 2px 10px rgba(0,0,0,0.6);">
        ${isFull ? 'FULL' : `${Math.round(pct)}%`}
      </div>
    `,
  });
}

export default function SafetyHub() {
  const { incidents, shelters, updateShelterOccupancy, isLiteMode } = useCrisis();

  const [activeFilter, setActiveFilter] = useState('All Shelters');
  const [showHazardsOnMap, setShowHazardsOnMap] = useState(true);
  const [activeProtocol, setActiveProtocol] = useState('flood');
  const [checkedItems, setCheckedItems] = useState(() => ({
    water: true,
    medkit: true,
    power: false,
    docs: false,
    whistle: false,
  }));

  const corridorMidpointIcon = useMemo(() => createCorridorMidpointIcon(), []);

  const safePathSummary = useMemo(() => {
    const activeOrigin =
      incidents.find((inc) => inc.status !== 'Resolved') || {
        id: 'PUNE-GRID',
        location: 'Pune Central',
        lat: PUNE_CENTER[0],
        lng: PUNE_CENTER[1],
      };

    const openShelters = shelters.filter((s) => s.currentOccupancy < s.totalCapacity);
    if (openShelters.length === 0) return null;

    let nearest = null;
    for (const s of openShelters) {
      const dist = haversineDistanceKm(activeOrigin.lat, activeOrigin.lng, s.lat, s.lng);
      if (!nearest || dist < nearest.distanceKm) {
        nearest = { ...s, distanceKm: dist, openBeds: s.totalCapacity - s.currentOccupancy };
      }
    }
    if (!nearest) return null;

    const midLat = (activeOrigin.lat + nearest.lat) / 2;
    const midLng = (activeOrigin.lng + nearest.lng) / 2;
    const dLat = nearest.lat - activeOrigin.lat;
    const dLng = nearest.lng - activeOrigin.lng;
    const safeMid = {
      lat: Number((midLat - dLng * 0.12).toFixed(4)),
      lng: Number((midLng + dLat * 0.12).toFixed(4)),
    };

    const totalKm =
      haversineDistanceKm(activeOrigin.lat, activeOrigin.lng, safeMid.lat, safeMid.lng) +
      haversineDistanceKm(safeMid.lat, safeMid.lng, nearest.lat, nearest.lng);

    return {
      origin: activeOrigin,
      shelter: nearest,
      midpoint: safeMid,
      points: [
        [activeOrigin.lat, activeOrigin.lng],
        [safeMid.lat, safeMid.lng],
        [nearest.lat, nearest.lng],
      ],
      totalKm,
      direction: getCompassDirection(activeOrigin.lat, activeOrigin.lng, nearest.lat, nearest.lng),
    };
  }, [incidents, shelters]);

  const filteredShelters = shelters.filter((shelter) => {
    if (activeFilter === 'Space Available') {
      return shelter.currentOccupancy < shelter.totalCapacity;
    }
    if (
      activeFilter === 'Medical' ||
      activeFilter === 'Food & Water' ||
      activeFilter === 'Wheelchair Access'
    ) {
      return shelter.facilities.includes(activeFilter);
    }
    return true;
  });

  const currentProtocol =
    PROTOCOL_TABS.find((tab) => tab.id === activeProtocol) || PROTOCOL_TABS[0];

  const packedCount = Object.values(checkedItems).filter(Boolean).length;

  const toggleBagItem = (id) => {
    setCheckedItems((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const panelClass = isLiteMode
    ? 'rounded-lg border-2 border-white bg-black p-6'
    : 'rounded-2xl border border-slate-800/80 bg-gradient-to-b from-slate-900/95 to-slate-950/95 p-6 shadow-xl shadow-black/40';

  return (
    <div className="space-y-6">
      <PourScrollProgress isLiteMode={isLiteMode} />
      {/* 1. One-Tap Emergency Helpline Strip (Sticky Top) */}
      <section
        aria-label="One-tap emergency helplines"
        className={`sticky top-16 z-30 rounded-2xl border p-3 ${
          isLiteMode
            ? 'border-2 border-white bg-black'
            : 'border-slate-800/80 bg-slate-950/90 shadow-xl shadow-black/50 backdrop-blur-xl'
        }`}
      >
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {HELPLINES.map((line) => {
            const Icon = line.icon;
            return (
              <a
                key={line.number}
                href={`tel:${line.number}`}
                className={`group flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 transition-all ${
                  isLiteMode
                    ? 'border-2 border-white bg-black text-white hover:bg-white hover:text-black'
                    : `${line.accent} hover:-translate-y-0.5 hover:shadow-lg hover:shadow-black/40`
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Icon className="h-5 w-5 shrink-0 transition-transform group-hover:scale-110" />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-white">
                      {line.name}
                    </p>
                    <p className="truncate text-[11px] opacity-80">{line.sub}</p>
                  </div>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/10 bg-black/50 px-2.5 py-1 font-mono text-base font-extrabold tabular-nums text-white">
                  <PhoneCall className="h-3.5 w-3.5" />
                  {line.number}
                </span>
              </a>
            );
          })}
        </div>
      </section>

      {/* 2. Interactive Shelter Directory & Live Capacity Manager */}
      <section className={panelClass}>
        <div className="flex flex-col gap-3 border-b border-slate-800 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-emerald-400" />
              <h1 className="text-base font-bold text-white sm:text-lg">
                Pune Emergency Shelter Directory &amp; Capacity Manager
              </h1>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Live occupancy across verified relief hubs. Use +10 / -10 controls to simulate intake.
            </p>
          </div>

          {/* Filter Pills */}
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Shelter filters">
            {SHELTER_FILTERS.map((filter) => {
              const isActive = activeFilter === filter;
              return (
                <button
                  key={filter}
                  type="button"
                  onClick={() => setActiveFilter(filter)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                    isActive
                      ? isLiteMode
                        ? 'border-2 border-white bg-white text-black'
                        : 'bg-emerald-500 text-slate-950'
                      : isLiteMode
                        ? 'border border-slate-600 text-slate-300 hover:border-white'
                        : 'border border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500 hover:text-white'
                  }`}
                >
                  {filter}
                </button>
              );
            })}
          </div>
        </div>

        {/* Safe Path Guidance Banner */}
        {safePathSummary && (
          <div
            className={
              isLiteMode
                ? 'mt-4 rounded-lg border-2 border-emerald-400 bg-black p-4'
                : 'mt-4 flex flex-col gap-3 rounded-xl border border-emerald-500/40 bg-emerald-950/25 p-4 sm:flex-row sm:items-center sm:justify-between'
            }
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                  SAFE CORRIDOR • {safePathSummary.origin.id}
                </span>
                <span className="text-xs font-bold text-white">
                  {safePathSummary.shelter.name} ({safePathSummary.shelter.openBeds} open beds)
                </span>
              </div>
              <p className="text-xs text-emerald-200/90">
                Head <strong>{safePathSummary.direction}</strong> from{' '}
                <strong>{safePathSummary.origin.location}</strong> toward{' '}
                <strong>{safePathSummary.shelter.name}</strong> — Clear of active hazard zones.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-3 font-mono text-xs tabular-nums">
              <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1 font-bold text-emerald-300">
                <Navigation className="h-3.5 w-3.5" />
                {safePathSummary.totalKm.toFixed(1)} km
              </span>
              <span className="text-slate-300">
                ~{Math.max(2, Math.round(safePathSummary.totalKm * 12))}m walk /{' '}
                {Math.max(1, Math.round(safePathSummary.totalKm * 2.5))}m drive
              </span>
            </div>
          </div>
        )}

        {/* Leaflet Shelter Map (when !isLiteMode) */}
        {!isLiteMode && (
          <div className="mt-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" />
                  &lt;75% Occupied
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-amber-600" />
                  75–99% Occupied
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-red-600" />
                  Full
                </span>
                {showHazardsOnMap && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
                    Active Incident Hazard
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowHazardsOnMap((prev) => !prev)}
                className={`rounded-md border px-2.5 py-1 font-semibold transition-colors ${
                  showHazardsOnMap
                    ? 'border-red-500/40 bg-red-500/10 text-red-300'
                    : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-white'
                }`}
              >
                {showHazardsOnMap ? 'Hide Active Hazards' : 'Show Active Hazards'}
              </button>
            </div>
            <div className="h-[320px] w-full overflow-hidden rounded-lg border border-slate-800">
              <MapContainer
                center={PUNE_CENTER}
                zoom={12}
                scrollWheelZoom
                className="h-full w-full"
              >
                <DarkTileLayer />
                {safePathSummary && (
                  <>
                    <Polyline
                      positions={safePathSummary.points}
                      pathOptions={{ color: '#10b981', weight: 5, opacity: 0.9 }}
                    />
                    <Marker
                      position={[safePathSummary.midpoint.lat, safePathSummary.midpoint.lng]}
                      icon={corridorMidpointIcon}
                    >
                      <Popup>
                        <div className="text-xs">
                          <p className="font-bold text-emerald-700">SAFE CORRIDOR</p>
                          <p className="text-slate-700">
                            Head {safePathSummary.direction} toward {safePathSummary.shelter.name}
                          </p>
                        </div>
                      </Popup>
                    </Marker>
                  </>
                )}
                {filteredShelters.map((shelter) => {
                  const pct =
                    shelter.totalCapacity > 0
                      ? (shelter.currentOccupancy / shelter.totalCapacity) * 100
                      : 100;
                  const free = Math.max(0, shelter.totalCapacity - shelter.currentOccupancy);
                  return (
                    <Marker
                      key={shelter.id}
                      position={[shelter.lat, shelter.lng]}
                      icon={createShelterStatusIcon(pct)}
                    >
                      <Popup>
                        <div className="min-w-[190px] text-xs">
                          <p className="font-bold text-slate-900">{shelter.name}</p>
                          <p className="mt-0.5 text-slate-600">{shelter.address}</p>
                          <p className="mt-1 font-semibold text-slate-900">
                            {free} beds open ({shelter.currentOccupancy}/{shelter.totalCapacity})
                          </p>
                          <p className="mt-0.5 text-slate-700">{shelter.contact}</p>
                        </div>
                      </Popup>
                    </Marker>
                  );
                })}
                {showHazardsOnMap &&
                  incidents
                    .filter((inc) => inc.status !== 'Resolved')
                    .map((inc) => (
                      <Marker
                        key={inc.id}
                        position={[inc.lat, inc.lng]}
                        icon={createIncidentIcon(inc.priority)}
                      >
                        <Popup>
                          <div className="min-w-[180px] text-xs">
                            <p className="font-bold text-red-600">
                              {inc.id} · {inc.priority} {inc.type}
                            </p>
                            <p className="mt-0.5 font-semibold text-slate-900">{inc.title}</p>
                            <p className="mt-0.5 text-slate-600">{inc.location}</p>
                          </div>
                        </Popup>
                      </Marker>
                    ))}
              </MapContainer>
            </div>
          </div>
        )}

        {/* Shelter Cards Grid */}
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredShelters.length === 0 ? (
            <div className="col-span-full rounded-lg border border-dashed border-slate-800 p-8 text-center text-sm text-slate-400">
              No shelters match the <span className="font-semibold text-white">{activeFilter}</span> filter.
            </div>
          ) : (
            filteredShelters.map((shelter) => {
              const pct =
                shelter.totalCapacity > 0
                  ? Math.min(
                      100,
                      Math.round((shelter.currentOccupancy / shelter.totalCapacity) * 100),
                    )
                  : 100;
              const isFull = shelter.currentOccupancy >= shelter.totalCapacity;
              const isAmber = !isFull && pct >= 75;
              const barColor = isFull
                ? 'bg-red-500'
                : isAmber
                  ? 'bg-amber-400'
                  : 'bg-emerald-400';
              const freeBeds = Math.max(0, shelter.totalCapacity - shelter.currentOccupancy);

              return (
                <article
                  key={shelter.id}
                  className={
                    isLiteMode
                      ? 'flex flex-col justify-between rounded-md border-2 border-white bg-black p-5'
                      : 'flex flex-col justify-between rounded-2xl border border-slate-800/80 bg-gradient-to-b from-slate-900/90 to-slate-950/95 p-5 shadow-lg shadow-black/30 transition-all hover:border-slate-700'
                  }
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-sm font-bold text-white">{shelter.name}</h2>
                      {isFull ? (
                        <span className="shrink-0 rounded-full border border-red-500/60 bg-red-500/20 px-2.5 py-0.5 text-[11px] font-extrabold uppercase text-red-400">
                          FULL
                        </span>
                      ) : (
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                            isAmber
                              ? 'bg-amber-400/15 text-amber-300'
                              : 'bg-emerald-400/15 text-emerald-400'
                          }`}
                        >
                          {freeBeds} open
                        </span>
                      )}
                    </div>

                    <p className="mt-1.5 flex items-start gap-1.5 text-xs text-slate-400">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                      <span>{shelter.address}</span>
                    </p>

                    <a
                      href={`tel:${shelter.contact.replace(/\s+/g, '')}`}
                      className="mt-2 inline-flex items-center gap-1.5 font-mono text-xs font-semibold tabular-nums text-emerald-400 hover:text-emerald-300"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      {shelter.contact}
                    </a>

                    {/* Frosted Facility Pills */}
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {shelter.facilities.map((fac) => (
                        <span
                          key={fac}
                          className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[10px] font-semibold text-slate-200 backdrop-blur-sm"
                        >
                          {fac}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Capacity Progress & Manager Controls */}
                  <div className="mt-4 border-t border-white/10 pt-3">
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="font-mono font-medium tabular-nums text-slate-300">
                        Occupancy: {shelter.currentOccupancy} / {shelter.totalCapacity}
                      </span>
                      <span
                        className={`font-mono font-bold tabular-nums ${
                          isFull
                            ? 'text-red-400'
                            : isAmber
                              ? 'text-amber-300'
                              : 'text-emerald-400'
                        }`}
                      >
                        {pct}% {isFull ? '· FULL' : ''}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full transition-all duration-500 ${barColor}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={shelter.currentOccupancy <= 0}
                        onClick={() =>
                          updateShelterOccupancy(shelter.id, shelter.currentOccupancy - 10)
                        }
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-slate-500 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Minus className="h-3.5 w-3.5" />
                        <span>-10 Occupants</span>
                      </button>
                      <button
                        type="button"
                        disabled={shelter.currentOccupancy >= shelter.totalCapacity}
                        onClick={() =>
                          updateShelterOccupancy(shelter.id, shelter.currentOccupancy + 10)
                        }
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-amber-400/50 bg-amber-400/15 px-2.5 py-1.5 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-400/25 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>+10 Occupants</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>

      {/* 3. Disaster-Specific Evacuation & Survival Protocols */}
      <section className={panelClass}>
        <div className="flex flex-col gap-3 border-b border-slate-800 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-amber-400" />
              <h2 className="text-base font-bold text-white sm:text-lg">
                Evacuation &amp; Survival Protocols
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Verified rapid-action guidance and personal readiness checklist
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Disaster protocol tabs">
            {PROTOCOL_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeProtocol === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveProtocol(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    isActive
                      ? isLiteMode
                        ? 'border-2 border-white bg-white text-black'
                        : 'bg-amber-400 text-slate-950'
                      : 'border border-slate-700 bg-slate-950 text-slate-300 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Immediate Do's */}
          <div
            className={
              isLiteMode
                ? 'rounded-md border-2 border-emerald-400 bg-black p-4 lg:col-span-4'
                : 'rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-4 lg:col-span-4'
            }
          >
            <h3 className="flex items-center gap-2 text-sm font-bold text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
              Immediate Do&apos;s — {currentProtocol.label}
            </h3>
            <ul className="mt-3 space-y-2.5">
              {currentProtocol.dos.map((item) => (
                <li key={item} className="flex items-start gap-2 text-xs leading-relaxed text-slate-200">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Critical Don'ts */}
          <div
            className={
              isLiteMode
                ? 'rounded-md border-2 border-red-500 bg-black p-4 lg:col-span-4'
                : 'rounded-xl border border-red-500/30 bg-red-950/20 p-4 lg:col-span-4'
            }
          >
            <h3 className="flex items-center gap-2 text-sm font-bold text-red-400">
              <XCircle className="h-4 w-4" />
              Critical Don&apos;ts — {currentProtocol.label}
            </h3>
            <ul className="mt-3 space-y-2.5">
              {currentProtocol.donts.map((item) => (
                <li key={item} className="flex items-start gap-2 text-xs leading-relaxed text-slate-200">
                  <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-500" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* 5-Item Emergency Go-Bag Checklist */}
          <div
            className={
              isLiteMode
                ? 'rounded-md border-2 border-white bg-black p-4 lg:col-span-4'
                : 'rounded-xl border border-slate-800 bg-slate-950/70 p-4 lg:col-span-4'
            }
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Emergency Go-Bag Checklist</h3>
              <span className="rounded bg-amber-400/15 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-300">
                {packedCount}/5 Packed
              </span>
            </div>
            <ul className="mt-3 space-y-2">
              {GO_BAG_ITEMS.map((item) => {
                const isChecked = Boolean(checkedItems[item.id]);
                return (
                  <li key={item.id}>
                    <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-800 bg-slate-900/70 p-2.5 text-xs transition-colors hover:border-slate-700">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleBagItem(item.id)}
                        className="sr-only"
                      />
                      <span
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          isChecked
                            ? 'border-emerald-400 bg-emerald-400 text-black'
                            : 'border-slate-600 bg-slate-950 text-transparent'
                        }`}
                      >
                        <Check className="h-3 w-3" />
                      </span>
                      <span className={isChecked ? 'text-slate-400 line-through' : 'text-slate-200'}>
                        {item.label}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
