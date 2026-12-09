import L from 'leaflet';

export const PUNE_CENTER = [18.5204, 73.8567];

export const RESOURCE_CATEGORIES = {
  'Medical Resources': [
    'Ambulances',
    'Advanced life support ambulances',
    'Basic life support ambulances',
    'Medical response vehicles',
    'First-aid teams',
    'Medical personnel',
  ],
  'Fire and Rescue': [
    'Fire engines',
    'Fire response vehicles',
    'Rescue vehicles',
    'Firefighting equipment',
    'Rescue equipment',
  ],
  'Police and Security': [
    'Police response vehicles',
    'Patrol units',
    'Traffic management units',
    'Security response teams',
  ],
  'Disaster Response': [
    'Flood rescue boats',
    'Disaster response vehicles',
    'Emergency shelters',
    'Water supply units',
    'Food distribution units',
    'Temporary relief equipment',
  ],
  'Human Resources': [
    'Medical volunteers',
    'First-aid volunteers',
    'Rescue volunteers',
    'Disaster response teams',
    'Other registered emergency personnel',
  ],
};

export const DARK_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

export const DARK_TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export const PUNE_ZONE_COORDS = {
  Kothrud: { lat: 18.5074, lng: 73.8077 },
  'Hinjewadi IT Park': { lat: 18.5913, lng: 73.7389 },
  'Koregaon Park': { lat: 18.5362, lng: 73.894 },
  Hadapsar: { lat: 18.5089, lng: 73.9259 },
  Swargate: { lat: 18.5018, lng: 73.8636 },
  Shivajinagar: { lat: 18.5308, lng: 73.8475 },
  'Viman Nagar': { lat: 18.5679, lng: 73.9143 },
  'Baner Road': { lat: 18.559, lng: 73.7868 },
  Kondhwa: { lat: 18.4694, lng: 73.8891 },
  'Bhosari MIDC': { lat: 18.6298, lng: 73.8475 },
  Sangamwadi: { lat: 18.5326, lng: 73.8647 },
  'Chandni Chowk, Bavdhan': { lat: 18.5082, lng: 73.7785 },
  Yerwada: { lat: 18.5529, lng: 73.8797 },
};

export function haversineDistanceKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function estimateTravelMinutes(distanceKm, avgSpeedKmh = 25) {
  if (typeof distanceKm !== 'number' || Number.isNaN(distanceKm)) return null;
  return Math.max(2, Math.round((distanceKm / avgSpeedKmh) * 60));
}

/** Build a circular threat-level icon (LOW=green, MEDIUM=yellow, HIGH=orange, CRITICAL=red). */
export function createIncidentIcon(threatLevelOrPriority, isSelected = false, status = 'REPORTED') {
  const upper = String(threatLevelOrPriority || 'MEDIUM').toUpperCase();
  const isResolved = status === 'RESOLVED';

  let color = '#eab308'; // MEDIUM yellow
  let symbol = '▲';
  if (isResolved) {
    color = '#10b981';
    symbol = '✓';
  } else if (upper === 'CRITICAL') {
    color = '#ef4444';
    symbol = '!';
  } else if (upper === 'HIGH') {
    color = '#f97316';
    symbol = '!';
  } else if (upper === 'LOW') {
    color = '#22c55e';
    symbol = '•';
  }

  const size = isSelected ? 36 : 30;
  const half = size / 2;
  const ring = isSelected
    ? `box-shadow:0 0 0 3px #60a5fa, 0 0 18px ${color};`
    : `box-shadow:0 0 14px ${color}99;`;

  return L.divIcon({
    className: 'aegis-div-icon',
    iconSize: [size, size],
    iconAnchor: [half, half],
    popupAnchor: [0, -half],
    html: `
      <div style="position:relative;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;">
        ${
          !isResolved && (upper === 'CRITICAL' || upper === 'HIGH')
            ? `<span class="aegis-pulse-ring" style="position:absolute;width:${size + 4}px;height:${size + 4}px;border-radius:9999px;background:${color};opacity:0.35;"></span>`
            : ''
        }
        <span style="position:relative;width:${size - 4}px;height:${size - 4}px;border-radius:9999px;background:${color};border:2px solid rgba(255,255,255,0.92);color:#ffffff;font-size:12px;font-weight:900;display:flex;align-items:center;justify-content:center;line-height:1;${ring}">
          ${symbol}
        </span>
      </div>
    `,
  });
}

export function createUnitIcon(unitCode, status, isHighlighted = false) {
  const bg =
    status === 'Available'
      ? '#1d4ed8'
      : status === 'Unavailable'
        ? '#475569'
        : '#0284c7';
  const border = isHighlighted
    ? '#34d399'
    : status === 'Available'
      ? '#93c5fd'
      : '#fde047';
  const glow = isHighlighted
    ? '0 0 0 2px rgba(52,211,153,0.45), 0 2px 10px rgba(0,0,0,0.75)'
    : '0 2px 10px rgba(37,99,235,0.45)';

  return L.divIcon({
    className: 'aegis-div-icon',
    iconSize: [60, 24],
    iconAnchor: [30, 12],
    popupAnchor: [0, -12],
    html: `
      <div style="background:${bg};color:#ffffff;border:1.5px solid ${border};border-radius:9999px;padding:2px 7px;font-size:10px;font-weight:700;letter-spacing:0.03em;text-align:center;white-space:nowrap;box-shadow:${glow};">
        ${unitCode}
      </div>
    `,
  });
}

export function createTeamIcon(teamCode) {
  return L.divIcon({
    className: 'aegis-div-icon',
    iconSize: [74, 22],
    iconAnchor: [37, 11],
    popupAnchor: [0, -11],
    html: `
      <div style="background:#4338ca;color:#ffffff;border:1.5px solid #a5b4fc;border-radius:6px;padding:2px 6px;font-size:9px;font-weight:800;text-align:center;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,0.6);">
        ${teamCode}
      </div>
    `,
  });
}

export function createVolunteerIcon(initials) {
  return L.divIcon({
    className: 'aegis-div-icon',
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    popupAnchor: [0, -12],
    html: `
      <div style="width:24px;height:24px;border-radius:9999px;background:#0d9488;border:2px solid #99f6e4;color:#ffffff;font-size:9px;font-weight:800;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(13,148,136,0.5);">
        ${initials}
      </div>
    `,
  });
}

export function createShelterIcon(occupancyPct = null, availabilityStatus = 'open') {
  if (availabilityStatus === 'unsafe' || availabilityStatus === 'unavailable') {
    return L.divIcon({
      className: 'aegis-div-icon',
      iconSize: [34, 28],
      iconAnchor: [17, 14],
      popupAnchor: [0, -14],
      html: `
        <div style="width:34px;height:28px;border-radius:8px;background:#475569;border:2px solid #fca5a5;display:flex;align-items:center;justify-content:center;color:#fca5a5;font-size:9px;font-weight:800;">
          OFF
        </div>
      `,
    });
  }

  if (typeof occupancyPct === 'number') {
    const isFull = occupancyPct >= 100 || availabilityStatus === 'full';
    const isAmber = occupancyPct >= 75 && !isFull;
    const bg = isFull ? '#dc2626' : isAmber ? '#d97706' : '#059669';
    const border = isFull ? '#fca5a5' : isAmber ? '#fde68a' : '#6ee7b7';

    return L.divIcon({
      className: 'aegis-div-icon',
      iconSize: [32, 30],
      iconAnchor: [16, 15],
      popupAnchor: [0, -15],
      html: `
        <div style="width:32px;height:30px;border-radius:8px;background:${bg};border:2px solid ${border};display:flex;align-items:center;justify-content:center;color:#ffffff;font-size:10px;font-weight:800;box-shadow:0 2px 10px rgba(0,0,0,0.6);">
          ${isFull ? 'FULL' : `${Math.round(Math.max(0, Math.min(100, occupancyPct)))}%`}
        </div>
      `,
    });
  }

  return L.divIcon({
    className: 'aegis-div-icon',
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    popupAnchor: [0, -13],
    html: `
      <div style="width:26px;height:26px;border-radius:9999px;background:#059669;border:2px solid #6ee7b7;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(16,185,129,0.45);">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
          <path d="m9 12 2 2 4-4"/>
        </svg>
      </div>
    `,
  });
}

export function createReportPinIcon() {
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

export function createUserLocationIcon() {
  return L.divIcon({
    className: 'aegis-div-icon',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
    html: `
      <div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;">
        <span class="aegis-pulse-ring" style="position:absolute;width:24px;height:24px;border-radius:9999px;background:#38bdf8;opacity:0.45;"></span>
        <span style="position:relative;width:13px;height:13px;border-radius:9999px;background:#0ea5e9;border:2.5px solid #ffffff;box-shadow:0 0 10px #38bdf8;"></span>
      </div>
    `,
  });
}

/** Category-distinct resource marker with status colors: Green=Available, Red=Deployed, Yellow=Reserved, Grey=Unavailable. */
export function createCategoryResourceIcon(resourceCode, category, status) {
  const statusColors = {
    Available: { bg: '#059669', border: '#6ee7b7' },
    Deployed: { bg: '#dc2626', border: '#fca5a5' },
    'On Scene': { bg: '#dc2626', border: '#fca5a5' },
    Reserved: { bg: '#ca8a04', border: '#fde047' },
    Returning: { bg: '#2563eb', border: '#93c5fd' },
    Unavailable: { bg: '#475569', border: '#cbd5e1' },
  };
  const palette = statusColors[status] || statusColors.Available;

  const catLower = String(category || '').toLowerCase();
  const catSymbol = catLower.includes('medical')
    ? '✚'
    : catLower.includes('fire')
      ? '🔥'
      : catLower.includes('police')
        ? '★'
        : catLower.includes('human')
          ? '👤'
          : '⛵';

  return L.divIcon({
    className: 'aegis-div-icon',
    iconSize: [78, 26],
    iconAnchor: [39, 13],
    popupAnchor: [0, -13],
    html: `
      <div style="display:inline-flex;align-items:center;gap:4px;background:${palette.bg};color:#ffffff;border:1.5px solid ${palette.border};border-radius:9999px;padding:2px 8px;font-size:10px;font-weight:800;white-space:nowrap;box-shadow:0 2px 10px rgba(0,0,0,0.65);">
        <span>${catSymbol}</span>
        <span>${resourceCode}</span>
      </div>
    `,
  });
}

/**
 * Animated emergency vehicle marker with category-specific icon, color,
 * directional heading arrow, and subtle pulse during EN_ROUTE movement.
 */
export function createVehicleMarkerIcon(dispatch) {
  const role = String(dispatch?.vehicleRole || 'RESCUE').toUpperCase();
  const status = String(dispatch?.vehicleStatus || 'DISPATCHED').toUpperCase();
  const heading = Number.isFinite(Number(dispatch?.headingDeg)) ? Number(dispatch.headingDeg) : 0;
  const unitCode = dispatch?.unitCode || 'UNIT';

  const palettes = {
    AMBULANCE: { bg: '#2563eb', border: '#93c5fd', icon: '🚑', text: '#ffffff' },
    FIRE_ENGINE: { bg: '#dc2626', border: '#fca5a5', icon: '🚒', text: '#ffffff' },
    POLICE: { bg: '#1e3a8a', border: '#ffffff', icon: '🚓', text: '#ffffff' },
    RESCUE: { bg: '#059669', border: '#6ee7b7', icon: '🛟', text: '#ffffff' },
    DISASTER_RESPONSE: { bg: '#ea580c', border: '#fed7aa', icon: '🚨', text: '#ffffff' },
  };
  const palette = palettes[role] || palettes.RESCUE;
  const isMoving = status === 'EN_ROUTE' || status === 'DISPATCHED' || status === 'PATROL';

  return L.divIcon({
    className: 'aegis-div-icon',
    iconSize: [96, 36],
    iconAnchor: [48, 18],
    popupAnchor: [0, -18],
    html: `
      <div style="position:relative;display:flex;align-items:center;justify-content:center;gap:4px;">
        ${
          isMoving
            ? `<span class="aegis-pulse-ring" style="position:absolute;inset:-4px;border-radius:9999px;background:${palette.bg};opacity:0.32;"></span>`
            : ''
        }
        <div style="position:relative;display:inline-flex;align-items:center;gap:4px;background:${palette.bg};color:${palette.text};border:2px solid ${palette.border};border-radius:9999px;padding:3px 8px;font-size:10px;font-weight:800;white-space:nowrap;box-shadow:0 4px 14px rgba(0,0,0,0.65);transition:transform 0.35s ease;">
          <span style="font-size:12px;line-height:1;">${palette.icon}</span>
          <span>${unitCode}</span>
          ${
            isMoving
              ? `<span style="display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;border-radius:9999px;background:rgba(255,255,255,0.22);font-size:9px;transform:rotate(${heading}deg);" title="Heading ${heading}°">▲</span>`
              : `<span style="font-size:9px;color:#bbf7d0;">●</span>`
          }
        </div>
      </div>
    `,
  });
}

export function createBaseStationIcon(unitCode) {
  return L.divIcon({
    className: 'aegis-div-icon',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    popupAnchor: [0, -11],
    html: `
      <div title="Base Station: ${unitCode}" style="width:20px;height:20px;border-radius:6px;background:#0f172a;border:1.5px dashed #64748b;color:#94a3b8;font-size:10px;font-weight:800;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,0.6);">
        H
      </div>
    `,
  });
}
