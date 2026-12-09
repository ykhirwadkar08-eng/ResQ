import crypto from 'node:crypto';
import { logActivity } from '../repositories/crisisRepo.js';
import { syncIncidentRequirements, withTransaction } from './resourceService.js';
import { resumeSimulation } from './dispatchSimulationEngine.js';

/**
 * Sets up the controlled Phase 2 S.H.I.E.L.D. Simulation Mode scenario:
 * - AMB-01 (Ambulance) -> Deployed to INC-101 (Medium Road Accident, req: 1 Medical Resources)
 * - AMB-02 (Ambulance) -> Unavailable (so 0 suitable ambulances are available)
 * - FT-03  (Fire Engine) -> Deployed to INC-102 (High Building Fire, req: 1 Fire and Rescue)
 * - FR-02  (Rescue Unit) -> Available
 * All other active incidents/assignments are cleared or resolved so the scenario starts clean.
 */
export function resetSimulationScenario(db, user) {
  return withTransaction(db, () => {
    const now = new Date().toISOString();

    // Release all active assignments and remove previous simulated INC-204 if present
    db.prepare("UPDATE resource_assignments SET assignment_status = 'Released', released_at = ? WHERE assignment_status != 'Released'").run(now);
    db.prepare('DELETE FROM vehicle_dispatches').run();
    db.prepare('UPDATE resources SET lat = COALESCE(base_lat, lat), lng = COALESCE(base_lng, lng)').run();
    resumeSimulation();
    db.prepare("DELETE FROM incidents WHERE incident_code = 'INC-204'").run();
    db.prepare("DELETE FROM resource_requirements").run();

    // Resolve other active non-scenario incidents so Threat & Shortages reflect the controlled scenario cleanly
    db.prepare("UPDATE incidents SET status = 'RESOLVED', updated_at = ? WHERE incident_code NOT IN ('INC-101', 'INC-102', 'INC-105') AND status NOT IN ('RESOLVED', 'REJECTED')").run(now);

    // Configure INC-101: Road Accident (Medium Priority, Medium Threat)
    db.prepare(`
      UPDATE incidents
      SET category = 'Accident',
          title = 'Road Accident at Karve Nagar Junction',
          description = 'Two-car collision blocking westbound lane. One commuter with moderate leg injury.',
          citizen_severity = 'Medium',
          admin_verified_severity = 'MEDIUM',
          injuries_count = 1,
          affected_count = 2,
          trapped_count = 0,
          location_name = 'Kothrud, Pune',
          status = 'DISPATCHED',
          updated_at = ?
      WHERE id = 'inc-101'
    `).run(now);

    // Configure INC-102: Building Fire (High Priority, High Threat)
    db.prepare(`
      UPDATE incidents
      SET category = 'Fire',
          title = 'Building Fire at Phase 2 Commercial Block',
          description = 'Electrical shaft fire on second floor; fire suppression actively underway.',
          citizen_severity = 'High',
          admin_verified_severity = 'HIGH',
          injuries_count = 0,
          affected_count = 18,
          trapped_count = 0,
          location_name = 'Hinjewadi IT Park, Pune',
          status = 'DISPATCHED',
          updated_at = ?
      WHERE id = 'inc-102'
    `).run(now);

    // Ensure all other Medical Resources are Unavailable except AMB-01 (Deployed) so 0 ambulances are available
    db.prepare("UPDATE resources SET status = 'Unavailable', updated_at = ? WHERE category = 'Medical Resources'").run(now);
    db.prepare("UPDATE resources SET status = 'Deployed', updated_at = ? WHERE id = 'res-1'").run(now);
    db.prepare("UPDATE resources SET status = 'Unavailable', updated_at = ? WHERE id = 'res-2'").run(now);

    // Ensure FT-03 (res-6) is Deployed to INC-102, and FR-02 / Rescue Squad (res-7) is Available
    db.prepare("UPDATE resources SET status = 'Deployed', updated_at = ? WHERE id = 'res-6'").run(now);
    db.prepare("UPDATE resources SET status = 'Available', updated_at = ? WHERE id = 'res-7'").run(now);

    // Create active assignments: AMB-01 -> INC-101, FT-03 -> INC-102
    db.prepare(`
      INSERT INTO resource_assignments (id, incident_id, resource_id, assigned_by, assignment_status, distance_km, eta_minutes, notes, assigned_at, created_at)
      VALUES (?, 'inc-101', 'res-1', ?, 'On Scene', 2.4, 6, 'Simulation: AMB-01 assigned to INC-101', ?, ?)
    `).run(`asg-${crypto.randomUUID().slice(0, 8)}`, user.sub, now, now);

    db.prepare(`
      INSERT INTO resource_assignments (id, incident_id, resource_id, assigned_by, assignment_status, distance_km, eta_minutes, notes, assigned_at, created_at)
      VALUES (?, 'inc-102', 'res-6', ?, 'On Scene', 3.1, 8, 'Simulation: FT-03 assigned to INC-102', ?, ?)
    `).run(`asg-${crypto.randomUUID().slice(0, 8)}`, user.sub, now, now);

    // Set requirements: INC-101 needs 1 Medical Resources; INC-102 needs 1 Fire and Rescue
    db.prepare(`
      INSERT INTO resource_requirements (id, incident_id, resource_category, required_quantity, assigned_quantity, shortage_quantity, created_at, updated_at)
      VALUES (?, 'inc-101', 'Medical Resources', 1, 1, 0, ?, ?)
    `).run(`req-${crypto.randomUUID().slice(0, 8)}`, now, now);

    db.prepare(`
      INSERT INTO resource_requirements (id, incident_id, resource_category, required_quantity, assigned_quantity, shortage_quantity, created_at, updated_at)
      VALUES (?, 'inc-102', 'Fire and Rescue', 1, 1, 0, ?, ?)
    `).run(`req-${crypto.randomUUID().slice(0, 8)}`, now, now);

    syncIncidentRequirements(db, 'inc-101');
    syncIncidentRequirements(db, 'inc-102');

    logActivity(db, {
      actor: user,
      action: 'SIMULATION_INITIALIZED',
      entityType: 'simulation',
      entityId: 'sim-scenario-1',
      details: {
        message: 'Simulation scenario reset: AMB-01 -> INC-101 (Medium), FT-03 -> INC-102 (High), 0 Ambulances available.',
      },
    });

    return { ok: true };
  });
}

/**
 * Spawns INC-204 (Critical Medical Emergency) requiring 1 Medical Resources (Ambulance) with 0 assigned.
 */
export function simulateCriticalIncidentScenario(db, user) {
  return withTransaction(db, () => {
    const now = new Date().toISOString();
    const existing204 = db.prepare("SELECT id FROM incidents WHERE incident_code = 'INC-204'").get();
    if (existing204) {
      db.prepare("DELETE FROM incidents WHERE id = ?").run(existing204.id);
    }

    const incId = 'inc-204';
    db.prepare(`
      INSERT INTO incidents (
        id, incident_code, reporter_id, category, title, description,
        citizen_severity, admin_verified_severity, injuries_count, affected_count, trapped_count,
        nearby_infrastructure, location_name, lat, lng, status, admin_notes, verified_by, is_demo, created_at, updated_at
      ) VALUES (?, 'INC-204', NULL, 'Medical', 'Critical Medical Emergency',
        'Acute multi-patient cardiac & trauma emergency at Pune Railway Junction. Immediate ALS ambulance required.',
        'Critical', 'CRITICAL', 3, 5, 0, 'Pune Junction Transit Hub', 'Shivajinagar, Pune', 18.5285, 73.8744,
        'VERIFIED', 'Simulated critical incident for Phase 2 reallocation workflow.', ?, 1, ?, ?)
    `).run(incId, user.sub, now, now);

    db.prepare(`
      INSERT INTO incident_assessments (
        id, incident_id, threat_level, threat_score, confidence, incident_category,
        risk_factors_json, reasoning, missing_info_json, recommended_actions_json,
        requires_human_review, model_source, is_fallback, created_at
      ) VALUES (?, ?, 'CRITICAL', 94, 0.95, 'MEDICAL', ?, ?, '[]', ?, 1, 'simulation-scenario', 0, ?)
    `).run(
      `asmt-${crypto.randomUUID().slice(0, 8)}`,
      incId,
      JSON.stringify(['Life-threatening cardiac/trauma emergency', '3 reported casualties', '0 ambulances currently available']),
      'Simulated critical medical emergency requires immediate ALS ambulance dispatch.',
      JSON.stringify(['Evaluate ambulance reallocation from lower-priority incidents']),
      now,
    );

    db.prepare(`
      INSERT INTO incident_updates (id, incident_id, status, note, actor_id, actor_role, created_at)
      VALUES (?, ?, 'REPORTED', 'Simulated critical medical SOS received', ?, ?, ?),
             (?, ?, 'VERIFIED', 'Verified for immediate ambulance dispatch', ?, ?, ?)
    `).run(
      `upd-${crypto.randomUUID().slice(0, 8)}`,
      incId,
      user.sub,
      user.role,
      now,
      `upd-${crypto.randomUUID().slice(0, 8)}`,
      incId,
      user.sub,
      user.role,
      now,
    );

    db.prepare(`
      INSERT INTO resource_requirements (id, incident_id, resource_category, required_quantity, assigned_quantity, shortage_quantity, created_at, updated_at)
      VALUES (?, ?, 'Medical Resources', 1, 0, 1, ?, ?)
    `).run(`req-${crypto.randomUUID().slice(0, 8)}`, incId, now, now);

    logActivity(db, {
      actor: user,
      action: 'SIMULATION_CRITICAL_INCIDENT',
      entityType: 'incident',
      entityId: incId,
      details: {
        incidentCode: 'INC-204',
        title: 'Critical Medical Emergency',
        required: '1 Medical Resources (Ambulance)',
      },
    });

    return { incidentId: incId, incidentCode: 'INC-204' };
  });
}
