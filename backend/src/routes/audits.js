const express = require('express');
const { z } = require('zod');
const { authenticate, requireActiveSubscription, checkUsageLimit } = require('../middleware/auth');
const { createAndRunAudit } = require('../services/auditService');
const { query } = require('../db/pool');

const router = express.Router();
router.use(authenticate);

// ── POST /api/audits — Run new audit ────────────────────
const createSchema = z.object({
  agent_id:   z.string().uuid(),
  form_id:    z.string().uuid(),
  transcript: z.string().min(50, 'Transcript too short'),
  call_date:  z.string().optional(),
  call_ref:   z.string().optional(),
});

router.post('/',
  requireActiveSubscription,
  checkUsageLimit,
  async (req, res, next) => {
    try {
      const data = createSchema.parse(req.body);
      const { auditId, result } = await createAndRunAudit({
        tenantId:  req.user.tenant_id,
        userId:    req.user.id,
        agentId:   data.agent_id,
        formId:    data.form_id,
        transcript: data.transcript,
        callDate:  data.call_date,
        callRef:   data.call_ref,
      });
      res.status(201).json({ audit_id: auditId, ...result });
    } catch (e) {
      if (e.name === 'ZodError') return res.status(400).json({ error: e.errors });
      next(e);
    }
  }
);

// ── GET /api/audits — List with filters ─────────────────
router.get('/', async (req, res, next) => {
  try {
    const { agent_id, cuartil, from, to, page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * Math.min(limit, 100);

    let where = ['a.tenant_id = $1'];
    const params = [req.user.tenant_id];
    let p = 2;

    if (agent_id) { where.push(`a.agent_id = $${p++}`); params.push(agent_id); }
    if (cuartil)  { where.push(`a.cuartil = $${p++}`);  params.push(cuartil); }
    if (from)     { where.push(`a.created_at >= $${p++}`); params.push(from); }
    if (to)       { where.push(`a.created_at <= $${p++}`); params.push(to); }

    const whereStr = where.join(' AND ');
    params.push(limit, offset);

    const [dataRes, countRes] = await Promise.all([
      query(`SELECT a.id, a.score_total, a.cuartil, a.status, a.created_at, a.call_date, a.call_reference,
                    ag.full_name as agent_name, ag.team,
                    u.full_name as audited_by_name,
                    f.name as form_name
             FROM audits a
             LEFT JOIN agents ag ON ag.id = a.agent_id
             LEFT JOIN users u ON u.id = a.audited_by
             LEFT JOIN qa_forms f ON f.id = a.qa_form_id
             WHERE ${whereStr}
             ORDER BY a.created_at DESC
             LIMIT $${p} OFFSET $${p+1}`, params),
      query(`SELECT COUNT(*) FROM audits a WHERE ${whereStr}`,
            params.slice(0, -2))
    ]);

    res.json({
      data: dataRes.rows,
      total: parseInt(countRes.rows[0].count),
      page: parseInt(page),
      pages: Math.ceil(countRes.rows[0].count / limit),
    });
  } catch (e) { next(e); }
});

// ── GET /api/audits/:id — Full detail ───────────────────
router.get('/:id', async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT a.*, ag.full_name as agent_name, ag.team, ag.employee_code,
              u.full_name as audited_by_name, f.name as form_name
       FROM audits a
       LEFT JOIN agents ag ON ag.id = a.agent_id
       LEFT JOIN users u ON u.id = a.audited_by
       LEFT JOIN qa_forms f ON f.id = a.qa_form_id
       WHERE a.id = $1 AND a.tenant_id = $2`,
      [req.params.id, req.user.tenant_id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Audit not found' });
    res.json(rows[0]);
  } catch (e) { next(e); }
});

// ── GET /api/audits/stats/summary — Dashboard stats ─────
router.get('/stats/summary', async (req, res, next) => {
  try {
    const period = new Date().toISOString().slice(0, 7);
    const { rows } = await query(
      `SELECT
        COUNT(*) FILTER (WHERE status = 'completed') as total_completed,
        ROUND(AVG(score_total) FILTER (WHERE status = 'completed'), 1) as avg_score,
        COUNT(*) FILTER (WHERE cuartil = 'Q1') as q1,
        COUNT(*) FILTER (WHERE cuartil = 'Q2') as q2,
        COUNT(*) FILTER (WHERE cuartil = 'Q3') as q3,
        COUNT(*) FILTER (WHERE cuartil = 'Q4') as q4,
        COUNT(*) FILTER (WHERE created_at >= date_trunc('month', NOW())) as this_month
       FROM audits WHERE tenant_id = $1`,
      [req.user.tenant_id]
    );
    res.json(rows[0]);
  } catch (e) { next(e); }
});

module.exports = router;
