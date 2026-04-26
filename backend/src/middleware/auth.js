const jwt = require('jsonwebtoken');
const { query } = require('../db/pool');

// ── JWT Auth ─────────────────────────────────────────────
const authenticate = async (req, res, next) => {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Token required' });
    }

    const token = header.slice(7);
    const payload = jwt.verify(token, process.env.JWT_SECRET);

    // Fetch fresh user (catches deactivated accounts)
    const { rows } = await query(
      `SELECT u.id, u.tenant_id, u.email, u.full_name, u.role,
              t.plan, t.stripe_status, t.audits_per_month, t.slug as tenant_slug
       FROM users u
       JOIN tenants t ON t.id = u.tenant_id
       WHERE u.id = $1 AND u.is_active = TRUE`,
      [payload.userId]
    );

    if (!rows.length) return res.status(401).json({ error: 'User not found or inactive' });

    req.user = rows[0];
    next();
  } catch (e) {
    if (e.name === 'TokenExpiredError') return res.status(401).json({ error: 'Token expired' });
    return res.status(401).json({ error: 'Invalid token' });
  }
};

// ── Role guard ───────────────────────────────────────────
const requireRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ error: 'Insufficient permissions' });
  }
  next();
};

// ── Billing guard: subscription must be active ───────────
const requireActiveSubscription = (req, res, next) => {
  const { stripe_status, plan } = req.user;
  if (plan === 'trial' || stripe_status === 'active') return next();
  return res.status(402).json({
    error: 'Subscription required',
    code: 'SUBSCRIPTION_INACTIVE',
    redirectTo: '/billing'
  });
};

// ── Usage limit guard ────────────────────────────────────
const checkUsageLimit = async (req, res, next) => {
  try {
    const period = new Date().toISOString().slice(0, 7); // YYYY-MM
    const { rows } = await query(
      `SELECT COUNT(*) as count FROM usage_logs
       WHERE tenant_id = $1 AND period = $2`,
      [req.user.tenant_id, period]
    );
    const used = parseInt(rows[0].count);
    if (used >= req.user.audits_per_month) {
      return res.status(429).json({
        error: 'Monthly audit limit reached',
        code: 'USAGE_LIMIT',
        used,
        limit: req.user.audits_per_month,
        redirectTo: '/billing/upgrade'
      });
    }
    req.usageCount = used;
    next();
  } catch (e) {
    next(e);
  }
};

module.exports = { authenticate, requireRole, requireActiveSubscription, checkUsageLimit };
