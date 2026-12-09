import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { createApp } from '../index.js';
import { resetDbInstanceForTest } from '../db.js';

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
