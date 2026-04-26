const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const { query, withTransaction } = require('../db/pool');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

function signToken(userId) {
  return jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: '8h' });
}

// ── POST /api/auth/register — Create tenant + admin user
const registerSchema = z.object({
  company_name: z.string().min(2),
  slug:         z.string().min(2).regex(/^[a-z0-9-]+$/, 'Slug: lowercase, numbers, hyphens only'),
  full_name:    z.string().min(2),
  email:        z.string().email(),
  password:     z.string().min(8),
});

router.post('/register', async (req, res, next) => {
  try {
    const data = registerSchema.parse(req.body);
    const hash = await bcrypt.hash(data.password, 12);

    const result = await withTransaction(async (client) => {
      // Create tenant
      const { rows: [tenant] } = await client.query(
        `INSERT INTO tenants (name, slug, plan) VALUES ($1, $2, 'trial') RETURNING id`,
        [data.company_name, data.slug]
      );
      // Create admin user
      const { rows: [user] } = await client.query(
        `INSERT INTO users (tenant_id, email, password_hash, full_name, role)
         VALUES ($1, $2, $3, $4, 'admin') RETURNING id`,
        [tenant.id, data.email, hash, data.full_name]
      );
      return { tenantId: tenant.id, userId: user.id };
    });

    res.status(201).json({ token: signToken(result.userId), message: 'Account created' });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'Email or slug already exists' });
    if (e.name === 'ZodError') return res.status(400).json({ error: e.errors });
    next(e);
  }
});

// ── POST /api/auth/login ─────────────────────────────────
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email and password required' });

    const { rows } = await query(
      `SELECT u.id, u.password_hash, u.is_active, t.slug
       FROM users u JOIN tenants t ON t.id = u.tenant_id
       WHERE u.email = $1`,
      [email.toLowerCase()]
    );

    if (!rows.length || !await bcrypt.compare(password, rows[0].password_hash)) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    if (!rows[0].is_active) return res.status(403).json({ error: 'Account deactivated' });

    await query(`UPDATE users SET last_login = NOW() WHERE id = $1`, [rows[0].id]);

    res.json({ token: signToken(rows[0].id) });
  } catch (e) { next(e); }
});

// ── GET /api/auth/me ─────────────────────────────────────
router.get('/me', authenticate, (req, res) => {
  const { id, email, full_name, role, tenant_id, tenant_slug, plan, audits_per_month } = req.user;
  res.json({ id, email, full_name, role, tenant_id, tenant_slug, plan, audits_per_month });
});

module.exports = router;
