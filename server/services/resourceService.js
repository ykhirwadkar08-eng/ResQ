import crypto from 'node:crypto';
import { estimateTravelMinutes, haversineKm } from '../utils/geo.js';
import { logActivity } from '../repositories/crisisRepo.js';
import { createVehicleDispatchRecord } from './dispatchSimulationEngine.js';

const SEVERITY_RANK = { LOW: 1, MEDIUM: 2, HIGH: 3, CRITICAL: 4 };

const COMPATIBLE_CATEGORIES = {
  Medical: ['Medical Resources', 'Human Resources'],
  Fire: ['Fire and Rescue', 'Medical Resources', 'Police and Security'],
  Flood: ['Disaster Response', 'Fire and Rescue', 'Medical Resources', 'Human Resources'],
  Accident: ['Medical Resources', 'Fire and Rescue', 'Police and Security'],
  Other: [
    'Medical Resources',
    'Fire and Rescue',
    'Police and Security',
    'Disaster Response',
    'Human Resources',
  ],
};

export function isResourceCompatibleWithIncident(resource, incident) {
  const allowed = COMPATIBLE_CATEGORIES[incident.category];
  if (!allowed) return true;
  return allowed.includes(resource.category);
}

export function withTransaction(db, fn) {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore rollback error
    }
    throw err;
  }
}

export function recordStatusHistory(db, { resourceId, previousStatus, newStatus, userId, reason = '' }) {
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO resource_status_history (id, resource_id, previous_status, new_status, changed_by, reason, changed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    `rhist-${crypto.randomUUID().slice(0, 8)}`,
    resourceId,
    previousStatus || null,
    newStatus,
    userId || null,
    reason,
    now,
  );
}

export function syncIncidentRequirements(db, incidentId) {
  const reqs = db.prepare('SELECT * FROM resource_requirements WHERE incident_id = ?').all(incidentId);
  if (reqs.length === 0) return;

  const activeAssigned = db
    .prepare(`
      SELECT r.category
      FROM resource_assignments ra
      JOIN resources r ON r.id = ra.resource_id
      WHERE ra.incident_id = ? AND ra.assignment_status != 'Released'
    `)
    .all(incidentId);

  const countsByCategory = new Map();
  for (const row of activeAssigned) {
    countsByCategory.set(row.category, (countsByCategory.get(row.category) || 0) + 1);
  }

  const now = new Date().toISOString();
  const updateStmt = db.prepare(`
    UPDATE resource_requirements
    SET assigned_quantity = ?, shortage_quantity = ?, updated_at = ?
    WHERE id = ?
  `);

  for (const req of reqs) {
    const assigned = countsByCategory.get(req.resource_category) || 0;
    const shortage = Math.max(0, req.required_quantity - assigned);
    updateStmt.run(assigned, shortage, now, req.id);
  }
}

export function dispatchResourcesTransaction(
  db,
  { incidentId, resourceIds = [], teamId = null, volunteerId = null, notes = '', user },
) {
  return withTransaction(db, () => {
    const incident = db.prepare('SELECT * FROM incidents WHERE id = ?').get(incidentId);
    if (!incident) {
      const err = new Error('Incident not found.');
      err.status = 404;
      throw err;
    }
    if (['RESOLVED', 'REJECTED'].includes(incident.status)) {
      const err = new Error('Cannot dispatch to a resolved or rejected incident.');
      err.status = 400;
      throw err;
    }
    if (!['VERIFIED', 'DISPATCHED', 'RESPONDING'].includes(incident.status)) {
      const err = new Error('Incident must be verified by an administrator before dispatch.');
      err.status = 400;
      throw err;
    }

    const now = new Date().toISOString();
    const dispatchedLabels = [];
    const createdAssignmentIds = [];
    let firstDistanceKm = null;
    let firstEtaMin = null;

    for (const resId of resourceIds) {
      const resource = db.prepare('SELECT * FROM resources WHERE id = ?').get(resId);
      if (!resource) {
        const err = new Error(`Resource ${resId} not found.`);
        err.status = 404;
        throw err;
      }

      // Check existing non-released assignment
      const existingAsg = db
        .prepare("SELECT * FROM resource_assignments WHERE resource_id = ? AND assignment_status != 'Released'")
        .get(resId);

      if (existingAsg) {
        // Allow promoting Reserved -> Dispatched ONLY for the same incident
        if (existingAsg.assignment_status === 'Reserved' && existingAsg.incident_id === incidentId) {
          const dist = Number(haversineKm(incident.lat, incident.lng, resource.lat, resource.lng).toFixed(2));
          const eta = estimateTravelMinutes(dist);
          if (firstDistanceKm === null) {
            firstDistanceKm = dist;
            firstEtaMin = eta;
          }
          db.prepare(`
            UPDATE resource_assignments
            SET assignment_status = 'Dispatched', distance_km = ?, eta_minutes = ?, notes = ?, assigned_at = ?
            WHERE id = ?
          `).run(dist, eta, notes || existingAsg.notes, now, existingAsg.id);
          db.prepare("UPDATE resources SET status = 'Deployed', updated_at = ? WHERE id = ?").run(now, resId);
          recordStatusHistory(db, {
            resourceId: resId,
            previousStatus: resource.status,
            newStatus: 'Deployed',
            userId: user.sub,
            reason: `Dispatched reserved resource to ${incident.incident_code}`,
          });
          createVehicleDispatchRecord(db, { assignmentId: existingAsg.id, incident, resource, now });
          dispatchedLabels.push(resource.unit_code);
          createdAssignmentIds.push(existingAsg.id);
          continue;
        }

        const err = new Error(
          `${resource.unit_code} is already assigned to another active incident and cannot be double-assigned.`,
        );
        err.status = 409;
        throw err;
      }

      if (resource.status !== 'Available') {
        const err = new Error(`${resource.unit_code} is ${resource.status} and not available for dispatch.`);
        err.status = 409;
        throw err;
      }

      const dist = Number(haversineKm(incident.lat, incident.lng, resource.lat, resource.lng).toFixed(2));
      const eta = estimateTravelMinutes(dist);
      if (firstDistanceKm === null) {
        firstDistanceKm = dist;
        firstEtaMin = eta;
      }

      const asgId = `asg-${crypto.randomUUID().slice(0, 8)}`;
      try {
        db.prepare(`
          INSERT INTO resource_assignments (
            id, incident_id, resource_id, team_id, volunteer_id, assigned_by,
            assignment_status, distance_km, eta_minutes, notes, assigned_at, created_at
          ) VALUES (?, ?, ?, ?, NULL, ?, 'Dispatched', ?, ?, ?, ?, ?)
        `).run(asgId, incident.id, resId, teamId || null, user.sub, dist, eta, notes, now, now);
      } catch (dbErr) {
        if (String(dbErr.message).includes('UNIQUE')) {
          const conflict = new Error(`${resource.unit_code} is already assigned to an active incident.`);
          conflict.status = 409;
          throw conflict;
        }
        throw dbErr;
      }

      db.prepare("UPDATE resources SET status = 'Deployed', updated_at = ? WHERE id = ?").run(now, resId);
      recordStatusHistory(db, {
        resourceId: resId,
        previousStatus: resource.status,
        newStatus: 'Deployed',
        userId: user.sub,
        reason: `Dispatched to ${incident.incident_code}`,
      });
      createVehicleDispatchRecord(db, { assignmentId: asgId, incident, resource, now });
      dispatchedLabels.push(resource.unit_code);
      createdAssignmentIds.push(asgId);
    }

    // Handle standalone team or volunteer dispatch when resourceIds is empty or paired
    if ((teamId || volunteerId) && resourceIds.length === 0) {
      let dist = null;
      let eta = null;
      if (teamId) {
        const team = db.prepare('SELECT * FROM response_teams WHERE id = ?').get(teamId);
        if (!team || team.status !== 'Available') {
          const err = new Error('Selected response team is not available.');
          err.status = 409;
          throw err;
        }
        dist = Number(haversineKm(incident.lat, incident.lng, team.lat, team.lng).toFixed(2));
        eta = estimateTravelMinutes(dist);
        db.prepare("UPDATE response_teams SET status = 'Assigned', updated_at = ? WHERE id = ?").run(now, teamId);
        dispatchedLabels.push(team.team_code);
      }
      if (volunteerId) {
        const vol = db.prepare('SELECT * FROM volunteers WHERE id = ?').get(volunteerId);
        if (!vol || vol.availability !== 'Available') {
          const err = new Error('Selected volunteer is not available.');
          err.status = 409;
          throw err;
        }
        if (dist === null) {
          dist = Number(haversineKm(incident.lat, incident.lng, vol.lat, vol.lng).toFixed(2));
          eta = estimateTravelMinutes(dist, 18);
        }
        db.prepare("UPDATE volunteers SET availability = 'Assigned', updated_at = ? WHERE id = ?").run(now, volunteerId);
        dispatchedLabels.push(vol.full_name);
      }
      firstDistanceKm = dist;
      firstEtaMin = eta;
      const asgId = `asg-${crypto.randomUUID().slice(0, 8)}`;
      db.prepare(`
        INSERT INTO resource_assignments (
          id, incident_id, resource_id, team_id, volunteer_id, assigned_by,
          assignment_status, distance_km, eta_minutes, notes, assigned_at, created_at
        ) VALUES (?, ?, NULL, ?, ?, ?, 'Dispatched', ?, ?, ?, ?, ?)
      `).run(asgId, incident.id, teamId || null, volunteerId || null, user.sub, dist, eta, notes, now, now);
      createdAssignmentIds.push(asgId);
    } else if (teamId && resourceIds.length > 0) {
      db.prepare("UPDATE response_teams SET status = 'Assigned', updated_at = ? WHERE id = ? AND status = 'Available'").run(now, teamId);
    }

    if (incident.status === 'VERIFIED') {
      db.prepare("UPDATE incidents SET status = 'DISPATCHED', updated_at = ? WHERE id = ?").run(now, incident.id);
      db.prepare(`
        INSERT INTO incident_updates (id, incident_id, status, note, actor_id, actor_role, created_at)
        VALUES (?, ?, 'DISPATCHED', ?, ?, ?, ?)
      `).run(
        `upd-${crypto.randomUUID().slice(0, 8)}`,
        incident.id,
        `Authorized dispatch: ${dispatchedLabels.join(', ')}${firstEtaMin ? ` (ETA ~${firstEtaMin} min)` : ''}`,
        user.sub,
        user.role,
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
        `Assigned resources: ${dispatchedLabels.join(', ')}`,
        user.sub,
        user.role,
        now,
      );
    }

    syncIncidentRequirements(db, incident.id);

    logActivity(db, {
      actor: user,
      action: 'DISPATCH_AUTHORIZED',
      entityType: 'resource_assignment',
      entityId: createdAssignmentIds[0] || incident.id,
      details: {
        incidentCode: incident.incident_code,
        assigned: dispatchedLabels,
        distanceKm: firstDistanceKm,
        etaMinutes: firstEtaMin,
      },
    });

    return {
      assignmentId: createdAssignmentIds[0] || null,
      assignmentIds: createdAssignmentIds,
      distanceKm: firstDistanceKm,
      etaMinutes: firstEtaMin,
    };
  });
}

export function reserveResourceTransaction(db, { resourceId, incidentId, notes = '', user }) {
  return withTransaction(db, () => {
    const resource = db.prepare('SELECT * FROM resources WHERE id = ?').get(resourceId);
    if (!resource) {
      const err = new Error('Resource not found.');
      err.status = 404;
      throw err;
    }
    const incident = db.prepare('SELECT * FROM incidents WHERE id = ?').get(incidentId);
    if (!incident || ['RESOLVED', 'REJECTED'].includes(incident.status)) {
      const err = new Error('Active incident required to reserve a resource.');
      err.status = 400;
      throw err;
    }
    if (resource.status !== 'Available') {
      const err = new Error(`Cannot reserve ${resource.unit_code} while status is ${resource.status}.`);
      err.status = 409;
      throw err;
    }

    const now = new Date().toISOString();
    const asgId = `asg-${crypto.randomUUID().slice(0, 8)}`;
    const dist = Number(haversineKm(incident.lat, incident.lng, resource.lat, resource.lng).toFixed(2));

    db.prepare(`
      INSERT INTO resource_assignments (
        id, incident_id, resource_id, assigned_by, assignment_status,
        distance_km, eta_minutes, notes, assigned_at, created_at
      ) VALUES (?, ?, ?, ?, 'Reserved', ?, ?, ?, ?, ?)
    `).run(asgId, incident.id, resource.id, user.sub, dist, estimateTravelMinutes(dist), notes, now, now);

    db.prepare("UPDATE resources SET status = 'Reserved', updated_at = ? WHERE id = ?").run(now, resource.id);
    recordStatusHistory(db, {
      resourceId: resource.id,
      previousStatus: resource.status,
      newStatus: 'Reserved',
      userId: user.sub,
      reason: `Reserved for ${incident.incident_code}`,
    });
    syncIncidentRequirements(db, incident.id);
    logActivity(db, {
      actor: user,
      action: 'RESOURCE_RESERVED',
      entityType: 'resource',
      entityId: resource.id,
      details: { unitCode: resource.unit_code, incidentCode: incident.incident_code },
    });
    return { assignmentId: asgId };
  });
}

export function transitionResourceStatusTransaction(
  db,
  { resourceId, nextStatus, reason = '', resolutionAction = null, user },
) {
  return withTransaction(db, () => {
    const resource = db.prepare('SELECT * FROM resources WHERE id = ?').get(resourceId);
    if (!resource) {
      const err = new Error('Resource not found.');
      err.status = 404;
      throw err;
    }

    const activeAsg = db
      .prepare(`
        SELECT ra.*, i.incident_code
        FROM resource_assignments ra
        JOIN incidents i ON i.id = ra.incident_id
        WHERE ra.resource_id = ? AND ra.assignment_status != 'Released'
        LIMIT 1
      `)
      .get(resourceId);

    const now = new Date().toISOString();

    // Deployed -> Unavailable requires explicit resolution workflow
    if (
      ['Deployed', 'On Scene'].includes(resource.status) &&
      nextStatus === 'Unavailable' &&
      activeAsg &&
      resolutionAction !== 'release_and_mark_unavailable'
    ) {
      const err = new Error(
        `${resource.unit_code} is currently deployed to ${activeAsg.incident_code}. Confirm explicit release before marking Unavailable.`,
      );
      err.status = 409;
      err.payload = {
        requiresResolution: true,
        activeIncidentCode: activeAsg.incident_code,
        assignmentId: activeAsg.id,
      };
      throw err;
    }

    if (activeAsg && (nextStatus === 'Available' || (nextStatus === 'Unavailable' && resolutionAction === 'release_and_mark_unavailable'))) {
      db.prepare("UPDATE resource_assignments SET assignment_status = 'Released', released_at = ? WHERE id = ?").run(
        now,
        activeAsg.id,
      );
      db.prepare("UPDATE vehicle_dispatches SET vehicle_status = 'AVAILABLE', completed_at = ?, updated_at = ? WHERE resource_id = ? AND vehicle_status != 'AVAILABLE'").run(
        now,
        now,
        resourceId,
      );
      db.prepare('UPDATE resources SET lat = COALESCE(base_lat, lat), lng = COALESCE(base_lng, lng) WHERE id = ?').run(
        resourceId,
      );
      if (activeAsg.team_id) {
        db.prepare("UPDATE response_teams SET status = 'Available', updated_at = ? WHERE id = ?").run(
          now,
          activeAsg.team_id,
        );
      }
      db.prepare(`
        INSERT INTO incident_updates (id, incident_id, status, note, actor_id, actor_role, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        `upd-${crypto.randomUUID().slice(0, 8)}`,
        activeAsg.incident_id,
        db.prepare('SELECT status FROM incidents WHERE id = ?').get(activeAsg.incident_id)?.status || 'DISPATCHED',
        `${resource.unit_code} marked ${nextStatus}${reason ? `: ${reason}` : ''}`,
        user.sub,
        user.role,
        now,
      );
      syncIncidentRequirements(db, activeAsg.incident_id);
    } else if (activeAsg && nextStatus === 'Returning') {
      db.prepare("UPDATE resource_assignments SET assignment_status = 'Returning' WHERE id = ?").run(activeAsg.id);
    }

    db.prepare('UPDATE resources SET status = ?, updated_at = ? WHERE id = ?').run(nextStatus, now, resourceId);
    if (nextStatus !== resource.status) {
      recordStatusHistory(db, {
        resourceId,
        previousStatus: resource.status,
        newStatus: nextStatus,
        userId: user.sub,
        reason: reason || `Status changed to ${nextStatus}`,
      });
    }

    logActivity(db, {
      actor: user,
      action: 'RESOURCE_STATUS_CHANGED',
      entityType: 'resource',
      entityId: resourceId,
      details: { unitCode: resource.unit_code, previousStatus: resource.status, newStatus: nextStatus, reason },
    });

    return { ok: true };
  });
}

export function computeShortageWarnings(db) {
  const activeIncidents = db
    .prepare("SELECT * FROM incidents WHERE status NOT IN ('RESOLVED', 'REJECTED') ORDER BY created_at DESC")
    .all();
  const requirements = db.prepare('SELECT * FROM resource_requirements').all();
  const resources = db.prepare('SELECT * FROM resources').all();

  const availableByCategory = new Map();
  for (const r of resources) {
    if (r.status === 'Available') {
      availableByCategory.set(r.category, (availableByCategory.get(r.category) || 0) + 1);
    }
  }

  const reqsByIncident = new Map();
  for (const req of requirements) {
    if (!reqsByIncident.has(req.incident_id)) reqsByIncident.set(req.incident_id, []);
    reqsByIncident.get(req.incident_id).push(req);
  }

  const warnings = [];
  for (const inc of activeIncidents) {
    const incReqs = reqsByIncident.get(inc.id) || [];
    if (incReqs.length === 0) continue;

    const gaps = [];
    for (const req of incReqs) {
      const avail = availableByCategory.get(req.resource_category) || 0;
      const neededMore = Math.max(0, req.required_quantity - req.assigned_quantity);
      if (neededMore > 0 && avail < neededMore) {
        gaps.push({
          category: req.resource_category,
          required: req.required_quantity,
          assigned: req.assigned_quantity,
          available: avail,
          shortage: neededMore - avail,
        });
      }
    }

    if (gaps.length > 0) {
      const latestAsmt = db
        .prepare('SELECT threat_level FROM incident_assessments WHERE incident_id = ? ORDER BY created_at DESC LIMIT 1')
        .get(inc.id);
      const severity = inc.admin_verified_severity || latestAsmt?.threat_level || 'MEDIUM';

      const enrichedGaps = gaps.map((gap) => {
        const candidates = findReallocationCandidates(db, {
          targetIncidentId: inc.id,
          category: gap.category,
        });
        return {
          ...gap,
          candidates,
          topRecommendation: candidates[0] || null,
        };
      });

      warnings.push({
        incidentId: inc.id,
        incidentCode: inc.incident_code,
        category: inc.category,
        title: inc.title,
        location: inc.location_name,
        status: inc.status,
        severity,
        gaps: enrichedGaps,
        recommendedAction:
          enrichedGaps.some((g) => g.topRecommendation)
            ? `Consider reallocating ${enrichedGaps.find((g) => g.topRecommendation).topRecommendation.unitCode} from ${enrichedGaps.find((g) => g.topRecommendation).topRecommendation.sourceIncidentCode}.`
            : 'No suitable units available locally; request mutual-aid units.',
      });
    }
  }
  return warnings;
}

export function findReallocationCandidates(db, { targetIncidentId, category }) {
  const target = db.prepare('SELECT * FROM incidents WHERE id = ?').get(targetIncidentId);
  if (!target) return [];

  const targetAsmt = db
    .prepare('SELECT threat_level FROM incident_assessments WHERE incident_id = ? ORDER BY created_at DESC LIMIT 1')
    .get(targetIncidentId);
  const targetSev = SEVERITY_RANK[target.admin_verified_severity || targetAsmt?.threat_level || 'MEDIUM'] || 2;

  const activeDeployments = db
    .prepare(`
      SELECT
        ra.id AS assignment_id,
        ra.incident_id AS source_incident_id,
        ra.assignment_status,
        r.id AS resource_id,
        r.unit_code,
        r.name AS resource_name,
        r.category,
        r.type,
        r.lat,
        r.lng,
        i.incident_code AS source_incident_code,
        i.title AS source_title,
        i.admin_verified_severity,
        i.status AS source_status
      FROM resource_assignments ra
      JOIN resources r ON r.id = ra.resource_id
      JOIN incidents i ON i.id = ra.incident_id
      WHERE ra.assignment_status != 'Released'
        AND ra.incident_id != ?
        AND r.category = ?
        AND i.status NOT IN ('RESOLVED', 'REJECTED')
    `)
    .all(targetIncidentId, category);

  return activeDeployments
    .filter((row) => isResourceCompatibleWithIncident({ category: row.category }, target))
    .map((row) => {
      const sourceAsmt = db
        .prepare('SELECT threat_level FROM incident_assessments WHERE incident_id = ? ORDER BY created_at DESC LIMIT 1')
        .get(row.source_incident_id);
      const sourceSeverity = row.admin_verified_severity || sourceAsmt?.threat_level || 'MEDIUM';
      const sourceRank = SEVERITY_RANK[sourceSeverity] || 2;
      const distanceKm = Number(haversineKm(target.lat, target.lng, row.lat, row.lng).toFixed(2));

      const sourceReq = db
        .prepare('SELECT * FROM resource_requirements WHERE incident_id = ? AND resource_category = ?')
        .get(row.source_incident_id, category);

      const sourceAssignedCount = db
        .prepare(`
          SELECT COUNT(*) AS cnt
          FROM resource_assignments ra
          JOIN resources r ON r.id = ra.resource_id
          WHERE ra.incident_id = ? AND ra.assignment_status != 'Released' AND r.category = ?
        `)
        .get(row.source_incident_id, category).cnt;

      const sourceRemainingCount = Math.max(0, sourceAssignedCount - 1);
      const requiredQty = sourceReq?.required_quantity ?? 1;
      const sourceShortageAfter = Math.max(0, requiredQty - sourceRemainingCount);

      return {
        assignmentId: row.assignment_id,
        resourceId: row.resource_id,
        unitCode: row.unit_code,
        resourceName: row.resource_name || row.unit_code,
        category: row.category,
        type: row.type,
        deploymentStatus: row.assignment_status,
        sourceIncidentId: row.source_incident_id,
        sourceIncidentCode: row.source_incident_code,
        sourceTitle: row.source_title,
        sourceSeverity,
        lowerPriorityThanTarget: sourceRank < targetSev,
        distanceToTargetKm: distanceKm,
        etaMinutes: estimateTravelMinutes(distanceKm),
        sourceRequiredQty: requiredQty,
        sourceAssignedBefore: sourceAssignedCount,
        sourceAssignedAfter: sourceRemainingCount,
        sourceShortageAfter,
        sourceBecomesUnderResourced: sourceShortageAfter > 0 || sourceRemainingCount === 0,
        impactWarning:
          sourceShortageAfter > 0
            ? `${row.source_incident_code} will become under-resourced (shortage: ${sourceShortageAfter} ${category}).`
            : `${row.source_incident_code} retains ${sourceRemainingCount} ${category} unit(s).`,
      };
    })
    .sort((a, b) => {
      if (a.lowerPriorityThanTarget !== b.lowerPriorityThanTarget) {
        return a.lowerPriorityThanTarget ? -1 : 1;
      }
      return a.distanceToTargetKm - b.distanceToTargetKm;
    });
}

export function reallocateResourceTransaction(
  db,
  { resourceId, fromIncidentId, toIncidentId, reason = '', user },
) {
  return withTransaction(db, () => {
    const resource = db.prepare('SELECT * FROM resources WHERE id = ?').get(resourceId);
    const fromInc = db.prepare('SELECT * FROM incidents WHERE id = ?').get(fromIncidentId);
    const toInc = db.prepare('SELECT * FROM incidents WHERE id = ?').get(toIncidentId);

    if (!resource || !fromInc || !toInc) {
      const err = new Error('Resource, source incident, or target incident not found.');
      err.status = 404;
      throw err;
    }
    if (['RESOLVED', 'REJECTED'].includes(fromInc.status) || ['RESOLVED', 'REJECTED'].includes(toInc.status)) {
      const err = new Error('Only active incidents can participate in resource reallocation.');
      err.status = 400;
      throw err;
    }
    if (fromInc.id === toInc.id) {
      const err = new Error('Source and destination incidents must be different.');
      err.status = 400;
      throw err;
    }
    if (!isResourceCompatibleWithIncident(resource, toInc)) {
      const err = new Error(
        `${resource.unit_code} (${resource.category}) is not compatible with ${toInc.category} incident ${toInc.incident_code}.`,
      );
      err.status = 400;
      throw err;
    }

    const activeAsg = db
      .prepare("SELECT * FROM resource_assignments WHERE resource_id = ? AND incident_id = ? AND assignment_status != 'Released'")
      .get(resourceId, fromIncidentId);
    if (!activeAsg) {
      const err = new Error(`${resource.unit_code} is no longer actively assigned to ${fromInc.incident_code}.`);
      err.status = 409;
      throw err;
    }

    syncIncidentRequirements(db, fromInc.id);
    syncIncidentRequirements(db, toInc.id);

    const sourceReqBefore = db
      .prepare('SELECT * FROM resource_requirements WHERE incident_id = ? AND resource_category = ?')
      .get(fromInc.id, resource.category);
    const destReqBefore = db
      .prepare('SELECT * FROM resource_requirements WHERE incident_id = ? AND resource_category = ?')
      .get(toInc.id, resource.category);

    const sourceBeforeShortage = sourceReqBefore?.shortage_quantity ?? 0;
    const destBeforeShortage = destReqBefore?.shortage_quantity ?? 0;

    const now = new Date().toISOString();
    db.prepare("UPDATE resource_assignments SET assignment_status = 'Released', released_at = ? WHERE id = ?").run(
      now,
      activeAsg.id,
    );

    const dist = Number(haversineKm(toInc.lat, toInc.lng, resource.lat, resource.lng).toFixed(2));
    const eta = estimateTravelMinutes(dist);
    const newAsgId = `asg-${crypto.randomUUID().slice(0, 8)}`;

    db.prepare(`
      INSERT INTO resource_assignments (
        id, incident_id, resource_id, assigned_by, assignment_status,
        distance_km, eta_minutes, notes, assigned_at, created_at
      ) VALUES (?, ?, ?, ?, 'Dispatched', ?, ?, ?, ?, ?)
    `).run(
      newAsgId,
      toInc.id,
      resource.id,
      user.sub,
      dist,
      eta,
      reason || `Reallocated from ${fromInc.incident_code}`,
      now,
      now,
    );

    db.prepare("UPDATE resources SET status = 'Deployed', updated_at = ? WHERE id = ?").run(now, resource.id);

    const nextDestStatus = ['REPORTED', 'UNDER_REVIEW', 'VERIFIED'].includes(toInc.status)
      ? 'DISPATCHED'
      : toInc.status;
    db.prepare('UPDATE incidents SET status = ?, updated_at = ? WHERE id = ?').run(nextDestStatus, now, toInc.id);

    db.prepare(`
      INSERT INTO incident_updates (id, incident_id, status, note, actor_id, actor_role, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      `upd-${crypto.randomUUID().slice(0, 8)}`,
      fromInc.id,
      fromInc.status,
      `${resource.unit_code} reallocated to ${toInc.incident_code}${reason ? ` (${reason})` : ''}`,
      user.sub,
      user.role,
      now,
    );
    db.prepare(`
      INSERT INTO incident_updates (id, incident_id, status, note, actor_id, actor_role, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      `upd-${crypto.randomUUID().slice(0, 8)}`,
      toInc.id,
      nextDestStatus,
      `Reallocated ${resource.unit_code} from ${fromInc.incident_code} (ETA ~${eta} min)`,
      user.sub,
      user.role,
      now,
    );

    syncIncidentRequirements(db, fromInc.id);
    syncIncidentRequirements(db, toInc.id);

    db.prepare(
      "UPDATE vehicle_dispatches SET vehicle_status = 'AVAILABLE', completed_at = ?, updated_at = ? WHERE resource_id = ? AND vehicle_status != 'AVAILABLE'",
    ).run(now, now, resource.id);
    createVehicleDispatchRecord(db, { assignmentId: newAsgId, incident: toInc, resource, now });

    const sourceReqAfter = db
      .prepare('SELECT * FROM resource_requirements WHERE incident_id = ? AND resource_category = ?')
      .get(fromInc.id, resource.category);
    const destReqAfter = db
      .prepare('SELECT * FROM resource_requirements WHERE incident_id = ? AND resource_category = ?')
      .get(toInc.id, resource.category);

    const sourceAfterShortage = sourceReqAfter?.shortage_quantity ?? 0;
    const destAfterShortage = destReqAfter?.shortage_quantity ?? 0;

    recordStatusHistory(db, {
      resourceId: resource.id,
      previousStatus: resource.status,
      newStatus: 'Deployed',
      userId: user.sub,
      reason: `Reallocated ${fromInc.incident_code} -> ${toInc.incident_code}`,
    });

    logActivity(db, {
      actor: user,
      action: 'RESOURCE_REALLOCATED',
      entityType: 'resource_assignment',
      entityId: newAsgId,
      details: {
        unitCode: resource.unit_code,
        category: resource.category,
        fromIncidentCode: fromInc.incident_code,
        toIncidentCode: toInc.incident_code,
        sourceAfterShortage,
        destAfterShortage,
      },
    });

    if (sourceAfterShortage > sourceBeforeShortage) {
      logActivity(db, {
        actor: user,
        action: 'SHORTAGE_CREATED',
        entityType: 'incident',
        entityId: fromInc.id,
        details: {
          incidentCode: fromInc.incident_code,
          category: resource.category,
          shortage: sourceAfterShortage,
          unitCode: resource.unit_code,
        },
      });
    }
    if (destBeforeShortage > 0 && destAfterShortage === 0) {
      logActivity(db, {
        actor: user,
        action: 'SHORTAGE_RESOLVED',
        entityType: 'incident',
        entityId: toInc.id,
        details: {
          incidentCode: toInc.incident_code,
          category: resource.category,
          unitCode: resource.unit_code,
        },
      });
    }

    return {
      assignmentId: newAsgId,
      distanceKm: dist,
      etaMinutes: eta,
      summary: {
        unitCode: resource.unit_code,
        category: resource.category,
        fromIncidentCode: fromInc.incident_code,
        toIncidentCode: toInc.incident_code,
        sourceBeforeShortage,
        sourceAfterShortage,
        destBeforeShortage,
        destAfterShortage,
      },
    };
  });
}
