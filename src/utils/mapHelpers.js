import L from 'leaflet';

export const PUNE_CENTER = [18.5204, 73.8567];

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

/** Compute great-circle distance in kilometers between two lat/lng points. */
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

/** Build a glowing circular marker icon for Critical, Moderate/High, or Resolved incidents. */
export function createIncidentIcon(priority, isSelected = false, status = 'Active') {
  const isResolved = status === 'Resolved';
  const color = isResolved
    ? '#10b981'
    : priority === 'Critical'
      ? '#ef4444'
      : '#f59e0b';
  const symbol = isResolved ? '+' : priority === 'Critical' ? '!' : '▲';
  const size = isSelected ? 36 : 30;
  const half = size / 2;
  const selectedRing = isSelected ? 'box-shadow:0 0 0 3px #60a5fa, 0 0 18px ' + color + ';' : `box-shadow:0 0 14px ${color}99;`;

  return L.divIcon({
    className: 'aegis-div-icon',
    iconSize: [size, size],
    iconAnchor: [half, half],
    popupAnchor: [0, -half],
    html: `
      <div style="position:relative;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;">
        ${
          !isResolved
            ? `<span class="aegis-pulse-ring" style="position:absolute;width:${size + 4}px;height:${size + 4}px;border-radius:9999px;background:${color};opacity:0.35;"></span>`
            : ''
        }
        <span style="position:relative;width:${size - 4}px;height:${size - 4}px;border-radius:9999px;background:${color};border:2px solid rgba(255,255,255,0.9);color:#ffffff;font-size:${isResolved ? '15px' : '12px'};font-weight:900;display:flex;align-items:center;justify-content:center;line-height:1;${selectedRing}">
          ${symbol}
        </span>
      </div>
    `,
  });
}

/** Build a Leaflet divIcon badge for an emergency response unit. */
export function createUnitIcon(unitCode, status, isHighlighted = false) {
  const bg =
    status === 'Available'
      ? '#1d4ed8'
      : status === 'Dispatched'
        ? '#0284c7'
        : '#2563eb';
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
    iconSize: [58, 24],
    iconAnchor: [29, 12],
    popupAnchor: [0, -12],
    html: `
      <div style="background:${bg};color:#ffffff;border:1.5px solid ${border};border-radius:9999px;padding:2px 7px;font-size:10px;font-weight:700;letter-spacing:0.03em;text-align:center;white-space:nowrap;box-shadow:${glow};">
        ${unitCode}
      </div>
    `,
  });
}

/** Build a Leaflet divIcon for a relief shelter (shield or capacity badge). */
export function createShelterIcon(occupancyPct = null) {
  if (typeof occupancyPct === 'number') {
    const isFull = occupancyPct >= 100;
    const isAmber = occupancyPct >= 75 && occupancyPct < 100;
    const bg = isFull ? '#dc2626' : isAmber ? '#d97706' : '#059669';
    const border = isFull ? '#fca5a5' : isAmber ? '#fde68a' : '#6ee7b7';

    return L.divIcon({
      className: 'aegis-div-icon',
      iconSize: [32, 30],
      iconAnchor: [16, 15],
      popupAnchor: [0, -15],
      html: `
        <div style="width:32px;height:30px;border-radius:8px;background:${bg};border:2px solid ${border};display:flex;align-items:center;justify-content:center;color:#ffffff;font-size:10px;font-weight:800;box-shadow:0 2px 10px rgba(0,0,0,0.6);">
          ${isFull ? 'FULL' : `${Math.round(pctText(occupancyPct))}%`}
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

function pctText(val) {
  return Math.max(0, Math.min(100, val));
}

/** Build a Leaflet divIcon for the citizen's selected SOS pin. */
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
