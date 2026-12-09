import crypto from 'node:crypto';
import express from 'express';
import {
  assessIncidentThreat,
  computeAssessmentPayloadHash,
  gatherIncidentContext,
} from '../ai/threatEngine.js';
import { getDb } from '../db.js';
import { requireAdmin } from '../middleware/auth.js';
import { broadcastEvent } from '../realtime.js';
import {
  computeDashboardMetrics,
  computeHazardZones,
  listAlerts,
  listEnrichedIncidents,
  listResources,
  listResponseTeams,
  listShelters,
  listVolunteers,
  logActivity,
  serializeAssessment,
} from '../repositories/crisisRepo.js';
import { sendSmsBroadcast } from '../services/smsService.js';
import { estimateTravelMinutes, haversineKm } from '../utils/geo.js';

const router = express.Router();

// Every route under /api/admin requires verified admin or dispatcher privileges
router.use(requireAdmin);

const VALID_STATUSES = new Set([
  'REPORTED',
  'UNDER_REVIEW',
  'VERIFIED',
  'DISPATCHED',
  'RESPONDING',
  'RESOLVED',
  'REJECTED',
]);
const VALID_SEVERITIES = new Set(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);

router.get('/bootstrap', (_req, res) => {
  const db = getDb();
  const incidents = listEnrichedIncidents(db, { includeAdminFields: true });
  const logs = db
    .prepare('SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT 100')
    .all()
    .map((l) => ({
      id: l.id,
      actorEmail: l.actor_email,
      actorRole: l.actor_role,
      action: l.action,
      entityType: l.entity_type,
      entityId: l.entity_id,
      details: JSON.parse(l.details_json || '{}'),
      createdAt: l.created_at,
    }));

  res.json({
    incidents,
    resources: listResources(db),
    responseTeams: listResponseTeams(db),
    volunteers: listVolunteers(db, { includeContact: true }),
    shelters: listShelters(db),
    alerts: listAlerts(db),
    hazardZones: computeHazardZones(incidents),
    metrics: computeDashboardMetrics(db),
    activityLogs: logs,
  });
});

router.patch('/incidents/:id', (req, res) => {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM incidents WHERE id = ?').get(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: 'Incident not found.' });
  }

  const body = req.body || {};
  const nextStatus = body.status !== undefined ? String(body.status) : existing.status;
  if (!VALID_STATUSES.has(nextStatus)) {
    return res.status(400).json({ error: 'Invalid incident status.' });
  }

  const nextSeverity =
    body.adminVerifiedSeverity !== undefined
      ? body.adminVerifiedSeverity === null
        ? null
        : String(body.adminVerifiedSeverity)
      : existing.admin_verified_severity;
  if (nextSeverity !== null && !VALID_SEVERITIES.has(nextSeverity)) {
    return res.status(400).json({ error: 'Invalid verified severity level.' });
  }

  const nextNotes =
    typeof body.adminNotes === 'string' ? body.adminNotes.trim() : existing.admin_notes;
  const rejectionReason =
    nextStatus === 'REJECTED'
      ? typeof body.rejectionReason === 'string' && body.rejectionReason.trim()
        ? body.rejectionReason.trim()
        : 'Marked invalid / duplicate by command desk'
      : existing.rejection_reason;

  const now = new Date().toISOString();
  const verifiedBy =
    nextStatus === 'VERIFIED' || nextSeverity !== existing.admin_verified_severity
      ? req.user.sub
      : existing.verified_by;

  db.prepare(`
    UPDATE incidents
    SET status = ?, admin_verified_severity = ?, admin_notes = ?, rejection_reason = ?, verified_by = ?, updated_at = ?
    WHERE id = ?
  `).run(nextStatus, nextSeverity, nextNotes, rejectionReason, verifiedBy, now, existing.id);

  if (nextStatus !== existing.status) {
    const noteText =
      typeof body.statusNote === 'string' && body.statusNote.trim()
        ? body.statusNote.trim()
        : nextStatus === 'REJECTED'
          ? `Report rejected: ${rejectionReason}`
          : `Status updated to ${nextStatus.replace('_', ' ')}`;

    db.prepare(`
      INSERT INTO incident_updates (id, incident_id, status, note, actor_id, actor_role, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      `upd-${crypto.randomUUID().slice(0, 8)}`,
      existing.id,
      nextStatus,
      noteText,
      req.user.sub,
      req.user.role,
      now,
    );
  }

  // If resolved or rejected, release active resource/team/volunteer assignments
  if (nextStatus === 'RESOLVED' || nextStatus === 'REJECTED') {
    const activeAssignments = db
      .prepare("SELECT * FROM resource_assignments WHERE incident_id = ? AND assignment_status != 'Released'")
      .all(existing.id);

    for (const asg of activeAssignments) {
      db.prepare("UPDATE resource_assignments SET assignment_status = 'Released', released_at = ? WHERE id = ?").run(
        now,
        asg.id,
      );
      if (asg.resource_id) {
        db.prepare("UPDATE resources SET status = 'Available', updated_at = ? WHERE id = ?").run(now, asg.resource_id);
      }
      if (asg.team_id) {
        db.prepare("UPDATE response_teams SET status = 'Available', updated_at = ? WHERE id = ?").run(now, asg.team_id);
      }
      if (asg.volunteer_id) {
        db.prepare("UPDATE volunteers SET availability = 'Available', updated_at = ? WHERE id = ?").run(now, asg.volunteer_id);
      }
    }

    if (nextStatus === 'RESOLVED') {
      db.prepare(`
        INSERT INTO emergency_alerts (
          id, title, message, severity, alert_type, target_area,
          center_lat, center_lng, radius_km, channels_json, delivery_status_json, incident_id, created_by, created_at
        ) VALUES (?, ?, ?, 'LOW', 'resolution', ?, ?, ?, 2.0, ?, ?, ?, ?, ?)
      `).run(
        `alrt-${crypto.randomUUID().slice(0, 8)}`,
        `${existing.incident_code} Resolved`,
        `Incident "${existing.title}" in ${existing.location_name} has been resolved by responders.`,
        existing.location_name,
        existing.lat,
        existing.lng,
        JSON.stringify(['in_app']),
        JSON.stringify({ in_app: 'delivered' }),
        existing.id,
        req.user.sub,
        now,
      );
    }
  }

  logActivity(db, {
    actor: req.user,
    action: `INCIDENT_${nextStatus}`,
    entityType: 'incident',
    entityId: existing.id,
    details: { code: existing.incident_code, status: nextStatus, verifiedSeverity: nextSeverity },
  });

  broadcastEvent('incident:updated', { incidentId: existing.id, status: nextStatus });

  const updated = listEnrichedIncidents(db, { includeAdminFields: true }).find(
    (i) => i.id === existing.id,
  );
  return res.json({ incident: updated });
});

router.post('/incidents/:id/reassess', async (req, res) => {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM incidents WHERE id = ?').get(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: 'Incident not found.' });
  }

  const body = req.body || {};
  const nextInjuries =
    body.injuriesCount !== undefined ? Math.max(0, Number(body.injuriesCount) || 0) : existing.injuries_count;
  const nextAffected =
    body.affectedCount !== undefined ? Math.max(0, Number(body.affectedCount) || 0) : existing.affected_count;
  const nextTrapped =
    body.trappedCount !== undefined ? Math.max(0, Number(body.trappedCount) || 0) : existing.trapped_count;
  const nextDesc =
    typeof body.description === 'string' && body.description.trim()
      ? body.description.trim()
      : existing.description;
  const nextInfra =
    typeof body.nearbyInfrastructure === 'string'
      ? body.nearbyInfrastructure.trim()
      : existing.nearby_infrastructure;

  const candidate = {
    ...existing,
    description: nextDesc,
    injuries_count: nextInjuries,
    affected_count: nextAffected,
    trapped_count: nextTrapped,
    nearby_infrastructure: nextInfra,
  };

  const contextStats = gatherIncidentContext(db, candidate);
  const newHash = computeAssessmentPayloadHash(candidate, contextStats.corroboratingCount);

  if (!body.force && existing.payload_hash === newHash) {
    const latest = db
      .prepare('SELECT * FROM incident_assessments WHERE incident_id = ? ORDER BY created_at DESC LIMIT 1')
      .get(existing.id);
    if (latest) {
      return res.json({
        skipped: true,
        reason: 'No meaningful information change detected since last assessment.',
        assessment: serializeAssessment(latest),
      });
    }
  }

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE incidents
    SET description = ?, injuries_count = ?, affected_count = ?, trapped_count = ?, nearby_infrastructure = ?, payload_hash = ?, updated_at = ?
    WHERE id = ?
  `).run(nextDesc, nextInjuries, nextAffected, nextTrapped, nextInfra, newHash, now, existing.id);

  const assessment = await assessIncidentThreat(db, candidate);
  const asmtId = `asmt-${crypto.randomUUID().slice(0, 8)}`;

  db.prepare(`
    INSERT INTO incident_assessments (
      id, incident_id, threat_level, threat_score, confidence, incident_category,
      risk_factors_json, reasoning, missing_info_json, recommended_actions_json,
      requires_human_review, model_source, is_fallback, payload_hash, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)
  `).run(
    asmtId,
    existing.id,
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
    newHash,
    now,
  );

  logActivity(db, {
    actor: req.user,
    action: 'AI_THREAT_REASSESSED',
    entityType: 'incident_assessment',
    entityId: asmtId,
    details: { incidentCode: existing.incident_code, threatLevel: assessment.threat_level },
  });

  broadcastEvent('assessment:created', { incidentId: existing.id, threatLevel: assessment.threat_level });

  return res.json({
    skipped: false,
    assessment: serializeAssessment(
      db.prepare('SELECT * FROM incident_assessments WHERE id = ?').get(asmtId),
    ),
  });
});

router.post('/dispatch', (req, res) => {
  const { incidentId, resourceId, teamId, volunteerId } = req.body || {};
  if (!incidentId || (!resourceId && !teamId && !volunteerId)) {
    return res.status(400).json({ error: 'incidentId and at least one resourceId, teamId, or volunteerId are required.' });
  }

  const db = getDb();
  const incident = db.prepare('SELECT * FROM incidents WHERE id = ?').get(incidentId);
  if (!incident) {
    return res.status(404).json({ error: 'Incident not found.' });
  }
  if (['RESOLVED', 'REJECTED'].includes(incident.status)) {
    return res.status(400).json({ error: 'Cannot dispatch to a resolved or rejected incident.' });
  }
  if (!['VERIFIED', 'DISPATCHED', 'RESPONDING'].includes(incident.status)) {
    return res.status(400).json({ error: 'Incident must be verified by an administrator before dispatch.' });
  }

  const now = new Date().toISOString();
  let distanceKm = null;
  let etaMinutes = null;
  const dispatchedLabels = [];

  if (resourceId) {
    const resource = db.prepare('SELECT * FROM resources WHERE id = ?').get(resourceId);
    if (!resource || resource.status !== 'Available') {
      return res.status(409).json({ error: 'Selected emergency unit is not available for dispatch.' });
    }
    distanceKm = Number(haversineKm(incident.lat, incident.lng, resource.lat, resource.lng).toFixed(2));
    etaMinutes = estimateTravelMinutes(distanceKm);
    db.prepare("UPDATE resources SET status = 'Deployed', updated_at = ? WHERE id = ?").run(now, resourceId);
    dispatchedLabels.push(resource.unit_code);
  }

  if (teamId) {
    const team = db.prepare('SELECT * FROM response_teams WHERE id = ?').get(teamId);
    if (!team || team.status !== 'Available') {
      return res.status(409).json({ error: 'Selected response team is not available.' });
    }
    if (distanceKm === null) {
      distanceKm = Number(haversineKm(incident.lat, incident.lng, team.lat, team.lng).toFixed(2));
      etaMinutes = estimateTravelMinutes(distanceKm);
    }
    db.prepare("UPDATE response_teams SET status = 'Assigned', updated_at = ? WHERE id = ?").run(now, teamId);
    dispatchedLabels.push(team.team_code);
  }

  if (volunteerId) {
    const volunteer = db.prepare('SELECT * FROM volunteers WHERE id = ?').get(volunteerId);
    if (!volunteer || volunteer.availability !== 'Available') {
      return res.status(409).json({ error: 'Selected volunteer is not available.' });
    }
    if (distanceKm === null) {
      distanceKm = Number(haversineKm(incident.lat, incident.lng, volunteer.lat, volunteer.lng).toFixed(2));
      etaMinutes = estimateTravelMinutes(distanceKm, 18);
    }
    db.prepare("UPDATE volunteers SET availability = 'Assigned', updated_at = ? WHERE id = ?").run(now, volunteerId);
    dispatchedLabels.push(volunteer.full_name);
  }

  const asgId = `asg-${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(`
    INSERT INTO resource_assignments (
      id, incident_id, resource_id, team_id, volunteer_id, assigned_by,
      assignment_status, distance_km, eta_minutes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'Dispatched', ?, ?, ?)
  `).run(
    asgId,
    incident.id,
    resourceId || null,
    teamId || null,
    volunteerId || null,
    req.user.sub,
    distanceKm,
    etaMinutes,
    now,
  );

  if (incident.status === 'VERIFIED') {
    db.prepare("UPDATE incidents SET status = 'DISPATCHED', updated_at = ? WHERE id = ?").run(now, incident.id);
    db.prepare(`
      INSERT INTO incident_updates (id, incident_id, status, note, actor_id, actor_role, created_at)
      VALUES (?, ?, 'DISPATCHED', ?, ?, ?, ?)
    `).run(
      `upd-${crypto.randomUUID().slice(0, 8)}`,
      incident.id,
      `Authorized dispatch: ${dispatchedLabels.join(', ')}${etaMinutes ? ` (ETA ~${etaMinutes} min)` : ''}`,
      req.user.sub,
      req.user.role,
      now,
    );
  } else {
    db.prepare(`
      INSERT INTO incident_updates (id, incident_id, status, note, actor_id, actor_role, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      `upd-${crypto.randomUUID().slice(0, 8)}`,
      incident.id,
      incident.status,
      `Additional unit assigned: ${dispatchedLabels.join(', ')}`,
      req.user.sub,
      req.user.role,
      now,
    );
  }

  logActivity(db, {
    actor: req.user,
    action: 'DISPATCH_AUTHORIZED',
    entityType: 'resource_assignment',
    entityId: asgId,
    details: { incidentCode: incident.incident_code, assigned: dispatchedLabels, distanceKm, etaMinutes },
  });

  broadcastEvent('dispatch:created', { incidentId: incident.id, assignmentId: asgId });
  return res.status(201).json({ assignmentId: asgId, distanceKm, etaMinutes });
});

router.patch('/assignments/:id', (req, res) => {
  const db = getDb();
  const asg = db.prepare('SELECT * FROM resource_assignments WHERE id = ?').get(req.params.id);
  if (!asg) {
    return res.status(404).json({ error: 'Assignment not found.' });
  }
  const nextStatus = req.body?.status;
  if (!['Dispatched', 'Responding', 'On Scene', 'Released'].includes(nextStatus)) {
    return res.status(400).json({ error: 'Invalid assignment status.' });
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE resource_assignments SET assignment_status = ?, released_at = ? WHERE id = ?').run(
    nextStatus,
    nextStatus === 'Released' ? now : null,
    asg.id,
  );

  if (asg.resource_id) {
    const resStatus =
      nextStatus === 'Released' ? 'Available' : nextStatus === 'On Scene' ? 'On Scene' : 'Deployed';
    db.prepare('UPDATE resources SET status = ?, updated_at = ? WHERE id = ?').run(resStatus, now, asg.resource_id);
  }
  if (asg.team_id) {
    const teamStatus =
      nextStatus === 'Released' ? 'Available' : nextStatus === 'Responding' || nextStatus === 'On Scene' ? 'Responding' : 'Assigned';
    db.prepare('UPDATE response_teams SET status = ?, updated_at = ? WHERE id = ?').run(teamStatus, now, asg.team_id);
  }
  if (asg.volunteer_id) {
    const volAvail = nextStatus === 'Released' ? 'Available' : 'Assigned';
    db.prepare('UPDATE volunteers SET availability = ?, updated_at = ? WHERE id = ?').run(volAvail, now, asg.volunteer_id);
  }

  if (nextStatus === 'Responding' || nextStatus === 'On Scene') {
    const inc = db.prepare('SELECT * FROM incidents WHERE id = ?').get(asg.incident_id);
    if (inc && inc.status === 'DISPATCHED') {
      db.prepare("UPDATE incidents SET status = 'RESPONDING', updated_at = ? WHERE id = ?").run(now, inc.id);
      db.prepare(`
        INSERT INTO incident_updates (id, incident_id, status, note, actor_id, actor_role, created_at)
        VALUES (?, ?, 'RESPONDING', ?, ?, ?, ?)
      `).run(
        `upd-${crypto.randomUUID().slice(0, 8)}`,
        inc.id,
        `Assigned responders marked ${nextStatus}`,
        req.user.sub,
        req.user.role,
        now,
      );
    }
  }

  logActivity(db, {
    actor: req.user,
    action: `ASSIGNMENT_${nextStatus.toUpperCase().replace(/\s+/g, '_')}`,
    entityType: 'resource_assignment',
    entityId: asg.id,
    details: { incidentId: asg.incident_id, status: nextStatus },
  });

  broadcastEvent('resource:updated', { assignmentId: asg.id, incidentId: asg.incident_id });
  return res.json({ ok: true });
});

// Resource CRUD
router.post('/resources', (req, res) => {
  const { unitCode, type, stationName, lat, lng, contact } = req.body || {};
  if (!unitCode || !type || !stationName || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) {
    return res.status(400).json({ error: 'unitCode, type, stationName, lat, and lng are required.' });
  }
  const db = getDb();
  const id = `res-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  try {
    db.prepare(`
      INSERT INTO resources (id, unit_code, type, station_name, status, lat, lng, contact, is_demo, updated_at)
      VALUES (?, ?, ?, ?, 'Available', ?, ?, ?, 0, ?)
    `).run(id, String(unitCode).trim().toUpperCase(), type, stationName.trim(), Number(lat), Number(lng), contact || null, now);
  } catch (err) {
    return res.status(409).json({ error: err.message });
  }
  logActivity(db, { actor: req.user, action: 'RESOURCE_CREATED', entityType: 'resource', entityId: id, details: { unitCode } });
  broadcastEvent('resource:updated', { resourceId: id });
  return res.status(201).json({ id });
});

router.patch('/resources/:id', (req, res) => {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM resources WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Resource not found.' });

  const body = req.body || {};
  const nextStatus = body.status ?? existing.status;
  if (!['Available', 'Deployed', 'On Scene', 'Unavailable'].includes(nextStatus)) {
    return res.status(400).json({ error: 'Invalid resource status.' });
  }
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE resources
    SET station_name = ?, status = ?, lat = ?, lng = ?, contact = ?, updated_at = ?
    WHERE id = ?
  `).run(
    body.stationName ?? existing.station_name,
    nextStatus,
    body.lat !== undefined ? Number(body.lat) : existing.lat,
    body.lng !== undefined ? Number(body.lng) : existing.lng,
    body.contact !== undefined ? body.contact : existing.contact,
    now,
    existing.id,
  );

  if (nextStatus === 'Available') {
    db.prepare("UPDATE resource_assignments SET assignment_status = 'Released', released_at = ? WHERE resource_id = ? AND assignment_status != 'Released'").run(now, existing.id);
  }

  logActivity(db, { actor: req.user, action: 'RESOURCE_UPDATED', entityType: 'resource', entityId: existing.id, details: { status: nextStatus } });
  broadcastEvent('resource:updated', { resourceId: existing.id });
  return res.json({ ok: true });
});

// Shelter CRUD
router.post('/shelters', (req, res) => {
  const { shelterCode, name, address, lat, lng, totalCapacity, currentOccupancy, facilities, contact } = req.body || {};
  if (!name || !address || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng)) || !Number.isFinite(Number(totalCapacity))) {
    return res.status(400).json({ error: 'name, address, lat, lng, and totalCapacity are required.' });
  }
  const db = getDb();
  const id = `shl-${crypto.randomUUID().slice(0, 8)}`;
  const code = (shelterCode && String(shelterCode).trim()) || `SHL-${Math.floor(10 + Math.random() * 90)}`;
  const cap = Math.max(1, Math.floor(Number(totalCapacity)));
  const occ = Math.max(0, Math.min(cap, Math.floor(Number(currentOccupancy) || 0)));
  const status = occ >= cap ? 'full' : 'open';
  const now = new Date().toISOString();

  try {
    db.prepare(`
      INSERT INTO shelters (id, shelter_code, name, address, lat, lng, total_capacity, current_occupancy, facilities_json, contact, availability_status, is_demo, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `).run(id, code, name.trim(), address.trim(), Number(lat), Number(lng), cap, occ, JSON.stringify(Array.isArray(facilities) ? facilities : []), contact || '1078', status, now);
  } catch (err) {
    return res.status(409).json({ error: err.message });
  }

  logActivity(db, { actor: req.user, action: 'SHELTER_CREATED', entityType: 'shelter', entityId: id, details: { name } });
  broadcastEvent('shelter:updated', { shelterId: id });
  return res.status(201).json({ id });
});

router.patch('/shelters/:id', (req, res) => {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM shelters WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Shelter not found.' });

  const body = req.body || {};
  const nextCap = body.totalCapacity !== undefined ? Math.max(1, Math.floor(Number(body.totalCapacity))) : existing.total_capacity;
  const nextOcc = body.currentOccupancy !== undefined ? Math.max(0, Math.min(nextCap, Math.floor(Number(body.currentOccupancy)))) : Math.min(nextCap, existing.current_occupancy);
  let nextStatus = body.availabilityStatus ?? existing.availability_status;
  if (!['open', 'full', 'unsafe', 'unavailable'].includes(nextStatus)) {
    return res.status(400).json({ error: 'Invalid availabilityStatus.' });
  }
  if (body.availabilityStatus === undefined && nextStatus !== 'unsafe' && nextStatus !== 'unavailable') {
    nextStatus = nextOcc >= nextCap ? 'full' : 'open';
  }

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE shelters
    SET name = ?, address = ?, lat = ?, lng = ?, total_capacity = ?, current_occupancy = ?, facilities_json = ?, contact = ?, availability_status = ?, updated_at = ?
    WHERE id = ?
  `).run(
    body.name ?? existing.name,
    body.address ?? existing.address,
    body.lat !== undefined ? Number(body.lat) : existing.lat,
    body.lng !== undefined ? Number(body.lng) : existing.lng,
    nextCap,
    nextOcc,
    body.facilities !== undefined ? JSON.stringify(body.facilities) : existing.facilities_json,
    body.contact ?? existing.contact,
    nextStatus,
    now,
    existing.id,
  );

  if (nextStatus !== existing.availability_status) {
    db.prepare(`
      INSERT INTO emergency_alerts (
        id, title, message, severity, alert_type, target_area,
        center_lat, center_lng, radius_km, channels_json, delivery_status_json, created_by, created_at
      ) VALUES (?, ?, ?, ?, 'shelter_update', ?, ?, ?, 3.0, ?, ?, ?, ?)
    `).run(
      `alrt-${crypto.randomUUID().slice(0, 8)}`,
      `Shelter Status Update: ${body.name ?? existing.name}`,
      `${body.name ?? existing.name} is now marked "${nextStatus.toUpperCase()}" (${Math.max(0, nextCap - nextOcc)} beds open).`,
      nextStatus === 'unsafe' ? 'HIGH' : 'MEDIUM',
      body.address ?? existing.address,
      body.lat !== undefined ? Number(body.lat) : existing.lat,
      body.lng !== undefined ? Number(body.lng) : existing.lng,
      JSON.stringify(['in_app']),
      JSON.stringify({ in_app: 'delivered' }),
      req.user.sub,
      now,
    );
    broadcastEvent('alert:created', { shelterId: existing.id });
  }

  logActivity(db, { actor: req.user, action: 'SHELTER_UPDATED', entityType: 'shelter', entityId: existing.id, details: { availabilityStatus: nextStatus, currentOccupancy: nextOcc } });
  broadcastEvent('shelter:updated', { shelterId: existing.id });
  return res.json({ ok: true });
});

// Response Teams CRUD
router.post('/teams', (req, res) => {
  const { teamCode, name, specialty, leadName, memberCount, lat, lng } = req.body || {};
  if (!teamCode || !name || !specialty || !leadName) {
    return res.status(400).json({ error: 'teamCode, name, specialty, and leadName are required.' });
  }
  const db = getDb();
  const id = `tm-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO response_teams (id, team_code, name, specialty, lead_name, member_count, status, lat, lng, is_demo, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 'Available', ?, ?, 0, ?)
  `).run(id, String(teamCode).trim().toUpperCase(), name.trim(), specialty.trim(), leadName.trim(), Math.max(1, Number(memberCount) || 4), Number(lat) || 18.5204, Number(lng) || 73.8567, now);
  logActivity(db, { actor: req.user, action: 'TEAM_CREATED', entityType: 'response_team', entityId: id, details: { teamCode } });
  broadcastEvent('team:updated', { teamId: id });
  return res.status(201).json({ id });
});

router.patch('/teams/:id', (req, res) => {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM response_teams WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Response team not found.' });
  const nextStatus = req.body?.status ?? existing.status;
  if (!['Available', 'Assigned', 'Responding', 'Off Duty'].includes(nextStatus)) {
    return res.status(400).json({ error: 'Invalid team status.' });
  }
  const now = new Date().toISOString();
  db.prepare('UPDATE response_teams SET status = ?, updated_at = ? WHERE id = ?').run(nextStatus, now, existing.id);
  if (nextStatus === 'Available') {
    db.prepare("UPDATE resource_assignments SET assignment_status = 'Released', released_at = ? WHERE team_id = ? AND assignment_status != 'Released'").run(now, existing.id);
  }
  logActivity(db, { actor: req.user, action: 'TEAM_UPDATED', entityType: 'response_team', entityId: existing.id, details: { status: nextStatus } });
  broadcastEvent('team:updated', { teamId: existing.id });
  return res.json({ ok: true });
});

// Volunteers CRUD
router.post('/volunteers', (req, res) => {
  const { fullName, phone, skills, certifications, approxLocation, lat, lng } = req.body || {};
  if (!fullName || !approxLocation) {
    return res.status(400).json({ error: 'fullName and approxLocation are required.' });
  }
  const db = getDb();
  const id = `vol-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO volunteers (id, full_name, phone, skills_json, certifications_json, availability, approx_location, lat, lng, is_demo, updated_at)
    VALUES (?, ?, ?, ?, ?, 'Available', ?, ?, ?, 0, ?)
  `).run(
    id,
    fullName.trim(),
    phone || null,
    JSON.stringify(Array.isArray(skills) ? skills : []),
    JSON.stringify(Array.isArray(certifications) ? certifications : []),
    approxLocation.trim(),
    Number(lat) || 18.5204,
    Number(lng) || 73.8567,
    now,
  );
  logActivity(db, { actor: req.user, action: 'VOLUNTEER_REGISTERED', entityType: 'volunteer', entityId: id, details: { fullName } });
  broadcastEvent('volunteer:updated', { volunteerId: id });
  return res.status(201).json({ id });
});

router.patch('/volunteers/:id', (req, res) => {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM volunteers WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Volunteer not found.' });
  const nextAvail = req.body?.availability ?? existing.availability;
  if (!['Available', 'Assigned', 'Unavailable'].includes(nextAvail)) {
    return res.status(400).json({ error: 'Invalid availability.' });
  }
  const now = new Date().toISOString();
  db.prepare('UPDATE volunteers SET availability = ?, updated_at = ? WHERE id = ?').run(nextAvail, now, existing.id);
  if (nextAvail === 'Available') {
    db.prepare("UPDATE resource_assignments SET assignment_status = 'Released', released_at = ? WHERE volunteer_id = ? AND assignment_status != 'Released'").run(now, existing.id);
  }
  logActivity(db, { actor: req.user, action: 'VOLUNTEER_UPDATED', entityType: 'volunteer', entityId: existing.id, details: { availability: nextAvail } });
  broadcastEvent('volunteer:updated', { volunteerId: existing.id });
  return res.json({ ok: true });
});

// Alerts & Broadcasts
router.post('/alerts', async (req, res) => {
  const { title, message, severity, alertType, targetArea, centerLat, centerLng, radiusKm, sendSms, smsRecipients } = req.body || {};
  if (!title || !message || !VALID_SEVERITIES.has(severity) || !targetArea) {
    return res.status(400).json({ error: 'title, message, valid severity, and targetArea are required.' });
  }

  const channels = ['in_app'];
  const deliveryStatus = { in_app: 'delivered' };

  if (sendSms) {
    channels.push('sms');
    const smsResult = await sendSmsBroadcast({
      message: `[RESQ ${severity}] ${title}: ${message}`,
      recipients: Array.isArray(smsRecipients) ? smsRecipients : [],
    });
    deliveryStatus.sms = smsResult.status;
    deliveryStatus.smsDetail = smsResult;
  }

  const db = getDb();
  const id = `alrt-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO emergency_alerts (
      id, title, message, severity, alert_type, target_area,
      center_lat, center_lng, radius_km, channels_json, delivery_status_json, created_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    title.trim(),
    message.trim(),
    severity,
    alertType || 'announcement',
    targetArea.trim(),
    Number(centerLat) || 18.5204,
    Number(centerLng) || 73.8567,
    Math.max(0.5, Number(radiusKm) || 5),
    JSON.stringify(channels),
    JSON.stringify(deliveryStatus),
    req.user.sub,
    now,
  );

  logActivity(db, {
    actor: req.user,
    action: 'BROADCAST_SENT',
    entityType: 'emergency_alert',
    entityId: id,
    details: { severity, targetArea, deliveryStatus },
  });

  broadcastEvent('alert:created', { alertId: id, severity });
  return res.status(201).json({ id, deliveryStatus });
});

export default router;
