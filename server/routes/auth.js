import crypto from 'node:crypto';
import express from 'express';
import bcrypt from 'bcryptjs';
import { getDb } from '../db.js';
import { requireAuth, signToken } from '../middleware/auth.js';

const router = express.Router();

router.post('/register', (req, res) => {
  const { email, password, fullName, phone } = req.body || {};
  if (!email || typeof email !== 'string' || !email.includes('@')) {
    return res.status(400).json({ error: 'Valid email is required.' });
  }
  if (!password || typeof password !== 'string' || password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }
  if (!fullName || typeof fullName !== 'string' || fullName.trim().length < 2) {
    return res.status(400).json({ error: 'Full name is required.' });
  }

  const db = getDb();
  const normalizedEmail = email.trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM profiles WHERE email = ?').get(normalizedEmail);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const id = `usr-${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  const passwordHash = bcrypt.hashSync(password, 10);

  // Public registration is strictly limited to citizen role
  db.prepare(`
    INSERT INTO profiles (id, email, password_hash, full_name, phone, role, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 'citizen', ?, ?)
  `).run(id, normalizedEmail, passwordHash, fullName.trim(), phone ? String(phone).trim() : null, now, now);

  const user = { id, email: normalizedEmail, full_name: fullName.trim(), role: 'citizen' };
  const token = signToken(user);

  return res.status(201).json({
    token,
    user: {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
    },
  });
});

router.post('/login', (req, res) => {
  const { email, password, expectedRole } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const db = getDb();
  const user = db
    .prepare('SELECT * FROM profiles WHERE email = ?')
    .get(String(email).trim().toLowerCase());

  if (!user || !bcrypt.compareSync(String(password), user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  if (expectedRole === 'admin' && !['admin', 'dispatcher'].includes(user.role)) {
    return res.status(403).json({ error: 'Administrator account required for Command Centre access.' });
  }

  const token = signToken(user);
  return res.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
    },
  });
});

router.get('/me', requireAuth, (req, res) => {
  const db = getDb();
  const user = db.prepare('SELECT id, email, full_name, phone, role FROM profiles WHERE id = ?').get(req.user.sub);
  if (!user) {
    return res.status(401).json({ error: 'Session user no longer exists.' });
  }
  return res.json({
    user: {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      phone: user.phone,
      role: user.role,
    },
  });
});

export default router;
