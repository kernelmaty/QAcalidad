-- ============================================================
-- QA MAESTRO — SCHEMA PostgreSQL
-- Multi-tenant: cada empresa es un "tenant"
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- -------------------------------------------------------
-- TENANTS (empresas / call centers)
-- -------------------------------------------------------
CREATE TABLE tenants (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name          TEXT NOT NULL,
  slug          TEXT UNIQUE NOT NULL,         -- para subdomain o URL
  plan          TEXT NOT NULL DEFAULT 'trial' CHECK (plan IN ('trial','starter','pro','enterprise')),
  
  -- Stripe
  stripe_customer_id      TEXT UNIQUE,
  stripe_subscription_id  TEXT UNIQUE,
  stripe_status           TEXT DEFAULT 'inactive',  -- active | past_due | canceled
  
  -- Límites por plan
  audits_per_month  INT DEFAULT 50,
  agents_limit      INT DEFAULT 10,
  
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

-- -------------------------------------------------------
-- USERS (pertenecen a un tenant)
-- -------------------------------------------------------
CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id     UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  email         TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  full_name     TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'analyst' CHECK (role IN ('admin','supervisor','analyst')),
  is_active     BOOLEAN DEFAULT TRUE,
  last_login    TIMESTAMPTZ,
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(tenant_id, email)
);

-- -------------------------------------------------------
-- AGENTS (los agentes del call center auditados)
-- -------------------------------------------------------
CREATE TABLE agents (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id     UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  full_name     TEXT NOT NULL,
  employee_code TEXT,
  team          TEXT,
  is_active     BOOLEAN DEFAULT TRUE,
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(tenant_id, employee_code)
);

-- -------------------------------------------------------
-- QA FORMS (formularios configurables por tenant)
-- -------------------------------------------------------
CREATE TABLE qa_forms (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id     UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name          TEXT NOT NULL,
  description   TEXT,
  is_default    BOOLEAN DEFAULT FALSE,
  criteria      JSONB NOT NULL,   -- array [{criterio, descripcion, peso}]
  rules         TEXT,             -- reglas de negocio / contexto RAG
  created_by    UUID REFERENCES users(id),
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

-- -------------------------------------------------------
-- AUDITS (resultado de cada auditoría)
-- -------------------------------------------------------
CREATE TABLE audits (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  agent_id        UUID REFERENCES agents(id),
  qa_form_id      UUID REFERENCES qa_forms(id),
  audited_by      UUID REFERENCES users(id),
  
  -- Input
  transcript      TEXT NOT NULL,
  call_date       DATE,
  call_duration   INT,              -- segundos
  call_reference  TEXT,             -- ID externo del call center
  
  -- Output IA
  score_total     NUMERIC(5,2),
  cuartil         TEXT CHECK (cuartil IN ('Q1','Q2','Q3','Q4')),
  result_json     JSONB,            -- JSON completo devuelto por Claude
  
  -- Metadata
  model_used      TEXT DEFAULT 'claude-sonnet-4-20250514',
  tokens_used     INT,
  status          TEXT DEFAULT 'pending' CHECK (status IN ('pending','processing','completed','error')),
  error_message   TEXT,
  
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  completed_at    TIMESTAMPTZ
);

-- -------------------------------------------------------
-- USAGE (contador mensual para billing)
-- -------------------------------------------------------
CREATE TABLE usage_logs (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id   UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  audit_id    UUID REFERENCES audits(id),
  period      TEXT NOT NULL,    -- '2025-04' formato YYYY-MM
  tokens_used INT DEFAULT 0,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- Aggregated view para billing
CREATE VIEW monthly_usage AS
SELECT 
  tenant_id,
  period,
  COUNT(*) as total_audits,
  SUM(tokens_used) as total_tokens
FROM usage_logs
GROUP BY tenant_id, period;

-- -------------------------------------------------------
-- INDEXES
-- -------------------------------------------------------
CREATE INDEX idx_audits_tenant     ON audits(tenant_id);
CREATE INDEX idx_audits_agent      ON audits(agent_id);
CREATE INDEX idx_audits_created    ON audits(created_at DESC);
CREATE INDEX idx_audits_cuartil    ON audits(tenant_id, cuartil);
CREATE INDEX idx_usage_period      ON usage_logs(tenant_id, period);
CREATE INDEX idx_users_tenant      ON users(tenant_id);

-- -------------------------------------------------------
-- TRIGGERS: updated_at automático
-- -------------------------------------------------------
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_tenants_updated BEFORE UPDATE ON tenants
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_qa_forms_updated BEFORE UPDATE ON qa_forms
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- -------------------------------------------------------
-- SEED: plan limits helper
-- -------------------------------------------------------
CREATE OR REPLACE FUNCTION get_plan_limits(plan TEXT)
RETURNS TABLE(audits_per_month INT, agents_limit INT) AS $$
BEGIN
  RETURN QUERY SELECT
    CASE plan
      WHEN 'trial'      THEN 50
      WHEN 'starter'    THEN 500
      WHEN 'pro'        THEN 2000
      WHEN 'enterprise' THEN 999999
    END,
    CASE plan
      WHEN 'trial'      THEN 5
      WHEN 'starter'    THEN 25
      WHEN 'pro'        THEN 100
      WHEN 'enterprise' THEN 999999
    END;
END;
$$ LANGUAGE plpgsql;
