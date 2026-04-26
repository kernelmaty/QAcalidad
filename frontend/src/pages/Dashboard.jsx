import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { Link } from 'react-router-dom';

const STAT_CARD = ({ label, value, sub, color = 'text-white' }) => (
  <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
    <div className="text-xs text-slate-500 uppercase tracking-wider mb-2">{label}</div>
    <div className={`text-3xl font-bold font-mono ${color}`}>{value ?? '—'}</div>
    {sub && <div className="text-xs text-slate-500 mt-1">{sub}</div>}
  </div>
);

export default function Dashboard() {
  const { data: stats } = useQuery({
    queryKey: ['stats'],
    queryFn: () => api.get('/audits/stats/summary').then(r => r.data),
  });

  const { data: usage } = useQuery({
    queryKey: ['usage'],
    queryFn: () => api.get('/billing/usage').then(r => r.data),
  });

  const { data: recent } = useQuery({
    queryKey: ['recent-audits'],
    queryFn: () => api.get('/audits?limit=5').then(r => r.data.data),
  });

  const cuartilData = [
    { name: 'Q1', value: parseInt(stats?.q1) || 0, color: '#ef4444' },
    { name: 'Q2', value: parseInt(stats?.q2) || 0, color: '#f59e0b' },
    { name: 'Q3', value: parseInt(stats?.q3) || 0, color: '#00e5ff' },
    { name: 'Q4', value: parseInt(stats?.q4) || 0, color: '#10b981' },
  ];

  const usagePct = usage ? Math.round((usage.used / usage.limit) * 100) : 0;

  return (
    <div className="max-w-6xl mx-auto py-8 px-4 space-y-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Dashboard</h1>
        <Link to="/audits/new" className="px-5 py-2.5 bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold rounded-lg transition-colors">
          ⚡ Nueva Auditoría
        </Link>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <STAT_CARD label="Total auditorías" value={stats?.total_completed} />
        <STAT_CARD label="Score promedio" value={stats?.avg_score} color="text-cyan-400" />
        <STAT_CARD label="Este mes" value={stats?.this_month} sub={`de ${usage?.limit || '—'} disponibles`} />
        <STAT_CARD label="Plan actual" value={usage?.plan?.toUpperCase()} color="text-violet-400" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Cuartil chart */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-white mb-4">Distribución por Cuartil</h3>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={cuartilData} barSize={40}>
              <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#64748b', fontSize: 12 }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: 8 }}
                labelStyle={{ color: '#94a3b8' }}
                itemStyle={{ color: '#e2e8f0' }}
              />
              <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                {cuartilData.map((d, i) => <Cell key={i} fill={d.color} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Usage meter */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-semibold text-white mb-1">Uso del mes</h3>
            <div className="text-xs text-slate-500 mb-4">{usage?.period || '...'}</div>
            <div className="flex justify-between text-sm mb-2">
              <span className="text-slate-400">{usage?.used || 0} usadas</span>
              <span className="text-slate-500">{usage?.limit || '?'} límite</span>
            </div>
            <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${usagePct > 90 ? 'bg-red-500' : usagePct > 70 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                style={{ width: `${Math.min(usagePct, 100)}%` }}
              />
            </div>
            <div className="text-xs text-slate-500 mt-2">{usagePct}% utilizado</div>
          </div>
          {usagePct > 80 && (
            <Link to="/billing/upgrade" className="mt-4 block text-center py-2 border border-violet-500/40 text-violet-400 rounded-lg text-sm hover:bg-violet-900/20 transition-colors">
              Actualizar plan →
            </Link>
          )}
        </div>
      </div>

      {/* Recent audits */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <h3 className="text-sm font-semibold text-white">Últimas Auditorías</h3>
          <Link to="/audits" className="text-xs text-violet-400 hover:text-violet-300">Ver todas →</Link>
        </div>
        <table className="w-full">
          <thead>
            <tr className="text-xs text-slate-500 uppercase tracking-wider border-b border-slate-800">
              <th className="text-left px-5 py-3">Agente</th>
              <th className="text-left px-5 py-3">Formulario</th>
              <th className="text-left px-5 py-3">Score</th>
              <th className="text-left px-5 py-3">Cuartil</th>
              <th className="text-left px-5 py-3">Fecha</th>
            </tr>
          </thead>
          <tbody>
            {recent?.map(a => (
              <tr key={a.id} className="border-b border-slate-800/50 hover:bg-slate-800/30 transition-colors">
                <td className="px-5 py-3.5 text-sm text-white">{a.agent_name || '—'}</td>
                <td className="px-5 py-3.5 text-sm text-slate-400">{a.form_name || '—'}</td>
                <td className="px-5 py-3.5 font-mono font-bold text-cyan-400">{a.score_total ?? '—'}</td>
                <td className="px-5 py-3.5">
                  <span className={`text-xs font-mono px-2 py-0.5 rounded ${
                    a.cuartil === 'Q4' ? 'bg-emerald-900/30 text-emerald-400' :
                    a.cuartil === 'Q3' ? 'bg-cyan-900/30 text-cyan-400' :
                    a.cuartil === 'Q2' ? 'bg-amber-900/30 text-amber-400' :
                    'bg-red-900/30 text-red-400'}`}>{a.cuartil || '—'}</span>
                </td>
                <td className="px-5 py-3.5 text-sm text-slate-500">
                  {a.created_at ? new Date(a.created_at).toLocaleDateString('es-AR') : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
