import crypto from 'node:crypto';
import { assessIncidentThreat, computeAssessmentPayloadHash } from '../ai/threatEngine.js';
import { getDb } from '../db.js';
import { broadcastEvent } from '../realtime.js';
import { logActivity } from '../repositories/crisisRepo.js';
import { haversineKm } from '../utils/geo.js';
import {
  recordStatusHistory,
  syncIncidentRequirements,
  withTransaction,
} from './resourceService.js';

export const VEHICLE_SPEEDS_KMH = {
  AMBULANCE: 58,
  FIRE_ENGINE: 50,
  POLICE: 65,
  RESCUE: 48,
  DISASTER_RESPONSE: 45,
};

export const DISPATCH_RULES = {
  Fire: {
    base: [
      { key: 'FIRE_ENGINE', label: 'Fire Engine', category: 'Fire and Rescue', typeHint: 'fire' },
      { key: 'AMBULANCE', label: 'Ambulance', category: 'Medical Resources', typeHint: 'ambulance' },
    ],
    highRiskExtra: [
      { key: 'RESCUE', label: 'Rescue Unit', category: 'Fire and Rescue', typeHint: 'rescue' },
    ],
  },
  Medical: {
    base: [
      { key: 'AMBULANCE', label: 'Ambulance', category: 'Medical Resources', typeHint: 'ambulance' },
    ],
    highRiskExtra: [],
  },
  Accident: {
    base: [
      { key: 'AMBULANCE', label: 'Ambulance', category: 'Medical Resources', typeHint: 'ambulance' },
      { key: 'POLICE', label: 'Police Unit', category: 'Police and Security', typeHint: 'police' },
    ],
    highRiskExtra: [
      { key: 'RESCUE', label: 'Rescue Unit', category: 'Fire and Rescue', typeHint: 'rescue' },
    ],
  },
  Flood: {
    base: [
      { key: 'RESCUE', label: 'Rescue Unit', category: 'Disaster Response', typeHint: 'rescue' },
      { key: 'AMBULANCE', label: 'Ambulance', category: 'Medical Resources', typeHint: 'ambulance' },
    ],
    criticalExtra: [
      { key: 'DISASTER_RESPONSE', label: 'Disaster Response Unit', category: 'Disaster Response', typeHint: 'disaster' },
    ],
  },
  Other: {
    base: [
      { key: 'POLICE', label: 'Police Unit', category: 'Police and Security', typeHint: 'police' },
    ],
    highRiskExtra: [
      { key: 'AMBULANCE', label: 'Ambulance', category: 'Medical Resources', typeHint: 'ambulance' },
    ],
  },
};

const DEMO_INCIDENT_TEMPLATES = {
  Fire: {
    category: 'Fire',
    title: 'Commercial Warehouse Fire at Swargate Depot',
    description:
      'Active structural blaze reported on upper storage bay with thick smoke plume. Workers evacuating; fire suppression and medical standby needed.',
    citizenSeverity: 'High',
    injuriesCount: 2,
    affectedCount: 22,
    trappedCount: 1,
    nearbyInfrastructure: 'Swargate Bus Terminus & Fuel Depot',
    locationName: 'Swargate, Pune',
    lat: 18.5018,
    lng: 73.8636,
  },
  Medical: {
    category: 'Medical',
    title: 'Acute Cardiac Arrest at Shivajinagar Metro Concourse',
    description:
      'Commuter collapsed near concourse gate; bystanders performing CPR. Immediate ALS ambulance transport required.',
    citizenSeverity: 'Critical',
    injuriesCount: 1,
    affectedCount: 3,
    trappedCount: 0,
    nearbyInfrastructure: 'Shivajinagar Metro Station',
    locationName: 'Shivajinagar, Pune',
    lat: 18.5308,
    lng: 73.8475,
  },
  Accident: {
    category: 'Accident',
    title: 'Multi-Vehicle Collision at Baner Highway Junction',
    description:
      'Bus and two sedans collided blocking westbound lanes. Multiple injured passengers and traffic diversion required.',
    citizenSeverity: 'High',
    injuriesCount: 3,
    affectedCount: 10,
    trappedCount: 1,
    nearbyInfrastructure: 'Baner Expressway Interchange',
    locationName: 'Baner Road, Pune',
    lat: 18.559,
    lng: 73.7868,
  },
  Flood: {
    category: 'Flood',
    title: 'Flash Riverbank Flooding near Sangamwadi Bridge',
    description:
      'Rapid water level rise submerging low-lying access road; stranded motorists require swiftwater extraction and medical check.',
    citizenSeverity: 'Critical',
    injuriesCount: 0,
    affectedCount: 16,
    trappedCount: 4,
    nearbyInfrastructure: 'Mula-Mutha River Bridge',
    locationName: 'Sangamwadi, Pune',
    lat: 18.5326,
    lng: 73.8647,
  },
};

const simulationRuntime = {
  intervalId: null,
  paused: false,
  tickIntervalMs: 1000,
  onSceneDelayTicks: 2,
  routeSteps: 18,
  demoSpeedScale: 12,
  patrolTick: 0,
};

export function classifyVehicleRole(resource) {
  const cat = String(resource?.category || '').toLowerCase();
  const type = String(resource?.type || '').toLowerCase();
  const code = String(resource?.unit_code || resource?.unitCode || '').toLowerCase();
  if (cat.includes('medical') || type.includes('ambulance') || code.startsWith('amb')) {
    return 'AMBULANCE';
  }
  if (type.includes('rescue') || type.includes('boat') || code.includes('ndrf-01') || code.startsWith('fr')) {
    return 'RESCUE';
  }
  if (cat.includes('fire') || type.includes('fire') || code.startsWith('ft')) {
    return 'FIRE_ENGINE';
  }
  if (cat.includes('police') || type.includes('police') || type.includes('patrol') || type.includes('traffic') || code.startsWith('pol')) {
    return 'POLICE';
  }
  if (cat.includes('disaster') || type.includes('disaster') || code.startsWith('ndrf')) {
    return 'DISASTER_RESPONSE';
  }
  return 'RESCUE';
}

export function getAverageSpeedForResource(resource) {
  const role = classifyVehicleRole(resource);
  return VEHICLE_SPEEDS_KMH[role] || 50;
}

export function calculateBearingDeg(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const toDeg = (rad) => (rad * 180) / Math.PI;
  const dLng = toRad(lng2 - lng1);
  const y = Math.sin(dLng) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLng);
  return (Math.round(toDeg(Math.atan2(y, x))) + 360) % 360;
}

/**
 * Deterministic curved urban route between base and incident coordinates.
 * Same inputs always produce the exact same route array.
 */
export function generateDeterministicRoute(startLat, startLng, endLat, endLng, numSteps = 18) {
  const dLat = endLat - startLat;
  const dLng = endLng - startLng;
  const dist = Math.hypot(dLat, dLng);
  if (dist < 0.0001) {
    return [
      [Number(startLat.toFixed(6)), Number(startLng.toFixed(6))],
      [Number(endLat.toFixed(6)), Number(endLng.toFixed(6))],
    ];
  }

  // Deterministic perpendicular bend factor from coordinates
  const seed = Math.abs(Math.sin(startLat * 123.45 + endLng * 67.89));
  const sign = seed > 0.5 ? 1 : -1;
  const bendMag = (0.08 + (seed % 0.12)) * dist * sign;
  const perpLat = (-dLng / dist) * bendMag;
  const perpLng = (dLat / dist) * bendMag;

  const ctrl1 = [startLat + dLat * 0.35 + perpLat, startLng + dLng * 0.35 + perpLng];
  const ctrl2 = [startLat + dLat * 0.72 - perpLat * 0.45, startLng + dLng * 0.72 - perpLng * 0.45];

  const anchors = [
    [startLat, startLng],
    ctrl1,
    ctrl2,
    [endLat, endLng],
  ];

  // Sample evenly across the 3 anchor segments
  const points = [];
  for (let i = 0; i <= numSteps; i++) {
    const t = i / numSteps;
    const scaled = t * (anchors.length - 1);
    const segIdx = Math.min(anchors.length - 2, Math.floor(scaled));
    const localT = scaled - segIdx;
    const [aLat, aLng] = anchors[segIdx];
    const [bLat, bLng] = anchors[segIdx + 1];
    points.push([
      Number((aLat + (bLat - aLat) * localT).toFixed(6)),
      Number((aLng + (bLng - aLng) * localT).toFixed(6)),
    ]);
  }
  return points;
}

export function computeRouteDistanceKm(points) {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += haversineKm(points[i - 1][0], points[i - 1][1], points[i][0], points[i][1]);
  }
  return Number(Math.max(0.1, total).toFixed(2));
}

export function computeSimulatedEtaSeconds(remainingKm, avgSpeedKmh) {
  if (!remainingKm || remainingKm <= 0) return 0;
  const realSeconds = (remainingKm / Math.max(10, avgSpeedKmh)) * 3600;
  return Math.max(1, Math.round(realSeconds));
}

export function getRequiredUnitsForIncident(category, threatLevel) {
  const upperThreat = String(threatLevel || 'MEDIUM').toUpperCase();
  const isHighRisk = upperThreat === 'HIGH' || upperThreat === 'CRITICAL';
  const isCritical = upperThreat === 'CRITICAL';
  const rule = DISPATCH_RULES[category] || DISPATCH_RULES.Other;

  const units = [...(rule.base || [])];
  if (isHighRisk && Array.isArray(rule.highRiskExtra)) {
    units.push(...rule.highRiskExtra);
  }
  if (isCritical && Array.isArray(rule.criticalExtra)) {
    units.push(...rule.criticalExtra);
  }
  return units;
}

function selectBestCandidate(candidates, unitSpec) {
  const hint = String(unitSpec.typeHint || '').toLowerCase();
  const exactMatches = candidates.filter((r) => {
    const t = String(r.type || '').toLowerCase();
    const c = String(r.unit_code || '').toLowerCase();
    if (hint === 'ambulance') return t.includes('ambulance') || c.startsWith('amb');
    if (hint === 'fire') return (t.includes('fire') || c.startsWith('ft')) && !t.includes('rescue');
    if (hint === 'rescue') return t.includes('rescue') || t.includes('boat') || c.includes('ndrf-01') || c.startsWith('fr');
    if (hint === 'police') return t.includes('police') || t.includes('patrol') || t.includes('traffic') || c.startsWith('pol');
    if (hint === 'disaster') return t.includes('disaster') || c.startsWith('ndrf');
    return r.category === unitSpec.category;
  });

  if (exactMatches.length > 0) return exactMatches[0];
  return candidates.find((r) => r.category === unitSpec.category) || null;
}

export function createVehicleDispatchRecord(db, { assignmentId, incident, resource, now = new Date().toISOString() }) {
  const baseLat = resource.base_lat ?? resource.lat;
  const baseLng = resource.base_lng ?? resource.lng;
  const destLat = incident.lat;
  const destLng = incident.lng;
  const route = generateDeterministicRoute(baseLat, baseLng, destLat, destLng, simulationRuntime.routeSteps);
  const totalDistanceKm = computeRouteDistanceKm(route);
  const avgSpeedKmh = getAverageSpeedForResource(resource);
  const simulatedEtaSeconds = computeSimulatedEtaSeconds(totalDistanceKm, avgSpeedKmh);
  const headingDeg =
    route.length > 1 ? calculateBearingDeg(route[0][0], route[0][1], route[1][0], route[1][1]) : 0;

  // Ensure no active dispatch exists for this resource
  const existing = db
    .prepare("SELECT id FROM vehicle_dispatches WHERE resource_id = ? AND vehicle_status != 'AVAILABLE'")
    .get(resource.id);
  if (existing) {
    return existing.id;
  }

  const dispatchId = `vdisp-${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(`
    INSERT INTO vehicle_dispatches (
      id, assignment_id, incident_id, resource_id, vehicle_status,
      base_lat, base_lng, current_lat, current_lng, dest_lat, dest_lng,
      heading_deg, route_json, route_index, total_distance_km, remaining_distance_km,
      avg_speed_kmh, progress_pct, simulated_eta_seconds, arrived_ticks, approaching_logged,
      dispatched_at, updated_at
    ) VALUES (?, ?, ?, ?, 'DISPATCHED', ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 0, ?, 0, 0, ?, ?)
  `).run(
    dispatchId,
    assignmentId || null,
    incident.id,
    resource.id,
    baseLat,
    baseLng,
    baseLat,
    baseLng,
    destLat,
    destLng,
    headingDeg,
    JSON.stringify(route),
    totalDistanceKm,
    totalDistanceKm,
    avgSpeedKmh,
    simulatedEtaSeconds,
    now,
    now,
  );

  // Sync resource starting position to its base station
  db.prepare('UPDATE resources SET lat = ?, lng = ?, base_lat = ?, base_lng = ?, updated_at = ? WHERE id = ?').run(
    baseLat,
    baseLng,
    baseLat,
    baseLng,
    now,
    resource.id,
  );

  return dispatchId;
}

/**
 * Automatically determines required units from category & threat level,
 * dispatches AVAILABLE units (never double-assigning), updates requirements,
 * and logs shortage warnings if any unit cannot be filled.
 */
export function autoDispatchForIncident(db, incidentId, actor = { sub: null, email: 'dispatch-engine', role: 'system' }) {
  return withTransaction(db, () => {
    const incident = db.prepare('SELECT * FROM incidents WHERE id = ?').get(incidentId);
    if (!incident || ['RESOLVED', 'REJECTED'].includes(incident.status)) {
      return { dispatched: [], shortages: [] };
    }

    const latestAsmt = db
      .prepare('SELECT threat_level FROM incident_assessments WHERE incident_id = ? ORDER BY created_at DESC LIMIT 1')
      .get(incidentId);
    const effectiveThreat = incident.admin_verified_severity || latestAsmt?.threat_level || 'MEDIUM';

    const requiredSpecs = getRequiredUnitsForIncident(incident.category, effectiveThreat);
    const now = new Date().toISOString();

    // Tally category requirements for S.H.I.E.L.D. / shortage integration
    const reqCounts = new Map();
    for (const spec of requiredSpecs) {
      reqCounts.set(spec.category, (reqCounts.get(spec.category) || 0) + 1);
    }

    for (const [cat, qty] of reqCounts.entries()) {
      const existingReq = db
        .prepare('SELECT id FROM resource_requirements WHERE incident_id = ? AND resource_category = ?')
        .get(incidentId, cat);
      if (existingReq) {
        db.prepare(
          'UPDATE resource_requirements SET required_quantity = ?, updated_at = ? WHERE id = ?',
        ).run(qty, now, existingReq.id);
      } else {
        db.prepare(`
          INSERT INTO resource_requirements (id, incident_id, resource_category, required_quantity, assigned_quantity, shortage_quantity, created_at, updated_at)
          VALUES (?, ?, ?, ?, 0, ?, ?, ?)
        `).run(`req-${crypto.randomUUID().slice(0, 8)}`, incidentId, cat, qty, qty, now, now);
      }
    }

    // Load all currently AVAILABLE resources sorted by distance to incident
    const availableResources = db
      .prepare(`
        SELECT r.*
        FROM resources r
        WHERE r.status = 'Available'
          AND NOT EXISTS (
            SELECT 1 FROM resource_assignments ra
            WHERE ra.resource_id = r.id AND ra.assignment_status != 'Released'
          )
          AND NOT EXISTS (
            SELECT 1 FROM vehicle_dispatches vd
            WHERE vd.resource_id = r.id AND vd.vehicle_status != 'AVAILABLE'
          )
      `)
      .all()
      .map((r) => {
        const bLat = r.base_lat ?? r.lat;
        const bLng = r.base_lng ?? r.lng;
        return {
          ...r,
          distToIncidentKm: haversineKm(bLat, bLng, incident.lat, incident.lng),
        };
      })
      .sort((a, b) => a.distToIncidentKm - b.distToIncidentKm);

    const usedIds = new Set();
    const dispatched = [];
    const shortages = [];

    for (const spec of requiredSpecs) {
      const remainingPool = availableResources.filter((r) => !usedIds.has(r.id));
      const picked = selectBestCandidate(remainingPool, spec);
      if (!picked) {
        shortages.push({
          label: spec.label,
          category: spec.category,
        });
        continue;
      }

      usedIds.add(picked.id);
      const distKm = Number(picked.distToIncidentKm.toFixed(2));
      const speedKmh = getAverageSpeedForResource(picked);
      const etaMin = Math.max(2, Math.round((distKm / speedKmh) * 60));
      const assignmentId = `asg-${crypto.randomUUID().slice(0, 8)}`;

      db.prepare(`
        INSERT INTO resource_assignments (
          id, incident_id, resource_id, assigned_by, assignment_status,
          distance_km, eta_minutes, notes, assigned_at, created_at
        ) VALUES (?, ?, ?, ?, 'Dispatched', ?, ?, ?, ?, ?)
      `).run(
        assignmentId,
        incidentId,
        picked.id,
        actor?.sub || null,
        distKm,
        etaMin,
        `Auto-dispatched ${spec.label} (${picked.unit_code}) [SIMULATED MOVEMENT — DEMO MODE]`,
        now,
        now,
      );

      db.prepare("UPDATE resources SET status = 'Deployed', updated_at = ? WHERE id = ?").run(now, picked.id);

      recordStatusHistory(db, {
        resourceId: picked.id,
        previousStatus: 'Available',
        newStatus: 'Deployed',
        userId: actor?.sub || null,
        reason: `Auto-dispatched to ${incident.incident_code} (${incident.category})`,
      });

      const dispatchId = createVehicleDispatchRecord(db, {
        assignmentId,
        incident,
        resource: picked,
        now,
      });

      logActivity(db, {
        actor,
        action: `${spec.key}_DISPATCHED`,
        entityType: 'vehicle_dispatch',
        entityId: dispatchId,
        details: {
          incidentId: incident.id,
          incidentCode: incident.incident_code,
          unitCode: picked.unit_code,
          vehicleType: spec.label,
          distanceKm: distKm,
          etaMinutes: etaMin,
          message: `${spec.label} ${picked.unit_code} dispatched to ${incident.incident_code}`,
        },
      });

      dispatched.push({
        dispatchId,
        assignmentId,
        resourceId: picked.id,
        unitCode: picked.unit_code,
        label: spec.label,
        distanceKm: distKm,
        etaMinutes: etaMin,
      });
    }

    syncIncidentRequirements(db, incidentId);

    if (dispatched.length > 0 && ['REPORTED', 'UNDER_REVIEW', 'VERIFIED'].includes(incident.status)) {
      db.prepare("UPDATE incidents SET status = 'DISPATCHED', updated_at = ? WHERE id = ?").run(now, incidentId);
      const summary = dispatched.map((d) => `${d.unitCode} (${d.label})`).join(', ');
      db.prepare(`
        INSERT INTO incident_updates (id, incident_id, status, note, actor_id, actor_role, created_at)
        VALUES (?, ?, 'DISPATCHED', ?, ?, ?, ?)
      `).run(
        `upd-${crypto.randomUUID().slice(0, 8)}`,
        incidentId,
        `Automatic dispatch: ${summary}. Simulated route tracking active.`,
        actor?.sub || null,
        actor?.role || 'system',
        now,
      );
    }

    if (shortages.length > 0) {
      logActivity(db, {
        actor,
        action: 'AUTO_DISPATCH_SHORTAGE',
        entityType: 'incident',
        entityId: incidentId,
        details: {
          incidentCode: incident.incident_code,
          missingUnits: shortages.map((s) => s.label),
          message: `Shortage detected for ${incident.incident_code}: missing ${shortages.map((s) => s.label).join(', ')}`,
        },
      });
    }

    return { dispatched, shortages };
  });
}

export function listVehicleDispatches(db, { incidentIds = null } = {}) {
  const rows = db
    .prepare(`
      SELECT vd.*,
             r.unit_code, r.name AS resource_name, r.category, r.type AS resource_type, r.station_name,
             i.incident_code, i.title AS incident_title, i.category AS incident_category, i.location_name AS incident_location
      FROM vehicle_dispatches vd
      JOIN resources r ON r.id = vd.resource_id
      JOIN incidents i ON i.id = vd.incident_id
      WHERE vd.vehicle_status != 'AVAILABLE'
      ORDER BY vd.dispatched_at DESC
    `)
    .all();

  const filtered = incidentIds ? rows.filter((row) => incidentIds.has(row.incident_id)) : rows;

  return filtered.map((row) => {
    let routeCoords = [];
    try {
      routeCoords = JSON.parse(row.route_json || '[]');
    } catch {
      routeCoords = [];
    }
    return {
      id: row.id,
      assignmentId: row.assignment_id,
      incidentId: row.incident_id,
      incidentCode: row.incident_code,
      incidentTitle: row.incident_title,
      incidentCategory: row.incident_category,
      incidentLocation: row.incident_location,
      resourceId: row.resource_id,
      unitCode: row.unit_code,
      resourceName: row.resource_name,
      category: row.category,
      resourceType: row.resource_type,
      vehicleRole: classifyVehicleRole(row),
      stationName: row.station_name,
      vehicleStatus: row.vehicle_status,
      baseLat: row.base_lat,
      baseLng: row.base_lng,
      currentLat: row.current_lat,
      currentLng: row.current_lng,
      destLat: row.dest_lat,
      destLng: row.dest_lng,
      headingDeg: row.heading_deg,
      routeCoords,
      routeIndex: row.route_index,
      totalDistanceKm: row.total_distance_km,
      remainingDistanceKm: row.remaining_distance_km,
      avgSpeedKmh: row.avg_speed_kmh,
      progressPct: row.progress_pct,
      simulatedEtaSeconds: row.simulated_eta_seconds,
      simulatedEtaMinutes: Math.max(0, Math.ceil((row.simulated_eta_seconds || 0) / 60)),
      isSimulatedMovement: true,
      simulationLabel: 'SIMULATED MOVEMENT — DEMO MODE',
      dispatchedAt: row.dispatched_at,
      enRouteAt: row.en_route_at,
      arrivedAt: row.arrived_at,
      onSceneAt: row.on_scene_at,
      updatedAt: row.updated_at,
    };
  });
}

function buildAmbientPatrolLoop(baseLat, baseLng, radiusDeg = 0.011, points = 24) {
  const coords = [];
  for (let i = 0; i < points; i++) {
    const theta = (i / points) * Math.PI * 2;
    const lat = Number((baseLat + Math.sin(theta) * radiusDeg * 0.85).toFixed(6));
    const lng = Number((baseLng + Math.cos(theta) * radiusDeg * 1.15).toFixed(6));
    coords.push([lat, lng]);
  }
  return coords;
}

export function listAmbientPatrols(db) {
  const candidates = db
    .prepare(`
      SELECT r.*
      FROM resources r
      WHERE r.status = 'Available'
        AND (r.category = 'Medical Resources' OR r.category = 'Fire and Rescue')
        AND NOT EXISTS (
          SELECT 1 FROM vehicle_dispatches vd
          WHERE vd.resource_id = r.id AND vd.vehicle_status != 'AVAILABLE'
        )
      ORDER BY r.id ASC
    `)
    .all();

  const ambulances = candidates.filter((r) => classifyVehicleRole(r) === 'AMBULANCE').slice(0, 2);
  const fireTrucks = candidates.filter((r) => classifyVehicleRole(r) === 'FIRE_ENGINE').slice(0, 2);
  const patrolUnits = [...ambulances, ...fireTrucks];

  return patrolUnits.map((r, unitIdx) => {
    const bLat = r.base_lat ?? r.lat;
    const bLng = r.base_lng ?? r.lng;
    const loop = buildAmbientPatrolLoop(bLat, bLng, 0.01 + unitIdx * 0.002, 24);
    const idx = (simulationRuntime.patrolTick + unitIdx * 6) % loop.length;
    const nextIdx = (idx + 1) % loop.length;
    const [currentLat, currentLng] = loop[idx];
    const [nextLat, nextLng] = loop[nextIdx];
    const headingDeg = calculateBearingDeg(currentLat, currentLng, nextLat, nextLng);
    const role = classifyVehicleRole(r);

    return {
      id: `patrol-${r.id}`,
      resourceId: r.id,
      unitCode: r.unit_code,
      resourceName: r.name,
      category: r.category,
      resourceType: r.type,
      vehicleRole: role,
      stationName: r.station_name,
      vehicleStatus: 'PATROL',
      baseLat: bLat,
      baseLng: bLng,
      currentLat,
      currentLng,
      headingDeg,
      routeCoords: loop,
      avgSpeedKmh: getAverageSpeedForResource(r),
      isSimulatedMovement: true,
      isAmbientPatrol: true,
      simulationLabel: 'AMBIENT PATROL — DEMO SHOW',
    };
  });
}

export function getSimulationState(db, { incidentIds = null } = {}) {
  return {
    paused: simulationRuntime.paused,
    demoModeLabel: 'SIMULATED MOVEMENT — DEMO MODE',
    speedMultiplier: simulationRuntime.demoSpeedScale,
    vehicleSpeedsKmh: VEHICLE_SPEEDS_KMH,
    dispatches: listVehicleDispatches(db, { incidentIds }),
    ambientPatrols: incidentIds ? [] : listAmbientPatrols(db),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Advances all active vehicle dispatches by one simulation tick.
 * Deterministic movement along precomputed routeCoords.
 */
export function stepSimulationTick(db) {
  if (simulationRuntime.paused) return { changed: false, transitionedIncidents: false };

  const activeRows = db
    .prepare(`
      SELECT vd.*, r.unit_code, r.category, r.type AS resource_type, i.incident_code, i.status AS incident_status
      FROM vehicle_dispatches vd
      JOIN resources r ON r.id = vd.resource_id
      JOIN incidents i ON i.id = vd.incident_id
      WHERE vd.vehicle_status != 'AVAILABLE'
    `)
    .all();

  if (activeRows.length === 0) {
    return { changed: false, transitionedIncidents: false };
  }

  const now = new Date().toISOString();
  let changed = false;
  let transitionedIncidents = false;

  withTransaction(db, () => {
    for (const row of activeRows) {
      let route = [];
      try {
        route = JSON.parse(row.route_json || '[]');
      } catch {
        route = [];
      }

      if (route.length < 2) continue;

      if (row.vehicle_status === 'DISPATCHED') {
        db.prepare(`
          UPDATE vehicle_dispatches
          SET vehicle_status = 'EN_ROUTE', en_route_at = ?, updated_at = ?
          WHERE id = ?
        `).run(now, now, row.id);
        if (row.assignment_id) {
          db.prepare("UPDATE resource_assignments SET assignment_status = 'Responding' WHERE id = ?").run(row.assignment_id);
        }
        logActivity(db, {
          actor: { email: 'dispatch-sim', role: 'system' },
          action: 'VEHICLE_EN_ROUTE',
          entityType: 'vehicle_dispatch',
          entityId: row.id,
          details: {
            incidentId: row.incident_id,
            incidentCode: row.incident_code,
            unitCode: row.unit_code,
            message: `${row.unit_code} started moving toward ${row.incident_code}`,
          },
        });
        changed = true;
        transitionedIncidents = true;
        continue;
      }

      if (row.vehicle_status === 'EN_ROUTE') {
        const nextIdx = Math.min(route.length - 1, row.route_index + 1);
        const [nextLat, nextLng] = route[nextIdx];
        const prevPt = route[Math.max(0, nextIdx - 1)];
        const headingDeg =
          nextIdx > 0 ? calculateBearingDeg(prevPt[0], prevPt[1], nextLat, nextLng) : row.heading_deg;

        const progressRatio = nextIdx / (route.length - 1);
        const progressPct = Math.round(progressRatio * 100);
        const remainingDistanceKm = Number(Math.max(0, row.total_distance_km * (1 - progressRatio)).toFixed(2));
        const simulatedEtaSeconds = computeSimulatedEtaSeconds(remainingDistanceKm, row.avg_speed_kmh);
        const etaMinutes = Math.max(0, Math.ceil(simulatedEtaSeconds / 60));

        let approachingLogged = row.approaching_logged;
        if (progressPct >= 75 && progressPct < 100 && !approachingLogged) {
          approachingLogged = 1;
          logActivity(db, {
            actor: { email: 'dispatch-sim', role: 'system' },
            action: 'VEHICLE_APPROACHING',
            entityType: 'vehicle_dispatch',
            entityId: row.id,
            details: {
              incidentId: row.incident_id,
              incidentCode: row.incident_code,
              unitCode: row.unit_code,
              remainingDistanceKm,
              message: `${row.unit_code} approaching ${row.incident_code} (${remainingDistanceKm} km remaining)`,
            },
          });
        }

        if (nextIdx >= route.length - 1) {
          db.prepare(`
            UPDATE vehicle_dispatches
            SET vehicle_status = 'ARRIVED', route_index = ?, current_lat = ?, current_lng = ?,
                heading_deg = ?, remaining_distance_km = 0, progress_pct = 100,
                simulated_eta_seconds = 0, arrived_ticks = 0, approaching_logged = ?, arrived_at = ?, updated_at = ?
            WHERE id = ?
          `).run(nextIdx, nextLat, nextLng, headingDeg, approachingLogged, now, now, row.id);

          db.prepare("UPDATE resources SET status = 'On Scene', lat = ?, lng = ?, updated_at = ? WHERE id = ?").run(
            nextLat,
            nextLng,
            now,
            row.resource_id,
          );
          if (row.assignment_id) {
            db.prepare("UPDATE resource_assignments SET assignment_status = 'On Scene', distance_km = 0, eta_minutes = 0 WHERE id = ?").run(
              row.assignment_id,
            );
          }

          logActivity(db, {
            actor: { email: 'dispatch-sim', role: 'system' },
            action: 'VEHICLE_ARRIVED',
            entityType: 'vehicle_dispatch',
            entityId: row.id,
            details: {
              incidentId: row.incident_id,
              incidentCode: row.incident_code,
              unitCode: row.unit_code,
              message: `${row.unit_code} arrived at ${row.incident_code}`,
            },
          });
          transitionedIncidents = true;
        } else {
          db.prepare(`
            UPDATE vehicle_dispatches
            SET route_index = ?, current_lat = ?, current_lng = ?, heading_deg = ?,
                remaining_distance_km = ?, progress_pct = ?, simulated_eta_seconds = ?,
                approaching_logged = ?, updated_at = ?
            WHERE id = ?
          `).run(
            nextIdx,
            nextLat,
            nextLng,
            headingDeg,
            remainingDistanceKm,
            progressPct,
            simulatedEtaSeconds,
            approachingLogged,
            now,
            row.id,
          );

          db.prepare('UPDATE resources SET lat = ?, lng = ?, updated_at = ? WHERE id = ?').run(
            nextLat,
            nextLng,
            now,
            row.resource_id,
          );
          if (row.assignment_id) {
            db.prepare('UPDATE resource_assignments SET distance_km = ?, eta_minutes = ? WHERE id = ?').run(
              remainingDistanceKm,
              etaMinutes,
              row.assignment_id,
            );
          }
        }
        changed = true;
        continue;
      }

      if (row.vehicle_status === 'ARRIVED') {
        const nextWait = (row.arrived_ticks || 0) + 1;
        if (nextWait >= simulationRuntime.onSceneDelayTicks) {
          db.prepare(`
            UPDATE vehicle_dispatches
            SET vehicle_status = 'ON_SCENE', arrived_ticks = ?, on_scene_at = ?, updated_at = ?
            WHERE id = ?
          `).run(nextWait, now, now, row.id);

          if (row.incident_status === 'DISPATCHED') {
            db.prepare("UPDATE incidents SET status = 'RESPONDING', updated_at = ? WHERE id = ?").run(
              now,
              row.incident_id,
            );
            db.prepare(`
              INSERT INTO incident_updates (id, incident_id, status, note, actor_role, created_at)
              VALUES (?, ?, 'RESPONDING', ?, 'system', ?)
            `).run(
              `upd-${crypto.randomUUID().slice(0, 8)}`,
              row.incident_id,
              `${row.unit_code} on scene; emergency response underway.`,
              now,
            );
          }

          logActivity(db, {
            actor: { email: 'dispatch-sim', role: 'system' },
            action: 'UNIT_ON_SCENE',
            entityType: 'vehicle_dispatch',
            entityId: row.id,
            details: {
              incidentId: row.incident_id,
              incidentCode: row.incident_code,
              unitCode: row.unit_code,
              message: `${row.unit_code} marked On Scene at ${row.incident_code}`,
            },
          });
          changed = true;
          transitionedIncidents = true;
        } else {
          db.prepare('UPDATE vehicle_dispatches SET arrived_ticks = ?, updated_at = ? WHERE id = ?').run(
            nextWait,
            now,
            row.id,
          );
        }
      }
    }
  });

  return { changed, transitionedIncidents };
}

export function startCentralSimulationLoop() {
  if (simulationRuntime.intervalId) return;
  simulationRuntime.intervalId = setInterval(() => {
    try {
      const db = getDb();
      const { changed, transitionedIncidents } = stepSimulationTick(db);
      if (!simulationRuntime.paused) {
        simulationRuntime.patrolTick = (simulationRuntime.patrolTick + 1) % 2400;
      }
      const state = getSimulationState(db);
      if (changed || (!simulationRuntime.paused && state.ambientPatrols.length > 0)) {
        broadcastEvent('simulation:tick', state);
        if (transitionedIncidents) {
          broadcastEvent('incident:updated', { source: 'simulation' });
          broadcastEvent('resource:updated', { source: 'simulation' });
        }
      }
    } catch (err) {
      console.error('[dispatch-simulation error]', err);
    }
  }, simulationRuntime.tickIntervalMs);
  // Don't block test runner exit
  if (typeof simulationRuntime.intervalId.unref === 'function') {
    simulationRuntime.intervalId.unref();
  }
}

export function stopCentralSimulationLoop() {
  if (simulationRuntime.intervalId) {
    clearInterval(simulationRuntime.intervalId);
    simulationRuntime.intervalId = null;
  }
}

export function pauseSimulation() {
  simulationRuntime.paused = true;
  return { paused: true };
}

export function resumeSimulation() {
  simulationRuntime.paused = false;
  return { paused: false };
}

export function completeActiveDispatches(db, user) {
  return withTransaction(db, () => {
    const now = new Date().toISOString();
    const active = db
      .prepare(`
        SELECT vd.*, r.unit_code, r.status AS resource_status, r.base_lat, r.base_lng, i.incident_code
        FROM vehicle_dispatches vd
        JOIN resources r ON r.id = vd.resource_id
        JOIN incidents i ON i.id = vd.incident_id
        WHERE vd.vehicle_status != 'AVAILABLE'
      `)
      .all();

    const affectedIncidentIds = new Set();
    for (const d of active) {
      affectedIncidentIds.add(d.incident_id);
      db.prepare(`
        UPDATE vehicle_dispatches
        SET vehicle_status = 'AVAILABLE', completed_at = ?, updated_at = ?
        WHERE id = ?
      `).run(now, now, d.id);

      if (d.assignment_id) {
        db.prepare(
          "UPDATE resource_assignments SET assignment_status = 'Released', released_at = ? WHERE id = ?",
        ).run(now, d.assignment_id);
      }

      const bLat = d.base_lat ?? d.current_lat;
      const bLng = d.base_lng ?? d.current_lng;
      db.prepare("UPDATE resources SET status = 'Available', lat = ?, lng = ?, updated_at = ? WHERE id = ?").run(
        bLat,
        bLng,
        now,
        d.resource_id,
      );

      recordStatusHistory(db, {
        resourceId: d.resource_id,
        previousStatus: d.resource_status,
        newStatus: 'Available',
        userId: user?.sub || null,
        reason: `Completed simulated dispatch for ${d.incident_code}`,
      });
    }

    for (const incId of affectedIncidentIds) {
      syncIncidentRequirements(db, incId);
    }

    logActivity(db, {
      actor: user,
      action: 'SIMULATED_DISPATCHES_COMPLETED',
      entityType: 'simulation',
      entityId: 'dispatch-sim',
      details: {
        completedCount: active.length,
        message: `Completed ${active.length} active simulated vehicle dispatches and returned units to base.`,
      },
    });

    return { completedCount: active.length };
  });
}

export function advanceVehicleDispatchStatus(db, dispatchId, targetStatus, user) {
  return withTransaction(db, () => {
    const row = db
      .prepare(`
        SELECT vd.*, r.unit_code, r.status AS resource_status, r.base_lat, r.base_lng, i.incident_code
        FROM vehicle_dispatches vd
        JOIN resources r ON r.id = vd.resource_id
        JOIN incidents i ON i.id = vd.incident_id
        WHERE vd.id = ?
      `)
      .get(dispatchId);

    if (!row) {
      const err = new Error('Dispatch record not found.');
      err.status = 404;
      throw err;
    }

    const now = new Date().toISOString();
    if (targetStatus === 'ON_SCENE') {
      db.prepare(`
        UPDATE vehicle_dispatches
        SET vehicle_status = 'ON_SCENE', current_lat = dest_lat, current_lng = dest_lng,
            progress_pct = 100, remaining_distance_km = 0, simulated_eta_seconds = 0,
            arrived_at = COALESCE(arrived_at, ?), on_scene_at = ?, updated_at = ?
        WHERE id = ?
      `).run(now, now, now, row.id);
      db.prepare("UPDATE resources SET status = 'On Scene', lat = ?, lng = ?, updated_at = ? WHERE id = ?").run(
        row.dest_lat,
        row.dest_lng,
        now,
        row.resource_id,
      );
      if (row.assignment_id) {
        db.prepare("UPDATE resource_assignments SET assignment_status = 'On Scene', distance_km = 0, eta_minutes = 0 WHERE id = ?").run(
          row.assignment_id,
        );
      }
      logActivity(db, {
        actor: user,
        action: 'UNIT_ON_SCENE',
        entityType: 'vehicle_dispatch',
        entityId: row.id,
        details: {
          incidentId: row.incident_id,
          incidentCode: row.incident_code,
          unitCode: row.unit_code,
          message: `${row.unit_code} marked On Scene at ${row.incident_code} by commander`,
        },
      });
      return { ok: true, vehicleStatus: 'ON_SCENE' };
    }

    if (targetStatus === 'AVAILABLE') {
      db.prepare(`
        UPDATE vehicle_dispatches
        SET vehicle_status = 'AVAILABLE', completed_at = ?, updated_at = ?
        WHERE id = ?
      `).run(now, now, row.id);
      if (row.assignment_id) {
        db.prepare("UPDATE resource_assignments SET assignment_status = 'Released', released_at = ? WHERE id = ?").run(
          now,
          row.assignment_id,
        );
      }
      const bLat = row.base_lat ?? row.current_lat;
      const bLng = row.base_lng ?? row.current_lng;
      db.prepare("UPDATE resources SET status = 'Available', lat = ?, lng = ?, updated_at = ? WHERE id = ?").run(
        bLat,
        bLng,
        now,
        row.resource_id,
      );
      syncIncidentRequirements(db, row.incident_id);
      recordStatusHistory(db, {
        resourceId: row.resource_id,
        previousStatus: row.resource_status,
        newStatus: 'Available',
        userId: user?.sub || null,
        reason: `Released from ${row.incident_code} and returned to base`,
      });
      logActivity(db, {
        actor: user,
        action: 'UNIT_RETURNED_AVAILABLE',
        entityType: 'vehicle_dispatch',
        entityId: row.id,
        details: {
          incidentId: row.incident_id,
          incidentCode: row.incident_code,
          unitCode: row.unit_code,
          message: `${row.unit_code} completed ${row.incident_code} response and returned AVAILABLE`,
        },
      });
      return { ok: true, vehicleStatus: 'AVAILABLE' };
    }

    const err = new Error('Unsupported target status transition.');
    err.status = 400;
    throw err;
  });
}

export async function createDemoIncidentAndAutoDispatch(db, categoryKey, user) {
  const tpl = DEMO_INCIDENT_TEMPLATES[categoryKey];
  if (!tpl) {
    const err = new Error(`Unsupported demo incident category: ${categoryKey}`);
    err.status = 400;
    throw err;
  }

  const now = new Date().toISOString();
  const id = `inc-${crypto.randomUUID().slice(0, 8)}`;
  const existingCodes = db.prepare('SELECT incident_code FROM incidents').all();
  const maxCode = existingCodes.reduce((max, row) => {
    const num = Number.parseInt(String(row.incident_code).replace(/\D/g, ''), 10);
    return Number.isNaN(num) ? max : Math.max(max, num);
  }, 100);
  const incidentCode = `INC-${maxCode + 1}`;
  const countRow = { count: existingCodes.length };

  // Slight deterministic jitter so repeated demos in the same category don't overlap identically
  const offset = ((Number(countRow?.count || 0) % 5) - 2) * 0.0022;
  const lat = Number((tpl.lat + offset).toFixed(5));
  const lng = Number((tpl.lng - offset).toFixed(5));

  const payloadHash = computeAssessmentPayloadHash(
    {
      category: tpl.category,
      title: tpl.title,
      description: tpl.description,
      injuries_count: tpl.injuriesCount,
      affected_count: tpl.affectedCount,
      trapped_count: tpl.trappedCount,
      nearby_infrastructure: tpl.nearbyInfrastructure,
      location_name: tpl.locationName,
      lat,
      lng,
    },
    0,
  );

  db.prepare(`
    INSERT INTO incidents (
      id, incident_code, reporter_id, category, title, description,
      citizen_severity, injuries_count, affected_count, trapped_count,
      nearby_infrastructure, location_name, lat, lng, status, payload_hash, is_demo, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'REPORTED', ?, 1, ?, ?)
  `).run(
    id,
    incidentCode,
    user?.sub || null,
    tpl.category,
    tpl.title,
    tpl.description,
    tpl.citizenSeverity,
    tpl.injuriesCount,
    tpl.affectedCount,
    tpl.trappedCount,
    tpl.nearbyInfrastructure,
    tpl.locationName,
    lat,
    lng,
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
    'Simulated demo incident reported from EOC Demo Control Panel',
    user?.sub || null,
    user?.role || 'admin',
    now,
  );

  logActivity(db, {
    actor: user,
    action: 'INCIDENT_REPORTED',
    entityType: 'incident',
    entityId: id,
    details: {
      incidentCode,
      category: tpl.category,
      location: tpl.locationName,
      message: `${incidentCode} (${tpl.category}) reported at ${tpl.locationName}`,
    },
  });

  const incidentRow = db.prepare('SELECT * FROM incidents WHERE id = ?').get(id);
  const assessment = await assessIncidentThreat(db, incidentRow);

  db.prepare(`
    INSERT INTO incident_assessments (
      id, incident_id, threat_level, threat_score, confidence, incident_category,
      risk_factors_json, reasoning, missing_info_json, recommended_actions_json,
      requires_human_review, model_source, is_fallback, payload_hash, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    `asmt-${crypto.randomUUID().slice(0, 8)}`,
    id,
    assessment.threat_level,
    assessment.threat_score,
    assessment.confidence,
    assessment.incident_category,
    JSON.stringify(assessment.risk_factors || []),
    assessment.reasoning,
    JSON.stringify(assessment.missing_info || []),
    JSON.stringify(assessment.recommended_actions || []),
    assessment.requires_human_review ? 1 : 0,
    assessment.model_source || 'deterministic-rules',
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

  const autoDispatch = autoDispatchForIncident(db, id, user);

  return {
    incidentId: id,
    incidentCode,
    assessment,
    autoDispatch,
  };
}
