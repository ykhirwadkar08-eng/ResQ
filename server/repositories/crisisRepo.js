import crypto from 'node:crypto';
import { estimateTravelMinutes, haversineKm } from '../utils/geo.js';

function parseJsonSafe(raw, fallback) {
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function logActivity(db, { actor, action, entityType, entityId, details = {} }) {
  const id = `log-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO activity_logs (id, actor_id, actor_email, actor_role, action, entity_type, entity_id, details_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    actor?.sub || null,
    actor?.email || 'system',
    actor?.role || 'system',
    action,
    entityType,
    entityId,
    JSON.stringify(details),
    now,
  );
  return { id, action, entityType, entityId, details, createdAt: now };
}

export function serializeAssessment(row) {
  if (!row) return null;
  return {
    id: row.id,
    incidentId: row.incident_id,
    threatLevel: row.threat_level,
    threatScore: row.threat_score,
    confidence: row.confidence,
    incidentCategory: row.incident_category,
    riskFactors: parseJsonSafe(row.risk_factors_json, []),
    reasoning: row.reasoning,
    missingInfo: parseJsonSafe(row.missing_info_json, []),
    recommendedActions: parseJsonSafe(row.recommended_actions_json, []),
    requiresHumanReview: Boolean(row.requires_human_review),
    modelSource: row.model_source,
    isFallback: Boolean(row.is_fallback),
    createdAt: row.created_at,
  };
}

export function listEnrichedIncidents(db, { includeAdminFields = false } = {}) {
  const incidents = db
    .prepare('SELECT * FROM incidents ORDER BY created_at DESC')
    .all();
  const assessments = db
    .prepare('SELECT * FROM incident_assessments ORDER BY created_at DESC')
    .all();
  const updates = db
    .prepare('SELECT * FROM incident_updates ORDER BY created_at ASC')
    .all();
  const assignments = db
    .prepare(`
      SELECT ra.*, r.unit_code, r.type AS resource_type, rt.team_code, rt.name AS team_name, v.full_name AS volunteer_name
      FROM resource_assignments ra
      LEFT JOIN resources r ON r.id = ra.resource_id
      LEFT JOIN response_teams rt ON rt.id = ra.team_id
      LEFT JOIN volunteers v ON v.id = ra.volunteer_id
      ORDER BY ra.created_at DESC
    `)
    .all();

  const assessmentsByIncident = new Map();
  for (const asmt of assessments) {
    if (!assessmentsByIncident.has(asmt.incident_id)) {
      assessmentsByIncident.set(asmt.incident_id, []);
    }
    assessmentsByIncident.get(asmt.incident_id).push(serializeAssessment(asmt));
  }

  const updatesByIncident = new Map();
  for (const upd of updates) {
    if (!updatesByIncident.has(upd.incident_id)) {
      updatesByIncident.set(upd.incident_id, []);
    }
    updatesByIncident.get(upd.incident_id).push({
      id: upd.id,
      status: upd.status,
      note: upd.note,
      actorRole: upd.actor_role,
      createdAt: upd.created_at,
    });
  }

  const assignmentsByIncident = new Map();
  for (const asg of assignments) {
    if (!assignmentsByIncident.has(asg.incident_id)) {
      assignmentsByIncident.set(asg.incident_id, []);
    }
    assignmentsByIncident.get(asg.incident_id).push({
      id: asg.id,
      resourceId: asg.resource_id,
      unitCode: asg.unit_code,
      resourceType: asg.resource_type,
      teamId: asg.team_id,
      teamCode: asg.team_code,
      teamName: asg.team_name,
      volunteerId: asg.volunteer_id,
      volunteerName: asg.volunteer_name,
      assignmentStatus: asg.assignment_status,
      distanceKm: asg.distance_km,
      etaMinutes: asg.eta_minutes,
      createdAt: asg.created_at,
      releasedAt: asg.released_at,
    });
  }

  const allReqs = db.prepare('SELECT * FROM resource_requirements').all();
  const reqsByIncident = new Map();
  for (const r of allReqs) {
    if (!reqsByIncident.has(r.incident_id)) reqsByIncident.set(r.incident_id, []);
    reqsByIncident.get(r.incident_id).push({
      id: r.id,
      resourceCategory: r.resource_category,
      requiredQuantity: r.required_quantity,
      assignedQuantity: r.assigned_quantity,
      shortageQuantity: Math.max(0, r.required_quantity - r.assigned_quantity),
    });
  }

  return incidents.map((inc) => {
    const incAssessments = assessmentsByIncident.get(inc.id) || [];
    const latestAssessment = incAssessments[0] || null;
    const incUpdates = updatesByIncident.get(inc.id) || [];
    const incAssignments = assignmentsByIncident.get(inc.id) || [];
    const activeAssignments = incAssignments.filter((a) => a.assignmentStatus !== 'Released');
    const incReqs = reqsByIncident.get(inc.id) || [];
    const totalShortage = incReqs.reduce((sum, r) => sum + r.shortageQuantity, 0);
    const isActive = !['RESOLVED', 'REJECTED'].includes(inc.status);

    const base = {
      id: inc.id,
      incidentCode: inc.incident_code,
      category: inc.category,
      title: inc.title,
      description: inc.description,
      citizenSeverity: inc.citizen_severity,
      adminVerifiedSeverity: inc.admin_verified_severity,
      injuriesCount: inc.injuries_count,
      affectedCount: inc.affected_count,
      trappedCount: inc.trapped_count,
      nearbyInfrastructure: inc.nearby_infrastructure,
      location: inc.location_name,
      lat: inc.lat,
      lng: inc.lng,
      photoUrl: inc.photo_url,
      status: inc.status,
      rejectionReason: inc.rejection_reason,
      isDemo: Boolean(inc.is_demo),
      createdAt: inc.created_at,
      updatedAt: inc.updated_at,
      latestAssessment,
      assessmentCount: incAssessments.length,
      updates: incUpdates,
      assignments: incAssignments,
      assignedUnitIds: activeAssignments.map((a) => a.resourceId).filter(Boolean),
      requirements: incReqs,
      shortageSummary: {
        underResourced: isActive && totalShortage > 0,
        shortageCount: totalShortage,
        missingCategories: incReqs.filter((r) => r.shortageQuantity > 0),
      },
    };

    if (includeAdminFields) {
      base.adminNotes = inc.admin_notes;
      base.assessmentHistory = incAssessments;
      base.verifiedBy = inc.verified_by;
    }

    return base;
  });
}

export function listResources(db) {
  return db
    .prepare('SELECT * FROM resources ORDER BY unit_code ASC')
    .all()
    .map((r) => {
      const activeAsg = db
        .prepare(
          `SELECT ra.id AS assignment_id, ra.incident_id, ra.team_id, ra.assignment_status,
                  ra.distance_km, ra.eta_minutes, ra.assigned_at, ra.created_at AS asg_created_at,
                  i.incident_code, i.title AS incident_title, i.location_name AS incident_location,
                  i.admin_verified_severity, rt.team_code, rt.name AS team_name
           FROM resource_assignments ra
           JOIN incidents i ON i.id = ra.incident_id
           LEFT JOIN response_teams rt ON rt.id = ra.team_id
           WHERE ra.resource_id = ? AND ra.assignment_status != 'Released'
           ORDER BY ra.created_at DESC LIMIT 1`,
        )
        .get(r.id);

      let assignedSeverity = activeAsg?.admin_verified_severity || null;
      if (activeAsg && !assignedSeverity) {
        const asmt = db
          .prepare('SELECT threat_level FROM incident_assessments WHERE incident_id = ? ORDER BY created_at DESC LIMIT 1')
          .get(activeAsg.incident_id);
        assignedSeverity = asmt?.threat_level || 'MEDIUM';
      }

      return {
        id: r.id,
        resourceCode: r.unit_code,
        unitCode: r.unit_code,
        name: r.name || `${r.unit_code} — ${r.station_name}`,
        category: r.category || 'Medical Resources',
        type: r.type,
        description: r.description || '',
        quantity: r.quantity || 1,
        stationName: r.station_name,
        location: r.station_name,
        status: r.status,
        lat: r.lat,
        lng: r.lng,
        contact: r.contact,
        metadata: parseJsonSafe(r.metadata_json, {}),
        isDemo: Boolean(r.is_demo),
        assignmentId: activeAsg?.assignment_id || null,
        assignmentStatus: activeAsg?.assignment_status || null,
        assignedAt: activeAsg?.assigned_at || activeAsg?.asg_created_at || null,
        assignedIncidentId: activeAsg?.incident_id || null,
        assignedIncidentCode: activeAsg?.incident_code || null,
        assignedIncidentTitle: activeAsg?.incident_title || null,
        assignedIncidentLocation: activeAsg?.incident_location || null,
        assignedIncidentSeverity: assignedSeverity,
        assignedTeamId: activeAsg?.team_id || null,
        assignedTeamCode: activeAsg?.team_code || null,
        assignedTeamName: activeAsg?.team_name || null,
        createdAt: r.created_at || r.updated_at,
        updatedAt: r.updated_at,
      };
    });
}

export function computeResourceMetrics(db) {
  const resources = db.prepare('SELECT status FROM resources').all();
  const total = resources.length;
  const available = resources.filter((r) => r.status === 'Available').length;
  const deployed = resources.filter((r) => ['Deployed', 'On Scene'].includes(r.status)).length;
  const reserved = resources.filter((r) => r.status === 'Reserved').length;
  const unavailable = resources.filter((r) => r.status === 'Unavailable').length;
  const returning = resources.filter((r) => r.status === 'Returning').length;
  const operational = Math.max(0, total - unavailable);
  const utilisationRate = operational > 0 ? Math.round((deployed / operational) * 100) : 0;

  return {
    total,
    available,
    deployed,
    reserved,
    unavailable,
    returning,
    utilisationRate,
  };
}

export function listResourceRequirements(db) {
  return db
    .prepare(`
      SELECT rr.*, i.incident_code, i.title AS incident_title, i.status AS incident_status
      FROM resource_requirements rr
      JOIN incidents i ON i.id = rr.incident_id
      ORDER BY rr.updated_at DESC
    `)
    .all()
    .map((row) => ({
      id: row.id,
      incidentId: row.incident_id,
      incidentCode: row.incident_code,
      incidentTitle: row.incident_title,
      incidentStatus: row.incident_status,
      resourceCategory: row.resource_category,
      requiredQuantity: row.required_quantity,
      assignedQuantity: row.assigned_quantity,
      shortageQuantity: row.shortage_quantity,
      updatedAt: row.updated_at,
    }));
}

export function listReallocationHistory(db) {
  return db
    .prepare(`
      SELECT * FROM activity_logs
      WHERE action IN ('RESOURCE_REALLOCATED', 'SHORTAGE_CREATED', 'SHORTAGE_RESOLVED', 'SIMULATION_INITIALIZED', 'SIMULATION_CRITICAL_INCIDENT')
      ORDER BY created_at DESC
      LIMIT 40
    `)
    .all()
    .map((row) => ({
      id: row.id,
      actorEmail: row.actor_email || 'system',
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id,
      details: parseJsonSafe(row.details_json, {}),
      createdAt: row.created_at,
    }));
}

export function listResponseTeams(db) {
  return db
    .prepare('SELECT * FROM response_teams ORDER BY team_code ASC')
    .all()
    .map((t) => {
      const activeAsg = db
        .prepare(
          `SELECT ra.incident_id, i.incident_code
           FROM resource_assignments ra
           JOIN incidents i ON i.id = ra.incident_id
           WHERE ra.team_id = ? AND ra.assignment_status != 'Released'
           ORDER BY ra.created_at DESC LIMIT 1`,
        )
        .get(t.id);

      return {
        id: t.id,
        teamCode: t.team_code,
        name: t.name,
        specialty: t.specialty,
        leadName: t.lead_name,
        memberCount: t.member_count,
        status: t.status,
        lat: t.lat,
        lng: t.lng,
        isDemo: Boolean(t.is_demo),
        assignedIncidentId: activeAsg?.incident_id || null,
        assignedIncidentCode: activeAsg?.incident_code || null,
        updatedAt: t.updated_at,
      };
    });
}

export function listVolunteers(db, { includeContact = false } = {}) {
  return db
    .prepare('SELECT * FROM volunteers ORDER BY full_name ASC')
    .all()
    .map((v) => {
      const activeAsg = db
        .prepare(
          `SELECT ra.incident_id, i.incident_code
           FROM resource_assignments ra
           JOIN incidents i ON i.id = ra.incident_id
           WHERE ra.volunteer_id = ? AND ra.assignment_status != 'Released'
           ORDER BY ra.created_at DESC LIMIT 1`,
        )
        .get(v.id);

      const entry = {
        id: v.id,
        fullName: v.full_name,
        skills: parseJsonSafe(v.skills_json, []),
        certifications: parseJsonSafe(v.certifications_json, []),
        availability: v.availability,
        approxLocation: v.approx_location,
        lat: v.lat,
        lng: v.lng,
        isDemo: Boolean(v.is_demo),
        assignedIncidentId: activeAsg?.incident_id || null,
        assignedIncidentCode: activeAsg?.incident_code || null,
        updatedAt: v.updated_at,
      };
      if (includeContact) {
        entry.phone = v.phone;
      }
      return entry;
    });
}

export function listShelters(db) {
  return db
    .prepare('SELECT * FROM shelters ORDER BY shelter_code ASC')
    .all()
    .map((s) => ({
      id: s.id,
      shelterCode: s.shelter_code,
      name: s.name,
      address: s.address,
      lat: s.lat,
      lng: s.lng,
      totalCapacity: s.total_capacity,
      currentOccupancy: s.current_occupancy,
      availableBeds: Math.max(0, s.total_capacity - s.current_occupancy),
      facilities: parseJsonSafe(s.facilities_json, []),
      contact: s.contact,
      availabilityStatus: s.availability_status,
      isDemo: Boolean(s.is_demo),
      updatedAt: s.updated_at,
    }));
}

export function listAlerts(db) {
  return db
    .prepare('SELECT * FROM emergency_alerts ORDER BY created_at DESC LIMIT 50')
    .all()
    .map((a) => ({
      id: a.id,
      title: a.title,
      message: a.message,
      severity: a.severity,
      alertType: a.alert_type,
      targetArea: a.target_area,
      centerLat: a.center_lat,
      centerLng: a.center_lng,
      radiusKm: a.radius_km,
      channels: parseJsonSafe(a.channels_json, ['in_app']),
      deliveryStatus: parseJsonSafe(a.delivery_status_json, {}),
      incidentId: a.incident_id,
      createdAt: a.created_at,
    }));
}

export function computeHazardZones(incidents) {
  return incidents
    .filter(
      (inc) =>
        inc.status !== 'RESOLVED' &&
        inc.status !== 'REJECTED' &&
        ['HIGH', 'CRITICAL'].includes(
          inc.adminVerifiedSeverity || inc.latestAssessment?.threatLevel || 'MEDIUM',
        ),
    )
    .map((inc) => {
      const level = inc.adminVerifiedSeverity || inc.latestAssessment?.threatLevel || 'HIGH';
      return {
        incidentId: inc.id,
        incidentCode: inc.incidentCode,
        category: inc.category,
        threatLevel: level,
        lat: inc.lat,
        lng: inc.lng,
        radiusKm: level === 'CRITICAL' ? 1.5 : 1.0,
      };
    });
}

export function findSuitableShelters(db, { lat, lng, requiredFacility = null }) {
  const shelters = listShelters(db);
  const incidents = listEnrichedIncidents(db);
  const hazardZones = computeHazardZones(incidents);

  return shelters
    .map((shelter) => {
      const distanceKm =
        typeof lat === 'number' && typeof lng === 'number'
          ? Number(haversineKm(lat, lng, shelter.lat, shelter.lng).toFixed(2))
          : null;
      const etaMinutes = distanceKm !== null ? estimateTravelMinutes(distanceKm, 24) : null;

      const intersectingHazard = hazardZones.find(
        (hz) => haversineKm(shelter.lat, shelter.lng, hz.lat, hz.lng) <= hz.radiusKm,
      );

      const hasCapacity = shelter.availableBeds > 0;
      const isStatusOpen = shelter.availabilityStatus === 'open';
      const matchesFacility =
        !requiredFacility || shelter.facilities.includes(requiredFacility);

      let exclusionReason = null;
      if (!isStatusOpen) {
        exclusionReason = `Marked ${shelter.availabilityStatus}`;
      } else if (!hasCapacity) {
        exclusionReason = 'At full capacity';
      } else if (intersectingHazard) {
        exclusionReason = `Inside active ${intersectingHazard.threatLevel} hazard zone (${intersectingHazard.incidentCode})`;
      } else if (!matchesFacility) {
        exclusionReason = `Missing ${requiredFacility}`;
      }

      return {
        ...shelter,
        distanceKm,
        etaMinutes,
        inHazardZone: Boolean(intersectingHazard),
        hazardRef: intersectingHazard?.incidentCode || null,
        suitable: exclusionReason === null,
        exclusionReason,
      };
    })
    .sort((a, b) => {
      if (a.suitable !== b.suitable) return a.suitable ? -1 : 1;
      return (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity);
    });
}

export function computeDashboardMetrics(db) {
  const incidents = listEnrichedIncidents(db);
  const resources = listResources(db);
  const shelters = listShelters(db);
  const volunteers = listVolunteers(db);

  const validIncidents = incidents.filter((i) => i.status !== 'REJECTED');
  const activeIncidents = validIncidents.filter((i) => i.status !== 'RESOLVED');
  const criticalIncidents = activeIncidents.filter(
    (i) => (i.adminVerifiedSeverity || i.latestAssessment?.threatLevel) === 'CRITICAL',
  );
  const awaitingVerification = activeIncidents.filter((i) =>
    ['REPORTED', 'UNDER_REVIEW'].includes(i.status),
  );
  const resolvedIncidents = validIncidents.filter((i) => i.status === 'RESOLVED');

  const availableUnits = resources.filter((r) => r.status === 'Available').length;
  const deployedUnits = resources.filter((r) => ['Deployed', 'On Scene'].includes(r.status)).length;
  const availableShelterCapacity = shelters
    .filter((s) => s.availabilityStatus === 'open')
    .reduce((sum, s) => sum + s.availableBeds, 0);
  const activeVolunteers = volunteers.filter((v) => v.availability !== 'Unavailable').length;

  // Average response time computed only from actual recorded REPORTED -> DISPATCHED/RESPONDING timestamps
  const responseDurationsMin = [];
  for (const inc of validIncidents) {
    const reportedAt = Date.parse(inc.createdAt);
    const dispatchUpd = inc.updates.find((u) => ['DISPATCHED', 'RESPONDING'].includes(u.status));
    if (!Number.isNaN(reportedAt) && dispatchUpd) {
      const dispatchAt = Date.parse(dispatchUpd.createdAt);
      if (!Number.isNaN(dispatchAt) && dispatchAt >= reportedAt) {
        responseDurationsMin.push((dispatchAt - reportedAt) / 60_000);
      }
    }
  }
  const avgResponseMinutes =
    responseDurationsMin.length > 0
      ? Number(
          (
            responseDurationsMin.reduce((a, b) => a + b, 0) /
            responseDurationsMin.length
          ).toFixed(1),
        )
      : null;

  return {
    totalReported: validIncidents.length,
    activeIncidents: activeIncidents.length,
    criticalIncidents: criticalIncidents.length,
    awaitingVerification: awaitingVerification.length,
    unitsAvailable: availableUnits,
    unitsDeployed: deployedUnits,
    availableShelterCapacity,
    activeVolunteers,
    incidentsResolved: resolvedIncidents.length,
    avgResponseMinutes,
  };
}
