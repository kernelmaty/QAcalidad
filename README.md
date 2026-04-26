# QA MAESTRO — Auditor IA Call Center

Stack: React · Node/Express · PostgreSQL · Stripe · Anthropic API

## Arquitectura

```
qa-maestro/
├── backend/
│   └── src/
│       ├── index.js                  # Entry point, middlewares, rutas
│       ├── db/
│       │   ├── pool.js               # Connection pool + helpers
│       │   └── schema.sql            # Schema completo PostgreSQL
│       ├── middleware/
│       │   └── auth.js               # JWT + tenant isolation + usage guard
│       ├── routes/
│       │   ├── auth.js               # Login, register, /me
│       │   ├── audits.js             # CRUD auditorías + stats
│       │   ├── agents.js             # CRUD agentes
│       │   ├── forms.js              # CRUD formularios QA
│       │   ├── billing.js            # Stripe checkout + webhook + usage
│       │   └── tenants.js            # Admin tenant management
│       └── services/
│           └── auditService.js       # Core: Claude API + score + persistencia
└── frontend/
    └── src/
        ├── App.jsx                   # Router + layout protegido
        ├── lib/api.js                # Axios + interceptores JWT/402
        ├── hooks/useAuth.js          # Zustand auth store
        ├── pages/
        │   ├── Dashboard.jsx         # Stats + Recharts + recent audits
        │   ├── NewAudit.jsx          # Form + submit + resultado
        │   └── Billing.jsx           # Planes Stripe + usage meter
        └── components/
            └── audit/AuditResult.jsx # Score hero + criterios + causa raíz
```

## Multi-tenant

Cada empresa es un `tenant`. El campo `tenant_id` está en TODAS las tablas y se filtra
automáticamente en cada query. Un usuario de empresa A nunca puede ver datos de empresa B.

El middleware `authenticate` inyecta `req.user.tenant_id` en cada request protegido.

## Billing (Stripe)

Flujo:
1. Admin → POST /api/billing/checkout → Stripe Checkout hosted page
2. Stripe → POST /api/billing/webhook → actualiza `tenants.plan` y `stripe_status`
3. Cada request de auditoría pasa por `requireActiveSubscription` + `checkUsageLimit`
4. Admin → POST /api/billing/portal → Stripe Customer Portal (cancel, upgrade, invoices)

Planes configurados:
| Plan       | Auditorías/mes | Agentes | Precio sugerido |
|------------|---------------|---------|-----------------|
| trial      | 50            | 5       | Gratis          |
| starter    | 500           | 25      | USD 49/mes      |
| pro        | 2000          | 100     | USD 149/mes     |
| enterprise | ∞             | ∞       | A consultar     |

## Setup local

```bash
# 1. Base de datos
createdb qa_maestro
psql qa_maestro < backend/src/db/schema.sql

# 2. Backend
cd backend
cp ../.env.example .env   # completar variables
npm install
npm run dev

# 3. Frontend
cd frontend
npm install
npm run dev

# 4. Stripe webhook (desarrollo)
stripe listen --forward-to localhost:3001/api/billing/webhook
```

## Deploy (producción)

Backend → Railway / Render / EC2
Frontend → Vercel / Netlify
DB → Railway PostgreSQL / Supabase / RDS

Variables de entorno críticas para producción:
- DATABASE_URL (connection string con SSL)
- JWT_SECRET (mínimo 32 chars, aleatorio)
- ANTHROPIC_API_KEY
- STRIPE_SECRET_KEY (live, no test)
- STRIPE_WEBHOOK_SECRET (del endpoint de producción en Stripe Dashboard)
- FRONTEND_URL (dominio de producción para CORS y redirects de Stripe)

## Pendiente para v1 completa

- [ ] Login page (React)
- [ ] Agents CRUD (routes/agents.js + página)
- [ ] Forms builder (routes/forms.js + página)
- [ ] Audit history con filtros
- [ ] Export CSV/PDF de auditorías
- [ ] Email notifications (SendGrid/Resend)
- [ ] Job queue para auditorías masivas (BullMQ + Redis)
- [ ] Audit batch upload (CSV de transcripciones)
- [ ] Role-based UI (admin vs analyst)
