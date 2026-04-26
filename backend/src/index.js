require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');

const authRoutes   = require('./routes/auth');
const auditRoutes  = require('./routes/audits');
const agentRoutes  = require('./routes/agents');
const formRoutes   = require('./routes/forms');
const billingRoutes = require('./routes/billing');
const tenantRoutes = require('./routes/tenants');
const { errorHandler } = require('./middleware/errorHandler');
const logger = require('./lib/logger');

const app = express();

// ── Security ────────────────────────────────────────────
app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true,
}));

// Stripe webhooks need raw body — BEFORE json middleware
app.use('/api/billing/webhook', express.raw({ type: 'application/json' }));
app.use(express.json({ limit: '2mb' }));

// ── Rate limiting ────────────────────────────────────────
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 200 });
const auditLimiter = rateLimit({ windowMs: 60 * 1000, max: 10, message: 'Too many audit requests' });
app.use('/api', limiter);
app.use('/api/audits', auditLimiter);

// ── Routes ───────────────────────────────────────────────
app.use('/api/auth',    authRoutes);
app.use('/api/audits',  auditRoutes);
app.use('/api/agents',  agentRoutes);
app.use('/api/forms',   formRoutes);
app.use('/api/billing', billingRoutes);
app.use('/api/tenants', tenantRoutes);

app.get('/api/health', (req, res) => res.json({ status: 'ok', ts: new Date() }));

// ── Error handling ───────────────────────────────────────
app.use(errorHandler);

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => logger.info(`QA Maestro backend running on :${PORT}`));

module.exports = app;
