const CUARTIL_META = {
  Q1: { label: 'Bajo rendimiento',   color: 'text-red-400',   bg: 'bg-red-900/20',   border: 'border-red-500/30' },
  Q2: { label: 'Medio bajo',         color: 'text-amber-400', bg: 'bg-amber-900/20', border: 'border-amber-500/30' },
  Q3: { label: 'Medio alto',         color: 'text-cyan-400',  bg: 'bg-cyan-900/20',  border: 'border-cyan-500/30' },
  Q4: { label: 'Alto rendimiento',   color: 'text-emerald-400', bg: 'bg-emerald-900/20', border: 'border-emerald-500/30' },
};

const RESULTADO_STYLE = {
  'Cumple':          { dot: 'bg-emerald-400', text: 'text-emerald-400', border: 'border-emerald-500/40' },
  'No cumple':       { dot: 'bg-red-400',     text: 'text-red-400',     border: 'border-red-500/40' },
  'Parcial':         { dot: 'bg-amber-400',   text: 'text-amber-400',   border: 'border-amber-500/40' },
  'No evidenciado':  { dot: 'bg-slate-500',   text: 'text-slate-400',   border: 'border-slate-600' },
};

const TIPO_COLOR = {
  Proceso:      'text-amber-300',
  Conocimiento: 'text-blue-300',
  Comunicación: 'text-purple-300',
  Compliance:   'text-red-300',
  Sistema:      'text-cyan-300',
};

export default function AuditResult({ data }) {
  const q = CUARTIL_META[data.cuartil] || CUARTIL_META.Q2;

  return (
    <div className="space-y-6">
      {/* Score hero */}
      <div className={`rounded-xl border p-6 flex items-center gap-6 ${q.bg} ${q.border}`}>
        <div className="text-center flex-shrink-0">
          <div className={`text-5xl font-bold font-mono ${q.color}`}>{data.score_total}</div>
          <div className="text-xs text-slate-500 mt-1">SCORE</div>
        </div>
        <div className="flex-1">
          <div className={`text-2xl font-bold ${q.color}`}>{data.cuartil} — {q.label}</div>
          <div className="text-slate-400 text-sm mt-1">{data.observaciones_generales}</div>
        </div>
      </div>

      {/* Evaluación por criterio */}
      <div>
        <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Evaluación por criterio</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {data.evaluacion?.map((ev, i) => {
            const style = RESULTADO_STYLE[ev.resultado] || RESULTADO_STYLE['No evidenciado'];
            return (
              <div key={i} className={`bg-slate-900 border rounded-xl p-4 border-l-4 ${style.border}`}>
                <div className="flex justify-between items-start mb-2">
                  <span className="font-semibold text-white text-sm">{ev.criterio}</span>
                  <span className={`font-mono font-bold text-lg ${style.text}`}>{ev.score}</span>
                </div>
                <div className={`inline-flex items-center gap-1.5 text-xs mb-3 ${style.text}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
                  {ev.resultado}
                </div>
                <div className="text-xs text-slate-400 font-mono bg-slate-950 rounded px-3 py-2 leading-relaxed mb-2">
                  "{ev.evidencia}"
                </div>
                {ev.error && (
                  <div className="bg-red-950/40 border border-red-500/20 rounded px-3 py-2 text-xs">
                    <span className={`font-mono font-bold ${TIPO_COLOR[ev.error.tipo] || 'text-red-300'}`}>[{ev.error.tipo}]</span>
                    <span className="text-slate-400 ml-2">{ev.error.descripcion}</span>
                    {ev.error.impacto && <div className="text-slate-500 mt-1">↳ {ev.error.impacto}</div>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Causa raíz + Errores */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">🔍 Causa Raíz</h3>
          <div className="inline-flex items-center gap-2 bg-violet-900/30 border border-violet-500/20 text-violet-300 rounded px-3 py-1.5 text-xs font-mono mb-3">
            ⚡ {data.causa_raiz?.categoria}
          </div>
          <p className="text-slate-400 text-sm leading-relaxed">{data.causa_raiz?.explicacion}</p>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">⚠️ Errores Detectados</h3>
          {data.errores_detectados?.length === 0 ? (
            <span className="text-emerald-400 text-sm">✓ Sin errores detectados</span>
          ) : (
            <div className="flex flex-wrap gap-2">
              {data.errores_detectados?.map((e, i) => (
                <div key={i} className="border border-slate-700 rounded px-2.5 py-1.5 text-xs font-mono flex items-center gap-1.5">
                  <span className={`w-1.5 h-1.5 rounded-full bg-current ${TIPO_COLOR[e.tipo] || 'text-slate-400'}`} />
                  <span className={TIPO_COLOR[e.tipo] || 'text-slate-400'}>{e.tipo}:</span>
                  <span className="text-slate-400">{e.descripcion}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
