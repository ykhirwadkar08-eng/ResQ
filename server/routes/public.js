import crypto from 'node:crypto';
import express from 'express';
import { assessIncidentThreat, computeAssessmentPayloadHash } from '../ai/threatEngine.js';
import { getDb } from '../db.js';
import { optionalAuth } from '../middleware/auth.js';
import { addSseClient, broadcastEvent } from '../realtime.js';
import {
  computeDashboardMetrics,
  computeHazardZones,
  findSuitableShelters,
  listAlerts,
  listEnrichedIncidents,
  listResources,
  listResponseTeams,
  listShelters,
  listVolunteers,
  logActivity,
  serializeAssessment,
} from '../repositories/crisisRepo.js';
import {
  autoDispatchForIncident,
  getSimulationState,
} from '../services/dispatchSimulationEngine.js';

const router = express.Router();

const VALID_CATEGORIES = new Set(['Fire', 'Flood', 'Medical', 'Accident', 'Other']);
const VALID_CITIZEN_SEVERITY = new Set(['Low', 'Medium', 'High', 'Critical']);

router.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'resq-api', timestamp: new Date().toISOString() });
});

router.get('/stream', (req, res) => {
  addSseClient(req, res);
});

function getCitizenIncidentIdSet(db, req) {
  const sessionId = typeof req.headers['x-session-id'] === 'string' ? req.headers['x-session-id'].trim() : '';
  const userId = req.user?.sub || null;
  if (!userId && !sessionId) return new Set();
  let rows = [];
  if (userId && sessionId) {
    rows = db
      .prepare('SELECT id FROM incidents WHERE reporter_id = ? OR reporter_session_id = ? ORDER BY created_at DESC')
      .all(userId, sessionId);
  } else if (userId) {
    rows = db
      .prepare('SELECT id FROM incidents WHERE reporter_id = ? ORDER BY created_at DESC')
      .all(userId);
  } else {
    rows = db
      .prepare('SELECT id FROM incidents WHERE reporter_session_id = ? ORDER BY created_at DESC')
      .all(sessionId);
  }
  return new Set(rows.map((r) => r.id));
}

router.get('/bootstrap', optionalAuth, (req, res) => {
  const db = getDb();
  const incidents = listEnrichedIncidents(db, { includeAdminFields: false });
  const citizenIncIds = getCitizenIncidentIdSet(db, req);
  const mySimState = getSimulationState(db, { incidentIds: citizenIncIds });
  res.json({
    incidents,
    resources: listResources(db),
    responseTeams: listResponseTeams(db),
    volunteers: listVolunteers(db, { includeContact: false }),
    shelters: listShelters(db),
    alerts: listAlerts(db),
    hazardZones: computeHazardZones(incidents),
    metrics: computeDashboardMetrics(db),
    simulationState: mySimState,
  });
});

router.get('/my-dispatches', optionalAuth, (req, res) => {
  const db = getDb();
  const citizenIncIds = getCitizenIncidentIdSet(db, req);
  return res.json(getSimulationState(db, { incidentIds: citizenIncIds }));
});

router.get('/incidents', (_req, res) => {
  const db = getDb();
  res.json({ incidents: listEnrichedIncidents(db, { includeAdminFields: false }) });
});

router.get('/incidents/:id', (req, res) => {
  const db = getDb();
  const all = listEnrichedIncidents(db, { includeAdminFields: false });
  const match = all.find(
    (inc) => inc.id === req.params.id || inc.incidentCode.toLowerCase() === req.params.id.toLowerCase(),
  );
  if (!match) {
    return res.status(404).json({ error: 'Incident not found.' });
  }
  return res.json({ incident: match });
});

router.get('/my-reports', optionalAuth, (req, res) => {
  const sessionId = typeof req.headers['x-session-id'] === 'string' ? req.headers['x-session-id'].trim() : '';
  const userId = req.user?.sub || null;

  if (!userId && !sessionId) {
    return res.json({ incidents: [] });
  }

  const db = getDb();
  let rows = [];
  if (userId && sessionId) {
    rows = db
      .prepare('SELECT id FROM incidents WHERE reporter_id = ? OR reporter_session_id = ? ORDER BY created_at DESC')
      .all(userId, sessionId);
  } else if (userId) {
    rows = db
      .prepare('SELECT id FROM incidents WHERE reporter_id = ? ORDER BY created_at DESC')
      .all(userId);
  } else {
    rows = db
      .prepare('SELECT id FROM incidents WHERE reporter_session_id = ? ORDER BY created_at DESC')
      .all(sessionId);
  }

  const idSet = new Set(rows.map((r) => r.id));
  const enriched = listEnrichedIncidents(db, { includeAdminFields: false }).filter((inc) =>
    idSet.has(inc.id),
  );
  return res.json({ incidents: enriched });
});

router.get('/shelters/suitable', (req, res) => {
  const lat = req.query.lat !== undefined ? Number(req.query.lat) : null;
  const lng = req.query.lng !== undefined ? Number(req.query.lng) : null;
  const facility = typeof req.query.facility === 'string' && req.query.facility.trim() ? req.query.facility.trim() : null;

  const db = getDb();
  const shelters = findSuitableShelters(db, {
    lat: Number.isFinite(lat) ? lat : null,
    lng: Number.isFinite(lng) ? lng : null,
    requiredFacility: facility,
  });
  return res.json({ shelters });
});

router.post('/incidents', optionalAuth, async (req, res) => {
  const body = req.body || {};
  const category = VALID_CATEGORIES.has(body.category) ? body.category : null;
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const locationName = typeof body.location === 'string' ? body.location.trim() : '';
  const lat = Number(body.lat);
  const lng = Number(body.lng);

  if (!category) {
    return res.status(400).json({ error: 'Valid incident category is required (Fire, Flood, Medical, Accident, Other).' });
  }
  if (title.length < 4 || title.length > 160) {
    return res.status(400).json({ error: 'Incident title must be between 4 and 160 characters.' });
  }
  if (!locationName) {
    return res.status(400).json({ error: 'Location description is required.' });
  }
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
    return res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
  }

  const citizenSeverity = VALID_CITIZEN_SEVERITY.has(body.citizenSeverity) ? body.citizenSeverity : null;
  const injuriesCount = Math.max(0, Math.min(10000, Math.floor(Number(body.injuriesCount) || 0)));
  const affectedCount = Math.max(0, Math.min(100000, Math.floor(Number(body.affectedCount) || 0)));
  const trappedCount = Math.max(0, Math.min(10000, Math.floor(Number(body.trappedCount) || 0)));
  const nearbyInfrastructure =
    typeof body.nearbyInfrastructure === 'string' ? body.nearbyInfrastructure.trim().slice(0, 200) : '';
  const photoUrl =
    typeof body.photoUrl === 'string' && body.photoUrl.startsWith('data:image/') && body.photoUrl.length <= 1_500_000
      ? body.photoUrl
      : null;

  const sessionId =
    typeof req.headers['x-session-id'] === 'string' && req.headers['x-session-id'].trim()
      ? req.headers['x-session-id'].trim().slice(0, 80)
      : null;

  const db = getDb();

  // Duplicate submission guard within 2 minutes for identical category + title + rounded coords
  const dedupeHash = crypto
    .createHash('sha256')
    .update(`${category}|${title.toLowerCase()}|${lat.toFixed(3)}|${lng.toFixed(3)}`)
    .digest('hex')
    .slice(0, 24);
  const twoMinutesAgo = new Date(Date.now() - 120_000).toISOString();
  const duplicate = db
    .prepare('SELECT id, incident_code FROM incidents WHERE dedupe_hash = ? AND created_at >= ? LIMIT 1')
    .get(dedupeHash, twoMinutesAgo);
  if (duplicate) {
    return res.status(409).json({
      error: `Duplicate report detected (${duplicate.incident_code} was already submitted moments ago).`,
      duplicateIncidentCode: duplicate.incident_code,
    });
  }

  // Generate unique sequential-looking incident code
  const existingCodes = db.prepare('SELECT incident_code FROM incidents').all();
  const maxCode = existingCodes.reduce((max, row) => {
    const num = Number.parseInt(String(row.incident_code).replace(/\D/g, ''), 10);
    return Number.isNaN(num) ? max : Math.max(max, num);
  }, 100);
  const incidentCode = `INC-${maxCode + 1}`;
  const id = `inc-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();

  const payloadHash = computeAssessmentPayloadHash({
    category,
    title,
    description,
    injuries_count: injuriesCount,
    affected_count: affectedCount,
    trapped_count: trappedCount,
    nearby_infrastructure: nearbyInfrastructure,
    location_name: locationName,
    lat,
    lng,
  });

  db.prepare(`
    INSERT INTO incidents (
      id, incident_code, reporter_id, reporter_session_id, category, title, description,
      citizen_severity, injuries_count, affected_count, trapped_count, nearby_infrastructure,
      location_name, lat, lng, photo_url, status, dedupe_hash, payload_hash, is_demo, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'REPORTED', ?, ?, 0, ?, ?)
  `).run(
    id,
    incidentCode,
    req.user?.sub || null,
    sessionId,
    category,
    title,
    description,
    citizenSeverity,
    injuriesCount,
    affectedCount,
    trappedCount,
    nearbyInfrastructure,
    locationName,
    lat,
    lng,
    photoUrl,
    dedupeHash,
    payloadHash,
    now,
    now,
  );

  db.prepare(`
    INSERT INTO incident_updates (id, incident_id, status, note, actor_id, actor_role, created_at)
    VALUES (?, ?, 'REPORTED', ?, ?, ?, ?)
  `).run(
    `upd-${crypto.randomUUID().slice(0, 8)}`,
    id,
    'Emergency report submitted via Citizen Portal',
    req.user?.sub || null,
    req.user?.role || 'citizen',
    now,
  );

  logActivity(db, {
    actor: req.user || { email: sessionId || 'citizen', role: 'citizen' },
    action: 'INCIDENT_REPORTED',
    entityType: 'incident',
    entityId: id,
    details: {
      incidentCode,
      category,
      location: locationName,
      message: `${incidentCode} (${category}) reported at ${locationName}`,
    },
  });

  // Run AI automatic threat assessment (Part 3)
  const incidentRow = db.prepare('SELECT * FROM incidents WHERE id = ?').get(id);
  const assessment = await assessIncidentThreat(db, incidentRow);
  const asmtId = `asmt-${crypto.randomUUID().slice(0, 8)}`;

  db.prepare(`
    INSERT INTO incident_assessments (
      id, incident_id, threat_level, threat_score, confidence, incident_category,
      risk_factors_json, reasoning, missing_info_json, recommended_actions_json,
      requires_human_review, model_source, is_fallback, payload_hash, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)
  `).run(
    asmtId,
    id,
    assessment.threat_level,
    assessment.threat_score,
    assessment.confidence,
    assessment.incident_category,
    JSON.stringify(assessment.risk_factors),
    assessment.reasoning,
    JSON.stringify(assessment.missing_info),
    JSON.stringify(assessment.recommended_actions),
    assessment.model_source,
    assessment.is_fallback ? 1 : 0,
    payloadHash,
    now,
  );

  logActivity(db, {
    actor: { email: 'ai-threat-engine', role: 'system' },
    action: 'THREAT_CALCULATED',
    entityType: 'incident',
    entityId: id,
    details: {
      incidentCode,
      threatLevel: assessment.threat_level,
      threatScore: assessment.threat_score,
      message: `Threat level ${assessment.threat_level} (${assessment.threat_score}/100) calculated for ${incidentCode}`,
    },
  });

  const autoDispatch = autoDispatchForIncident(db, id, {
    sub: req.user?.sub || null,
    email: 'auto-dispatch-engine',
    role: 'system',
  });

  // Automatically create an in-app advisory notice if AI estimates HIGH or CRITICAL (without auto-dispatching!)
  if (assessment.threat_level === 'CRITICAL' || assessment.threat_level === 'HIGH') {
    const alertId = `alrt-${crypto.randomUUID().slice(0, 8)}`;
    db.prepare(`
      INSERT INTO emergency_alerts (
        id, title, message, severity, alert_type, target_area,
        center_lat, center_lng, radius_km, channels_json, delivery_status_json, incident_id, created_at
      ) VALUES (?, ?, ?, ?, 'nearby_incident', ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      alertId,
      `${incidentCode}: Unverified ${assessment.threat_level} ${category} Report`,
      `Reported near ${locationName}: ${title}. Pending responder verification; exercise caution in the area.`,
      assessment.threat_level,
      locationName,
      lat,
      lng,
      assessment.threat_level === 'CRITICAL' ? 2.5 : 1.5,
      JSON.stringify(['in_app']),
      JSON.stringify({ in_app: 'delivered' }),
      id,
      now,
    );
    broadcastEvent('alert:created', { alertId, incidentId: id });
  }

  const created = listEnrichedIncidents(db, { includeAdminFields: false }).find((i) => i.id === id);
  const savedAssessment = serializeAssessment(
    db.prepare('SELECT * FROM incident_assessments WHERE id = ?').get(asmtId),
  );

  broadcastEvent('incident:created', { incidentId: id, incidentCode });
  broadcastEvent('assessment:created', { incidentId: id, threatLevel: savedAssessment.threatLevel });
  if (autoDispatch.dispatched.length > 0) {
    broadcastEvent('dispatch:created', { incidentId: id, dispatched: autoDispatch.dispatched });
    broadcastEvent('resource:updated', { source: 'auto-dispatch' });
    broadcastEvent('simulation:tick', getSimulationState(db));
  }

  return res.status(201).json({
    incident: created,
    assessment: savedAssessment,
    autoDispatch,
  });
});

export default router;
