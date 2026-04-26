const Anthropic = require('@anthropic-ai/sdk');
const { query, withTransaction } = require('../db/pool');
const logger = require('../lib/logger');

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// ── Build the audit prompt ───────────────────────────────
function buildPrompt(criteria, transcript, rules) {
  return {
    system: `Sos un analista de calidad experto en call centers.
Tu tarea es auditar llamadas de forma objetiva, consistente y basada en reglas.
- Evaluá cada criterio del formulario
- Justificá con evidencia textual exacta
- Detectá errores concretos y clasificalos
- Si no hay evidencia, marcá "No evidenciado" — NUNCA inventes
- Respondé SIEMPRE en JSON válido, sin texto adicional`,

    user: `FORMULARIO QA:
${JSON.stringify(criteria, null, 2)}

REGLAS DE NEGOCIO Y CONTEXTO:
${rules || 'Sin reglas adicionales.'}

TRANSCRIPCIÓN:
${transcript}

INSTRUCCIONES:
Para cada criterio evaluá:
- resultado: "Cumple" | "No cumple" | "Parcial" | "No evidenciado"
- score: 0-100
- evidencia: cita textual breve o "No evidenciado"
- error: null o { tipo: "Proceso|Conocimiento|Comunicación|Sistema|Compliance", descripcion, impacto }

score_total = promedio ponderado por pesos del formulario.

Cuartil:
- Q1: score < 50
- Q2: 50-69
- Q3: 70-84
- Q4: >= 85

Causa raíz: UNA sola, la más importante.

JSON requerido (exactamente este formato):
{
  "score_total": 0-100,
  "cuartil": "Q1|Q2|Q3|Q4",
  "evaluacion": [
    {
      "criterio": "string",
      "resultado": "Cumple|No cumple|Parcial|No evidenciado",
      "score": 0-100,
      "evidencia": "string",
      "error": null | { "tipo": "string", "descripcion": "string", "impacto": "string" }
    }
  ],
  "errores_detectados": [{ "tipo": "string", "descripcion": "string" }],
  "causa_raiz": { "categoria": "string", "explicacion": "string" },
  "observaciones_generales": "string"
}`
  };
}

// ── Run audit ────────────────────────────────────────────
async function runAudit({ auditId, tenantId, criteria, transcript, rules, userId }) {
  // Mark as processing
  await query(
    `UPDATE audits SET status = 'processing' WHERE id = $1`,
    [auditId]
  );

  try {
    const prompt = buildPrompt(criteria, transcript, rules);

    const response = await client.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 2000,
      system: prompt.system,
      messages: [{ role: 'user', content: prompt.user }],
    });

    const rawText = response.content.map(b => b.text || '').join('');
    const tokensUsed = response.usage.input_tokens + response.usage.output_tokens;

    // Parse JSON — strip markdown fences if present
    const clean = rawText.replace(/```json|```/g, '').trim();
    let result;
    try {
      result = JSON.parse(clean);
    } catch (parseErr) {
      throw new Error(`AI returned invalid JSON: ${clean.slice(0, 200)}`);
    }

    // Validate required fields
    if (typeof result.score_total !== 'number' || !result.cuartil || !Array.isArray(result.evaluacion)) {
      throw new Error('AI response missing required fields');
    }

    const period = new Date().toISOString().slice(0, 7);

    await withTransaction(async (client) => {
      // Update audit record
      await client.query(
        `UPDATE audits SET
          score_total  = $1,
          cuartil      = $2,
          result_json  = $3,
          tokens_used  = $4,
          status       = 'completed',
          completed_at = NOW()
         WHERE id = $5`,
        [result.score_total, result.cuartil, result, tokensUsed, auditId]
      );

      // Log usage for billing
      await client.query(
        `INSERT INTO usage_logs (tenant_id, audit_id, period, tokens_used)
         VALUES ($1, $2, $3, $4)`,
        [tenantId, auditId, period, tokensUsed]
      );
    });

    logger.info(`Audit ${auditId} completed — score: ${result.score_total} ${result.cuartil}`);
    return result;

  } catch (error) {
    await query(
      `UPDATE audits SET status = 'error', error_message = $1 WHERE id = $2`,
      [error.message, auditId]
    );
    logger.error(`Audit ${auditId} failed: ${error.message}`);
    throw error;
  }
}

// ── Create audit record and trigger ─────────────────────
async function createAndRunAudit({ tenantId, userId, agentId, formId, transcript, callDate, callRef }) {
  // Fetch form
  const { rows: formRows } = await query(
    `SELECT criteria, rules FROM qa_forms WHERE id = $1 AND tenant_id = $2`,
    [formId, tenantId]
  );
  if (!formRows.length) throw new Error('Form not found');

  const { criteria, rules } = formRows[0];

  // Create audit record
  const { rows } = await query(
    `INSERT INTO audits (tenant_id, agent_id, qa_form_id, audited_by, transcript, call_date, call_reference, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')
     RETURNING id`,
    [tenantId, agentId, formId, userId, transcript, callDate, callRef]
  );

  const auditId = rows[0].id;

  // Run (async — could be queued with Bull/BullMQ in production)
  const result = await runAudit({ auditId, tenantId, criteria, transcript, rules, userId });

  return { auditId, result };
}

module.exports = { createAndRunAudit };
