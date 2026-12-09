import { useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { Circle, MapContainer, Marker, Polyline, Popup, Tooltip, useMapEvents } from 'react-leaflet';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Copy,
  Flame,
  HeartPulse,
  MapPin,
  MessageCircle,
  Mic,
  MicOff,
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
import DarkTileLayer from './DarkTileLayer';
import { FlashlightSurface } from './MotionPrimitives';
import {
  haversineDistanceKm,
  PUNE_CENTER,
} from '../utils/mapHelpers';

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
  {
    id: 'Fire',
    label: 'Fire',
    icon: Flame,
    accent:
      'text-red-400 border-red-500/60 bg-red-500/15 shadow-[0_0_20px_rgba(239,68,68,0.2)]',
  },
  {
    id: 'Flood',
    label: 'Flood',
    icon: Waves,
    accent:
      'text-blue-400 border-blue-500/60 bg-blue-500/15 shadow-[0_0_20px_rgba(59,130,246,0.2)]',
  },
  {
    id: 'Medical',
    label: 'Medical',
    icon: HeartPulse,
    accent:
      'text-emerald-400 border-emerald-500/60 bg-emerald-500/15 shadow-[0_0_20px_rgba(16,185,129,0.2)]',
  },
  {
    id: 'Accident',
    label: 'Accident',
    icon: AlertTriangle,
    accent:
      'text-amber-400 border-amber-500/60 bg-amber-500/15 shadow-[0_0_20px_rgba(245,158,11,0.2)]',
  },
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

const CITIZEN_TRANSLATIONS = {
  en: {
    sosHeading: 'Emergency SOS Report',
    sosSubheading: 'Direct dispatch to Pune Command & nearby units',
    incidentTypeLabel: 'Incident Type',
    situationLabel: 'Situation Details',
    speakSos: '🎙️ Speak SOS',
    listening: 'Listening...',
    broadcastSos: 'Broadcast Emergency SOS',
    safePathHeading: 'Safe Path Guidance',
    whatsappSafe: "Share 'I'm Safe' via WhatsApp",
    types: {
      Fire: 'Fire',
      Flood: 'Flood',
      Medical: 'Medical',
      Accident: 'Accident',
    },
  },
  mr: {
    sosHeading: 'आणीबाणी SOS तक्रार',
    sosSubheading: 'पुणे कमांड आणि जवळच्या पथकांना थेट संदेश',
    incidentTypeLabel: 'घटनेचा प्रकार',
    situationLabel: 'परिस्थितीचा तपशील',
    speakSos: '🎙️ बोलून SOS नोंदवा',
    listening: 'ऐकत आहे...',
    broadcastSos: 'आणीबाणी SOS पाठवा',
    safePathHeading: 'सुरक्षित मार्ग मार्गदर्शन',
    whatsappSafe: "WhatsApp वर 'मी सुरक्षित आहे' शेअर करा",
    types: {
      Fire: 'आग',
      Flood: 'पूर',
      Medical: 'वैद्यकीय',
      Accident: 'अपघात',
    },
  },
  hi: {
    sosHeading: 'आपातकालीन SOS रिपोर्ट',
    sosSubheading: 'पुणे कमांड और नजदीकी टीमों को सीधा संदेश',
    incidentTypeLabel: 'घटना का प्रकार',
    situationLabel: 'स्थिति का विवरण',
    speakSos: '🎙️ बोलकर SOS दर्ज करें',
    listening: 'सुन रहा है...',
    broadcastSos: 'आपातकालीन SOS भेजें',
    safePathHeading: 'सुरक्षित मार्ग मार्गदर्शन',
    whatsappSafe: "WhatsApp पर 'मैं सुरक्षित हूँ' शेयर करें",
    types: {
      Fire: 'आग',
      Flood: 'बाढ़',
      Medical: 'चिकित्सा',
      Accident: 'दुर्घटना',
    },
  },
};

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

function createUnitIcon(unitCode, status, type) {
  const emoji = type === 'Fire Truck' ? '🚒' : type === 'Rescue Squad' ? '🚤' : '🚑';
  const bg = status === 'Available' ? '#0f172a' : status === 'Dispatched' ? '#0284c7' : '#059669';
  const border = status === 'Available' ? '#38bdf8' : status === 'Dispatched' ? '#fde047' : '#6ee7b7';
  const pulse =
    status === 'Dispatched'
      ? '<span class="aegis-pulse-ring" style="position:absolute;inset:-4px;border-radius:10px;border:2px solid #38bdf8;opacity:0.75;"></span>'
      : '';
  return L.divIcon({
    className: 'aegis-div-icon',
    iconSize: [74, 26],
    iconAnchor: [37, 13],
    popupAnchor: [0, -13],
    html: `
      <div style="position:relative;display:inline-flex;align-items:center;gap:4px;background:${bg};color:#ffffff;border:1.5px solid ${border};border-radius:8px;padding:2px 7px;font-size:10px;font-weight:700;letter-spacing:0.03em;white-space:nowrap;box-shadow:0 2px 10px rgba(0,0,0,0.65);">
        ${pulse}
        <span style="font-size:12px;line-height:1;">${emoji}</span>
        <span>${unitCode}</span>
      </div>
    `,
  });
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

function getCompassDirection(lat1, lng1, lat2, lng2) {
  const dLat = lat2 - lat1;
  const dLng = lng2 - lng1;
  const angle = (Math.atan2(dLng, dLat) * 180) / Math.PI;
  const normalized = (angle + 360) % 360;
  const dirs = ['North', 'Northeast', 'East', 'Southeast', 'South', 'Southwest', 'West', 'Northwest'];
  return dirs[Math.round(normalized / 45) % 8];
}

function computeSafeCorridor(start, end, otherCriticalHazards) {
  const midLat = (start.lat + end.lat) / 2;
  const midLng = (start.lng + end.lng) / 2;
  let offsetLat = 0;
  let offsetLng = 0;

  for (const hazard of otherCriticalHazards) {
    const distToMid = haversineDistanceKm(midLat, midLng, hazard.lat, hazard.lng);
    if (distToMid < 2.5) {
      const awayLat = midLat - hazard.lat;
      const awayLng = midLng - hazard.lng;
      const mag = Math.hypot(awayLat, awayLng) || 0.01;
      offsetLat += (awayLat / mag) * 0.008;
      offsetLng += (awayLng / mag) * 0.008;
    }
  }

  // Gentle arc even if no hazard is directly on the midpoint so corridor looks distinct from straight line
  if (offsetLat === 0 && offsetLng === 0) {
    const dLat = end.lat - start.lat;
    const dLng = end.lng - start.lng;
    offsetLat = -dLng * 0.12;
    offsetLng = dLat * 0.12;
  }

  const safeMid = {
    lat: Number((midLat + offsetLat).toFixed(4)),
    lng: Number((midLng + offsetLng).toFixed(4)),
  };

  const leg1 = haversineDistanceKm(start.lat, start.lng, safeMid.lat, safeMid.lng);
  const leg2 = haversineDistanceKm(safeMid.lat, safeMid.lng, end.lat, end.lng);
  return {
    points: [
      [start.lat, start.lng],
      [safeMid.lat, safeMid.lng],
      [end.lat, end.lng],
    ],
    midpoint: safeMid,
    totalKm: leg1 + leg2,
    direction: getCompassDirection(start.lat, start.lng, end.lat, end.lng),
  };
}

function formatEta(distanceKm) {
  if (distanceKm <= 0.06) return 'Arriving now';
  const totalSeconds = Math.max(10, Math.round((distanceKm / 40) * 3600));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${secs.toString().padStart(2, '0')}s`;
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

export default function CitizenPortal({ language = 'en' }) {
  const t = CITIZEN_TRANSLATIONS[language] || CITIZEN_TRANSLATIONS.en;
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
  const [showGuide, setShowGuide] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const [smsCopied, setSmsCopied] = useState(false);

  // Gemini AI Voice-to-SOS Recorder State
  const [aiVoiceStatus, setAiVoiceStatus] = useState('idle'); // idle | recording | review | processing | success | error
  const [aiVoiceError, setAiVoiceError] = useState('');
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState(null);
  const [recordedBlob, setRecordedBlob] = useState(null);
  const [aiLocationSuggestion, setAiLocationSuggestion] = useState('');
  const [aiMissingFields, setAiMissingFields] = useState([]);
  const [aiExtractedMeta, setAiExtractedMeta] = useState(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recordingTimerRef = useRef(null);
  const mediaStreamRef = useRef(null);

  const stopMediaTracks = () => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  };

  const handleStartAiRecording = async () => {
    setAiVoiceError('');
    setAiMissingFields([]);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setAiVoiceStatus('error');
      setAiVoiceError('Audio recording is not supported in this browser. Please fill the form manually.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];

      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        stopMediaTracks();
        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (blob.size < 200) {
          setAiVoiceStatus('error');
          setAiVoiceError('Empty audio recorded. Please speak clearly and try again.');
          return;
        }
        if (recordedAudioUrl) URL.revokeObjectURL(recordedAudioUrl);
        const url = URL.createObjectURL(blob);
        setRecordedBlob(blob);
        setRecordedAudioUrl(url);
        setAiVoiceStatus('review');
      };

      recorder.onerror = () => {
        stopMediaTracks();
        setAiVoiceStatus('error');
        setAiVoiceError('Recording interrupted. Please try again or fill the form manually.');
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setRecordingSeconds(0);
      setAiVoiceStatus('recording');

      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => {
          if (prev >= 59) {
            recorder.stop();
            return 60;
          }
          return prev + 1;
        });
      }, 1000);
    } catch (err) {
      stopMediaTracks();
      setAiVoiceStatus('error');
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        setAiVoiceError('Microphone permission denied. You can still fill the form manually.');
      } else if (err?.name === 'NotFoundError') {
        setAiVoiceError('No microphone detected on this device.');
      } else {
        setAiVoiceError('Unable to access microphone. Please try again.');
      }
    }
  };

  const handleStopAiRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleCancelAiRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.onstop = null;
      mediaRecorderRef.current.stop();
    }
    stopMediaTracks();
    if (recordedAudioUrl) URL.revokeObjectURL(recordedAudioUrl);
    setRecordedAudioUrl(null);
    setRecordedBlob(null);
    setRecordingSeconds(0);
    setAiVoiceError('');
    setAiVoiceStatus('idle');
  };

  const handleAnalyzeRecordedAudio = async () => {
    if (!recordedBlob) {
      setAiVoiceStatus('error');
      setAiVoiceError('No recorded audio available.');
      return;
    }

    setAiVoiceStatus('processing');
    setAiVoiceError('');

    try {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const result = String(reader.result || '');
          const commaIdx = result.indexOf(',');
          resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
        };
        reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
        reader.readAsDataURL(recordedBlob);
      });

      const res = await fetch('/api/analyze-emergency-audio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64: base64,
          mimeType: recordedBlob.type || 'audio/webm',
          language,
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.data) {
        throw new Error(json?.error || 'Unable to process audio. Please try again or fill the form manually.');
      }

      const data = json.data;
      const typeMap = {
        FIRE: 'Fire',
        FLOOD: 'Flood',
        MEDICAL: 'Medical',
        ACCIDENT: 'Accident',
      };
      const priorityMap = {
        CRITICAL: 'Critical',
        HIGH: 'High',
        MEDIUM: 'Moderate',
        LOW: 'Moderate',
      };

      const missing = [];
      if (data.incident_type && typeMap[data.incident_type]) {
        setType(typeMap[data.incident_type]);
      } else {
        missing.push('Incident Type');
      }

      if (data.suggested_priority && priorityMap[data.suggested_priority]) {
        setPriority(priorityMap[data.suggested_priority]);
      }

      if (data.incident_title && data.incident_title.trim().length >= 3) {
        setTitle(data.incident_title.trim());
      } else {
        missing.push('Incident Title');
      }

      const detailParts = [];
      if (data.description) detailParts.push(data.description.trim());
      if (data.people_trapped) detailParts.push('Possible trapped persons reported.');
      if (Array.isArray(data.hazards) && data.hazards.length > 0) {
        detailParts.push(`Hazards: ${data.hazards.join(', ')}.`);
      }
      if (detailParts.length > 0) {
        setDescription(detailParts.join(' '));
      } else {
        missing.push('Situation Details');
      }

      if (data.location_text && data.location_text.trim()) {
        setAiLocationSuggestion(data.location_text.trim());
        const matchedZone = PUNE_ZONES.find((z) =>
          z.label.toLowerCase().includes(data.location_text.trim().toLowerCase()),
        );
        if (matchedZone) {
          setZoneId(matchedZone.id);
          setLocationLabel(matchedZone.label);
        }
      } else {
        missing.push('Location');
      }

      setAiMissingFields(missing);
      setAiExtractedMeta(data);
      setAiVoiceStatus('success');
    } catch (err) {
      setAiVoiceStatus('error');
      setAiVoiceError(
        err?.message || 'Unable to process audio. Please try again or fill the form manually.',
      );
    }
  };

  const handleSpeakSos = () => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      window.alert(
        'Voice-to-SOS is not supported in this browser. Please type your emergency details.',
      );
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang =
      language === 'mr' ? 'mr-IN' : language === 'hi' ? 'hi-IN' : 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    setIsListening(true);
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setDescription((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
      setIsListening(false);
    };
    recognition.onerror = () => {
      setIsListening(false);
    };
    recognition.onend = () => {
      setIsListening(false);
    };
    recognition.start();
  };

  const activeIncidents = useMemo(
    () => incidents.filter((inc) => inc.status !== 'Resolved'),
    [incidents],
  );

  const shelterIcon = useMemo(() => createShelterIcon(), []);
  const reportPinIcon = useMemo(() => createReportPinIcon(), []);
  const corridorMidpointIcon = useMemo(() => createCorridorMidpointIcon(), []);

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

  const safeCorridor = useMemo(() => {
    const origin = trackedIncident
      ? { lat: trackedIncident.lat, lng: trackedIncident.lng }
      : coords;
    if (!nearestShelter) return null;
    const otherCritical = activeIncidents.filter(
      (inc) =>
        inc.priority === 'Critical' &&
        (!trackedIncident || inc.id !== trackedIncident.id),
    );
    return computeSafeCorridor(origin, nearestShelter, otherCritical);
  }, [trackedIncident, coords, nearestShelter, activeIncidents]);

  const panelClass = isLiteMode
    ? 'rounded-lg border-2 border-white bg-black p-6'
    : 'rounded-2xl border border-slate-800/80 bg-gradient-to-b from-slate-900/95 to-slate-950/95 p-6 shadow-xl shadow-black/40';

  const inputClass = isLiteMode
    ? 'w-full rounded-md border-2 border-white bg-black px-3 py-2 text-sm text-white placeholder-slate-400 focus:border-amber-400 focus:outline-none'
    : 'w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-red-500 focus:outline-none focus:ring-1 focus:ring-red-500';

  const activeStepIndex = trackedIncident
    ? STATUS_STEPS.indexOf(trackedIncident.status)
    : -1;

  return (
    <div className="space-y-6">
      {/* Dismissible 3-Step Quick Guide */}
      {showGuide && (
        <FlashlightSurface
          isLiteMode={isLiteMode}
          className={
            isLiteMode
              ? 'flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 border-white bg-black px-4 py-3 text-xs'
              : 'flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-500/30 bg-gradient-to-r from-indigo-950/60 via-slate-900/90 to-emerald-950/40 px-5 py-3 text-xs shadow-lg shadow-black/30'
          }
        >
          <div className="flex flex-wrap items-center gap-2 sm:gap-4">
            <span className="rounded-full bg-indigo-500/20 px-2.5 py-0.5 font-bold uppercase tracking-wider text-indigo-300">
              How AegisResponse Works
            </span>
            <span className="font-medium text-slate-200">
              <strong className="text-rose-400">1.</strong> Citizen Reports SOS
            </span>
            <span className="text-slate-500">→</span>
            <span className="font-medium text-slate-200">
              <strong className="text-amber-300">2.</strong> Command Dispatches Nearest Unit
            </span>
            <span className="text-slate-500">→</span>
            <span className="font-medium text-slate-200">
              <strong className="text-emerald-400">3.</strong> Track Live Help &amp; Safe Path
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowGuide(false)}
            aria-label="Dismiss quick guide"
            className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </FlashlightSurface>
      )}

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
                {t.sosHeading}
              </h1>
              <p className="text-xs text-slate-400">
                {t.sosSubheading}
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
              {t.incidentTypeLabel}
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
                    className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border p-3 text-xs font-semibold transition-all ${
                      isSelected
                        ? isLiteMode
                          ? 'border-2 border-amber-400 bg-amber-400 text-black'
                          : `${item.accent} ring-1 ring-current`
                        : isLiteMode
                          ? 'border border-slate-600 bg-black text-slate-300 hover:border-white'
                          : 'border-white/10 bg-slate-950/80 text-slate-400 hover:border-white/25 hover:text-slate-100'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{t.types[item.id] || item.label}</span>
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

          {/* Gemini AI Voice-to-SOS Recorder */}
          <div
            className={
              isLiteMode
                ? 'rounded-lg border-2 border-white bg-black p-3.5'
                : 'rounded-xl border border-indigo-500/35 bg-slate-950/80 p-4 shadow-inner'
            }
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-lg border ${
                    aiVoiceStatus === 'recording'
                      ? 'animate-pulse border-rose-500 bg-rose-500/20 text-rose-400'
                      : 'border-indigo-500/40 bg-indigo-500/15 text-indigo-300'
                  }`}
                >
                  <Mic className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-white">
                    Describe Emergency with AI
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {aiVoiceStatus === 'idle' && 'Tap to describe your emergency'}
                    {aiVoiceStatus === 'recording' &&
                      `Listening... Describe what happened. (${String(Math.floor(recordingSeconds / 60)).padStart(2, '0')}:${String(recordingSeconds % 60).padStart(2, '0')})`}
                    {aiVoiceStatus === 'review' && 'Review your recording, then analyze with Gemini AI.'}
                    {aiVoiceStatus === 'processing' && 'AI is analysing your emergency...'}
                    {aiVoiceStatus === 'success' && 'Incident details extracted successfully.'}
                    {aiVoiceStatus === 'error' &&
                      'Unable to process audio. Please try again or fill the form manually.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(aiVoiceStatus === 'idle' || aiVoiceStatus === 'success' || aiVoiceStatus === 'error') && (
                  <button
                    type="button"
                    onClick={handleStartAiRecording}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-500"
                  >
                    <Mic className="h-3.5 w-3.5" />
                    {aiVoiceStatus === 'idle' ? 'Record SOS' : 'Record Again'}
                  </button>
                )}

                {aiVoiceStatus === 'recording' && (
                  <>
                    <button
                      type="button"
                      onClick={handleStopAiRecording}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
                    >
                      Stop
                    </button>
                    <button
                      type="button"
                      onClick={handleCancelAiRecording}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white"
                    >
                      Cancel
                    </button>
                  </>
                )}
              </div>
            </div>

            {aiVoiceStatus === 'review' && recordedAudioUrl && (
              <div className="mt-3 space-y-2.5 border-t border-slate-800 pt-3">
                <audio controls src={recordedAudioUrl} className="h-9 w-full" />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleAnalyzeRecordedAudio}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-cyan-600 px-3.5 py-1.5 text-xs font-bold text-white hover:from-indigo-500 hover:to-cyan-500"
                  >
                    Analyze with Gemini AI
                  </button>
                  <button
                    type="button"
                    onClick={handleCancelAiRecording}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white"
                  >
                    Discard
                  </button>
                </div>
              </div>
            )}

            {aiVoiceStatus === 'processing' && (
              <p className="mt-2 text-xs font-medium text-cyan-300 animate-pulse">
                Gemini AI is analysing your emergency...
              </p>
            )}

            {aiVoiceStatus === 'error' && aiVoiceError && (
              <p className="mt-2 rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-300">
                {aiVoiceError}
              </p>
            )}

            {aiVoiceStatus === 'success' && (
              <div className="mt-2.5 space-y-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-200">
                <p className="font-semibold">
                  {aiMissingFields.length > 0
                    ? 'AI extracted most of your incident details. Please confirm the missing information.'
                    : 'All key fields populated. Review and click Broadcast Emergency SOS when ready.'}
                </p>
                {aiLocationSuggestion && (
                  <p className="text-amber-200">
                    Extracted location mention: <strong>{aiLocationSuggestion}</strong> — confirm or pin exact spot on map.
                  </p>
                )}
                {aiExtractedMeta?.transcription && (
                  <p className="text-slate-300">
                    Transcript: &ldquo;{aiExtractedMeta.transcription}&rdquo;
                  </p>
                )}
                {aiMissingFields.length > 0 && (
                  <p className="text-amber-300">
                    Needs confirmation: {aiMissingFields.join(', ')}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Description */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="incident-desc"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-400"
              >
                {t.situationLabel}
              </label>
              <button
                type="button"
                onClick={handleSpeakSos}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  isListening
                    ? 'animate-pulse border-rose-500 bg-rose-500/20 text-rose-300'
                    : 'border-indigo-500/40 bg-indigo-500/15 text-indigo-300 hover:border-indigo-400 hover:bg-indigo-500/25'
                }`}
              >
                {isListening ? (
                  <MicOff className="h-3.5 w-3.5" />
                ) : (
                  <Mic className="h-3.5 w-3.5" />
                )}
                <span>{isListening ? t.listening : t.speakSos}</span>
              </button>
            </div>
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
                ? 'flex w-full items-center justify-center gap-2 rounded-md border-2 border-rose-500 bg-rose-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-rose-500'
                : 'flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-rose-600 to-orange-600 px-4 py-3 text-sm font-semibold tracking-wide text-white shadow-lg shadow-rose-600/25 transition-all hover:from-rose-500 hover:to-orange-500'
            }
          >
            <Send className="h-4 w-4" />
            <span>{t.broadcastSos}</span>
          </button>

          {/* Zero-Data SMS Fallback in Lite Mode */}
          {isLiteMode && (
            <div className="rounded-lg border-2 border-amber-400 bg-black p-3.5 text-xs">
              <p className="font-bold uppercase tracking-wider text-amber-300">
                Zero-Data SMS Fallback
              </p>
              <p className="mt-1 text-slate-300">
                No internet? Send this compact emergency code via SMS to 112:
              </p>
              {(() => {
                const selectedZone = PUNE_ZONES.find((z) => z.id === zoneId);
                const zoneShort = selectedZone
                  ? selectedZone.label.split(',')[0].trim()
                  : 'Pune';
                const smsPayload = `AEGIS#${type.toUpperCase()}#${priority.toUpperCase()}#${lat.toFixed(4)},${lng.toFixed(4)}#${zoneShort}`;
                return (
                  <div className="mt-2 space-y-2">
                    <code className="block break-all rounded border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono text-[11px] text-amber-200">
                      {smsPayload}
                    </code>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(smsPayload);
                          setSmsCopied(true);
                          setTimeout(() => setSmsCopied(false), 2000);
                        }}
                        className="inline-flex items-center gap-1.5 rounded border border-white px-2.5 py-1.5 font-semibold text-white hover:bg-white hover:text-black"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        {smsCopied ? 'Copied!' : 'Copy SMS Code'}
                      </button>
                      <a
                        href={`sms:112?body=${encodeURIComponent(smsPayload)}`}
                        className="inline-flex items-center gap-1.5 rounded border border-amber-400 bg-amber-400 px-2.5 py-1.5 font-bold text-black hover:bg-amber-300"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        Send SMS to 112
                      </a>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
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
                  : 'Real-time Pune incident grid with live unit telemetry and shelter routing.'}
              </p>
            </div>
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
            <div className="relative h-[360px] w-full overflow-hidden rounded-xl border border-white/10 sm:h-[400px]">
              {/* Floating Map HUD Legend & Pin Hint */}
              <div className="pointer-events-none absolute inset-x-3 bottom-3 z-[400] flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-3 rounded-full border border-white/10 bg-slate-950/75 px-3 py-1.5 text-[11px] font-medium text-slate-200 shadow-lg backdrop-blur-md">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-red-500 shadow-[0_0_8px_#ef4444]" />
                    Incidents
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-blue-500 shadow-[0_0_8px_#3b82f6]" />
                    Units
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500 shadow-[0_0_8px_#10b981]" />
                    Shelters
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-400 shadow-[0_0_8px_#fbbf24]" />
                    SOS Pin
                  </span>
                </div>
                <span className="rounded-full border border-white/10 bg-slate-950/75 px-3 py-1 text-[11px] font-medium text-amber-300 shadow-lg backdrop-blur-md">
                  Click anywhere on map to drop SOS pin
                </span>
              </div>

              <MapContainer
                center={PUNE_CENTER}
                zoom={12}
                scrollWheelZoom
                className="h-full w-full"
              >
                <DarkTileLayer />
                <MapClickSelector onSelectCoordinates={handleMapPinSelect} />

                {/* Live Hazard Danger Radius Rings */}
                {incidents
                  .filter(
                    (inc) =>
                      inc.status !== 'Resolved' &&
                      (inc.priority === 'Critical' || inc.priority === 'High'),
                  )
                  .map((inc) => {
                    const radius = inc.priority === 'Critical' ? 450 : 250;
                    const color =
                      inc.type === 'Fire'
                        ? '#ef4444'
                        : inc.type === 'Flood'
                          ? '#3b82f6'
                          : inc.type === 'Accident'
                            ? '#f59e0b'
                            : '#ef4444';
                    return (
                      <Circle
                        key={`hazard-ring-${inc.id}`}
                        center={[inc.lat, inc.lng]}
                        radius={radius}
                        pathOptions={{
                          color,
                          fillColor: color,
                          fillOpacity: 0.16,
                          weight: 1.5,
                        }}
                      >
                        <Tooltip sticky>Active Hazard Zone — Keep Clear</Tooltip>
                      </Circle>
                    );
                  })}

                {/* Dispatched Unit -> Target Incident Route Polylines */}
                {resources
                  .filter((res) => res.status === 'Dispatched' && res.assignedIncidentId)
                  .map((res) => {
                    const target = incidents.find((inc) => inc.id === res.assignedIncidentId);
                    if (!target) return null;
                    return (
                      <Polyline
                        key={`route-${res.id}-${target.id}`}
                        positions={[
                          [res.lat, res.lng],
                          [target.lat, target.lng],
                        ]}
                        pathOptions={{
                          color: '#38bdf8',
                          weight: 3,
                          opacity: 0.9,
                          dashArray: '6 8',
                        }}
                      />
                    );
                  })}

                {/* Safe Evacuation Corridor Polyline + Midpoint */}
                {safeCorridor && (
                  <>
                    <Polyline
                      key={`safe-corridor-${trackedIncident?.id || 'pin'}-${nearestShelter?.id}`}
                      positions={safeCorridor.points}
                      pathOptions={{
                        color: '#10b981',
                        weight: 5,
                        opacity: 0.9,
                      }}
                    />
                    <Marker
                      position={[safeCorridor.midpoint.lat, safeCorridor.midpoint.lng]}
                      icon={corridorMidpointIcon}
                    >
                      <Popup>
                        <div className="text-xs">
                          <p className="font-bold text-emerald-700">SAFE CORRIDOR</p>
                          <p className="text-slate-700">
                            Head {safeCorridor.direction} toward {nearestShelter?.name}
                          </p>
                        </div>
                      </Popup>
                    </Marker>
                  </>
                )}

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
                    icon={createUnitIcon(res.unitCode, res.status, res.type)}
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

        {/* Live Help En Route Tracking Card (directly below the map) */}
        {trackedIncident && assignedUnits.length > 0 && (
          <section
            aria-label="Live help en route"
            className={
              isLiteMode
                ? 'rounded-lg border-2 border-cyan-400 bg-black p-5'
                : 'rounded-2xl border border-cyan-500/40 bg-gradient-to-r from-cyan-950/35 via-slate-900/95 to-slate-950/95 p-5 shadow-xl shadow-black/40'
            }
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-2.5 w-2.5 rounded-full bg-cyan-400 shadow-[0_0_10px_#22d3ee]" />
                <h2 className="text-sm font-bold uppercase tracking-wider text-cyan-300">
                  Live Help En Route — {trackedIncident.id}
                </h2>
              </div>
              <span className="font-mono text-xs text-slate-400">
                1s GPS Telemetry Active
              </span>
            </div>

            <div className="mt-4 space-y-4">
              {assignedUnits.map((unit) => {
                const distKm = haversineDistanceKm(
                  unit.lat,
                  unit.lng,
                  trackedIncident.lat,
                  trackedIncident.lng,
                );
                const isArrived = unit.status === 'On Scene' || distKm <= 0.06;
                const progressPct = isArrived
                  ? 100
                  : Math.max(18, Math.min(92, Math.round((1 - distKm / 6.5) * 100)));
                const roleLabel =
                  unit.type === 'Fire Truck'
                    ? 'Fire Brigade'
                    : unit.type === 'Ambulance'
                      ? 'Trauma Ambulance'
                      : 'Rescue Squad';
                const emoji =
                  unit.type === 'Fire Truck' ? '🚒' : unit.type === 'Ambulance' ? '🚑' : '🚤';

                return (
                  <div
                    key={unit.id}
                    className="rounded-xl border border-white/10 bg-slate-950/70 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-500/30 bg-cyan-500/10 text-xl">
                          {emoji}
                        </span>
                        <div>
                          <p className="font-mono text-sm font-bold text-white">
                            {unit.unitCode} • {roleLabel}
                          </p>
                          <p className="text-xs text-slate-400">{unit.stationName}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 text-right">
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            Distance
                          </p>
                          <p className="font-mono text-sm font-bold tabular-nums text-cyan-300">
                            {isArrived ? '0.00 km' : `${distKm.toFixed(2)} km`}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            ETA
                          </p>
                          <p
                            className={`font-mono text-sm font-bold tabular-nums ${
                              isArrived ? 'text-emerald-400' : 'text-amber-300'
                            }`}
                          >
                            {isArrived ? 'Arrived' : formatEta(distKm)}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Station -> En Route -> Arrived On Scene Progress Bar */}
                    <div className="mt-3">
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className={`h-full rounded-full transition-all duration-700 ${
                            isArrived
                              ? 'bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.7)]'
                              : 'bg-gradient-to-r from-cyan-500 to-blue-500 shadow-[0_0_12px_rgba(56,189,248,0.6)]'
                          }`}
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                      <div className="mt-1.5 flex items-center justify-between text-[11px] font-semibold">
                        <span className="text-slate-400">Station</span>
                        <span className={!isArrived ? 'text-cyan-300' : 'text-slate-400'}>
                          En Route
                        </span>
                        <span className={isArrived ? 'text-emerald-400' : 'text-slate-500'}>
                          Arrived On Scene
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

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
                    <span className="font-mono text-xs font-bold tabular-nums text-red-400">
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
                    <span>{trackedIncident.location}</span>
                    <span className="font-mono tabular-nums text-slate-500">
                      ({trackedIncident.lat}, {trackedIncident.lng})
                    </span>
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
                            className={`h-1 flex-1 rounded-l transition-all duration-500 ${
                              idx === 0
                                ? 'bg-transparent'
                                : isCompleted
                                  ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.5)]'
                                  : 'bg-slate-800'
                            }`}
                          />
                          <div
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border font-mono text-xs font-bold tabular-nums transition-all duration-300 ${
                              isCurrent
                                ? 'border-amber-400 bg-amber-400 text-black shadow-[0_0_16px_rgba(251,191,36,0.7)]'
                                : isCompleted
                                  ? 'border-emerald-400 bg-emerald-400/20 text-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.3)]'
                                  : 'border-slate-700 bg-slate-950 text-slate-500'
                            }`}
                          >
                            {idx + 1}
                          </div>
                          <div
                            className={`h-1 flex-1 rounded-r transition-all duration-500 ${
                              idx === STATUS_STEPS.length - 1
                                ? 'bg-transparent'
                                : idx < activeStepIndex
                                  ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.5)]'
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

                {/* Safe Path Guidance Banner & Smart Shelter Recommendation */}
                <div
                  className={
                    isLiteMode
                      ? 'rounded-md border border-white p-3.5'
                      : 'rounded-xl border border-emerald-500/40 bg-emerald-950/25 p-4 shadow-[0_0_24px_rgba(16,185,129,0.12)] backdrop-blur-md'
                  }
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {t.safePathHeading}
                    </span>
                    {safeCorridor && (
                      <span className="rounded-full bg-emerald-400/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                        SAFE CORRIDOR
                      </span>
                    )}
                  </div>
                  {nearestShelter && safeCorridor ? (
                    <div className="mt-2 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-bold text-white">
                          {nearestShelter.name}
                        </p>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded bg-emerald-400/15 px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-emerald-400">
                          <Navigation className="h-3 w-3" />
                          {safeCorridor.totalKm.toFixed(1)} km
                        </span>
                      </div>
                      <p className="text-xs text-slate-300">
                        <span className="font-semibold text-emerald-400">
                          {nearestShelter.remainingSpots} open beds
                        </span>{' '}
                        • ~{Math.max(2, Math.round(safeCorridor.totalKm * 12))} min walk /{' '}
                        {Math.max(1, Math.round(safeCorridor.totalKm * 2.5))} min drive
                      </p>
                      <p className="rounded-lg border border-emerald-500/30 bg-emerald-950/40 px-2.5 py-2 text-xs leading-relaxed text-emerald-200">
                        Head <strong>{safeCorridor.direction}</strong> along Pune arterial corridor toward{' '}
                        <strong>{nearestShelter.name}</strong> — Clear of active hazard zones.
                      </p>
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {nearestShelter.facilities.map((fac) => (
                          <span
                            key={fac}
                            className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] font-medium text-slate-300"
                          >
                            {fac}
                          </span>
                        ))}
                      </div>
                      <p className="flex items-center gap-1 pt-0.5 font-mono text-[11px] text-slate-400">
                        <Phone className="h-3 w-3 text-emerald-400" />
                        {nearestShelter.contact}
                      </p>
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(
                          `I am safe. Heading to ${nearestShelter.name} via AegisResponse Safe Path. Location: https://maps.google.com/?q=${lat.toFixed(4)},${lng.toFixed(4)}`,
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white shadow-md shadow-emerald-600/25 transition-colors hover:bg-emerald-500"
                      >
                        <MessageCircle className="h-4 w-4" />
                        {t.whatsappSafe}
                      </a>
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-red-400">
                      All Pune shelters are currently at full capacity.
                    </p>
                  )}
                </div>
              </div>

              {/* Live Incident Timeline */}
              {trackedIncident.timeline && trackedIncident.timeline.length > 0 && (
                <div className="border-t border-white/10 pt-4">
                  <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Live Incident Timeline
                  </p>
                  <ol className="relative ml-2 space-y-3 border-l border-slate-700 pl-5">
                    {trackedIncident.timeline.map((entry, idx) => {
                      const isLatest = idx === trackedIncident.timeline.length - 1;
                      return (
                        <li key={`${entry.time}-${idx}`} className="relative text-xs">
                          <span
                            className={`absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full border ${
                              isLatest
                                ? 'border-amber-300 bg-amber-400 shadow-[0_0_10px_#fbbf24]'
                                : 'border-emerald-400 bg-emerald-500'
                            }`}
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-bold tabular-nums text-slate-300">
                              {entry.time}
                            </span>
                            <span className="text-slate-500">—</span>
                            <span className="font-medium text-white">{entry.event}</span>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              )}
            </div>
          ) : (
            <p className="mt-4 text-sm text-slate-400">No incidents available to track.</p>
          )}
        </section>
      </div>
    </div>
    </div>
  );
}
