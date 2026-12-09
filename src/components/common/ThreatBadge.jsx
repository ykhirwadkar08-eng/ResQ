const LEVEL_STYLES = {
  LOW: {
    label: 'LOW',
    badge: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
    dot: 'bg-emerald-400',
  },
  MEDIUM: {
    label: 'MEDIUM',
    badge: 'border-yellow-400/50 bg-yellow-400/15 text-yellow-300',
    dot: 'bg-yellow-400',
  },
  HIGH: {
    label: 'HIGH',
    badge: 'border-orange-500/50 bg-orange-500/15 text-orange-300',
    dot: 'bg-orange-400',
  },
  CRITICAL: {
    label: 'CRITICAL',
    badge: 'border-red-500/60 bg-red-500/20 text-red-300',
    dot: 'bg-red-500',
  },
};

export function getEffectiveThreat(incident) {
  if (!incident) return { level: 'MEDIUM', source: 'AI Est.', score: null };
  if (incident.adminVerifiedSeverity) {
    return {
      level: incident.adminVerifiedSeverity,
      source: 'Verified',
      score: incident.latestAssessment?.threatScore ?? null,
    };
  }
  if (incident.latestAssessment?.threatLevel) {
    return {
      level: incident.latestAssessment.threatLevel,
      source: 'AI Est.',
      score: incident.latestAssessment.threatScore,
    };
  }
  const fallback = String(incident.citizenSeverity || 'MEDIUM').toUpperCase();
  return {
    level: LEVEL_STYLES[fallback] ? fallback : 'MEDIUM',
    source: 'Reported',
    score: null,
  };
}

export default function ThreatBadge({ level = 'MEDIUM', source = null, score = null }) {
  const normalized = String(level || 'MEDIUM').toUpperCase();
  const style = LEVEL_STYLES[normalized] || LEVEL_STYLES.MEDIUM;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${style.badge}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      <span>{style.label}</span>
      {typeof score === 'number' && <span className="font-mono opacity-80">({score})</span>}
      {source && <span className="font-normal normal-case opacity-80">· {source}</span>}
    </span>
  );
}
