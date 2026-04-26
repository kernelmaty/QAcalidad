const express = require('express');
const Stripe = require('stripe');
const { authenticate, requireRole } = require('../middleware/auth');
const { query } = require('../db/pool');

const stripe = Stripe(process.env.STRIPE_SECRET_KEY);
const router = express.Router();

// Plans → Stripe Price IDs (configurar en .env)
const PLANS = {
  starter:    { priceId: process.env.STRIPE_PRICE_STARTER,    audits: 500,    agents: 25  },
  pro:        { priceId: process.env.STRIPE_PRICE_PRO,         audits: 2000,   agents: 100 },
  enterprise: { priceId: process.env.STRIPE_PRICE_ENTERPRISE,  audits: 999999, agents: 999999 },
};

// ── POST /api/billing/checkout — Create Stripe Checkout session
router.post('/checkout', authenticate, requireRole('admin'), async (req, res, next) => {
  try {
    const { plan } = req.body;
    if (!PLANS[plan]) return res.status(400).json({ error: 'Invalid plan' });

    // Get or create Stripe customer
    let customerId = req.user.stripe_customer_id;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: req.user.email,
        name:  req.user.full_name,
        metadata: { tenant_id: req.user.tenant_id },
      });
      customerId = customer.id;
      await query(
        `UPDATE tenants SET stripe_customer_id = $1 WHERE id = $2`,
        [customerId, req.user.tenant_id]
      );
    }

    const session = await stripe.checkout.sessions.create({
      customer:   customerId,
      mode:       'subscription',
      line_items: [{ price: PLANS[plan].priceId, quantity: 1 }],
      success_url: `${process.env.FRONTEND_URL}/billing/success?session={CHECKOUT_SESSION_ID}`,
      cancel_url:  `${process.env.FRONTEND_URL}/billing`,
      metadata:    { tenant_id: req.user.tenant_id, plan },
      subscription_data: {
        metadata: { tenant_id: req.user.tenant_id, plan },
      },
    });

    res.json({ checkout_url: session.url });
  } catch (e) { next(e); }
});

// ── POST /api/billing/portal — Customer portal (manage subscription)
router.post('/portal', authenticate, requireRole('admin'), async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT stripe_customer_id FROM tenants WHERE id = $1`,
      [req.user.tenant_id]
    );
    if (!rows[0]?.stripe_customer_id) return res.status(400).json({ error: 'No subscription found' });

    const session = await stripe.billingPortal.sessions.create({
      customer:   rows[0].stripe_customer_id,
      return_url: `${process.env.FRONTEND_URL}/billing`,
    });
    res.json({ portal_url: session.url });
  } catch (e) { next(e); }
});

// ── GET /api/billing/usage — Current period usage ────────
router.get('/usage', authenticate, async (req, res, next) => {
  try {
    const period = new Date().toISOString().slice(0, 7);
    const { rows } = await query(
      `SELECT COUNT(*) as used, SUM(tokens_used) as tokens
       FROM usage_logs WHERE tenant_id = $1 AND period = $2`,
      [req.user.tenant_id, period]
    );
    res.json({
      period,
      used:   parseInt(rows[0].used) || 0,
      limit:  req.user.audits_per_month,
      tokens: parseInt(rows[0].tokens) || 0,
      plan:   req.user.plan,
    });
  } catch (e) { next(e); }
});

// ── POST /api/billing/webhook — Stripe webhook ───────────
// IMPORTANT: must be mounted BEFORE express.json() in index.js
router.post('/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  const sig = req.headers['stripe-signature'];
  let event;

  try {
    event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (e) {
    return res.status(400).send(`Webhook Error: ${e.message}`);
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object;
        const { tenant_id, plan } = session.metadata;
        const planConfig = PLANS[plan];
        await query(
          `UPDATE tenants SET
            plan = $1, stripe_status = 'active',
            stripe_subscription_id = $2,
            audits_per_month = $3, agents_limit = $4
           WHERE id = $5`,
          [plan, session.subscription, planConfig.audits, planConfig.agents, tenant_id]
        );
        break;
      }

      case 'customer.subscription.updated': {
        const sub = event.data.object;
        await query(
          `UPDATE tenants SET stripe_status = $1 WHERE stripe_subscription_id = $2`,
          [sub.status, sub.id]
        );
        break;
      }

      case 'customer.subscription.deleted': {
        const sub = event.data.object;
        await query(
          `UPDATE tenants SET
            stripe_status = 'canceled', plan = 'trial',
            audits_per_month = 50, agents_limit = 5
           WHERE stripe_subscription_id = $1`,
          [sub.id]
        );
        break;
      }

      case 'invoice.payment_failed': {
        const invoice = event.data.object;
        await query(
          `UPDATE tenants SET stripe_status = 'past_due'
           WHERE stripe_customer_id = $1`,
          [invoice.customer]
        );
        break;
      }
    }

    res.json({ received: true });
  } catch (e) {
    console.error('Webhook handler error:', e);
    res.status(500).json({ error: 'Webhook handler failed' });
  }
});

module.exports = router;
