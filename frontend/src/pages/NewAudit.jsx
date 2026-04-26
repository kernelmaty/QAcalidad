import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import AuditResult from '../components/audit/AuditResult';

export default function NewAudit() {
  const [form, setForm] = useState({ agent_id: '', form_id: '', transcript: '', call_ref: '' });
  const [result, setResult] = useState(null);

  const { data: agents } = useQuery({ queryKey: ['agents'], queryFn: () => api.get('/agents').then(r => r.data.data) });
  const { data: forms }  = useQuery({ queryKey: ['forms'],  queryFn: () => api.get('/forms').then(r => r.data) });

  const mutation = useMutation({
    mutationFn: () => api.post('/audits', form).then(r => r.data),
    onSuccess: data => setResult(data),
  });

  const canSubmit = form.agent_id && form.form_id && form.transcript.length >= 50;

  return (
    <div className="max-w-4xl mx-auto py-8 px-4">
      <h1 className="text-2xl font-bold text-white mb-6">Nueva Auditoría</h1>

      {!result ? (
        <div className="space-y-6">
          {/* Agent + Form selectors */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Agente</label>
              <select
                value={form.agent_id}
                onChange={e => setForm(f => ({ ...f, agent_id: e.target.value }))}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-white text-sm focus:border-cyan-500 focus:outline-none"
              >
                <option value="">Seleccionar agente...</option>
                {agents?.map(a => <option key={a.id} value={a.id}>{a.full_name} {a.team ? `· ${a.team}` : ''}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Formulario QA</label>
              <select
                value={form.form_id}
                onChange={e => setForm(f => ({ ...f, form_id: e.target.value }))}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-white text-sm focus:border-cyan-500 focus:outline-none"
              >
                <option value="">Seleccionar formulario...</option>
                {forms?.map(f => <option key={f.id} value={f.id}>{f.name} {f.is_default ? '★' : ''}</option>)}
              </select>
            </div>
          </div>

          {/* Call reference */}
          <div>
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">ID de llamada (opcional)</label>
            <input
              type="text"
              placeholder="Ej: CALL-2025-00123"
              value={form.call_ref}
              onChange={e => setForm(f => ({ ...f, call_ref: e.target.value }))}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-white text-sm focus:border-cyan-500 focus:outline-none"
            />
          </div>

          {/* Transcript */}
          <div>
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
              Transcripción
              <span className="ml-2 normal-case font-normal text-slate-500">({form.transcript.length} chars)</span>
            </label>
            <textarea
              rows={14}
              placeholder={"[AGENTE]: Hola buenas tardes...\n[CLIENTE]: Llamo porque..."}
              value={form.transcript}
              onChange={e => setForm(f => ({ ...f, transcript: e.target.value }))}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-white text-sm font-mono leading-relaxed focus:border-cyan-500 focus:outline-none resize-y"
            />
          </div>

          {/* Error */}
          {mutation.isError && (
            <div className="bg-red-900/30 border border-red-500/30 rounded-lg px-4 py-3 text-red-300 text-sm">
              {mutation.error?.response?.data?.error || 'Error al ejecutar la auditoría'}
            </div>
          )}

          {/* Submit */}
          <button
            onClick={() => mutation.mutate()}
            disabled={!canSubmit || mutation.isPending}
            className="w-full py-4 bg-violet-600 hover:bg-violet-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold rounded-xl transition-all flex items-center justify-center gap-3"
          >
            {mutation.isPending ? (
              <>
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Analizando llamada con IA...
              </>
            ) : '⚡ Ejecutar Auditoría'}
          </button>
        </div>
      ) : (
        <div>
          <AuditResult data={result} />
          <button
            onClick={() => { setResult(null); setForm({ agent_id: '', form_id: '', transcript: '', call_ref: '' }); }}
            className="mt-6 px-6 py-2 border border-slate-700 text-slate-400 rounded-lg hover:border-slate-500 hover:text-white transition-all text-sm"
          >
            ← Nueva auditoría
          </button>
        </div>
      )}
    </div>
  );
}
