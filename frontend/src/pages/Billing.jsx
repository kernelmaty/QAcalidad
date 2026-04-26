import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { api } from '../lib/api';

const PLANS = [
  {
    id: 'starter',
    name: 'Starter',
    price: 'USD 49',
    period: '/mes',
    features: ['500 auditorías/mes', '25 agentes', 'Formularios ilimitados', 'Dashboard & reportes'],
    color: 'border-slate-700',
    cta: 'bg-slate-700 hover:bg-slate-600',
  },
  {
    id: 'pro',
    name: 'Pro',
    price: 'USD 149',
    period: '/mes',
    features: ['2000 auditorías/mes', '100 agentes', 'API acceso', 'Exportación CSV/PDF', 'Soporte prioritario'],
    color: 'border-violet-500',
    highlight: true,
    cta: 'bg-violet-600 hover:bg-violet-500',
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    price: 'A consultar',
    period: '',
    features: ['Auditorías ilimitadas', 'Agentes ilimitados', 'SSO / SAML', 'SLA dedicado', 'Onboarding incluido'],
    color: 'border-slate-700',
    cta: 'bg-slate-700 hover:bg-slate-600',
  },
];

export default function Billing() {
  const [loading, setLoading] = useState(null);

  const { data: usage } = useQuery({
    queryKey: ['usage'],
    queryFn: () => api.get('/billing/usage').then(r => r.data),
  });

  const checkoutMutation = useMutation({
    mutationFn: (plan) => api.post('/billing/checkout', { plan }).then(r => r.data),
    onSuccess: (data) => window.location.href = data.checkout_url,
  });

  const portalMutation = useMutation({
    mutationFn: () => api.post('/billing/portal').then(r => r.data),
    onSuccess: (data) => window.location.href = data.portal_url,
  });

  return (
    <div className="max-w-5xl mx-auto py-8 px-4">
      <h1 className="text-2xl font-bold text-white mb-2">Planes y Facturación</h1>
      <p className="text-slate-400 text-sm mb-8">Plan actual: <span className="text-violet-400 font-semibold">{usage?.plan?.toUpperCase() || '...'}</span></p>

      {/* Usage bar */}
      {usage && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 mb-8">
          <div className="flex justify-between text-sm mb-3">
            <span className="text-white font-medium">Uso este mes — {usage.period}</span>
            <span className="text-slate-400">{usage.used} / {usage.limit} auditorías</span>
          </div>
          <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full bg-violet-500 transition-all"
              style={{ width: `${Math.min((usage.used / usage.limit) * 100, 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Plans */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        {PLANS.map(plan => (
          <div key={plan.id} className={`bg-slate-900 border rounded-xl p-6 relative ${plan.color} ${plan.highlight ? 'ring-1 ring-violet-500/30' : ''}`}>
            {plan.highlight && (
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-violet-600 text-white text-xs px-3 py-1 rounded-full font-semibold">
                Más popular
              </div>
            )}
            <div className="text-lg font-bold text-white mb-1">{plan.name}</div>
            <div className="text-2xl font-bold font-mono text-white">{plan.price}<span className="text-slate-500 text-sm font-normal">{plan.period}</span></div>
            <ul className="mt-5 mb-6 space-y-2">
              {plan.features.map((f, i) => (
                <li key={i} className="flex items-center gap-2 text-sm text-slate-400">
                  <span className="text-emerald-400">✓</span> {f}
                </li>
              ))}
            </ul>
            <button
              onClick={() => plan.id !== 'enterprise' ? checkoutMutation.mutate(plan.id) : null}
              disabled={checkoutMutation.isPending || usage?.plan === plan.id}
              className={`w-full py-2.5 text-white text-sm font-semibold rounded-lg transition-colors ${plan.cta} disabled:opacity-40 disabled:cursor-not-allowed`}
            >
              {usage?.plan === plan.id ? 'Plan actual' : plan.id === 'enterprise' ? 'Contactar' : 'Suscribirse'}
            </button>
          </div>
        ))}
      </div>

      {/* Manage subscription */}
      {usage?.plan !== 'trial' && (
        <div className="text-center">
          <button
            onClick={() => portalMutation.mutate()}
            disabled={portalMutation.isPending}
            className="text-sm text-slate-400 hover:text-white underline underline-offset-4 transition-colors"
          >
            {portalMutation.isPending ? 'Redirigiendo...' : 'Gestionar suscripción en Stripe →'}
          </button>
        </div>
      )}
    </div>
  );
}
