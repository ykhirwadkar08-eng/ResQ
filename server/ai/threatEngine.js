import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import { haversineKm } from '../utils/geo.js';

const CATEGORY_BASE = {
  Fire: 48,
  Flood: 44,
  Medical: 46,
  Accident: 42,
  Other: 30,
};

const CRITICAL_KEYWORDS = [
  'trapped',
  'collapse',
  'collapsed',
  'explosion',
  'blast',
  'chemical',
  'toxic',
  'lpg',
  'gas leak',
  'unconscious',
  'cardiac',
  'not breathing',
  'mass casualty',
  'high-voltage',
  'transformer',
  'electrocution',
  'submerged',
];

const HIGH_KEYWORDS = [
  'fire',
  'flames',
  'smoke',
  'bleeding',
  'fuel leak',
  'pileup',
  'flooding',
  'overflow',
  'stranded',
  'evacuating',
  'fracture',
  'severe',
];

const INFRA_KEYWORDS = [
  'hospital',
  'school',
  'college',
  'substation',
  'transformer',
  'highway',
  'flyover',
  'underpass',
  'metro',
  'bus stand',
  'warehouse',
  'residential',
  'apartment',
  'petrol',
];

function scoreToThreatLevel(score) {
  if (score >= 80) return 'CRITICAL';
  if (score >= 60) return 'HIGH';
  if (score >= 35) return 'MEDIUM';
  return 'LOW';
}

export function computeAssessmentPayloadHash(incident, corroboratingCount = 0) {
  const key = JSON.stringify({
    category: incident.category,
    title: incident.title,
    description: incident.description || '',
    injuries_count: Number(incident.injuries_count) || 0,
    affected_count: Number(incident.affected_count) || 0,
    trapped_count: Number(incident.trapped_count) || 0,
    nearby_infrastructure: incident.nearby_infrastructure || '',
    location_name: incident.location_name || '',
    lat: Number(incident.lat),
    lng: Number(incident.lng),
    corroboratingCount,
  });
  return crypto.createHash('sha256').update(key).digest('hex').slice(0, 24);
}

/**
 * Deterministic safety-rule analysis. Serves both as a transparent baseline floor
 * and as a reliable fallback when the external AI service is unavailable.
 */
export function runDeterministicThreatAnalysis(incident, contextStats = {}) {
  const text = `${incident.title || ''} ${incident.description || ''} ${incident.nearby_infrastructure || ''}`.toLowerCase();
  const category = incident.category || 'Other';
  const injuries = Math.max(0, Number(incident.injuries_count) || 0);
  const affected = Math.max(0, Number(incident.affected_count) || 0);
  const trapped = Math.max(0, Number(incident.trapped_count) || 0);
  const corroborating = Math.max(0, Number(contextStats.corroboratingCount) || 0);
  const historical = Math.max(0, Number(contextStats.historicalCount) || 0);

  let score = CATEGORY_BASE[category] ?? 32;
  const riskFactors = [];
  const missingInfo = [];

  if (trapped > 0) {
    score += Math.min(35, 22 + trapped * 4);
    riskFactors.push(`Reported ${trapped} person(s) potentially trapped`);
  }
  if (injuries > 0) {
    score += Math.min(28, 12 + injuries * 4);
    riskFactors.push(`Reported injuries (${injuries})`);
  }
  if (affected >= 10) {
    score += 14;
    riskFactors.push(`Large potential exposure (${affected} people potentially affected)`);
  } else if (affected >= 3) {
    score += 6;
    riskFactors.push(`Multiple people potentially affected (${affected})`);
  }

  const matchedCritical = CRITICAL_KEYWORDS.filter((kw) => text.includes(kw));
  if (matchedCritical.length > 0) {
    score += Math.min(24, matchedCritical.length * 9);
    riskFactors.push(`High-hazard indicators reported: ${matchedCritical.slice(0, 3).join(', ')}`);
  }

  const matchedHigh = HIGH_KEYWORDS.filter((kw) => text.includes(kw));
  if (matchedHigh.length > 0 && matchedCritical.length === 0) {
    score += Math.min(14, matchedHigh.length * 5);
    riskFactors.push(`Active hazard indicators reported: ${matchedHigh.slice(0, 3).join(', ')}`);
  }

  const matchedInfra = INFRA_KEYWORDS.filter((kw) => text.includes(kw));
  if (matchedInfra.length > 0 || (incident.nearby_infrastructure || '').trim().length > 0) {
    score += 8;
    const infraLabel = incident.nearby_infrastructure?.trim() || matchedInfra.join(', ');
    riskFactors.push(`Proximity to sensitive infrastructure (${infraLabel})`);
  }

  if (corroborating > 0) {
    score += Math.min(12, corroborating * 6);
    riskFactors.push(`${corroborating} corroborating active report(s) nearby`);
  }

  if (historical >= 2) {
    score += 5;
    riskFactors.push(`Recurring incident zone (${historical} prior logged events)`);
  }

  // Handle contradictions or missing information without assuming unverified reports are confirmed facts
  if (!incident.description || incident.description.trim().length < 25) {
    missingInfo.push('Detailed situation description');
  }
  if (injuries === 0 && !text.includes('no injur')) {
    missingInfo.push('Confirmation of whether anyone is injured');
  }
  if (trapped === 0 && ['Fire', 'Flood', 'Accident'].includes(category)) {
    missingInfo.push('Confirmation of trapped or immobile occupants');
  }
  if (!incident.nearby_infrastructure || !incident.nearby_infrastructure.trim()) {
    missingInfo.push('Nearby critical infrastructure or residential density');
  }
  if (!incident.photo_url) {
    missingInfo.push('Visual photo verification from scene');
  }

  // Contradiction check: citizen marked Low while reporting injuries/trapped
  if (incident.citizen_severity === 'Low' && (injuries > 0 || trapped > 0)) {
    riskFactors.push('Citizen severity ("Low") conflicts with reported injuries/entrapment');
  }

  const clampedScore = Math.max(10, Math.min(98, Math.round(score)));
  const threatLevel = scoreToThreatLevel(clampedScore);

  const infoCompleteness =
    (incident.description?.trim().length >= 25 ? 0.25 : 0.08) +
    (incident.nearby_infrastructure?.trim() ? 0.15 : 0.05) +
    (corroborating > 0 ? 0.15 : 0) +
    (incident.photo_url ? 0.1 : 0) +
    0.35;
  const confidence = Number(Math.min(0.95, Math.max(0.48, infoCompleteness)).toFixed(2));

  if (riskFactors.length === 0) {
    riskFactors.push(`Reported ${category.toLowerCase()} incident with localized impact`);
  }

  const recommendedActions = [
    'Verify the reported incident via responder or local contact',
    threatLevel === 'CRITICAL' || threatLevel === 'HIGH'
      ? 'Assess nearby population exposure and review nearest matching units for authorized dispatch'
      : 'Monitor area for escalation before assigning scarce emergency units',
  ];
  if (missingInfo.length > 0) {
    recommendedActions.push(`Request missing details: ${missingInfo[0].toLowerCase()}`);
  }

  const reasoning = `Reported ${category.toLowerCase()} situation at ${incident.location_name || 'reported location'} indicates ${threatLevel} estimated risk (score ${clampedScore}/100) based on ${riskFactors
    .slice(0, 2)
    .join(' and ')
    .toLowerCase()}. Unverified citizen claims remain pending human review.`;

  return {
    threat_level: threatLevel,
    threat_score: clampedScore,
    confidence,
    incident_category: category.toUpperCase(),
    risk_factors: riskFactors,
    reasoning,
    missing_info: missingInfo,
    recommended_actions: recommendedActions,
    requires_human_review: true,
    model_source: 'deterministic-rules',
    is_fallback: false,
  };
}

export function gatherIncidentContext(db, incident) {
  const activeRows = db
    .prepare(
      `SELECT id, category, lat, lng, status, created_at
       FROM incidents
       WHERE id != ? AND status != 'REJECTED'`,
    )
    .all(incident.id || '');

  const sixHoursAgo = Date.now() - 6 * 3600_000;
  let corroboratingCount = 0;
  let historicalCount = 0;

  for (const row of activeRows) {
    const dist = haversineKm(incident.lat, incident.lng, row.lat, row.lng);
    if (dist <= 2.5) {
      historicalCount += 1;
      const ts = Date.parse(row.created_at);
      if (row.status !== 'RESOLVED' && !Number.isNaN(ts) && ts >= sixHoursAgo) {
        corroboratingCount += 1;
      }
    }
  }

  return { corroboratingCount, historicalCount };
}

/**
 * Combines Google Gemini AI text/context analysis with deterministic safety guardrails.
 * Falls back cleanly to deterministic analysis if GEMINI_API_KEY is missing or the call fails.
 */
export async function assessIncidentThreat(db, incident) {
  const contextStats = gatherIncidentContext(db, incident);
  const baseline = runDeterministicThreatAnalysis(incident, contextStats);
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    return {
      ...baseline,
      model_source: 'deterministic-fallback (no GEMINI_API_KEY)',
      is_fallback: true,
    };
  }

  const modelName = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';

  try {
    const ai = new GoogleGenAI({ apiKey });
    const prompt = `You are an emergency triage AI analyst for RESQ.
Analyze the following UNVERIFIED citizen incident report and return ONLY valid JSON matching the exact schema below.
Do NOT treat unverified citizen claims as confirmed facts—phrase reasoning with "Reported situation..." or "Indicates...".
Do NOT automatically trigger dispatches or evacuations.

Input Data:
- Category: ${incident.category}
- Title: ${incident.title}
- Description: ${incident.description || 'None provided'}
- Citizen-selected severity: ${incident.citizen_severity || 'Unknown'}
- Reported injuries: ${incident.injuries_count ?? 0}
- People potentially affected: ${incident.affected_count ?? 0}
- Trapped persons reported: ${incident.trapped_count ?? 0}
- Nearby infrastructure: ${incident.nearby_infrastructure || 'None specified'}
- Location: ${incident.location_name} (${incident.lat}, ${incident.lng})
- Corroborating nearby active reports within 2.5 km: ${contextStats.corroboratingCount}
- Historical incidents within 2.5 km: ${contextStats.historicalCount}

Threat Levels: LOW (0-34), MEDIUM (35-59), HIGH (60-79), CRITICAL (80-100).

Return JSON strictly with keys:
{
  "threat_level": "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",
  "threat_score": integer 0-100,
  "confidence": number 0.0-1.0,
  "incident_category": uppercase string,
  "risk_factors": array of concise strings,
  "reasoning": concise 1-2 sentence explanation,
  "missing_info": array of missing details that could change the assessment,
  "recommended_actions": array of next verification/review steps,
  "requires_human_review": true
}`;

    const response = await ai.models.generateContent({
      model: modelName,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        temperature: 0.2,
      },
    });

    const rawText = response.text?.trim() || '';
    const parsed = JSON.parse(rawText);

    const rawScore = Number(parsed.threat_score);
    const aiScore = Number.isFinite(rawScore) ? Math.max(0, Math.min(100, Math.round(rawScore))) : baseline.threat_score;
    // Safety guardrail: never allow AI score to drop significantly below deterministic floor when life-safety indicators exist
    const guardedScore = Math.max(aiScore, baseline.threat_score - 5);
    const threatLevel = scoreToThreatLevel(guardedScore);

    const rawConf = Number(parsed.confidence);
    const confidence = Number.isFinite(rawConf)
      ? Number(Math.max(0.2, Math.min(0.99, rawConf)).toFixed(2))
      : baseline.confidence;

    return {
      threat_level: threatLevel,
      threat_score: guardedScore,
      confidence,
      incident_category: String(parsed.incident_category || incident.category).toUpperCase(),
      risk_factors:
        Array.isArray(parsed.risk_factors) && parsed.risk_factors.length > 0
          ? parsed.risk_factors.map(String).slice(0, 6)
          : baseline.risk_factors,
      reasoning:
        typeof parsed.reasoning === 'string' && parsed.reasoning.trim().length > 10
          ? parsed.reasoning.trim()
          : baseline.reasoning,
      missing_info:
        Array.isArray(parsed.missing_info)
          ? parsed.missing_info.map(String).slice(0, 5)
          : baseline.missing_info,
      recommended_actions:
        Array.isArray(parsed.recommended_actions) && parsed.recommended_actions.length > 0
          ? parsed.recommended_actions.map(String).slice(0, 5)
          : baseline.recommended_actions,
      requires_human_review: true,
      model_source: `gemini:${modelName}+safety-rules`,
      is_fallback: false,
    };
  } catch (err) {
    return {
      ...baseline,
      model_source: `deterministic-fallback (${err.message?.slice(0, 60) || 'ai_error'})`,
      is_fallback: true,
    };
  }
}
