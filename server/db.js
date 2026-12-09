import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import { computeAssessmentPayloadHash } from './ai/threatEngine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');

let dbInstance = null;

export function getDb(customPath = null) {
  if (dbInstance && !customPath) return dbInstance;
  const dbPath = customPath || process.env.RESQ_DB_PATH || path.join(DATA_DIR, 'resq.db');
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');
  initSchema(db);
  seedIfEmpty(db);
  seedExpandedFleet(db);
  db.exec('UPDATE resources SET base_lat = lat, base_lng = lng WHERE base_lat IS NULL OR base_lng IS NULL;');
  if (!customPath) {
    dbInstance = db;
  }
  return db;
}

export function resetDbInstanceForTest() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      phone TEXT,
      role TEXT NOT NULL DEFAULT 'citizen' CHECK (role IN ('citizen', 'admin', 'dispatcher')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS incidents (
      id TEXT PRIMARY KEY,
      incident_code TEXT UNIQUE NOT NULL,
      reporter_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      reporter_session_id TEXT,
      category TEXT NOT NULL CHECK (category IN ('Fire', 'Flood', 'Medical', 'Accident', 'Other')),
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      citizen_severity TEXT CHECK (citizen_severity IN ('Low', 'Medium', 'High', 'Critical')),
      admin_verified_severity TEXT CHECK (admin_verified_severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
      injuries_count INTEGER NOT NULL DEFAULT 0,
      affected_count INTEGER NOT NULL DEFAULT 0,
      trapped_count INTEGER NOT NULL DEFAULT 0,
      nearby_infrastructure TEXT NOT NULL DEFAULT '',
      location_name TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      photo_url TEXT,
      status TEXT NOT NULL DEFAULT 'REPORTED' CHECK (
        status IN ('REPORTED', 'UNDER_REVIEW', 'VERIFIED', 'DISPATCHED', 'RESPONDING', 'RESOLVED', 'REJECTED')
      ),
      admin_notes TEXT NOT NULL DEFAULT '',
      rejection_reason TEXT,
      verified_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      dedupe_hash TEXT,
      payload_hash TEXT,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS incident_assessments (
      id TEXT PRIMARY KEY,
      incident_id TEXT NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
      threat_level TEXT NOT NULL CHECK (threat_level IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
      threat_score INTEGER NOT NULL CHECK (threat_score >= 0 AND threat_score <= 100),
      confidence REAL NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
      incident_category TEXT NOT NULL,
      risk_factors_json TEXT NOT NULL DEFAULT '[]',
      reasoning TEXT NOT NULL,
      missing_info_json TEXT NOT NULL DEFAULT '[]',
      recommended_actions_json TEXT NOT NULL DEFAULT '[]',
      requires_human_review INTEGER NOT NULL DEFAULT 1,
      model_source TEXT NOT NULL DEFAULT 'deterministic-rules',
      is_fallback INTEGER NOT NULL DEFAULT 0,
      payload_hash TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS incident_updates (
      id TEXT PRIMARY KEY,
      incident_id TEXT NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      actor_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      actor_role TEXT NOT NULL DEFAULT 'system',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS resources (
      id TEXT PRIMARY KEY,
      unit_code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'Medical Resources',
      type TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
      station_name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Available' CHECK (
        status IN ('Available', 'Reserved', 'Deployed', 'On Scene', 'Returning', 'Unavailable')
      ),
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      base_lat REAL,
      base_lng REAL,
      contact TEXT,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS response_teams (
      id TEXT PRIMARY KEY,
      team_code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      specialty TEXT NOT NULL,
      lead_name TEXT NOT NULL,
      member_count INTEGER NOT NULL DEFAULT 4,
      status TEXT NOT NULL DEFAULT 'Available' CHECK (status IN ('Available', 'Assigned', 'Responding', 'Off Duty')),
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS volunteers (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      phone TEXT,
      skills_json TEXT NOT NULL DEFAULT '[]',
      certifications_json TEXT NOT NULL DEFAULT '[]',
      availability TEXT NOT NULL DEFAULT 'Available' CHECK (availability IN ('Available', 'Assigned', 'Unavailable')),
      approx_location TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS resource_assignments (
      id TEXT PRIMARY KEY,
      incident_id TEXT NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
      resource_id TEXT REFERENCES resources(id) ON DELETE SET NULL,
      team_id TEXT REFERENCES response_teams(id) ON DELETE SET NULL,
      volunteer_id TEXT REFERENCES volunteers(id) ON DELETE SET NULL,
      assigned_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      assignment_status TEXT NOT NULL DEFAULT 'Dispatched' CHECK (
        assignment_status IN ('Reserved', 'Dispatched', 'Responding', 'On Scene', 'Returning', 'Released')
      ),
      distance_km REAL,
      eta_minutes INTEGER,
      notes TEXT NOT NULL DEFAULT '',
      assigned_at TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      released_at TEXT
    );

    CREATE TABLE IF NOT EXISTS resource_status_history (
      id TEXT PRIMARY KEY,
      resource_id TEXT NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
      previous_status TEXT,
      new_status TEXT NOT NULL,
      changed_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      reason TEXT NOT NULL DEFAULT '',
      changed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS resource_requirements (
      id TEXT PRIMARY KEY,
      incident_id TEXT NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
      resource_category TEXT NOT NULL,
      required_quantity INTEGER NOT NULL CHECK (required_quantity >= 0),
      assigned_quantity INTEGER NOT NULL DEFAULT 0,
      shortage_quantity INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(incident_id, resource_category)
    );

    CREATE TABLE IF NOT EXISTS shelters (
      id TEXT PRIMARY KEY,
      shelter_code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      address TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      total_capacity INTEGER NOT NULL CHECK (total_capacity >= 0),
      current_occupancy INTEGER NOT NULL DEFAULT 0 CHECK (current_occupancy >= 0),
      facilities_json TEXT NOT NULL DEFAULT '[]',
      contact TEXT NOT NULL,
      availability_status TEXT NOT NULL DEFAULT 'open' CHECK (
        availability_status IN ('open', 'full', 'unsafe', 'unavailable')
      ),
      is_demo INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS emergency_alerts (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      severity TEXT NOT NULL CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
      alert_type TEXT NOT NULL DEFAULT 'announcement',
      target_area TEXT NOT NULL,
      center_lat REAL NOT NULL,
      center_lng REAL NOT NULL,
      radius_km REAL NOT NULL DEFAULT 5,
      channels_json TEXT NOT NULL DEFAULT '["in_app"]',
      delivery_status_json TEXT NOT NULL DEFAULT '{}',
      incident_id TEXT REFERENCES incidents(id) ON DELETE SET NULL,
      created_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      actor_email TEXT,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS vehicle_dispatches (
      id TEXT PRIMARY KEY,
      assignment_id TEXT REFERENCES resource_assignments(id) ON DELETE CASCADE,
      incident_id TEXT NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
      resource_id TEXT NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
      vehicle_status TEXT NOT NULL DEFAULT 'DISPATCHED' CHECK (
        vehicle_status IN ('DISPATCHED', 'EN_ROUTE', 'ARRIVED', 'ON_SCENE', 'AVAILABLE')
      ),
      base_lat REAL NOT NULL,
      base_lng REAL NOT NULL,
      current_lat REAL NOT NULL,
      current_lng REAL NOT NULL,
      dest_lat REAL NOT NULL,
      dest_lng REAL NOT NULL,
      heading_deg REAL NOT NULL DEFAULT 0,
      route_json TEXT NOT NULL DEFAULT '[]',
      route_index INTEGER NOT NULL DEFAULT 0,
      total_distance_km REAL NOT NULL DEFAULT 0,
      remaining_distance_km REAL NOT NULL DEFAULT 0,
      avg_speed_kmh REAL NOT NULL DEFAULT 50,
      progress_pct INTEGER NOT NULL DEFAULT 0,
      simulated_eta_seconds INTEGER NOT NULL DEFAULT 0,
      arrived_ticks INTEGER NOT NULL DEFAULT 0,
      approaching_logged INTEGER NOT NULL DEFAULT 0,
      dispatched_at TEXT NOT NULL,
      en_route_at TEXT,
      arrived_at TEXT,
      on_scene_at TEXT,
      completed_at TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_incidents_status_created ON incidents(status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_incidents_reporter ON incidents(reporter_id);
    CREATE INDEX IF NOT EXISTS idx_incidents_dedupe ON incidents(dedupe_hash, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_assessments_incident ON incident_assessments(incident_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_updates_incident ON incident_updates(incident_id, created_at ASC);
    CREATE INDEX IF NOT EXISTS idx_assignments_incident ON resource_assignments(incident_id, created_at DESC);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_resource_assignment
      ON resource_assignments(resource_id)
      WHERE resource_id IS NOT NULL AND assignment_status != 'Released';
    CREATE INDEX IF NOT EXISTS idx_resource_history_res ON resource_status_history(resource_id, changed_at DESC);
    CREATE INDEX IF NOT EXISTS idx_resource_req_inc ON resource_requirements(incident_id);
    CREATE INDEX IF NOT EXISTS idx_alerts_created ON emergency_alerts(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_vehicle_dispatches_inc ON vehicle_dispatches(incident_id, vehicle_status);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_vehicle_dispatch
      ON vehicle_dispatches(resource_id)
      WHERE vehicle_status != 'AVAILABLE';
  `);

  migrateExistingResourceTables(db);
}

function migrateExistingResourceTables(db) {
  const cols = db.prepare('PRAGMA table_info(resources)').all().map((c) => c.name);
  if (!cols.includes('category')) {
    // Recreate resources & resource_assignments if upgrading from pre-Phase-2 schema without CHECK conflicts
    db.exec(`
      PRAGMA foreign_keys = OFF;
      CREATE TABLE resources_new (
        id TEXT PRIMARY KEY,
        unit_code TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL DEFAULT '',
        category TEXT NOT NULL DEFAULT 'Medical Resources',
        type TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
        station_name TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'Available' CHECK (
          status IN ('Available', 'Reserved', 'Deployed', 'On Scene', 'Returning', 'Unavailable')
        ),
        lat REAL NOT NULL,
        lng REAL NOT NULL,
        contact TEXT,
        metadata_json TEXT NOT NULL DEFAULT '{}',
        is_demo INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL
      );
      INSERT INTO resources_new (id, unit_code, name, category, type, station_name, status, lat, lng, contact, is_demo, created_at, updated_at)
      SELECT
        id,
        unit_code,
        unit_code || ' — ' || station_name,
        CASE
          WHEN type IN ('Ambulance', 'Medical Supply') THEN 'Medical Resources'
          WHEN type = 'Fire Truck' THEN 'Fire and Rescue'
          WHEN type = 'Police Unit' THEN 'Police and Security'
          ELSE 'Disaster Response'
        END,
        type,
        station_name,
        status,
        lat,
        lng,
        contact,
        is_demo,
        updated_at,
        updated_at
      FROM resources;
      DROP TABLE resources;
      ALTER TABLE resources_new RENAME TO resources;

      CREATE TABLE resource_assignments_new (
        id TEXT PRIMARY KEY,
        incident_id TEXT NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
        resource_id TEXT REFERENCES resources(id) ON DELETE SET NULL,
        team_id TEXT REFERENCES response_teams(id) ON DELETE SET NULL,
        volunteer_id TEXT REFERENCES volunteers(id) ON DELETE SET NULL,
        assigned_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
        assignment_status TEXT NOT NULL DEFAULT 'Dispatched' CHECK (
          assignment_status IN ('Reserved', 'Dispatched', 'Responding', 'On Scene', 'Returning', 'Released')
        ),
        distance_km REAL,
        eta_minutes INTEGER,
        notes TEXT NOT NULL DEFAULT '',
        assigned_at TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        released_at TEXT
      );
      INSERT INTO resource_assignments_new (id, incident_id, resource_id, team_id, volunteer_id, assigned_by, assignment_status, distance_km, eta_minutes, assigned_at, created_at, released_at)
      SELECT id, incident_id, resource_id, team_id, volunteer_id, assigned_by, assignment_status, distance_km, eta_minutes, created_at, created_at, released_at
      FROM resource_assignments;
      DROP TABLE resource_assignments;
      ALTER TABLE resource_assignments_new RENAME TO resource_assignments;
      CREATE INDEX IF NOT EXISTS idx_assignments_incident ON resource_assignments(incident_id, created_at DESC);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_resource_assignment
        ON resource_assignments(resource_id)
        WHERE resource_id IS NOT NULL AND assignment_status != 'Released';
      PRAGMA foreign_keys = ON;
    `);
  }

  const updatedCols = db.prepare('PRAGMA table_info(resources)').all().map((c) => c.name);
  if (!updatedCols.includes('base_lat')) {
    db.exec('ALTER TABLE resources ADD COLUMN base_lat REAL;');
  }
  if (!updatedCols.includes('base_lng')) {
    db.exec('ALTER TABLE resources ADD COLUMN base_lng REAL;');
  }
  db.exec('UPDATE resources SET base_lat = lat, base_lng = lng WHERE base_lat IS NULL OR base_lng IS NULL;');
}

function seedExpandedFleet(db) {
  const now = new Date().toISOString();
  const insertStmt = db.prepare(`
    INSERT OR IGNORE INTO resources (
      id, unit_code, name, category, type, description, quantity, station_name,
      status, lat, lng, base_lat, base_lng, contact, metadata_json, is_demo, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `);

  const extraFleet = [
    ['res-11', 'AMB-04', 'Jehangir ALS Ambulance 04', 'Medical Resources', 'Advanced life support ambulances', 'Cardiac & trauma ALS response ambulance', 1, 'Jehangir Hospital EMS Base', 'Available', 18.5289, 73.8768, '+91 20 6681 9999', { vehicleCode: 'MH-12-EM-1004', equipment: 'Ventilator, AED, Oxygen' }],
    ['res-12', 'AMB-05', 'Sahyadri BLS Ambulance 05', 'Medical Resources', 'Basic life support ambulances', 'Rapid response BLS ambulance', 1, 'Sahyadri Kothrud EMS', 'Available', 18.5095, 73.8165, '+91 20 6721 5000', { vehicleCode: 'MH-12-EM-1005', equipment: 'First-aid, Stretcher, Oxygen' }],
    ['res-13', 'AMB-06', 'Aundh Rapid Trauma Ambulance 06', 'Medical Resources', 'Advanced life support ambulances', 'North-west sector trauma unit', 1, 'Aundh District Hospital EMS', 'Available', 18.5602, 73.8054, '+91 20 2588 4100', { vehicleCode: 'MH-12-EM-1006', equipment: 'ALS Kit, Defibrillator' }],
    ['res-14', 'FT-04', 'Yerwada Fire Engine FT-04', 'Fire and Rescue', 'Fire engines', 'High-pressure water & foam fire tender', 1, 'Yerwada Fire Station', 'Available', 18.5529, 73.8797, '101', { vehicleCode: 'MH-12-FR-2004', equipment: '5000L Water Tank, Foam Cannon' }],
    ['res-15', 'FR-02', 'Swargate Heavy Rescue Unit FR-02', 'Fire and Rescue', 'Rescue vehicles', 'Hydraulic extrication & structural rescue van', 1, 'Swargate Rescue Depot', 'Available', 18.4992, 73.8595, '101', { vehicleCode: 'MH-12-FR-2005', equipment: 'Jaws of Life, Thermal Camera' }],
    ['res-16', 'FR-03', 'Hinjewadi Technical Rescue FR-03', 'Fire and Rescue', 'Rescue vehicles', 'IT corridor rapid extrication & rescue squad', 1, 'Hinjewadi Fire & Rescue Post', 'Available', 18.5895, 73.7412, '101', { vehicleCode: 'MH-12-FR-2006', equipment: 'Rope Rescue, Breathing Apparatus' }],
    ['res-17', 'POL-02', 'Deccan Interceptor Patrol POL-02', 'Police and Security', 'Police response vehicles', 'Rapid traffic & perimeter control cruiser', 1, 'Deccan Police Chowky', 'Available', 18.5175, 73.8412, '112', { vehicleCode: 'MH-12-PC-402', equipment: 'Perimeter Cones, Comms Relay' }],
    ['res-18', 'POL-03', 'Baner Highway Patrol POL-03', 'Police and Security', 'Patrol units', 'Expressway & junction safety patrol', 1, 'Baner Traffic Post', 'Available', 18.5612, 73.7885, '112', { vehicleCode: 'MH-12-PC-403', equipment: 'Diversion Kit, First-Aid' }],
    ['res-19', 'NDRF-03', 'Kondhwa Disaster Response Van NDRF-03', 'Disaster Response', 'Disaster response vehicles', 'Multi-hazard flood & debris clearance unit', 1, 'Kondhwa Relief Base', 'Available', 18.4694, 73.8891, '1078', { vehicleCode: 'NDRF-VAN-03', equipment: 'Dewatering Pump, Floodlights' }],
  ];

  for (const r of extraFleet) {
    insertStmt.run(
      r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8],
      r[9], r[10], r[9], r[10], r[11], JSON.stringify(r[12]), now, now,
    );
  }

  // 12 Reserved resources held specifically for extreme emergencies
  const extremeReserveFleet = [
    ['res-20', 'AMB-R01', 'Extreme Reserve ALS Ambulance R01', 'Medical Resources', 'Advanced life support ambulances', 'Mass-casualty ALS reserve unit', 1, 'Pune Central Emergency Reserve', 'Reserved', 18.5236, 73.8482, '+91 20 2550 9001', { vehicleCode: 'MH-12-ER-101', reserveTier: 'Extreme Emergency' }],
    ['res-21', 'AMB-R02', 'Extreme Reserve ALS Ambulance R02', 'Medical Resources', 'Advanced life support ambulances', 'ICU-equipped reserve ambulance', 1, 'Kothrud Emergency Reserve Depot', 'Reserved', 18.5041, 73.8112, '+91 20 2550 9002', { vehicleCode: 'MH-12-ER-102', reserveTier: 'Extreme Emergency' }],
    ['res-22', 'AMB-R03', 'Extreme Reserve Trauma Ambulance R03', 'Medical Resources', 'Basic life support ambulances', 'High-capacity trauma transport reserve', 1, 'Hadapsar Emergency Reserve', 'Reserved', 18.5112, 73.9218, '+91 20 2550 9003', { vehicleCode: 'MH-12-ER-103', reserveTier: 'Extreme Emergency' }],
    ['res-23', 'AMB-R04', 'Extreme Reserve Medevac Unit R04', 'Medical Resources', 'Medical response vehicles', 'Disaster triage & mobile medical reserve', 1, 'Viman Nagar Reserve Hub', 'Reserved', 18.5655, 73.9112, '+91 20 2550 9004', { vehicleCode: 'MH-12-ER-104', reserveTier: 'Extreme Emergency' }],
    ['res-24', 'FT-R01', 'Extreme Reserve Heavy Fire Tender R01', 'Fire and Rescue', 'Fire engines', 'High-volume foam & industrial fire reserve', 1, 'Bhosari Industrial Fire Reserve', 'Reserved', 18.6254, 73.8492, '101', { vehicleCode: 'MH-12-ER-201', reserveTier: 'Extreme Emergency' }],
    ['res-25', 'FT-R02', 'Extreme Reserve Aerial Ladder FT-R02', 'Fire and Rescue', 'Fire engines', 'High-rise 54m hydraulic ladder reserve', 1, 'Shivajinagar Central Fire Reserve', 'Reserved', 18.5322, 73.8519, '101', { vehicleCode: 'MH-12-ER-202', reserveTier: 'Extreme Emergency' }],
    ['res-26', 'FT-R03', 'Extreme Reserve Hazmat Tender FT-R03', 'Fire and Rescue', 'Fire response vehicles', 'Chemical & hazardous materials reserve unit', 1, 'Hinjewadi Phase 3 Fire Reserve', 'Reserved', 18.5872, 73.7365, '101', { vehicleCode: 'MH-12-ER-203', reserveTier: 'Extreme Emergency' }],
    ['res-27', 'FR-R01', 'Extreme Reserve Collapse Rescue FR-R01', 'Fire and Rescue', 'Rescue vehicles', 'Urban structural collapse & heavy lifting reserve', 1, 'Swargate Heavy Rescue Reserve', 'Reserved', 18.4975, 73.8615, '101', { vehicleCode: 'MH-12-ER-301', reserveTier: 'Extreme Emergency' }],
    ['res-28', 'FR-R02', 'Extreme Reserve Swiftwater Rescue FR-R02', 'Fire and Rescue', 'Rescue vehicles', 'Severe flood & dam-breach rescue reserve', 1, 'Sangamwadi Flood Reserve', 'Reserved', 18.5345, 73.8675, '101', { vehicleCode: 'MH-12-ER-302', reserveTier: 'Extreme Emergency' }],
    ['res-29', 'POL-R01', 'Extreme Reserve Command Escort POL-R01', 'Police and Security', 'Police response vehicles', 'Mass-evacuation corridor & security reserve', 1, 'Pune Police HQ Reserve', 'Reserved', 18.5265, 73.8545, '112', { vehicleCode: 'MH-12-ER-401', reserveTier: 'Extreme Emergency' }],
    ['res-30', 'POL-R02', 'Extreme Reserve Traffic Unit POL-R02', 'Police and Security', 'Traffic management units', 'Highway blockade & emergency lane reserve', 1, 'Yerwada Traffic Reserve', 'Reserved', 18.5502, 73.8825, '112', { vehicleCode: 'MH-12-ER-402', reserveTier: 'Extreme Emergency' }],
    ['res-31', 'NDRF-R01', 'Extreme Reserve NDRF Mobile Command R01', 'Disaster Response', 'Disaster response vehicles', 'Satellite comms & extreme disaster command van', 1, 'NDRF Pune Sector Reserve', 'Reserved', 18.5442, 73.8195, '1078', { vehicleCode: 'NDRF-ER-501', reserveTier: 'Extreme Emergency' }],
  ];

  for (const r of extremeReserveFleet) {
    insertStmt.run(
      r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8],
      r[9], r[10], r[9], r[10], r[11], JSON.stringify(r[12]), now, now,
    );
  }
}

function seedIfEmpty(db) {
  const existingUsers = db.prepare('SELECT COUNT(*) AS count FROM profiles').get();
  if (existingUsers.count > 0) return;

  const now = new Date().toISOString();
  const minutesAgo = (m) => new Date(Date.now() - m * 60_000).toISOString();

  const adminId = 'usr-admin-1';
  const citizenId = 'usr-citizen-1';

  const insertProfile = db.prepare(`
    INSERT INTO profiles (id, email, password_hash, full_name, phone, role, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertProfile.run(
    adminId,
    'admin@resq.gov.in',
    bcrypt.hashSync('Admin@ResQ2026', 10),
    'Pune EOC Duty Commander',
    '+912025501122',
    'admin',
    now,
    now,
  );
  insertProfile.run(
    citizenId,
    'citizen@resq.in',
    bcrypt.hashSync('Citizen@ResQ2026', 10),
    'Aarav Kulkarni',
    '+919822011223',
    'citizen',
    now,
    now,
  );

  // Seed Shelters (demo data)
  const insertShelter = db.prepare(`
    INSERT INTO shelters (id, shelter_code, name, address, lat, lng, total_capacity, current_occupancy, facilities_json, contact, availability_status, is_demo, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);
  const seedShelters = [
    ['shl-1', 'SHL-01', 'Balewadi Sports Complex Relief Hub', 'Mahalunge-Balewadi, Pune 411045', 18.5782, 73.7623, 450, 142, ['Medical', 'Food & Water', 'Power Backup', 'Wheelchair Access'], '+91 20 2739 4410', 'open'],
    ['shl-2', 'SHL-02', 'COEP Technological University Auditorium', 'Wellesley Rd, Shivajinagar, Pune 411005', 18.5293, 73.8565, 300, 198, ['Food & Water', 'Power Backup', 'Wheelchair Access'], '+91 20 2550 7100', 'open'],
    ['shl-3', 'SHL-03', 'MIT World Peace Community Hall', 'Paud Rd, Kothrud, Pune 411038', 18.5186, 73.8147, 250, 84, ['Medical', 'Food & Water', 'Power Backup'], '+91 98220 41102', 'open'],
    ['shl-4', 'SHL-04', 'Magarpatta Cybercity Transit Shelter', 'Magarpatta City, Hadapsar, Pune 411013', 18.5142, 73.9278, 350, 65, ['Medical', 'Food & Water', 'Power Backup', 'Wheelchair Access'], '+91 20 2689 3320', 'open'],
    ['shl-5', 'SHL-05', 'Ganesh Kala Krida Manch Safe Zone', 'Swargate, Pune 411042', 18.4995, 73.8582, 500, 275, ['Medical', 'Food & Water', 'Wheelchair Access'], '+91 98231 77540', 'open'],
  ];
  for (const s of seedShelters) {
    insertShelter.run(s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7], JSON.stringify(s[8]), s[9], s[10], now);
  }

  // Seed Resources (demo data across all 5 resource categories)
  const insertResource = db.prepare(`
    INSERT INTO resources (id, unit_code, name, category, type, description, quantity, station_name, status, lat, lng, contact, metadata_json, is_demo, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `);
  const seedResources = [
    ['res-1', 'AMB-01', 'Deenanath ALS Ambulance 01', 'Medical Resources', 'Advanced life support ambulances', 'ALS cardiac/trauma ambulance', 1, 'Deenanath Mangeshkar EMS Base', 'Deployed', 18.5029, 73.8325, '+91 20 4015 1000', { vehicleCode: 'MH-12-EM-1001', equipment: 'Ventilator, Defibrillator' }],
    ['res-2', 'AMB-02', 'Ruby Hall ALS Ambulance 02', 'Medical Resources', 'Advanced life support ambulances', 'Rapid response trauma ambulance', 1, 'Ruby Hall Trauma Unit', 'Deployed', 18.5335, 73.8772, '+91 20 6645 5100', { vehicleCode: 'MH-12-EM-1002', equipment: 'Oxygen, Stretcher, ALS Kit' }],
    ['res-3', 'AMB-03', 'Sassoon BLS Ambulance 03', 'Medical Resources', 'Basic life support ambulances', 'Basic life support transport unit', 1, 'Sassoon General Rapid Response', 'Available', 18.5261, 73.8712, '+91 20 2612 8000', { vehicleCode: 'MH-12-EM-1003', equipment: 'First-aid, Oxygen' }],
    ['res-4', 'FT-01', 'Kothrud Fire Engine FT-01', 'Fire and Rescue', 'Fire engines', 'Heavy foam & water tender', 1, 'Kothrud Fire Station (PMRDA)', 'Deployed', 18.5048, 73.8126, '101', { vehicleCode: 'MH-12-FR-2001', equipment: '4500L Water Tank, Foam' }],
    ['res-5', 'FT-02', 'Kasba Peth Fire Engine FT-02', 'Fire and Rescue', 'Fire engines', 'Central hydraulic ladder fire engine', 1, 'Kasba Peth Central Fire HQ', 'Available', 18.5204, 73.8567, '101', { vehicleCode: 'MH-12-FR-2002', equipment: '32m Ladder, Thermal Cam' }],
    ['res-6', 'FT-03', 'Hadapsar Hazmat Fire Unit FT-03', 'Fire and Rescue', 'Fire response vehicles', 'Industrial chemical & foam tender', 1, 'Hadapsar Industrial Fire Post', 'Available', 18.5015, 73.9384, '101', { vehicleCode: 'MH-12-FR-2003', equipment: 'Dry Chemical, Hazmat Suits' }],
    ['res-7', 'NDRF-01', 'Aundh Flood Rescue Boat & Squad', 'Disaster Response', 'Flood rescue boats', 'Inflatable swiftwater boat & extraction squad', 2, 'Aundh Flood & Urban Rescue Team', 'Available', 18.558, 73.8075, '1078', { vehicleCode: 'NDRF-BOAT-01', equipment: 'Life Vests, Rope Launchers' }],
    ['res-8', 'NDRF-02', 'Viman Nagar Disaster Response Unit', 'Disaster Response', 'Disaster response vehicles', 'Urban search & structural shoring van', 1, 'Viman Nagar Rapid Extraction Squad', 'Available', 18.5679, 73.9143, '1078', { vehicleCode: 'NDRF-VAN-02', equipment: 'Hydraulic Cutters, Lighting' }],
    ['res-9', 'POL-01', 'Shivajinagar Traffic & Patrol Unit', 'Police and Security', 'Traffic management units', 'Highway & junction diversion patrol', 1, 'Shivajinagar Traffic HQ', 'Available', 18.5308, 73.8475, '112', { vehicleCode: 'MH-12-PC-401', equipment: 'Barricades, PA System' }],
    ['res-10', 'MED-TEAM-04', 'Pune First-Aid Rapid Team', 'Human Resources', 'First-aid volunteers', 'Certified EMT & Red Cross volunteers', 6, 'Deccan Gymkhana Staging Point', 'Available', 18.5158, 73.8415, '+91 98220 55110', { skills: ['Triage', 'CPR'], certifications: ['NDMA BLS'] }],
  ];
  for (const r of seedResources) {
    insertResource.run(r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9], r[10], r[11], JSON.stringify(r[12]), now, now);
  }

  // Seed Response Teams
  const insertTeam = db.prepare(`
    INSERT INTO response_teams (id, team_code, name, specialty, lead_name, member_count, status, lat, lng, is_demo, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);
  const seedTeams = [
    ['tm-1', 'ALPHA-FIRE', 'Hazmat & Urban Fire Strike Team', 'Fire Suppression', 'Cmdr. R. Deshmukh', 6, 'Responding', 18.5062, 73.8104],
    ['tm-2', 'BRAVO-MED', 'Mobile Trauma & Triage Unit', 'Medical Emergency', 'Dr. S. Joshi', 5, 'Assigned', 18.5349, 73.8842],
    ['tm-3', 'DELTA-FLOOD', 'Swiftwater & Underpass Rescue', 'Flood & Extraction', 'Insp. V. Patil', 8, 'Available', 18.5561, 73.8091],
  ];
  for (const t of seedTeams) {
    insertTeam.run(t[0], t[1], t[2], t[3], t[4], t[5], t[6], t[7], t[8], now);
  }

  // Seed Volunteers
  const insertVolunteer = db.prepare(`
    INSERT INTO volunteers (id, full_name, phone, skills_json, certifications_json, availability, approx_location, lat, lng, is_demo, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);
  const seedVolunteers = [
    ['vol-1', 'Meera Gokhale', '+919822099001', ['First Aid', 'CPR', 'Triage'], ['Red Cross BLS', 'NDMA Cert'], 'Available', 'Kothrud', 18.511, 73.816],
    ['vol-2', 'Rohan Sawant', '+919822099002', ['Swiftwater Rescue', 'Crowd Control'], ['Civil Defence L2'], 'Available', 'Hinjewadi', 18.587, 73.745],
    ['vol-3', 'Priya Nair', '+919822099003', ['Paramedic Support', 'Multilingual Dispatch'], ['EMT-Basic'], 'Assigned', 'Koregaon Park', 18.535, 73.891],
    ['vol-4', 'Kabir Kulkarni', '+919822099004', ['Logistics', 'Shelter Intake'], ['PMC Volunteer Corps'], 'Available', 'Shivajinagar', 18.531, 73.851],
  ];
  for (const v of seedVolunteers) {
    insertVolunteer.run(v[0], v[1], v[2], JSON.stringify(v[3]), JSON.stringify(v[4]), v[5], v[6], v[7], v[8], now);
  }

  // Seed Incidents
  const insertIncident = db.prepare(`
    INSERT INTO incidents (
      id, incident_code, reporter_id, category, title, description,
      citizen_severity, admin_verified_severity, injuries_count, affected_count, trapped_count,
      nearby_infrastructure, location_name, lat, lng, status, admin_notes, verified_by,
      payload_hash, is_demo, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `);
  const insertAssessment = db.prepare(`
    INSERT INTO incident_assessments (
      id, incident_id, threat_level, threat_score, confidence, incident_category,
      risk_factors_json, reasoning, missing_info_json, recommended_actions_json,
      requires_human_review, model_source, is_fallback, payload_hash, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'deterministic-rules', 0, ?, ?)
  `);
  const insertUpdate = db.prepare(`
    INSERT INTO incident_updates (id, incident_id, status, note, actor_id, actor_role, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const seedIncidents = [
    {
      id: 'inc-101',
      code: 'INC-101',
      reporterId: citizenId,
      category: 'Fire',
      title: 'Commercial Transformer Fire near Karve Statue',
      description: 'High-voltage MSEDCL transformer sparked and ignited adjacent hoarding and electrical cables. Heavy smoke reported; nearby shops evacuating.',
      citizenSeverity: 'Critical',
      adminSeverity: 'CRITICAL',
      injuries: 2,
      affected: 45,
      trapped: 0,
      infra: 'High-voltage electrical substation & commercial block',
      location: 'Kothrud, Pune',
      lat: 18.5074,
      lng: 73.8077,
      status: 'RESPONDING',
      notes: 'MSEDCL feeder isolation requested. FT-01 and AMB-01 on scene.',
      createdAt: minutesAgo(42),
      threat: {
        level: 'CRITICAL',
        score: 88,
        confidence: 0.91,
        factors: ['High-voltage electrical fire', 'Smoke exposure to commercial occupants', 'Reported injuries (2)'],
        reasoning: 'Active electrical transformer fire adjacent to occupied shops with reported injuries poses immediate escalation risk.',
        missing: ['Confirmation of power grid isolation'],
        actions: ['Confirm MSEDCL grid shutoff', 'Maintain 50m exclusion perimeter', 'Monitor smoke inhalation casualties'],
      },
      updates: [
        ['REPORTED', 'Citizen SOS report submitted', citizenId, 'citizen', minutesAgo(42)],
        ['UNDER_REVIEW', 'EOC operator opened verification review', adminId, 'admin', minutesAgo(40)],
        ['VERIFIED', 'Corroborated by local fire post', adminId, 'admin', minutesAgo(38)],
        ['DISPATCHED', 'Dispatched FT-01 and AMB-01', adminId, 'admin', minutesAgo(36)],
        ['RESPONDING', 'Units arrived on scene; suppression underway', adminId, 'admin', minutesAgo(29)],
      ],
    },
    {
      id: 'inc-102',
      code: 'INC-102',
      reporterId: null,
      category: 'Flood',
      title: 'Flash Waterlogging at Phase 2 Underpass',
      description: 'Burst municipal water main combined with storm drain blockage has submerged the Hinjewadi Phase 2 underpass by ~3 feet. Two commuter cabs stranded.',
      citizenSeverity: 'High',
      adminSeverity: 'HIGH',
      injuries: 0,
      affected: 18,
      trapped: 4,
      infra: 'Arterial IT Park underpass',
      location: 'Hinjewadi IT Park, Pune',
      lat: 18.5913,
      lng: 73.7389,
      status: 'VERIFIED',
      notes: 'Traffic police diverting commuters. Rescue squad dispatch pending commander sign-off.',
      createdAt: minutesAgo(28),
      threat: {
        level: 'HIGH',
        score: 76,
        confidence: 0.86,
        factors: ['4 occupants in stranded vehicles', 'Rapidly accumulating underpass water (~3 ft)', 'Critical commuter corridor'],
        reasoning: 'Submerged underpass with stranded passengers poses high drowning and electrical hazard if water rises further.',
        missing: ['Current water rise rate', 'Vehicle occupant mobility status'],
        actions: ['Dispatch swiftwater rescue squad', 'Block underpass entry ramps', 'Verify water main shutoff'],
      },
      updates: [
        ['REPORTED', 'Citizen SOS report submitted', null, 'citizen', minutesAgo(28)],
        ['UNDER_REVIEW', 'Reviewed by Pune EOC desk', adminId, 'admin', minutesAgo(25)],
        ['VERIFIED', 'Confirmed via traffic CCTV feed', adminId, 'admin', minutesAgo(22)],
      ],
    },
    {
      id: 'inc-103',
      code: 'INC-103',
      reporterId: citizenId,
      category: 'Medical',
      title: 'Mass Heatstroke & Exhaustion at Marathon Route',
      description: 'Multiple runners collapsed near Lane 7 junction due to sudden humidity spike. Local volunteers administering oral rehydration; urgent ALS support needed.',
      citizenSeverity: 'Critical',
      adminSeverity: 'CRITICAL',
      injuries: 6,
      affected: 25,
      trapped: 0,
      infra: 'Public road event corridor',
      location: 'Koregaon Park, Pune',
      lat: 18.5362,
      lng: 73.894,
      status: 'DISPATCHED',
      notes: 'AMB-02 en route; BRAVO-MED and volunteer Priya Nair assigned.',
      createdAt: minutesAgo(19),
      threat: {
        level: 'CRITICAL',
        score: 84,
        confidence: 0.89,
        factors: ['Multiple casualties (6 collapsed)', 'Acute heatstroke requires rapid cooling & ALS', 'Crowd event density'],
        reasoning: 'Multi-casualty medical emergency involving acute heatstroke demands immediate ALS ambulance triage.',
        missing: ['Exact count of unconscious patients'],
        actions: ['Deploy ALS ambulance', 'Stage mobile cooling/ORS station', 'Clear route lane for EMS access'],
      },
      updates: [
        ['REPORTED', 'Citizen SOS report submitted', citizenId, 'citizen', minutesAgo(19)],
        ['VERIFIED', 'Verified by event medical marshals', adminId, 'admin', minutesAgo(16)],
        ['DISPATCHED', 'AMB-02 and BRAVO-MED dispatched', adminId, 'admin', minutesAgo(14)],
      ],
    },
    {
      id: 'inc-104',
      code: 'INC-104',
      reporterId: null,
      category: 'Accident',
      title: 'Multi-Vehicle Pileup on Solapur Highway',
      description: 'Delivery truck lost braking control near Magarpatta Flyover ramp, colliding with three passenger cars. Minor fuel leak observed on carriageway.',
      citizenSeverity: 'High',
      adminSeverity: null,
      injuries: 3,
      affected: 9,
      trapped: 1,
      infra: 'NH65 Solapur Highway Flyover Ramp',
      location: 'Hadapsar, Pune',
      lat: 18.5089,
      lng: 73.9259,
      status: 'REPORTED',
      notes: '',
      createdAt: minutesAgo(8),
      threat: {
        level: 'HIGH',
        score: 79,
        confidence: 0.84,
        factors: ['Reported fuel leak near vehicles', '3 injured and 1 possibly trapped', 'Major highway flyover obstruction'],
        reasoning: 'Multi-vehicle highway collision with reported injuries, entrapment, and fuel leak presents high fire and trauma risk.',
        missing: ['Confirmation of entrapment severity', 'Fuel tank rupture status'],
        actions: ['Verify with highway patrol', 'Prepare ambulance and fire tender dispatch', 'Isolate ignition sources'],
      },
      updates: [
        ['REPORTED', 'Citizen SOS report submitted', null, 'citizen', minutesAgo(8)],
      ],
    },
    {
      id: 'inc-105',
      code: 'INC-105',
      reporterId: null,
      category: 'Medical',
      title: 'Commuter Cardiac Emergency at ST Bus Stand',
      description: 'Elderly passenger experiencing acute chest pain at Platform 4. On-site security cleared a triage area; paramedic pickup completed.',
      citizenSeverity: 'Medium',
      adminSeverity: 'MEDIUM',
      injuries: 1,
      affected: 1,
      trapped: 0,
      infra: 'Swargate Intercity Bus Terminal',
      location: 'Swargate, Pune',
      lat: 18.5018,
      lng: 73.8636,
      status: 'RESOLVED',
      notes: 'Patient stabilized and transferred to Sassoon Hospital.',
      createdAt: minutesAgo(95),
      threat: {
        level: 'MEDIUM',
        score: 54,
        confidence: 0.88,
        factors: ['Single cardiac patient stabilized on site', 'Transit hub access clear'],
        reasoning: 'Localized single-patient medical emergency safely resolved via hospital transfer.',
        missing: [],
        actions: ['Close medical log'],
      },
      updates: [
        ['REPORTED', 'SOS logged at Swargate Terminal', null, 'citizen', minutesAgo(95)],
        ['VERIFIED', 'Terminal security confirmed patient location', adminId, 'admin', minutesAgo(92)],
        ['DISPATCHED', 'EMS unit dispatched', adminId, 'admin', minutesAgo(89)],
        ['RESPONDING', 'Paramedics on site stabilizing patient', adminId, 'admin', minutesAgo(82)],
        ['RESOLVED', 'Patient admitted to hospital; incident closed', adminId, 'admin', minutesAgo(65)],
      ],
    },
  ];

  for (const inc of seedIncidents) {
    const hash = computeAssessmentPayloadHash(
      {
        category: inc.category,
        title: inc.title,
        description: inc.description,
        injuries_count: inc.injuries,
        affected_count: inc.affected,
        trapped_count: inc.trapped,
        nearby_infrastructure: inc.infra,
        location_name: inc.location,
        lat: inc.lat,
        lng: inc.lng,
      },
      0,
    );
    insertIncident.run(
      inc.id,
      inc.code,
      inc.reporterId,
      inc.category,
      inc.title,
      inc.description,
      inc.citizenSeverity,
      inc.adminSeverity,
      inc.injuries,
      inc.affected,
      inc.trapped,
      inc.infra,
      inc.location,
      inc.lat,
      inc.lng,
      inc.status,
      inc.notes,
      inc.adminSeverity ? adminId : null,
      hash,
      inc.createdAt,
      now,
    );

    insertAssessment.run(
      `asmt-${inc.id}`,
      inc.id,
      inc.threat.level,
      inc.threat.score,
      inc.threat.confidence,
      inc.category.toUpperCase(),
      JSON.stringify(inc.threat.factors),
      inc.threat.reasoning,
      JSON.stringify(inc.threat.missing),
      JSON.stringify(inc.threat.actions),
      hash,
      inc.createdAt,
    );

    inc.updates.forEach((u, idx) => {
      insertUpdate.run(`upd-${inc.id}-${idx + 1}`, inc.id, u[0], u[1], u[2], u[3], u[4]);
    });
  }

  // Seed Resource Assignments
  const insertAssign = db.prepare(`
    INSERT INTO resource_assignments (id, incident_id, resource_id, team_id, volunteer_id, assigned_by, assignment_status, distance_km, eta_minutes, notes, assigned_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertAssign.run('asg-1', 'inc-101', 'res-4', 'tm-1', null, adminId, 'On Scene', 0.6, 3, 'Initial fire suppression deployment', minutesAgo(36), minutesAgo(36));
  insertAssign.run('asg-2', 'inc-101', 'res-1', null, null, adminId, 'On Scene', 2.7, 7, 'Trauma EMS standby', minutesAgo(35), minutesAgo(35));
  insertAssign.run('asg-3', 'inc-103', 'res-2', 'tm-2', 'vol-3', adminId, 'Dispatched', 1.8, 5, 'Marathon heatstroke triage', minutesAgo(14), minutesAgo(14));

  // Seed Configurable Incident Resource Requirements (Part 8)
  const insertReq = db.prepare(`
    INSERT INTO resource_requirements (id, incident_id, resource_category, required_quantity, assigned_quantity, shortage_quantity, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertReq.run('req-1', 'inc-101', 'Fire and Rescue', 2, 1, 1, now, now);
  insertReq.run('req-2', 'inc-101', 'Medical Resources', 1, 1, 0, now, now);
  insertReq.run('req-3', 'inc-102', 'Disaster Response', 1, 0, 1, now, now);
  insertReq.run('req-4', 'inc-103', 'Medical Resources', 2, 1, 1, now, now);

  // Seed Resource Status History
  const insertHist = db.prepare(`
    INSERT INTO resource_status_history (id, resource_id, previous_status, new_status, changed_by, reason, changed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insertHist.run('rhist-1', 'res-4', 'Available', 'Deployed', adminId, 'Dispatched to INC-101', minutesAgo(36));
  insertHist.run('rhist-2', 'res-1', 'Available', 'Deployed', adminId, 'Dispatched to INC-101', minutesAgo(35));
  insertHist.run('rhist-3', 'res-2', 'Available', 'Deployed', adminId, 'Dispatched to INC-103', minutesAgo(14));

  // Seed Emergency Alerts
  const insertAlert = db.prepare(`
    INSERT INTO emergency_alerts (id, title, message, severity, alert_type, target_area, center_lat, center_lng, radius_km, channels_json, delivery_status_json, incident_id, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertAlert.run(
    'alrt-1',
    'Kothrud Transformer Fire — Avoid Karve Statue Corridor',
    'High-voltage transformer fire near Karve Statue. Fire tender FT-01 and EMS AMB-01 are on scene. Avoid Karve Rd and use Paud Rd diversion.',
    'CRITICAL',
    'evacuation_advisory',
    'Kothrud, Pune',
    18.5074,
    73.8077,
    2.5,
    JSON.stringify(['in_app']),
    JSON.stringify({ in_app: 'delivered', sms: 'not_configured' }),
    'inc-101',
    adminId,
    minutesAgo(35),
  );
  insertAlert.run(
    'alrt-2',
    'Hinjewadi Phase 2 Underpass Flooded',
    'Stormwater blockage has flooded the Phase 2 underpass. Commuters are advised to use alternate surface routes.',
    'HIGH',
    'hazard_warning',
    'Hinjewadi IT Park, Pune',
    18.5913,
    73.7389,
    3.5,
    JSON.stringify(['in_app']),
    JSON.stringify({ in_app: 'delivered', sms: 'not_configured' }),
    'inc-102',
    adminId,
    minutesAgo(21),
  );

  // Seed Activity Log
  const insertLog = db.prepare(`
    INSERT INTO activity_logs (id, actor_id, actor_email, actor_role, action, entity_type, entity_id, details_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertLog.run('log-1', adminId, 'admin@resq.gov.in', 'admin', 'INCIDENT_VERIFIED', 'incident', 'inc-101', JSON.stringify({ code: 'INC-101' }), minutesAgo(38));
  insertLog.run('log-2', adminId, 'admin@resq.gov.in', 'admin', 'UNIT_DISPATCHED', 'resource_assignment', 'asg-1', JSON.stringify({ unit: 'FT-01', incident: 'INC-101' }), minutesAgo(36));
  insertLog.run('log-3', adminId, 'admin@resq.gov.in', 'admin', 'ALERT_PUBLISHED', 'emergency_alert', 'alrt-1', JSON.stringify({ severity: 'CRITICAL', area: 'Kothrud, Pune' }), minutesAgo(35));
}
