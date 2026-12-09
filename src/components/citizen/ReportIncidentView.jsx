import { useMemo, useRef, useState } from 'react';
import { MapContainer, Marker, Popup, useMapEvents } from 'react-leaflet';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Crosshair,
  Flame,
  HeartPulse,
  HelpCircle,
  MapPin,
  Send,
  ShieldAlert,
  Waves,
} from 'lucide-react';
import { useCrisis } from '../../context/CrisisContext';
import {
  createReportPinIcon,
  PUNE_CENTER,
} from '../../utils/mapHelpers';
import DarkTileLayer from '../DarkTileLayer';
import ThreatBadge from '../common/ThreatBadge';

const CATEGORIES = [
  { id: 'Fire', label: 'Fire', icon: Flame, style: 'border-red-500/40 bg-red-500/15 text-red-300' },
  { id: 'Flood', label: 'Flood', icon: Waves, style: 'border-sky-500/40 bg-sky-500/15 text-sky-300' },
  { id: 'Medical', label: 'Medical', icon: HeartPulse, style: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300' },
  { id: 'Accident', label: 'Road Accident', icon: AlertTriangle, style: 'border-amber-400/40 bg-amber-400/15 text-amber-300' },
  { id: 'Other', label: 'Other Emergency', icon: HelpCircle, style: 'border-violet-400/40 bg-violet-400/15 text-violet-300' },
];

const SEVERITIES = ['', 'Low', 'Medium', 'High', 'Critical'];

const PUNE_ZONES = [
  { id: 'kothrud', label: 'Kothrud, Pune', lat: 18.5074, lng: 73.8077 },
  { id: 'hinjewadi', label: 'Hinjewadi IT Park, Pune', lat: 18.5913, lng: 73.7389 },
  { id: 'koregaon', label: 'Koregaon Park, Pune', lat: 18.5362, lng: 73.894 },
  { id: 'hadapsar', label: 'Hadapsar, Pune', lat: 18.5089, lng: 73.9259 },
  { id: 'swargate', label: 'Swargate, Pune', lat: 18.5018, lng: 73.8636 },
  { id: 'shivajinagar', label: 'Shivajinagar, Pune', lat: 18.5308, lng: 73.8475 },
  { id: 'viman', label: 'Viman Nagar, Pune', lat: 18.5679, lng: 73.9143 },
];

const PRESETS = [
  {
    label: 'Building Fire',
    category: 'Fire',
    citizenSeverity: 'Critical',
    title: 'Smoke & Flames in Occupied Building',
    description: 'Dense smoke coming from electrical riser; residents evacuating stairwell.',
    injuriesCount: 1,
    affectedCount: 25,
    trappedCount: 2,
    nearbyInfrastructure: 'Multi-storey residential apartment',
  },
  {
    label: 'Road Flooding',
    category: 'Flood',
    citizenSeverity: 'High',
    title: 'Underpass Waterlogging & Stranded Commuters',
    description: 'Rapidly rising stormwater (~3 ft) trapping vehicles inside underpass.',
    injuriesCount: 0,
    affectedCount: 14,
    trappedCount: 3,
    nearbyInfrastructure: 'Arterial traffic underpass',
  },
  {
    label: 'Cardiac / Medical',
    category: 'Medical',
    citizenSeverity: 'Critical',
    title: 'Unresponsive Person Requiring Immediate ALS',
    description: 'Individual collapsed near transit stop and unresponsive. Bystanders doing CPR.',
    injuriesCount: 1,
    affectedCount: 1,
    trappedCount: 0,
    nearbyInfrastructure: 'Public bus transit stop',
  },
  {
    label: 'Road Collision',
    category: 'Accident',
    citizenSeverity: 'High',
    title: 'Multi-Vehicle Collision on Highway',
    description: 'Two cars and truck collided; minor fuel spill and injured passengers.',
    injuriesCount: 3,
    affectedCount: 6,
    trappedCount: 1,
    nearbyInfrastructure: 'Highway junction flyover',
  },
  {
    label: 'Gas Leak / Other',
    category: 'Other',
    citizenSeverity: 'High',
    title: 'Suspected Gas Pipeline Leak Near Shops',
    description: 'Strong LPG/gas odor detected near street valve; nearby shops asked to avoid sparks.',
    injuriesCount: 0,
    affectedCount: 30,
    trappedCount: 0,
    nearbyInfrastructure: 'Commercial market lane',
  },
];

function compressImage(file, maxWidth = 640) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported image format.'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function PinSelector({ onPick }) {
  useMapEvents({
    click(e) {
      onPick(Number(e.latlng.lat.toFixed(4)), Number(e.latlng.lng.toFixed(4)));
    },
  });
  return null;
}

export default function ReportIncidentView({
  userLocation,
  onLocationChange,
  onSubmitted,
  onViewTracker,
  onViewMyReports,
}) {
  const { submitIncident, isLiteMode } = useCrisis();
  const fileRef = useRef(null);

  const [category, setCategory] = useState('Fire');
  const [citizenSeverity, setCitizenSeverity] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [injuriesCount, setInjuriesCount] = useState(0);
  const [affectedCount, setAffectedCount] = useState(0);
  const [trappedCount, setTrappedCount] = useState(0);
  const [nearbyInfrastructure, setNearbyInfrastructure] = useState('');
  const [locationLabel, setLocationLabel] = useState(PUNE_ZONES[0].label);
  const [coords, setCoords] = useState(() =>
    userLocation || { lat: PUNE_ZONES[0].lat, lng: PUNE_ZONES[0].lng },
  );
  const [photoUrl, setPhotoUrl] = useState(null);
  const [gpsStatus, setGpsStatus] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [confirmation, setConfirmation] = useState(null);

  const pinIcon = useMemo(() => createReportPinIcon(), []);

  const applyPreset = (preset) => {
    setCategory(preset.category);
    setCitizenSeverity(preset.citizenSeverity);
    setTitle(preset.title);
    setDescription(preset.description);
    setInjuriesCount(preset.injuriesCount);
    setAffectedCount(preset.affectedCount);
    setTrappedCount(preset.trappedCount);
    setNearbyInfrastructure(preset.nearbyInfrastructure);
    setFormError('');
  };

  const handleShareGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Geolocation is not supported by your browser.');
      return;
    }
    setGpsStatus('Requesting GPS coordinates...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = {
          lat: Number(pos.coords.latitude.toFixed(4)),
          lng: Number(pos.coords.longitude.toFixed(4)),
        };
        setCoords(next);
        onLocationChange?.(next);
        setLocationLabel(`Shared GPS Location (${next.lat}, ${next.lng})`);
        setGpsStatus('GPS location attached.');
      },
      () => {
        setGpsStatus('Location permission denied. Pin your location manually on the map.');
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const handlePhotoChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImage(file);
      setPhotoUrl(compressed);
    } catch (err) {
      setFormError(err.message);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    if (title.trim().length < 4) {
      setFormError('Please enter an incident title (at least 4 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitIncident({
        category,
        title: title.trim(),
        description: description.trim(),
        citizenSeverity: citizenSeverity || null,
        injuriesCount: Number(injuriesCount) || 0,
        affectedCount: Number(affectedCount) || 0,
        trappedCount: Number(trappedCount) || 0,
        nearbyInfrastructure: nearbyInfrastructure.trim(),
        location: locationLabel.trim() || `${coords.lat}, ${coords.lng}`,
        lat: coords.lat,
        lng: coords.lng,
        photoUrl,
      });

      setConfirmation(res);
      onSubmitted?.(res.incident);
      setTitle('');
      setDescription('');
      setInjuriesCount(0);
      setAffectedCount(0);
      setTrappedCount(0);
      setNearbyInfrastructure('');
      setPhotoUrl(null);
      if (fileRef.current) fileRef.current.value = '';
    } catch (err) {
      setFormError(err.message || 'Could not submit emergency report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left 7 Cols: Emergency Incident Form */}
      <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl lg:col-span-7">
        <div className="border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-500/20 text-red-400">
              <ShieldAlert className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-lg font-extrabold text-white">Report an Emergency</h1>
              <p className="text-xs text-slate-400">
                Reports are saved immediately and analyzed by RESQ AI Threat Intelligence for responder review.
              </p>
            </div>
          </div>

          {/* Quick Emergency Presets */}
          <div className="mt-4">
            <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Quick Emergency Presets
            </p>
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => applyPreset(p)}
                  className="rounded-full border border-slate-700 bg-slate-900/90 px-3 py-1 text-xs font-semibold text-slate-200 transition-colors hover:border-blue-500/60 hover:text-white"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Category Selection */}
          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-300">
              Emergency Category
            </label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                const active = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-center text-xs font-bold transition-all ${
                      active
                        ? `${cat.style} ring-2 ring-blue-400/60`
                        : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{cat.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Title & Severity */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="inc-title" className="mb-1 block text-xs font-semibold text-slate-300">
                Incident Title *
              </label>
              <input
                id="inc-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Brief headline (e.g., Electrical fire near junction)"
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2.5 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="inc-sev" className="mb-1 block text-xs font-semibold text-slate-300">
                Severity (If Known)
              </label>
              <select
                id="inc-sev"
                value={citizenSeverity}
                onChange={(e) => setCitizenSeverity(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
              >
                {SEVERITIES.map((s) => (
                  <option key={s || 'unsure'} value={s}>
                    {s || 'Unsure (Let AI Assess)'}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Situation Description */}
          <div>
            <label htmlFor="inc-desc" className="mb-1 block text-xs font-semibold text-slate-300">
              Describe the Situation
            </label>
            <textarea
              id="inc-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Include hazards, smoke, water depth, trapped occupants, or access issues..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          {/* Structured Risk Inputs for AI Threat Assessment */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                Injuries Reported
              </label>
              <input
                type="number"
                min={0}
                value={injuriesCount}
                onChange={(e) => setInjuriesCount(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                People Affected
              </label>
              <input
                type="number"
                min={0}
                value={affectedCount}
                onChange={(e) => setAffectedCount(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                Trapped Persons
              </label>
              <input
                type="number"
                min={0}
                value={trappedCount}
                onChange={(e) => setTrappedCount(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                Nearby Landmark
              </label>
              <input
                type="text"
                value={nearbyInfrastructure}
                onChange={(e) => setNearbyInfrastructure(e.target.value)}
                placeholder="School, bridge..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Location Controls & Photo Upload */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Location / Area *
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={locationLabel}
                  onChange={(e) => setLocationLabel(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleShareGps}
                  title="Share current GPS location"
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-blue-500/40 bg-blue-500/15 px-3 py-2 text-xs font-semibold text-blue-300 hover:bg-blue-500/25"
                >
                  <Crosshair className="h-4 w-4" />
                  <span>GPS</span>
                </button>
              </div>
              {gpsStatus && <p className="mt-1 text-[11px] text-sky-300">{gpsStatus}</p>}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Attach Scene Photograph
              </label>
              <div className="flex items-center gap-2">
                <label className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs font-semibold text-slate-300 hover:border-blue-500/50 hover:text-white">
                  <Camera className="h-4 w-4 text-amber-400" />
                  <span>{photoUrl ? 'Replace Photo' : 'Upload Photo'}</span>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoChange}
                    className="hidden"
                  />
                </label>
                {photoUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoUrl(null);
                      if (fileRef.current) fileRef.current.value = '';
                    }}
                    className="text-xs font-semibold text-red-400 hover:text-red-300"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>

          {photoUrl && (
            <img
              src={photoUrl}
              alt="Incident preview"
              className="max-h-36 w-full rounded-xl border border-slate-700 object-cover"
            />
          )}

          {formError && (
            <div className="rounded-xl border border-red-500/40 bg-red-950/40 px-3.5 py-2.5 text-xs font-medium text-red-300">
              {formError}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 px-5 py-3 text-sm font-extrabold text-white shadow-lg shadow-red-600/25 transition-all hover:from-red-500 hover:to-rose-500 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            <span>{submitting ? 'Submitting & Assessing Threat...' : 'Submit Emergency Report'}</span>
          </button>
        </form>
      </section>

      {/* Right 5 Cols: Pin Location Map + Confirmation / AI Assessment Card */}
      <div className="space-y-5 lg:col-span-5">
        <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                <MapPin className="h-4 w-4 text-amber-400" />
                Pin Incident Location
              </h2>
              <p className="text-xs text-slate-400">
                Select a Pune zone or click anywhere on the map to adjust coordinates.
              </p>
            </div>
            <span className="font-mono text-[11px] text-amber-300">
              {coords.lat}, {coords.lng}
            </span>
          </div>

          <div className="mb-3 flex flex-wrap gap-1.5">
            {PUNE_ZONES.map((z) => (
              <button
                key={z.id}
                type="button"
                onClick={() => {
                  setCoords({ lat: z.lat, lng: z.lng });
                  setLocationLabel(z.label);
                }}
                className="rounded-lg border border-slate-700 bg-slate-900/80 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-blue-500/50 hover:text-white"
              >
                {z.label.replace(', Pune', '')}
              </button>
            ))}
          </div>

          {!isLiteMode ? (
            <div className="h-[290px] w-full overflow-hidden rounded-xl border border-slate-700/60">
              <MapContainer center={PUNE_CENTER} zoom={12} scrollWheelZoom className="h-full w-full">
                <DarkTileLayer />
                <PinSelector
                  onPick={(lat, lng) => {
                    setCoords({ lat, lng });
                    setLocationLabel(`Pinned Map Location (${lat}, ${lng})`);
                  }}
                />
                <Marker position={[coords.lat, coords.lng]} icon={pinIcon}>
                  <Popup>
                    <div className="text-xs">
                      <p className="font-bold text-slate-900">Report Pin</p>
                      <p className="text-slate-700">{locationLabel}</p>
                    </div>
                  </Popup>
                </Marker>
              </MapContainer>
            </div>
          ) : (
            <div className="rounded-xl border border-amber-400/50 bg-slate-950 p-3 text-xs text-amber-300">
              Lite Mode active — Selected pin: {coords.lat}, {coords.lng} ({locationLabel})
            </div>
          )}
        </section>

        {/* Submission Confirmation + AI Automatic Threat Assessment Result */}
        {confirmation && (
          <section
            aria-label="Submission confirmation"
            className="rounded-2xl border border-emerald-500/40 bg-emerald-950/25 p-5 shadow-xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                <div>
                  <h2 className="text-sm font-extrabold text-white">
                    Report Submitted: {confirmation.incident.incidentCode}
                  </h2>
                  <p className="text-xs text-emerald-300">
                    Current Status: {confirmation.incident.status}
                  </p>
                </div>
              </div>
              {confirmation.assessment && (
                <ThreatBadge
                  level={confirmation.assessment.threatLevel}
                  score={confirmation.assessment.threatScore}
                  source="AI Est."
                />
              )}
            </div>

            {confirmation.assessment && (
              <div className="mt-3 space-y-2 rounded-xl border border-slate-800 bg-slate-950/75 p-3.5 text-xs">
                <p className="font-semibold text-slate-200">
                  AI Threat Assessment ({Math.round(confirmation.assessment.confidence * 100)}% confidence)
                </p>
                <p className="leading-relaxed text-slate-300">
                  {confirmation.assessment.reasoning}
                </p>
                {confirmation.assessment.riskFactors.length > 0 && (
                  <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-slate-400">
                    {confirmation.assessment.riskFactors.map((rf) => (
                      <li key={rf}>{rf}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onViewTracker}
                className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-500"
              >
                Track Report Status
              </button>
              <button
                type="button"
                onClick={onViewMyReports}
                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:text-white"
              >
                View My Reports
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
