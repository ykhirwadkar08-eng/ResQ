import { useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Popup, TileLayer, useMapEvents } from 'react-leaflet';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Flame,
  HeartPulse,
  MapPin,
  Navigation,
  Phone,
  Radio,
  Search,
  Send,
  ShieldCheck,
  Siren,
  Truck,
  Waves,
  X,
} from 'lucide-react';
import { useCrisis } from '../context/CrisisContext';

const PUNE_CENTER = [18.5204, 73.8567];

const PUNE_ZONES = [
  { id: 'kothrud', label: 'Kothrud, Pune', lat: 18.5074, lng: 73.8077 },
  { id: 'hinjewadi', label: 'Hinjewadi IT Park, Pune', lat: 18.5913, lng: 73.7389 },
  { id: 'koregaon-park', label: 'Koregaon Park, Pune', lat: 18.5362, lng: 73.894 },
  { id: 'hadapsar', label: 'Hadapsar, Pune', lat: 18.5089, lng: 73.9259 },
  { id: 'swargate', label: 'Swargate, Pune', lat: 18.5018, lng: 73.8636 },
  { id: 'kondhwa', label: 'Kondhwa, Pune', lat: 18.4694, lng: 73.8891 },
  { id: 'viman-nagar', label: 'Viman Nagar, Pune', lat: 18.5679, lng: 73.9143 },
  { id: 'shivajinagar', label: 'Shivajinagar, Pune', lat: 18.5308, lng: 73.8475 },
];

const INCIDENT_TYPES = [
  { id: 'Fire', label: 'Fire', icon: Flame, accent: 'text-red-400 border-red-500/40 bg-red-500/10' },
  { id: 'Flood', label: 'Flood', icon: Waves, accent: 'text-sky-400 border-sky-500/40 bg-sky-500/10' },
  { id: 'Medical', label: 'Medical', icon: HeartPulse, accent: 'text-emerald-400 border-emerald-500/40 bg-emerald-500/10' },
  { id: 'Accident', label: 'Accident', icon: AlertTriangle, accent: 'text-amber-400 border-amber-400/40 bg-amber-400/10' },
];

const PRIORITIES = ['Moderate', 'High', 'Critical'];

const PRESET_CHIPS = [
  {
    label: 'Building Fire',
    type: 'Fire',
    priority: 'Critical',
    title: 'Active Smoke & Flames in Commercial Building',
    description:
      'Thick smoke emerging from upper floor electrical duct. Occupants evacuating via stairwell; fire tender and ladder support requested.',
  },
  {
    label: 'Waterlogging / Flood',
    type: 'Flood',
    priority: 'High',
    title: 'Severe Road Waterlogging & Stranded Vehicles',
    description:
      'Stormwater drain overflow has submerged arterial junction over 2.5 feet. Traffic blocked and two-wheelers swept toward curb.',
  },
  {
    label: 'Road Collision',
    type: 'Accident',
    priority: 'High',
    title: 'Multi-Vehicle Collision Blocking Junction',
    description:
      'Two cars and a delivery van collided at signalized intersection. Minor injuries reported; roadway obstructed.',
  },
  {
    label: 'Medical Emergency',
    type: 'Medical',
    priority: 'Critical',
    title: 'Acute Cardiac / Trauma Medical Emergency',
    description:
      'Individual collapsed near public transit stop and is unresponsive. Bystanders performing CPR; ALS ambulance needed immediately.',
  },
];

const STATUS_STEPS = ['Reported', 'Verified', 'Dispatched', 'Resolved'];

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

function compressImageToDataUrl(file, maxWidth = 600) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const targetWidth = Math.round(img.width * scale);
        const targetHeight = Math.round(img.height * scale);

        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result);
          return;
        }
        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function createIncidentIcon(priority) {
  const color = priority === 'Critical' ? '#ef4444' : priority === 'High' ? '#fbbf24' : '#f97316';
  return L.divIcon({
    className: 'aegis-div-icon',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
    html: `
      <div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;">
        <span class="aegis-pulse-ring" style="position:absolute;width:22px;height:22px;border-radius:9999px;background:${color};opacity:0.65;"></span>
        <span style="position:relative;width:14px;height:14px;border-radius:9999px;background:${color};border:2px solid #ffffff;box-shadow:0 0 10px ${color};"></span>
      </div>
    `,
  });
}

function createUnitIcon(unitCode, status) {
  const bg = status === 'Available' ? '#0284c7' : '#3b82f6';
  const border = status === 'Available' ? '#7dd3fc' : '#fde047';
  return L.divIcon({
    className: 'aegis-div-icon',
    iconSize: [54, 24],
    iconAnchor: [27, 12],
    popupAnchor: [0, -12],
    html: `
      <div style="background:${bg};color:#ffffff;border:1.5px solid ${border};border-radius:6px;padding:2px 6px;font-size:10px;font-weight:700;letter-spacing:0.03em;text-align:center;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,0.6);">
        ${unitCode}
      </div>
    `,
  });
}

function createShelterIcon() {
  return L.divIcon({
    className: 'aegis-div-icon',
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    popupAnchor: [0, -13],
    html: `
      <div style="width:26px;height:26px;border-radius:7px;background:#059669;border:2px solid #6ee7b7;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(16,185,129,0.45);">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
          <path d="m9 12 2 2 4-4"/>
        </svg>
      </div>
    `,
  });
}

function createReportPinIcon() {
  return L.divIcon({
    className: 'aegis-div-icon',
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -15],
    html: `
      <div style="position:relative;width:30px;height:30px;display:flex;align-items:center;justify-content:center;">
        <span style="position:absolute;width:26px;height:26px;border-radius:9999px;background:rgba(251,191,36,0.28);border:1.5px solid #fbbf24;"></span>
        <span style="position:relative;width:12px;height:12px;border-radius:9999px;background:#fbbf24;border:2px solid #020617;box-shadow:0 0 12px #fbbf24;"></span>
      </div>
    `,
  });
}

function MapClickSelector({ onSelectCoordinates }) {
  useMapEvents({
    click(e) {
      onSelectCoordinates(
        Number(e.latlng.lat.toFixed(4)),
        Number(e.latlng.lng.toFixed(4)),
      );
    },
  });
  return null;
}

export default function CitizenPortal() {
  const { incidents, resources, shelters, isLiteMode, addIncident } = useCrisis();

  // SOS Form State
  const [type, setType] = useState('Fire');
  const [priority, setPriority] = useState('High');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selectedZone, setSelectedZone] = useState(PUNE_ZONES[0].id);
  const [coords, setCoords] = useState({
    lat: PUNE_ZONES[0].lat,
    lng: PUNE_ZONES[0].lng,
  });
  const [locationLabel, setLocationLabel] = useState(PUNE_ZONES[0].label);
  const [imageUrl, setImageUrl] = useState(null);
  const [imageError, setImageError] = useState('');
  const [submittedBanner, setSubmittedBanner] = useState(null);
  const fileInputRef = useRef(null);

  // Tracker State (defaults to most recently reported incident)
  const [trackedIncidentId, setTrackedIncidentId] = useState(() => incidents[0]?.id || '');
  const [trackerSearch, setTrackerSearch] = useState('');

  const activeIncidents = useMemo(
    () => incidents.filter((inc) => inc.status !== 'Resolved'),
    [incidents],
  );

  const shelterIcon = useMemo(() => createShelterIcon(), []);
  const reportPinIcon = useMemo(() => createReportPinIcon(), []);

  const handleZoneChange = (zoneId) => {
    setSelectedZone(zoneId);
    const zone = PUNE_ZONES.find((z) => z.id === zoneId);
    if (zone) {
      setCoords({ lat: zone.lat, lng: zone.lng });
      setLocationLabel(zone.label);
    }
  };

  const handleMapPinSelect = (lat, lng) => {
    setSelectedZone('custom');
    setCoords({ lat, lng });
    setLocationLabel(`Pinned Map Location (${lat}, ${lng})`);
  };

  const applyPreset = (preset) => {
    setType(preset.type);
    setPriority(preset.priority);
    setTitle(preset.title);
    setDescription(preset.description);
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageError('');
    try {
      const compressed = await compressImageToDataUrl(file, 600);
      setImageUrl(compressed);
    } catch {
      setImageError('Could not process image. Please choose a valid image file.');
    }
  };

  const clearImage = () => {
    setImageUrl(null);
    setImageError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!title.trim()) return;

    const newId = addIncident({
      type,
      priority,
      title: title.trim(),
      description:
        description.trim() || `${type} incident reported at ${locationLabel}.`,
      location: locationLabel,
      lat: coords.lat,
      lng: coords.lng,
      imageUrl,
    });

    setSubmittedBanner({
      id: newId,
      location: locationLabel,
      priority,
    });
    setTrackedIncidentId(newId);
    setTitle('');
    setDescription('');
    clearImage();
  };

  const filteredTrackerIncidents = useMemo(() => {
    const q = trackerSearch.trim().toLowerCase();
    if (!q) return incidents;
    return incidents.filter(
      (inc) =>
        inc.id.toLowerCase().includes(q) ||
        inc.title.toLowerCase().includes(q) ||
        inc.location.toLowerCase().includes(q),
    );
  }, [incidents, trackerSearch]);

  const trackedIncident = useMemo(
    () =>
      incidents.find((inc) => inc.id === trackedIncidentId) || incidents[0] || null,
    [incidents, trackedIncidentId],
  );

  const assignedUnits = useMemo(() => {
    if (!trackedIncident) return [];
    return resources.filter((res) =>
      trackedIncident.assignedUnitIds.includes(res.id),
    );
  }, [resources, trackedIncident]);

  const nearestShelter = useMemo(() => {
    if (!trackedIncident) return null;
    const available = shelters.filter((s) => s.currentOccupancy < s.totalCapacity);
    if (available.length === 0) return null;

    let best = null;
    for (const shelter of available) {
      const dist = haversineDistanceKm(
        trackedIncident.lat,
        trackedIncident.lng,
        shelter.lat,
        shelter.lng,
      );
      if (!best || dist < best.distanceKm) {
        best = {
          ...shelter,
          distanceKm: dist,
          remainingSpots: shelter.totalCapacity - shelter.currentOccupancy,
        };
      }
    }
    return best;
  }, [shelters, trackedIncident]);

  const panelClass = isLiteMode
    ? 'rounded-lg border-2 border-white bg-black p-5'
    : 'rounded-xl border border-slate-800 bg-slate-900 p-5 shadow-lg shadow-black/30';

  const inputClass = isLiteMode
    ? 'w-full rounded-md border-2 border-white bg-black px-3 py-2 text-sm text-white placeholder-slate-400 focus:border-amber-400 focus:outline-none'
    : 'w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-red-500 focus:outline-none focus:ring-1 focus:ring-red-500';

  const activeStepIndex = trackedIncident
    ? STATUS_STEPS.indexOf(trackedIncident.status)
    : -1;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* LEFT COLUMN: Emergency SOS Reporting Form */}
      <section className={`${panelClass} lg:col-span-5`}>
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-red-500/40 bg-red-500/15 text-red-500">
              <Siren className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-white sm:text-lg">
                Emergency SOS Report
              </h1>
              <p className="text-xs text-slate-400">
                Direct dispatch to Pune Command &amp; nearby units
              </p>
            </div>
          </div>
          <span className="rounded border border-red-500/40 bg-red-500/10 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-red-400">
            SOS
          </span>
        </div>

        {submittedBanner && (
          <div
            role="status"
            className="mt-4 flex items-start justify-between gap-3 rounded-lg border border-emerald-400/50 bg-emerald-400/10 p-3.5 text-emerald-300"
          >
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
              <div className="text-xs sm:text-sm">
                <p className="font-bold text-emerald-300">
                  Alert Logged: <span className="font-mono text-white">{submittedBanner.id}</span>
                </p>
                <p className="mt-0.5 text-emerald-200/80">
                  {submittedBanner.priority} priority report at {submittedBanner.location} is now live in the Incident Tracker.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSubmittedBanner(null)}
              aria-label="Dismiss confirmation"
              className="text-emerald-300 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Quick-Fill Presets */}
          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
              1-Click Quick Presets
            </p>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_CHIPS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={
                    isLiteMode
                      ? 'rounded border border-white px-2.5 py-1 text-xs font-semibold text-white hover:bg-white hover:text-black'
                      : 'rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs font-medium text-slate-300 transition-colors hover:border-amber-400/50 hover:text-amber-300'
                  }
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Incident Type Selector */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Incident Type
            </label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {INCIDENT_TYPES.map((item) => {
                const Icon = item.icon;
                const isSelected = type === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setType(item.id)}
                    className={`flex flex-col items-center justify-center gap-1.5 rounded-lg border p-2.5 text-xs font-semibold transition-all ${
                      isSelected
                        ? isLiteMode
                          ? 'border-2 border-amber-400 bg-amber-400 text-black'
                          : `${item.accent} ring-1 ring-current`
                        : isLiteMode
                          ? 'border border-slate-600 bg-black text-slate-300 hover:border-white'
                          : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Severity / Priority */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Severity / Priority
            </label>
            <div className="grid grid-cols-3 gap-2">
              {PRIORITIES.map((level) => {
                const isSelected = priority === level;
                const activeStyle =
                  level === 'Critical'
                    ? 'border-red-500 bg-red-500/20 text-red-400'
                    : level === 'High'
                      ? 'border-amber-400 bg-amber-400/20 text-amber-300'
                      : 'border-emerald-400 bg-emerald-400/15 text-emerald-300';
                return (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setPriority(level)}
                    className={`rounded-lg border px-3 py-2 text-xs font-bold transition-colors ${
                      isSelected
                        ? activeStyle
                        : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    {level}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Title */}
          <div>
            <label
              htmlFor="incident-title"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400"
            >
              Incident Title
            </label>
            <input
              id="incident-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Transformer fire near Karve Road"
              className={inputClass}
            />
          </div>

          {/* Description */}
          <div>
            <label
              htmlFor="incident-desc"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400"
            >
              Situation Details
            </label>
            <textarea
              id="incident-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe injuries, hazards, access routes, or trapped persons..."
              className={inputClass}
            />
          </div>

          {/* Location Picker */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="incident-zone"
                className="text-xs font-semibold uppercase tracking-wider text-slate-400"
              >
                Pune Location
              </label>
              <span className="font-mono text-[11px] text-amber-400">
                {coords.lat}, {coords.lng}
              </span>
            </div>
            <select
              id="incident-zone"
              value={selectedZone}
              onChange={(e) => handleZoneChange(e.target.value)}
              className={inputClass}
            >
              {PUNE_ZONES.map((zone) => (
                <option key={zone.id} value={zone.id}>
                  {zone.label}
                </option>
              ))}
              {selectedZone === 'custom' && (
                <option value="custom">{locationLabel}</option>
              )}
            </select>
            <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-400">
              <MapPin className="h-3 w-3 text-amber-400" />
              {isLiteMode
                ? 'Select a Pune zone above.'
                : 'Tip: Click anywhere on the Pune map to pin exact coordinates.'}
            </p>
          </div>

          {/* Optional Image Upload */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Photo Evidence (Optional)
            </label>
            <div className="flex items-center gap-3">
              <label
                className={
                  isLiteMode
                    ? 'inline-flex cursor-pointer items-center gap-2 rounded-md border-2 border-white px-3 py-2 text-xs font-semibold text-white hover:bg-white hover:text-black'
                    : 'inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-slate-500 hover:text-white'
                }
              >
                <Camera className="h-4 w-4 text-amber-400" />
                <span>{imageUrl ? 'Replace Photo' : 'Attach Photo'}</span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>
              {imageUrl && (
                <button
                  type="button"
                  onClick={clearImage}
                  className="text-xs font-medium text-red-400 hover:text-red-300"
                >
                  Remove
                </button>
              )}
            </div>
            {imageError && <p className="mt-1 text-xs text-red-400">{imageError}</p>}
            {imageUrl && (
              <div className="mt-2 overflow-hidden rounded-lg border border-slate-800 bg-slate-950">
                <img
                  src={imageUrl}
                  alt="Uploaded incident preview"
                  className="max-h-36 w-full object-cover"
                />
              </div>
            )}
          </div>

          {/* Submit */}
          <button
            type="submit"
            className={
              isLiteMode
                ? 'flex w-full items-center justify-center gap-2 rounded-md border-2 border-red-500 bg-red-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-500'
                : 'flex w-full items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-red-600/25 transition-colors hover:bg-red-500'
            }
          >
            <Send className="h-4 w-4" />
            <span>Broadcast Emergency SOS</span>
          </button>
        </form>
      </section>

      {/* RIGHT COLUMN: Live Pune Crisis Map & Citizen Status Tracker */}
      <div className="space-y-6 lg:col-span-7">
        {/* Live Pune Crisis Map OR Lite Mode List */}
        <section className={panelClass}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-white sm:text-lg">
                {isLiteMode ? 'Pune Low-Bandwidth Tactical Feed' : 'Live Pune Crisis Map'}
              </h2>
              <p className="text-xs text-slate-400">
                {isLiteMode
                  ? 'Map tiles disabled in Lite Mode. Distances relative to your selected report coordinates.'
                  : 'Click anywhere on the map to set your SOS pin. Markers show active incidents, units, and shelters.'}
              </p>
            </div>

            {!isLiteMode && (
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
                  Incident
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-blue-500" />
                  Unit
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
                  Shelter
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                  Report Pin
                </span>
              </div>
            )}
          </div>

          {isLiteMode ? (
            <div className="space-y-3">
              <div className="rounded-md border border-amber-400 p-2.5 text-xs text-amber-300">
                Selected Report Pin: <span className="font-mono font-bold">{coords.lat}, {coords.lng}</span> ({locationLabel})
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {activeIncidents.map((inc) => {
                  const dist = haversineDistanceKm(coords.lat, coords.lng, inc.lat, inc.lng);
                  return (
                    <div
                      key={inc.id}
                      className="rounded-md border border-white p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span className="text-red-400">{inc.id} · {inc.type}</span>
                        <span>{dist.toFixed(1)} km</span>
                      </div>
                      <p className="mt-1 text-white">{inc.title}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                        {inc.location} ({inc.lat}, {inc.lng})
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="h-[360px] w-full overflow-hidden rounded-lg border border-slate-800 sm:h-[400px]">
              <MapContainer
                center={PUNE_CENTER}
                zoom={12}
                scrollWheelZoom
                className="h-full w-full"
              >
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/">CARTO</a>'
                  url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
                />
                <MapClickSelector onSelectCoordinates={handleMapPinSelect} />

                {/* Selected Report Pin */}
                <Marker position={[coords.lat, coords.lng]} icon={reportPinIcon}>
                  <Popup>
                    <div className="text-xs">
                      <p className="font-bold text-slate-900">Selected SOS Location</p>
                      <p className="text-slate-700">{locationLabel}</p>
                      <p className="font-mono text-[11px] text-slate-600">
                        {coords.lat}, {coords.lng}
                      </p>
                    </div>
                  </Popup>
                </Marker>

                {/* Active Incident Markers */}
                {activeIncidents.map((inc) => (
                  <Marker
                    key={inc.id}
                    position={[inc.lat, inc.lng]}
                    icon={createIncidentIcon(inc.priority)}
                    eventHandlers={{
                      click: () => setTrackedIncidentId(inc.id),
                    }}
                  >
                    <Popup>
                      <div className="min-w-[180px] text-xs">
                        <p className="font-bold text-red-600">
                          {inc.id} · {inc.priority} {inc.type}
                        </p>
                        <p className="mt-0.5 font-semibold text-slate-900">{inc.title}</p>
                        <p className="mt-0.5 text-slate-600">{inc.location}</p>
                        <p className="mt-1 font-medium text-slate-800">Status: {inc.status}</p>
                      </div>
                    </Popup>
                  </Marker>
                ))}

                {/* Emergency Resource Unit Markers */}
                {resources.map((res) => (
                  <Marker
                    key={res.id}
                    position={[res.lat, res.lng]}
                    icon={createUnitIcon(res.unitCode, res.status)}
                  >
                    <Popup>
                      <div className="text-xs">
                        <p className="font-bold text-blue-700">
                          {res.unitCode} ({res.type})
                        </p>
                        <p className="text-slate-700">{res.stationName}</p>
                        <p className="mt-1 font-medium text-slate-900">
                          Status: {res.status}
                          {res.assignedIncidentId ? ` → ${res.assignedIncidentId}` : ''}
                        </p>
                      </div>
                    </Popup>
                  </Marker>
                ))}

                {/* Shelter Markers */}
                {shelters.map((shelter) => {
                  const free = shelter.totalCapacity - shelter.currentOccupancy;
                  return (
                    <Marker
                      key={shelter.id}
                      position={[shelter.lat, shelter.lng]}
                      icon={shelterIcon}
                    >
                      <Popup>
                        <div className="min-w-[190px] text-xs">
                          <p className="font-bold text-emerald-700">{shelter.name}</p>
                          <p className="mt-0.5 text-slate-700">{shelter.address}</p>
                          <p className="mt-1 font-semibold text-slate-900">
                            {free} beds available ({shelter.currentOccupancy}/{shelter.totalCapacity})
                          </p>
                          <p className="mt-0.5 text-slate-600">{shelter.contact}</p>
                        </div>
                      </Popup>
                    </Marker>
                  );
                })}
              </MapContainer>
            </div>
          )}
        </section>

        {/* Live Incident Tracker Card */}
        <section className={panelClass}>
          <div className="flex flex-col gap-3 border-b border-slate-800 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-white sm:text-lg">
                Live Incident Tracker
              </h2>
              <p className="text-xs text-slate-400">
                Real-time verification, unit dispatch, and nearest safe shelter routing
              </p>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
                <input
                  type="text"
                  value={trackerSearch}
                  onChange={(e) => setTrackerSearch(e.target.value)}
                  placeholder="Filter ID or area..."
                  aria-label="Filter incidents"
                  className={`${inputClass} pl-8 sm:w-40`}
                />
              </div>
              <select
                aria-label="Select incident to track"
                value={trackedIncident?.id || ''}
                onChange={(e) => setTrackedIncidentId(e.target.value)}
                className={`${inputClass} sm:w-56`}
              >
                {filteredTrackerIncidents.map((inc) => (
                  <option key={inc.id} value={inc.id}>
                    {inc.id} — {inc.location}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {trackedIncident ? (
            <div className="mt-4 space-y-5">
              {/* Incident Summary Header */}
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-red-400">
                      {trackedIncident.id}
                    </span>
                    <span className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-200">
                      {trackedIncident.type}
                    </span>
                    <span
                      className={`rounded border px-2 py-0.5 text-[11px] font-bold ${
                        trackedIncident.priority === 'Critical'
                          ? 'border-red-500/50 bg-red-500/15 text-red-400'
                          : trackedIncident.priority === 'High'
                            ? 'border-amber-400/50 bg-amber-400/15 text-amber-300'
                            : 'border-slate-600 bg-slate-800 text-slate-300'
                      }`}
                    >
                      {trackedIncident.priority}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-base font-bold text-white">
                    {trackedIncident.title}
                  </h3>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-400">
                    <MapPin className="h-3.5 w-3.5 text-amber-400" />
                    {trackedIncident.location} ({trackedIncident.lat}, {trackedIncident.lng})
                  </p>
                </div>
              </div>

              {/* 4-Step Progress Stepper */}
              <div>
                <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Response Progress
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {STATUS_STEPS.map((step, idx) => {
                    const isCompleted = idx <= activeStepIndex;
                    const isCurrent = idx === activeStepIndex;
                    return (
                      <div key={step} className="flex flex-col items-center text-center">
                        <div className="flex w-full items-center">
                          <div
                            className={`h-1 flex-1 rounded-l ${
                              idx === 0
                                ? 'bg-transparent'
                                : isCompleted
                                  ? 'bg-emerald-400'
                                  : 'bg-slate-800'
                            }`}
                          />
                          <div
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${
                              isCurrent
                                ? 'border-amber-400 bg-amber-400 text-black'
                                : isCompleted
                                  ? 'border-emerald-400 bg-emerald-400/20 text-emerald-400'
                                  : 'border-slate-700 bg-slate-950 text-slate-500'
                            }`}
                          >
                            {idx + 1}
                          </div>
                          <div
                            className={`h-1 flex-1 rounded-r ${
                              idx === STATUS_STEPS.length - 1
                                ? 'bg-transparent'
                                : idx < activeStepIndex
                                  ? 'bg-emerald-400'
                                  : 'bg-slate-800'
                            }`}
                          />
                        </div>
                        <span
                          className={`mt-1.5 text-[11px] font-semibold ${
                            isCurrent
                              ? 'text-amber-300'
                              : isCompleted
                                ? 'text-emerald-400'
                                : 'text-slate-500'
                          }`}
                        >
                          {step}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Dispatch Status & Smart Shelter Recommendation */}
              <div className="grid gap-4 sm:grid-cols-2">
                {/* Live Dispatch Status Box */}
                <div
                  className={
                    isLiteMode
                      ? 'rounded-md border border-white p-3.5'
                      : 'rounded-lg border border-slate-800 bg-slate-950/70 p-3.5'
                  }
                >
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    <Radio className="h-3.5 w-3.5 text-sky-400" />
                    <span>Live Dispatch Status</span>
                  </div>
                  {assignedUnits.length > 0 ? (
                    <ul className="mt-2.5 space-y-2">
                      {assignedUnits.map((unit) => (
                        <li
                          key={unit.id}
                          className="flex items-center justify-between gap-2 rounded border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs"
                        >
                          <span className="flex items-center gap-1.5 font-semibold text-white">
                            <Truck className="h-3.5 w-3.5 text-sky-400" />
                            {unit.unitCode} ({unit.type})
                          </span>
                          <span className="font-semibold text-amber-300">
                            {unit.status}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="mt-3 rounded border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs font-medium text-amber-300">
                      Awaiting Command Dispatch
                    </div>
                  )}
                </div>

                {/* Smart Shelter Recommendation */}
                <div
                  className={
                    isLiteMode
                      ? 'rounded-md border border-white p-3.5'
                      : 'rounded-lg border border-emerald-500/30 bg-emerald-950/20 p-3.5'
                  }
                >
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>Nearest Available Shelter</span>
                  </div>
                  {nearestShelter ? (
                    <div className="mt-2 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-bold text-white">
                          {nearestShelter.name}
                        </p>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded bg-emerald-400/15 px-1.5 py-0.5 font-mono text-[11px] font-bold text-emerald-400">
                          <Navigation className="h-3 w-3" />
                          {nearestShelter.distanceKm.toFixed(1)} km
                        </span>
                      </div>
                      <p className="text-xs text-slate-300">
                        <span className="font-semibold text-emerald-400">
                          {nearestShelter.remainingSpots} spots remaining
                        </span>{' '}
                        ({nearestShelter.currentOccupancy}/{nearestShelter.totalCapacity})
                      </p>
                      <div className="flex flex-wrap gap-1 pt-1">
                        {nearestShelter.facilities.map((fac) => (
                          <span
                            key={fac}
                            className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] font-medium text-slate-300"
                          >
                            {fac}
                          </span>
                        ))}
                      </div>
                      <p className="flex items-center gap-1 pt-1 text-[11px] text-slate-400">
                        <Phone className="h-3 w-3 text-emerald-400" />
                        {nearestShelter.contact}
                      </p>
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-red-400">
                      All Pune shelters are currently at full capacity.
                    </p>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <p className="mt-4 text-sm text-slate-400">No incidents available to track.</p>
          )}
        </section>
      </div>
    </div>
  );
}
