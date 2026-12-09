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
  computeResourceMetrics,
  listAlerts,
  listEnrichedIncidents,
  listReallocationHistory,
  listResourceRequirements,
  listResources,
  listResponseTeams,
  listShelters,
  listVolunteers,
  logActivity,
  serializeAssessment,
} from '../repositories/crisisRepo.js';
import { calculateGlobalThreat } from '../services/globalThreatEngine.js';
import {
  computeShortageWarnings,
  dispatchResourcesTransaction,
  findReallocationCandidates,
  reallocateResourceTransaction,
  recordStatusHistory,
  reserveResourceTransaction,
  syncIncidentRequirements,
  transitionResourceStatusTransaction,
} from '../services/resourceService.js';
import {
  resetSimulationScenario,
  simulateCriticalIncidentScenario,
} from '../services/simulationService.js';
import {
  advanceVehicleDispatchStatus,
  completeActiveDispatches,
  createDemoIncidentAndAutoDispatch,
  getSimulationState,
  pauseSimulation,
  resumeSimulation,
} from '../services/dispatchSimulationEngine.js';
import { sendSmsBroadcast } from '../services/smsService.js';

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

  const shortageWarnings = computeShortageWarnings(db);
  res.json({
    incidents,
    resources: listResources(db),
    resourceMetrics: computeResourceMetrics(db),
    resourceRequirements: listResourceRequirements(db),
    shortageWarnings,
    globalThreat: calculateGlobalThreat(db, shortageWarnings),
    reallocationHistory: listReallocationHistory(db),
    responseTeams: listResponseTeams(db),
    volunteers: listVolunteers(db, { includeContact: true }),
    shelters: listShelters(db),
    alerts: listAlerts(db),
    hazardZones: computeHazardZones(incidents),
    metrics: computeDashboardMetrics(db),
    activityLogs: logs,
    simulationState: getSimulationState(db),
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

  // On resolution: only release resources explicitly confirmed in releaseResourceIds;
  // unconfirmed active resources transition to Returning so an admin confirms release.
  if (nextStatus === 'RESOLVED' || nextStatus === 'REJECTED') {
    const activeAssignments = db
      .prepare("SELECT * FROM resource_assignments WHERE incident_id = ? AND assignment_status != 'Released'")
      .all(existing.id);

    const confirmedReleaseSet = Array.isArray(body.releaseResourceIds)
      ? new Set(body.releaseResourceIds)
      : nextStatus === 'REJECTED'
        ? null // Rejected reports release all
        : new Set();

    for (const asg of activeAssignments) {
      const shouldReleaseResource =
        !asg.resource_id || confirmedReleaseSet === null || confirmedReleaseSet.has(asg.resource_id);

      if (shouldReleaseResource) {
        db.prepare("UPDATE resource_assignments SET assignment_status = 'Released', released_at = ? WHERE id = ?").run(
          now,
          asg.id,
        );
        if (asg.resource_id) {
          const prevRes = db.prepare('SELECT status FROM resources WHERE id = ?').get(asg.resource_id);
          db.prepare("UPDATE resources SET status = 'Available', updated_at = ? WHERE id = ?").run(now, asg.resource_id);
          recordStatusHistory(db, {
            resourceId: asg.resource_id,
            previousStatus: prevRes?.status,
            newStatus: 'Available',
            userId: req.user.sub,
            reason: `Confirmed release on ${existing.incident_code} ${nextStatus}`,
          });
        }
      } else if (asg.resource_id) {
        db.prepare("UPDATE resource_assignments SET assignment_status = 'Returning' WHERE id = ?").run(asg.id);
        const prevRes = db.prepare('SELECT status FROM resources WHERE id = ?').get(asg.resource_id);
        db.prepare("UPDATE resources SET status = 'Returning', updated_at = ? WHERE id = ?").run(now, asg.resource_id);
        recordStatusHistory(db, {
          resourceId: asg.resource_id,
          previousStatus: prevRes?.status,
          newStatus: 'Returning',
          userId: req.user.sub,
          reason: `${existing.incident_code} resolved; awaiting admin release confirmation`,
        });
      }

      if (asg.team_id) {
        db.prepare("UPDATE response_teams SET status = 'Available', updated_at = ? WHERE id = ?").run(now, asg.team_id);
      }
      if (asg.volunteer_id) {
        db.prepare("UPDATE volunteers SET availability = 'Available', updated_at = ? WHERE id = ?").run(now, asg.volunteer_id);
      }
    }
    syncIncidentRequirements(db, existing.id);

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
  const { incidentId, resourceId, resourceIds, teamId, volunteerId, notes } = req.body || {};
  const normalizedResourceIds = Array.isArray(resourceIds)
    ? resourceIds.filter(Boolean)
    : resourceId
      ? [resourceId]
      : [];

  if (!incidentId || (normalizedResourceIds.length === 0 && !teamId && !volunteerId)) {
    return res.status(400).json({ error: 'incidentId and at least one resource, team, or volunteer are required.' });
  }

  const db = getDb();
  try {
    const result = dispatchResourcesTransaction(db, {
      incidentId,
      resourceIds: normalizedResourceIds,
      teamId: teamId || null,
      volunteerId: volunteerId || null,
      notes: typeof notes === 'string' ? notes.trim() : '',
      user: req.user,
    });
    broadcastEvent('dispatch:created', { incidentId, assignmentId: result.assignmentId });
    broadcastEvent('resource:updated', { incidentId });
    return res.status(201).json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.patch('/assignments/:id', (req, res) => {
  const db = getDb();
  const asg = db.prepare('SELECT * FROM resource_assignments WHERE id = ?').get(req.params.id);
  if (!asg) {
    return res.status(404).json({ error: 'Assignment not found.' });
  }
  const nextStatus = req.body?.status;
  if (!['Reserved', 'Dispatched', 'Responding', 'On Scene', 'Returning', 'Released'].includes(nextStatus)) {
    return res.status(400).json({ error: 'Invalid assignment status.' });
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE resource_assignments SET assignment_status = ?, released_at = ? WHERE id = ?').run(
    nextStatus,
    nextStatus === 'Released' ? now : null,
    asg.id,
  );

  if (asg.resource_id) {
    const prevRes = db.prepare('SELECT status, unit_code FROM resources WHERE id = ?').get(asg.resource_id);
    const resStatus =
      nextStatus === 'Released'
        ? 'Available'
        : nextStatus === 'Returning'
          ? 'Returning'
          : nextStatus === 'Reserved'
            ? 'Reserved'
            : nextStatus === 'On Scene'
              ? 'On Scene'
              : 'Deployed';
    db.prepare('UPDATE resources SET status = ?, updated_at = ? WHERE id = ?').run(resStatus, now, asg.resource_id);
    if (prevRes && prevRes.status !== resStatus) {
      recordStatusHistory(db, {
        resourceId: asg.resource_id,
        previousStatus: prevRes.status,
        newStatus: resStatus,
        userId: req.user.sub,
        reason: `Deployment updated to ${nextStatus}`,
      });
    }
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

  const inc = db.prepare('SELECT * FROM incidents WHERE id = ?').get(asg.incident_id);
  if (inc && (nextStatus === 'Responding' || nextStatus === 'On Scene') && inc.status === 'DISPATCHED') {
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
  } else if (inc && nextStatus === 'Released') {
    db.prepare(`
      INSERT INTO incident_updates (id, incident_id, status, note, actor_id, actor_role, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      `upd-${crypto.randomUUID().slice(0, 8)}`,
      inc.id,
      inc.status,
      'Assigned resource confirmed released back to Available pool',
      req.user.sub,
      req.user.role,
      now,
    );
  }

  syncIncidentRequirements(db, asg.incident_id);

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

// Resource CRUD, History, Reserve, Requirements & Reallocation
router.post('/resources', (req, res) => {
  const body = req.body || {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const category = typeof body.category === 'string' ? body.category.trim() : '';
  const type = typeof body.type === 'string' ? body.type.trim() : '';
  const stationName = typeof (body.location ?? body.stationName) === 'string'
    ? String(body.location ?? body.stationName).trim()
    : '';
  const quantity = body.quantity !== undefined ? Number(body.quantity) : 1;
  const lat = Number(body.lat);
  const lng = Number(body.lng);

  if (!name) {
    return res.status(400).json({ error: 'Resource name cannot be empty.' });
  }
  if (!category || !type) {
    return res.status(400).json({ error: 'Resource category and type are required.' });
  }
  if (!stationName || !Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
    return res.status(400).json({ error: 'Valid location name and coordinates are required.' });
  }
  if (!Number.isFinite(quantity) || quantity <= 0) {
    return res.status(400).json({ error: 'Quantity must be a positive number.' });
  }

  const db = getDb();
  let unitCode = typeof (body.resourceCode ?? body.unitCode) === 'string'
    ? String(body.resourceCode ?? body.unitCode).trim().toUpperCase()
    : '';
  if (!unitCode) {
    const prefix = category
      .replace(/[^A-Za-z]/g, '')
      .slice(0, 3)
      .toUpperCase() || 'RES';
    unitCode = `${prefix}-${Math.floor(100 + Math.random() * 900)}`;
  }

  // Prevent duplicate resource registration by code or exact name+category+location
  const dupCode = db.prepare('SELECT id FROM resources WHERE UPPER(unit_code) = ?').get(unitCode);
  if (dupCode) {
    return res.status(409).json({ error: `Resource ID ${unitCode} already exists.` });
  }
  const dupName = db
    .prepare('SELECT id FROM resources WHERE LOWER(name) = ? AND LOWER(category) = ? AND LOWER(station_name) = ?')
    .get(name.toLowerCase(), category.toLowerCase(), stationName.toLowerCase());
  if (dupName) {
    return res.status(409).json({ error: 'A duplicate resource with the same name, category, and location already exists.' });
  }

  const status = ['Available', 'Reserved', 'Unavailable'].includes(body.status) ? body.status : 'Available';
  const id = `res-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO resources (
      id, unit_code, name, category, type, description, quantity, station_name,
      status, lat, lng, contact, metadata_json, is_demo, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
  `).run(
    id,
    unitCode,
    name,
    category,
    type,
    typeof body.description === 'string' ? body.description.trim() : '',
    Math.floor(quantity),
    stationName,
    status,
    lat,
    lng,
    body.contact ? String(body.contact).trim() : null,
    JSON.stringify(body.metadata && typeof body.metadata === 'object' ? body.metadata : {}),
    now,
    now,
  );

  recordStatusHistory(db, {
    resourceId: id,
    previousStatus: null,
    newStatus: status,
    userId: req.user.sub,
    reason: 'Resource registered',
  });

  logActivity(db, {
    actor: req.user,
    action: 'RESOURCE_CREATED',
    entityType: 'resource',
    entityId: id,
    details: { resourceCode: unitCode, name, category, type },
  });
  broadcastEvent('resource:updated', { resourceId: id });
  return res.status(201).json({ id, resourceCode: unitCode });
});

router.patch('/resources/:id', (req, res) => {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM resources WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Resource not found.' });

  const body = req.body || {};
  const nextStatus = body.status ?? existing.status;
  if (!['Available', 'Reserved', 'Deployed', 'On Scene', 'Returning', 'Unavailable'].includes(nextStatus)) {
    return res.status(400).json({ error: 'Invalid resource status.' });
  }

  try {
    if (nextStatus !== existing.status) {
      transitionResourceStatusTransaction(db, {
        resourceId: existing.id,
        nextStatus,
        reason: typeof body.reason === 'string' ? body.reason.trim() : '',
        resolutionAction: body.resolutionAction || null,
        user: req.user,
      });
    }

    const now = new Date().toISOString();
    const nextQty = body.quantity !== undefined ? Math.max(1, Math.floor(Number(body.quantity))) : existing.quantity;
    db.prepare(`
      UPDATE resources
      SET name = ?, category = ?, type = ?, description = ?, quantity = ?,
          station_name = ?, lat = ?, lng = ?, contact = ?, metadata_json = ?, updated_at = ?
      WHERE id = ?
    `).run(
      typeof body.name === 'string' && body.name.trim() ? body.name.trim() : existing.name,
      typeof body.category === 'string' && body.category.trim() ? body.category.trim() : existing.category,
      typeof body.type === 'string' && body.type.trim() ? body.type.trim() : existing.type,
      typeof body.description === 'string' ? body.description.trim() : existing.description,
      nextQty,
      typeof (body.location ?? body.stationName) === 'string' && String(body.location ?? body.stationName).trim()
        ? String(body.location ?? body.stationName).trim()
        : existing.station_name,
      body.lat !== undefined ? Number(body.lat) : existing.lat,
      body.lng !== undefined ? Number(body.lng) : existing.lng,
      body.contact !== undefined ? body.contact : existing.contact,
      body.metadata !== undefined ? JSON.stringify(body.metadata) : existing.metadata_json,
      now,
      existing.id,
    );

    broadcastEvent('resource:updated', { resourceId: existing.id });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, ...(err.payload || {}) });
  }
});

router.delete('/resources/:id', (req, res) => {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM resources WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Resource not found.' });

  const activeAsg = db
    .prepare("SELECT id, incident_id FROM resource_assignments WHERE resource_id = ? AND assignment_status != 'Released'")
    .get(existing.id);
  if (activeAsg) {
    return res.status(409).json({
      error: `Cannot delete ${existing.unit_code} while it has an active assignment. Resolve or transfer the assignment first.`,
    });
  }

  db.prepare('DELETE FROM resources WHERE id = ?').run(existing.id);
  logActivity(db, {
    actor: req.user,
    action: 'RESOURCE_DELETED',
    entityType: 'resource',
    entityId: existing.id,
    details: { resourceCode: existing.unit_code, name: existing.name },
  });
  broadcastEvent('resource:updated', { resourceId: existing.id });
  return res.json({ ok: true });
});

router.get('/resources/:id/history', (req, res) => {
  const db = getDb();
  const resource = db.prepare('SELECT id FROM resources WHERE id = ?').get(req.params.id);
  if (!resource) return res.status(404).json({ error: 'Resource not found.' });

  const statusHistory = db
    .prepare(`
      SELECT rsh.*, p.email AS changed_by_email
      FROM resource_status_history rsh
      LEFT JOIN profiles p ON p.id = rsh.changed_by
      WHERE rsh.resource_id = ?
      ORDER BY rsh.changed_at DESC
    `)
    .all(req.params.id)
    .map((h) => ({
      id: h.id,
      previousStatus: h.previous_status,
      newStatus: h.new_status,
      changedByEmail: h.changed_by_email || 'system',
      reason: h.reason,
      changedAt: h.changed_at,
    }));

  const assignmentHistory = db
    .prepare(`
      SELECT ra.*, i.incident_code, i.title AS incident_title, rt.team_code
      FROM resource_assignments ra
      JOIN incidents i ON i.id = ra.incident_id
      LEFT JOIN response_teams rt ON rt.id = ra.team_id
      WHERE ra.resource_id = ?
      ORDER BY ra.created_at DESC
    `)
    .all(req.params.id)
    .map((a) => ({
      id: a.id,
      incidentId: a.incident_id,
      incidentCode: a.incident_code,
      incidentTitle: a.incident_title,
      teamCode: a.team_code,
      assignmentStatus: a.assignment_status,
      distanceKm: a.distance_km,
      etaMinutes: a.eta_minutes,
      assignedAt: a.assigned_at || a.created_at,
      releasedAt: a.released_at,
    }));

  return res.json({ statusHistory, assignmentHistory });
});

router.post('/resources/:id/reserve', (req, res) => {
  const { incidentId, notes } = req.body || {};
  if (!incidentId) return res.status(400).json({ error: 'incidentId is required to reserve a resource.' });

  const db = getDb();
  try {
    const result = reserveResourceTransaction(db, {
      resourceId: req.params.id,
      incidentId,
      notes: typeof notes === 'string' ? notes.trim() : '',
      user: req.user,
    });
    broadcastEvent('resource:updated', { resourceId: req.params.id, incidentId });
    return res.status(201).json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.put('/resource-requirements/:incidentId', (req, res) => {
  const { resourceCategory, requiredQuantity } = req.body || {};
  if (!resourceCategory || !Number.isFinite(Number(requiredQuantity)) || Number(requiredQuantity) < 0) {
    return res.status(400).json({ error: 'resourceCategory and non-negative requiredQuantity are required.' });
  }
  const db = getDb();
  const inc = db.prepare('SELECT id, incident_code FROM incidents WHERE id = ?').get(req.params.incidentId);
  if (!inc) return res.status(404).json({ error: 'Incident not found.' });

  const now = new Date().toISOString();
  const qty = Math.floor(Number(requiredQuantity));
  const existing = db
    .prepare('SELECT id FROM resource_requirements WHERE incident_id = ? AND resource_category = ?')
    .get(inc.id, resourceCategory);

  if (existing) {
    db.prepare('UPDATE resource_requirements SET required_quantity = ?, updated_at = ? WHERE id = ?').run(
      qty,
      now,
      existing.id,
    );
  } else {
    db.prepare(`
      INSERT INTO resource_requirements (id, incident_id, resource_category, required_quantity, assigned_quantity, shortage_quantity, created_at, updated_at)
      VALUES (?, ?, ?, ?, 0, ?, ?, ?)
    `).run(`req-${crypto.randomUUID().slice(0, 8)}`, inc.id, resourceCategory, qty, qty, now, now);
  }

  syncIncidentRequirements(db, inc.id);
  logActivity(db, {
    actor: req.user,
    action: 'RESOURCE_REQUIREMENT_SET',
    entityType: 'resource_requirement',
    entityId: inc.id,
    details: { incidentCode: inc.incident_code, resourceCategory, requiredQuantity: qty },
  });
  broadcastEvent('resource:updated', { incidentId: inc.id });
  return res.json({
    resourceRequirements: listResourceRequirements(db),
    shortageWarnings: computeShortageWarnings(db),
  });
});

router.get('/resources/reallocation-candidates', (req, res) => {
  const { targetIncidentId, category } = req.query;
  if (!targetIncidentId || !category) {
    return res.status(400).json({ error: 'targetIncidentId and category are required.' });
  }
  const db = getDb();
  const candidates = findReallocationCandidates(db, {
    targetIncidentId: String(targetIncidentId),
    category: String(category),
  });
  return res.json({ candidates });
});

router.post('/resources/reallocate', (req, res) => {
  const { resourceId, fromIncidentId, toIncidentId, reason, confirmed } = req.body || {};
  if (!confirmed) {
    return res.status(400).json({ error: 'Explicit administrator confirmation (confirmed: true) is required for reallocation.' });
  }
  const db = getDb();
  try {
    const result = reallocateResourceTransaction(db, {
      resourceId,
      fromIncidentId,
      toIncidentId,
      reason: typeof reason === 'string' ? reason.trim() : '',
      user: req.user,
    });
    const shortageWarnings = computeShortageWarnings(db);
    const globalThreat = calculateGlobalThreat(db, shortageWarnings);
    broadcastEvent('dispatch:created', { incidentId: toIncidentId });
    broadcastEvent('resource:updated', { resourceId });
    return res.json({
      ...result,
      shortageWarnings,
      globalThreat,
      reallocationHistory: listReallocationHistory(db),
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

// Phase 2 Simulation Mode endpoints
router.post('/simulation/init', (req, res) => {
  const db = getDb();
  const result = resetSimulationScenario(db, req.user);
  broadcastEvent('incident:updated', { simulation: true });
  broadcastEvent('resource:updated', { simulation: true });
  return res.json(result);
});

router.post('/simulation/reset', (req, res) => {
  const db = getDb();
  const result = resetSimulationScenario(db, req.user);
  broadcastEvent('incident:updated', { simulation: true });
  broadcastEvent('resource:updated', { simulation: true });
  return res.json(result);
});

router.post('/simulation/critical-incident', (req, res) => {
  const db = getDb();
  const result = simulateCriticalIncidentScenario(db, req.user);
  broadcastEvent('incident:created', { incidentId: result.incidentId, incidentCode: result.incidentCode });
  return res.status(201).json(result);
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

// Simulated Live Emergency Dispatch & Vehicle Movement Controls
router.post('/simulation/demo-incident', async (req, res, next) => {
  try {
    const db = getDb();
    const category = String(req.body?.category || 'Fire');
    const result = await createDemoIncidentAndAutoDispatch(db, category, req.user);
    broadcastEvent('incident:created', { incidentId: result.incidentId, incidentCode: result.incidentCode });
    broadcastEvent('resource:updated', { source: 'demo-incident' });
    broadcastEvent('simulation:tick', getSimulationState(db));
    return res.status(201).json({ ok: true, ...result, simulationState: getSimulationState(db) });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});

router.post('/simulation/pause', (req, res) => {
  const db = getDb();
  pauseSimulation();
  logActivity(db, {
    actor: req.user,
    action: 'SIMULATION_PAUSED',
    entityType: 'simulation',
    entityId: 'dispatch-sim',
    details: { message: 'Vehicle movement simulation paused by commander.' },
  });
  const state = getSimulationState(db);
  broadcastEvent('simulation:tick', state);
  return res.json({ ok: true, simulationState: state });
});

router.post('/simulation/resume', (req, res) => {
  const db = getDb();
  resumeSimulation();
  logActivity(db, {
    actor: req.user,
    action: 'SIMULATION_RESUMED',
    entityType: 'simulation',
    entityId: 'dispatch-sim',
    details: { message: 'Vehicle movement simulation resumed by commander.' },
  });
  const state = getSimulationState(db);
  broadcastEvent('simulation:tick', state);
  return res.json({ ok: true, simulationState: state });
});

router.post('/simulation/complete', (req, res) => {
  const db = getDb();
  const result = completeActiveDispatches(db, req.user);
  const state = getSimulationState(db);
  broadcastEvent('resource:updated', { source: 'simulation-complete' });
  broadcastEvent('incident:updated', { source: 'simulation-complete' });
  broadcastEvent('simulation:tick', state);
  return res.json({ ok: true, ...result, simulationState: state });
});

router.post('/simulation/dispatch-status', (req, res, next) => {
  try {
    const db = getDb();
    const { dispatchId, targetStatus } = req.body || {};
    if (!dispatchId || !targetStatus) {
      return res.status(400).json({ error: 'dispatchId and targetStatus are required.' });
    }
    const result = advanceVehicleDispatchStatus(db, dispatchId, targetStatus, req.user);
    const state = getSimulationState(db);
    broadcastEvent('resource:updated', { source: 'dispatch-status' });
    broadcastEvent('incident:updated', { source: 'dispatch-status' });
    broadcastEvent('simulation:tick', state);
    return res.json({ ...result, simulationState: state });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});

export default router;
