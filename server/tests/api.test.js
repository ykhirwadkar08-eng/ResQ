import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { createApp } from '../index.js';
import { getDb, resetDbInstanceForTest } from '../db.js';
import {
  generateDeterministicRoute,
  stepSimulationTick,
} from '../services/dispatchSimulationEngine.js';

let server;
let baseUrl;
let tempDbPath;

before(async () => {
  tempDbPath = path.join(os.tmpdir(), `resq-test-${Date.now()}.db`);
  process.env.RESQ_DB_PATH = tempDbPath;
  delete process.env.GEMINI_API_KEY;
  delete process.env.TWILIO_ACCOUNT_SID;

  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  resetDbInstanceForTest();
  for (const suffix of ['', '-wal', '-shm']) {
    const file = `${tempDbPath}${suffix}`;
    if (fs.existsSync(file)) fs.unlinkSync(file);
  }
});

async function api(pathUrl, options = {}) {
  const res = await fetch(`${baseUrl}${pathUrl}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

test('RBAC blocks unauthenticated and citizen access to admin endpoints', async () => {
  const unauth = await api('/api/admin/bootstrap');
  assert.equal(unauth.status, 401);

  const reg = await api('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email: 'newcitizen@example.com',
      password: 'Password123!',
      fullName: 'Test Citizen',
    }),
  });
  assert.equal(reg.status, 201);
  assert.equal(reg.data.user.role, 'citizen');

  const citizenAdminAttempt = await api('/api/admin/bootstrap', {
    headers: { Authorization: `Bearer ${reg.data.token}` },
  });
  assert.equal(citizenAdminAttempt.status, 403);
});

test('Citizen submission runs AI threat engine, guards duplicates, and isolates my-reports', async () => {
  const submit = await api('/api/incidents', {
    method: 'POST',
    headers: { 'X-Session-Id': 'sess-abc' },
    body: JSON.stringify({
      category: 'Fire',
      title: 'Warehouse Chemical Blaze near School',
      description: 'Thick toxic smoke and two workers trapped inside warehouse next to primary school.',
      citizenSeverity: 'Low',
      injuriesCount: 2,
      affectedCount: 30,
      trappedCount: 2,
      nearbyInfrastructure: 'Primary School & Chemical Storage',
      location: 'Bhosari MIDC, Pune',
      lat: 18.6298,
      lng: 73.8475,
    }),
  });

  assert.equal(submit.status, 201);
  assert.ok(submit.data.incident.incidentCode.startsWith('INC-'));
  // Even though citizen picked Low, deterministic+AI rules classify CRITICAL due to trapped + injuries + chemical/school
  assert.equal(submit.data.assessment.threatLevel, 'CRITICAL');
  assert.equal(submit.data.assessment.requiresHumanReview, true);
  assert.equal(submit.data.assessment.isFallback, true);

  // Duplicate guard
  const dup = await api('/api/incidents', {
    method: 'POST',
    headers: { 'X-Session-Id': 'sess-abc' },
    body: JSON.stringify({
      category: 'Fire',
      title: 'Warehouse Chemical Blaze near School',
      description: 'Duplicate retry',
      location: 'Bhosari MIDC, Pune',
      lat: 18.6298,
      lng: 73.8475,
    }),
  });
  assert.equal(dup.status, 409);

  // My reports isolation
  const mine = await api('/api/my-reports', {
    headers: { 'X-Session-Id': 'sess-abc' },
  });
  assert.equal(mine.status, 200);
  assert.equal(mine.data.incidents.length, 1);
  assert.equal(mine.data.incidents[0].id, submit.data.incident.id);

  const other = await api('/api/my-reports', {
    headers: { 'X-Session-Id': 'sess-other' },
  });
  assert.equal(other.data.incidents.length, 0);
});

test('Admin verification, human-confirmed dispatch, reassessment skip, and SMS honest status', async () => {
  const login = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: 'admin@resq.gov.in',
      password: 'Admin@ResQ2026',
      expectedRole: 'admin',
    }),
  });
  assert.equal(login.status, 200);
  const token = login.data.token;
  const authHeaders = { Authorization: `Bearer ${token}` };

  const adminBoot = await api('/api/admin/bootstrap', { headers: authHeaders });
  assert.equal(adminBoot.status, 200);
  const inc104 = adminBoot.data.incidents.find((i) => i.incidentCode === 'INC-104');
  assert.ok(inc104);

  // Dispatch before verification must fail
  const availUnit = adminBoot.data.resources.find((r) => r.status === 'Available');
  const prematureDispatch = await api('/api/admin/dispatch', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ incidentId: inc104.id, resourceId: availUnit.id }),
  });
  assert.equal(prematureDispatch.status, 400);

  // Verify then dispatch
  const verify = await api(`/api/admin/incidents/${inc104.id}`, {
    method: 'PATCH',
    headers: authHeaders,
    body: JSON.stringify({
      status: 'VERIFIED',
      adminVerifiedSeverity: 'HIGH',
      adminNotes: 'Confirmed via patrol unit',
    }),
  });
  assert.equal(verify.status, 200);
  assert.equal(verify.data.incident.status, 'VERIFIED');

  const dispatch = await api('/api/admin/dispatch', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ incidentId: inc104.id, resourceId: availUnit.id }),
  });
  assert.equal(dispatch.status, 201);
  assert.ok(dispatch.data.distanceKm >= 0);

  // Reassess without changes -> skipped: true
  const reassessSame = await api(`/api/admin/incidents/${inc104.id}/reassess`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({}),
  });
  assert.equal(reassessSame.status, 200);
  assert.equal(reassessSame.data.skipped, true);

  // Alert broadcast with SMS requested when Twilio is unconfigured -> honest not_configured
  const alert = await api('/api/admin/alerts', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      title: 'Test Advisory',
      message: 'Avoid flyover ramp.',
      severity: 'HIGH',
      targetArea: 'Hadapsar, Pune',
      sendSms: true,
      smsRecipients: ['+919999999999'],
    }),
  });
  assert.equal(alert.status, 201);
  assert.equal(alert.data.deliveryStatus.sms, 'not_configured');
});

test('Suitable shelter endpoint excludes shelters inside active hazard zones', async () => {
  // INC-101 is CRITICAL at Kothrud (18.5074, 73.8077, radius 1.5km). SHL-03 is at (18.5186, 73.8147) ~1.45km away!
  const res = await api('/api/shelters/suitable?lat=18.5074&lng=73.8077');
  assert.equal(res.status, 200);
  const shl3 = res.data.shelters.find((s) => s.shelterCode === 'SHL-03');
  assert.ok(shl3);
  assert.equal(shl3.inHazardZone, true);
  assert.equal(shl3.suitable, false);
  // First recommended shelter must be suitable
  assert.equal(res.data.shelters[0].suitable, true);
});

test('Resource Management Tests 1-10: CRUD, duplicate assignment lock, release, unavailable, shortage, RBAC', async () => {
  // Test 10: Citizen cannot create/update/delete resources
  const regCitizen = await api('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email: 'resourcetestcitizen@example.com',
      password: 'Password123!',
      fullName: 'Citizen Unauthorized',
    }),
  });
  const unauthCreate = await api('/api/admin/resources', {
    method: 'POST',
    headers: { Authorization: `Bearer ${regCitizen.data.token}` },
    body: JSON.stringify({
      name: 'Unauthorized Ambulance',
      category: 'Medical Resources',
      type: 'Ambulances',
      location: 'Pune',
      lat: 18.52,
      lng: 73.85,
    }),
  });
  assert.equal(unauthCreate.status, 403);

  // Admin login
  const login = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: 'admin@resq.gov.in',
      password: 'Admin@ResQ2026',
      expectedRole: 'admin',
    }),
  });
  const authHeaders = { Authorization: `Bearer ${login.data.token}` };
  const beforeBoot = await api('/api/admin/bootstrap', { headers: authHeaders });
  const initialTotal = beforeBoot.data.resourceMetrics.total;

  // Test 1: Add a new ambulance
  const addAmb = await api('/api/admin/resources', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      resourceCode: 'AMB-99',
      name: 'Koregaon ALS Ambulance 99',
      category: 'Medical Resources',
      type: 'Advanced life support ambulances',
      location: 'Koregaon Park Depot, Pune',
      lat: 18.5362,
      lng: 73.894,
      quantity: 1,
    }),
  });
  assert.equal(addAmb.status, 201);

  // Test 2: Add a fire engine under Fire and Rescue
  const addFire = await api('/api/admin/resources', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      resourceCode: 'FT-99',
      name: 'Baner Fire Engine 99',
      category: 'Fire and Rescue',
      type: 'Fire engines',
      location: 'Baner Fire Station, Pune',
      lat: 18.559,
      lng: 73.7868,
      quantity: 1,
    }),
  });
  assert.equal(addFire.status, 201);

  const afterAddBoot = await api('/api/admin/bootstrap', { headers: authHeaders });
  assert.equal(afterAddBoot.data.resourceMetrics.total, initialTotal + 2);
  const amb99 = afterAddBoot.data.resources.find((r) => r.resourceCode === 'AMB-99');
  const ft99 = afterAddBoot.data.resources.find((r) => r.resourceCode === 'FT-99');
  assert.ok(amb99);
  assert.equal(ft99.category, 'Fire and Rescue');

  // Test 3: Assign AMB-99 to active medical incident INC-103
  const inc103 = afterAddBoot.data.incidents.find((i) => i.incidentCode === 'INC-103');
  const inc102 = afterAddBoot.data.incidents.find((i) => i.incidentCode === 'INC-102');
  const assignAmb = await api('/api/admin/dispatch', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ incidentId: inc103.id, resourceIds: [amb99.id] }),
  });
  assert.equal(assignAmb.status, 201);

  const afterDispatchBoot = await api('/api/admin/bootstrap', { headers: authHeaders });
  const deployedAmb99 = afterDispatchBoot.data.resources.find((r) => r.id === amb99.id);
  assert.equal(deployedAmb99.status, 'Deployed');
  assert.equal(deployedAmb99.assignedIncidentId, inc103.id);

  // Test 4: Attempt duplicate active assignment of AMB-99 to INC-102 -> blocked (409)
  const dupAssign = await api('/api/admin/dispatch', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ incidentId: inc102.id, resourceIds: [amb99.id] }),
  });
  assert.equal(dupAssign.status, 409);

  // Deleting an actively assigned resource is blocked (409)
  const delBlocked = await api(`/api/admin/resources/${amb99.id}`, {
    method: 'DELETE',
    headers: authHeaders,
  });
  assert.equal(delBlocked.status, 409);

  // Test 5: Release AMB-99 after completion -> status returns to Available
  const releaseAmb = await api(`/api/admin/assignments/${deployedAmb99.assignmentId}`, {
    method: 'PATCH',
    headers: authHeaders,
    body: JSON.stringify({ status: 'Released' }),
  });
  assert.equal(releaseAmb.status, 200);

  const afterReleaseBoot = await api('/api/admin/bootstrap', { headers: authHeaders });
  const releasedAmb = afterReleaseBoot.data.resources.find((r) => r.id === amb99.id);
  assert.equal(releasedAmb.status, 'Available');

  // Test 6: Mark FT-99 unavailable -> stats update
  const markUnavail = await api(`/api/admin/resources/${ft99.id}`, {
    method: 'PATCH',
    headers: authHeaders,
    body: JSON.stringify({ status: 'Unavailable', reason: 'Pump maintenance' }),
  });
  assert.equal(markUnavail.status, 200);

  const afterUnavailBoot = await api('/api/admin/bootstrap', { headers: authHeaders });
  assert.equal(afterUnavailBoot.data.resourceMetrics.unavailable >= 1, true);

  // Test 7: Shortage warning when incident requires more Fire and Rescue than available
  const reqRes = await api(`/api/admin/resource-requirements/${inc102.id}`, {
    method: 'PUT',
    headers: authHeaders,
    body: JSON.stringify({ resourceCategory: 'Fire and Rescue', requiredQuantity: 5 }),
  });
  assert.equal(reqRes.status, 200);
  const inc102Shortage = reqRes.data.shortageWarnings.find((w) => w.incidentId === inc102.id);
  assert.ok(inc102Shortage);
  assert.equal(inc102Shortage.gaps[0].category, 'Fire and Rescue');
  assert.ok(inc102Shortage.gaps[0].shortage > 0);
});

test('Phase 2 S.H.I.E.L.D. Simulation, Shortage Detection, Reallocation & Global Threat Engine', async () => {
  const login = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: 'admin@resq.gov.in',
      password: 'Admin@ResQ2026',
      expectedRole: 'admin',
    }),
  });
  const authHeaders = { Authorization: `Bearer ${login.data.token}` };

  // Step 1-2: Initialize simulation scenario
  const initRes = await api('/api/admin/simulation/init', {
    method: 'POST',
    headers: authHeaders,
  });
  assert.equal(initRes.status, 200);

  const boot1 = await api('/api/admin/bootstrap', { headers: authHeaders });
  assert.equal(boot1.data.globalThreat.level, 'ELEVATED');
  assert.equal(boot1.data.shortageWarnings.length, 0);
  const amb01 = boot1.data.resources.find((r) => r.resourceCode === 'AMB-01');
  const ft03 = boot1.data.resources.find((r) => r.resourceCode === 'FT-03');
  const inc101 = boot1.data.incidents.find((i) => i.incidentCode === 'INC-101');
  const inc102 = boot1.data.incidents.find((i) => i.incidentCode === 'INC-102');
  assert.equal(amb01.assignedIncidentCode, 'INC-101');
  assert.equal(ft03.assignedIncidentCode, 'INC-102');

  // Step 3-6: Simulate Critical Incident INC-204 -> Shortage + Global Threat CRITICAL + Recommendation AMB-01
  const simCrit = await api('/api/admin/simulation/critical-incident', {
    method: 'POST',
    headers: authHeaders,
  });
  assert.equal(simCrit.status, 201);
  assert.equal(simCrit.data.incidentCode, 'INC-204');

  const boot2 = await api('/api/admin/bootstrap', { headers: authHeaders });
  assert.equal(boot2.data.globalThreat.level, 'CRITICAL');
  const warning204 = boot2.data.shortageWarnings.find((w) => w.incidentCode === 'INC-204');
  assert.ok(warning204);
  assert.equal(warning204.gaps[0].topRecommendation.unitCode, 'AMB-01');
  assert.equal(warning204.gaps[0].topRecommendation.sourceIncidentCode, 'INC-101');

  const inc204 = boot2.data.incidents.find((i) => i.incidentCode === 'INC-204');

  // Incompatible reallocation (FT-03 Fire Engine -> INC-204 Medical) must fail (400)
  const incompat = await api('/api/admin/resources/reallocate', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      resourceId: ft03.id,
      fromIncidentId: inc102.id,
      toIncidentId: inc204.id,
      confirmed: true,
    }),
  });
  assert.equal(incompat.status, 400);

  // Step 7-13: Confirm reallocation of AMB-01 from INC-101 to INC-204
  const realloc = await api('/api/admin/resources/reallocate', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      resourceId: amb01.id,
      fromIncidentId: inc101.id,
      toIncidentId: inc204.id,
      reason: 'Critical medical emergency needs immediate ALS ambulance',
      confirmed: true,
    }),
  });
  assert.equal(realloc.status, 200);
  assert.equal(realloc.data.summary.destAfterShortage, 0);
  assert.equal(realloc.data.summary.sourceAfterShortage, 1);

  const boot3 = await api('/api/admin/bootstrap', { headers: authHeaders });
  const amb01After = boot3.data.resources.find((r) => r.id === amb01.id);
  const inc101After = boot3.data.incidents.find((i) => i.id === inc101.id);
  const inc204After = boot3.data.incidents.find((i) => i.id === inc204.id);
  assert.equal(amb01After.assignedIncidentCode, 'INC-204');
  assert.equal(inc204After.shortageSummary.underResourced, false);
  assert.equal(inc101After.shortageSummary.underResourced, true);
  assert.equal(inc101After.shortageSummary.shortageCount, 1);
  assert.ok(boot3.data.reallocationHistory.some((h) => h.action === 'RESOURCE_REALLOCATED'));

  // Double-assignment invariant: AMB-01 cannot be dispatched to INC-102 after transfer
  const doubleAssign = await api('/api/admin/dispatch', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ incidentId: inc102.id, resourceIds: [amb01.id] }),
  });
  assert.equal(doubleAssign.status, 409);

  // Reset simulation restores clean state
  const resetRes = await api('/api/admin/simulation/reset', {
    method: 'POST',
    headers: authHeaders,
  });
  assert.equal(resetRes.status, 200);
  const boot4 = await api('/api/admin/bootstrap', { headers: authHeaders });
  assert.equal(boot4.data.globalThreat.level, 'ELEVATED');
  assert.equal(boot4.data.shortageWarnings.length, 0);
  assert.equal(boot4.data.incidents.some((i) => i.incidentCode === 'INC-204'), false);
});

test('Simulated Live Dispatch: auto-dispatch, deterministic route, tick lifecycle, citizen isolation & demo controls', async () => {
  // Verify deterministic route generation
  const r1 = generateDeterministicRoute(18.5029, 73.8325, 18.5308, 73.8475, 10);
  const r2 = generateDeterministicRoute(18.5029, 73.8325, 18.5308, 73.8475, 10);
  assert.deepEqual(r1, r2);
  assert.equal(r1.length, 11);

  const login = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: 'admin@resq.gov.in',
      password: 'Admin@ResQ2026',
      expectedRole: 'admin',
    }),
  });
  const authHeaders = { Authorization: `Bearer ${login.data.token}` };

  // Complete any active dispatches & ensure clean baseline
  await api('/api/admin/simulation/complete', { method: 'POST', headers: authHeaders });

  // Citizen submits a Fire incident -> auto-dispatches Fire Engine + Ambulance
  const fireSubmit = await api('/api/incidents', {
    method: 'POST',
    headers: { 'X-Session-Id': 'sess-fire-sim' },
    body: JSON.stringify({
      category: 'Fire',
      title: 'Kothrud Bakery Kitchen Fire',
      description: 'Gas cylinder flare-up on ground floor.',
      citizenSeverity: 'Medium',
      injuriesCount: 0,
      affectedCount: 4,
      trappedCount: 0,
      location: 'Kothrud, Pune',
      lat: 18.5082,
      lng: 73.8091,
    }),
  });
  assert.equal(fireSubmit.status, 201);
  assert.ok(fireSubmit.data.autoDispatch);
  assert.ok(fireSubmit.data.autoDispatch.dispatched.length >= 1);

  // Citizen isolation: submitting session sees its own dispatches; another session sees 0
  const myDisp = await api('/api/my-dispatches', { headers: { 'X-Session-Id': 'sess-fire-sim' } });
  assert.equal(myDisp.status, 200);
  assert.ok(myDisp.data.dispatches.length >= 1);
  assert.equal(myDisp.data.dispatches[0].simulationLabel, 'SIMULATED MOVEMENT — DEMO MODE');

  const otherDisp = await api('/api/my-dispatches', { headers: { 'X-Session-Id': 'sess-stranger' } });
  assert.equal(otherDisp.status, 200);
  assert.equal(otherDisp.data.dispatches.length, 0);

  // Pause & Resume checks
  const pauseRes = await api('/api/admin/simulation/pause', { method: 'POST', headers: authHeaders });
  assert.equal(pauseRes.status, 200);
  assert.equal(pauseRes.data.simulationState.paused, true);

  const db = getDb();
  const pausedTick = stepSimulationTick(db);
  assert.equal(pausedTick.changed, false);

  const resumeRes = await api('/api/admin/simulation/resume', { method: 'POST', headers: authHeaders });
  assert.equal(resumeRes.status, 200);
  assert.equal(resumeRes.data.simulationState.paused, false);

  // Advance ticks until vehicles reach ON_SCENE (DISPATCHED -> EN_ROUTE -> ARRIVED -> ON_SCENE)
  for (let i = 0; i < 25; i++) {
    stepSimulationTick(db);
  }

  const afterTicks = await api('/api/admin/bootstrap', { headers: authHeaders });
  const simDispatches = afterTicks.data.simulationState.dispatches;
  assert.ok(simDispatches.length >= 1);
  assert.ok(simDispatches.every((d) => d.vehicleStatus === 'ON_SCENE' && d.progressPct === 100));
  assert.ok(afterTicks.data.activityLogs.some((l) => l.action === 'VEHICLE_EN_ROUTE'));
  assert.ok(afterTicks.data.activityLogs.some((l) => l.action === 'VEHICLE_ARRIVED'));
  assert.ok(afterTicks.data.activityLogs.some((l) => l.action === 'UNIT_ON_SCENE'));

  // Complete Active Dispatches -> vehicles return to base & become Available
  const completeRes = await api('/api/admin/simulation/complete', {
    method: 'POST',
    headers: authHeaders,
  });
  assert.equal(completeRes.status, 200);
  assert.ok(completeRes.data.completedCount >= 1);
  assert.equal(completeRes.data.simulationState.dispatches.length, 0);

  // Demo Control Panel: Simulate Medical Emergency
  const demoMed = await api('/api/admin/simulation/demo-incident', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ category: 'Medical' }),
  });
  assert.equal(demoMed.status, 201);
  assert.ok(demoMed.data.incidentCode.startsWith('INC-'));
});
