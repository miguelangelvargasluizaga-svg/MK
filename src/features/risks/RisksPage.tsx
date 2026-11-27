import React, { useState } from 'react';
import { AlertOctagon, CheckCircle2, ShieldAlert } from 'lucide-react';
import { saveFormResponse, saveRisk } from '../../database/repositories/surveyRepository';
import {
  PROBABILITY_SCALE,
  SEVERITY_SCALE,
  classifyRiskValue,
  evaluateRisk,
} from '../../domain/calculations/risks';
import type { RiskClassification, RiskEntity } from '../../domain/models/types';
import { useActiveSurvey } from '../../hooks/useActiveSurvey';

function cellTone(val: number): string {
  const cls = classifyRiskValue(val);
  switch (cls) {
    case 'Bajo':
      return 'bg-emerald-100 text-emerald-950 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800';
    case 'Moderado':
      return 'bg-amber-100 text-amber-950 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800';
    case 'Alto':
      return 'bg-orange-200 text-orange-950 border-orange-400 dark:bg-orange-950/70 dark:text-orange-200 dark:border-orange-700';
    case 'Crítico':
      return 'bg-red-200 text-red-950 border-red-400 dark:bg-red-950/80 dark:text-red-200 dark:border-red-700';
  }
}

function classificationTone(cls: RiskClassification | null): string {
  if (!cls) return 'text-slate-500';
  if (cls === 'Crítico') return 'text-red-700 dark:text-red-400 font-bold';
  if (cls === 'Alto') return 'text-orange-700 dark:text-orange-400 font-bold';
  if (cls === 'Moderado') return 'text-amber-700 dark:text-amber-400 font-semibold';
  return 'text-[#27826B] dark:text-emerald-400 font-semibold';
}

export const RisksPage: React.FC = () => {
  const survey = useActiveSurvey();
  const activeProject = survey?.activeProject;
  const activeVisit = survey?.activeVisit;
  const units = (survey?.units || []).filter((u) => !u.archived);
  const needs = (survey?.needs || []).filter((n) => !n.archived);
  const risks = (survey?.risks || []).filter((r) => !r.archived);

  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [unitId, setUnitId] = useState('');
  const [needId, setNeedId] = useState('');
  const [activity, setActivity] = useState('');
  const [hazard, setHazard] = useState('');
  const [consequence, setConsequence] = useState('');
  const [probability, setProbability] = useState<number | null>(3);
  const [severity, setSeverity] = useState<number | null>(4);
  const [immediateDanger, setImmediateDanger] = useState(false);
  const [preventiveMeasure, setPreventiveMeasure] = useState('');
  const [responsibleRole, setResponsibleRole] = useState('');
  const [controlStatus, setControlStatus] = useState<RiskEntity['controlStatus']>('pendiente');
  const [verificationNotes, setVerificationNotes] = useState('');
  const [observations, setObservations] = useState('');
  const [alsoSaveF14, setAlsoSaveF14] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  const evaluation = evaluateRisk(probability, severity, immediateDanger);

  const loadRiskForEdit = (r: RiskEntity) => {
    setEditingId(r.id);
    setUnitId(r.unitId || '');
    setNeedId(r.needId || '');
    setActivity(r.activity);
    setHazard(r.hazard);
    setConsequence(r.consequence);
    setProbability(r.probability);
    setSeverity(r.severity);
    setImmediateDanger(r.immediateDanger);
    setPreventiveMeasure(r.preventiveMeasure);
    setResponsibleRole(r.responsibleRole);
    setControlStatus(r.controlStatus);
    setVerificationNotes(r.verificationNotes);
    setObservations(r.observations);
    setFeedback(`Editando riesgo ${r.code}.`);
  };

  const resetForm = () => {
    setEditingId(undefined);
    setActivity('');
    setHazard('');
    setConsequence('');
    setProbability(null);
    setSeverity(null);
    setImmediateDanger(false);
    setPreventiveMeasure('');
    setResponsibleRole('');
    setControlStatus('pendiente');
    setVerificationNotes('');
    setObservations('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !activeVisit) return;
    if (!activity.trim() || !hazard.trim()) {
      setFeedback('Indique la actividad y el peligro identificado.');
      return;
    }

    const saved = await saveRisk({
      id: editingId,
      projectId: activeProject.id,
      visitId: activeVisit.id,
      unitId: unitId || null,
      needId: needId || null,
      activity,
      hazard,
      consequence,
      probability,
      severity,
      immediateDanger,
      preventiveMeasure,
      responsibleRole,
      controlStatus: immediateDanger ? 'requiere_detencion' : controlStatus,
      verificationNotes,
      observations,
    });

    if (alsoSaveF14 && !editingId) {
      await saveFormResponse({
        projectId: activeProject.id,
        visitId: activeVisit.id,
        unitId: unitId || null,
        needId: needId || null,
        formId: 'F-14',
        title: `F-14 · ${saved.code} ${saved.hazard}`,
        values: {
          f14_actividad: saved.activity,
          f14_peligro: saved.hazard,
          f14_consecuencia: saved.consequence,
          f14_probabilidad: saved.probability,
          f14_severidad: saved.severity,
          f14_peligro_inmediato: saved.immediateDanger,
          f14_medida_preventiva: saved.preventiveMeasure,
          f14_responsable: saved.responsibleRole,
          f14_estado_control: saved.controlStatus,
        },
        fieldStates: {
          f14_actividad: 'completado',
          f14_peligro: 'completado',
          f14_consecuencia: saved.consequence ? 'completado' : 'pendiente',
          f14_probabilidad: saved.probability ? 'completado' : 'pendiente',
          f14_severidad: saved.severity ? 'completado' : 'pendiente',
          f14_medida_preventiva: saved.preventiveMeasure ? 'completado' : 'pendiente',
        },
        fieldJustifications: {},
      });
    }

    setFeedback(
      `Riesgo ${saved.code} guardado (${saved.riskValue !== null ? `${saved.riskValue} · ${saved.classification}` : 'Pendiente P×S'}).`
    );
    resetForm();
  };

  if (!activeProject || !activeVisit) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#112233]">
        <h1 className="text-xl font-bold">Matriz de Riesgos 5×5 (F-14)</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Seleccione o cree un proyecto y visita activa para evaluar riesgos en campo.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#142D43] dark:text-white">
          Matriz de Riesgos Laborales y de Campo 5×5 (F-14)
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          {evaluation.disclaimer}
        </p>
      </div>

      {/* Immediate Danger Stop-Work Alert */}
      {evaluation.requiresImmediateStop && evaluation.immediateInstruction && (
        <div
          role="alert"
          className="rounded-xl border-2 border-red-600 bg-red-50 p-4 text-red-950 dark:border-red-500 dark:bg-red-950/60 dark:text-red-100"
        >
          <div className="flex items-start gap-3">
            <AlertOctagon className="mt-0.5 h-6 w-6 shrink-0 text-red-600 dark:text-red-400" />
            <div>
              <h2 className="text-sm font-bold">ALERTA DE DETENCIÓN INMEDIATA</h2>
              <p className="mt-1 text-xs leading-relaxed">{evaluation.immediateInstruction}</p>
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Interactive 5x5 Matrix */}
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#112233] lg:col-span-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-[#142D43] dark:text-white">
              Selector interactivo P × S (5×5)
            </h2>
            <div className="text-right font-mono text-sm">
              <span className="text-slate-500 dark:text-slate-400">Resultado: </span>
              <span className={classificationTone(evaluation.classification)}>
                {evaluation.riskValue !== null
                  ? `${evaluation.riskValue} · ${evaluation.classification}`
                  : 'Pendiente'}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-center text-xs">
              <thead>
                <tr>
                  <th className="p-1.5 text-left text-[11px] font-semibold text-slate-500">Prob. \ Sev.</th>
                  {SEVERITY_SCALE.map((s) => (
                    <th key={s.value} className="p-1.5 font-semibold text-slate-700 dark:text-slate-200">
                      <div>S={s.value}</div>
                      <div className="text-[10px] font-normal text-slate-500">{s.label}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...PROBABILITY_SCALE].reverse().map((p) => (
                  <tr key={p.value}>
                    <th className="p-1.5 text-left text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                      <div>P={p.value}</div>
                      <div className="text-[10px] font-normal text-slate-500">{p.label}</div>
                    </th>
                    {SEVERITY_SCALE.map((s) => {
                      const val = p.value * s.value;
                      const active = probability === p.value && severity === s.value;
                      return (
                        <td key={s.value} className="p-1">
                          <button
                            type="button"
                            onClick={() => {
                              setProbability(p.value);
                              setSeverity(s.value);
                            }}
                            aria-label={`Probabilidad ${p.value}, Severidad ${s.value}, Valor ${val}`}
                            className={`min-h-[46px] w-full rounded-lg border font-mono text-xs font-bold transition-transform ${cellTone(
                              val
                            )} ${active ? 'ring-2 ring-[#142D43] ring-offset-2 scale-105 dark:ring-white' : ''}`}
                          >
                            <div>{val}</div>
                            <div className="text-[10px] font-normal">{classifyRiskValue(val)}</div>
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600 dark:text-slate-300 sm:grid-cols-4">
            <div className="rounded border border-emerald-300 bg-emerald-50 px-2 py-1 dark:border-emerald-800 dark:bg-emerald-950/40">
              1–4: Bajo
            </div>
            <div className="rounded border border-amber-300 bg-amber-50 px-2 py-1 dark:border-amber-800 dark:bg-amber-950/40">
              5–9: Moderado
            </div>
            <div className="rounded border border-orange-300 bg-orange-50 px-2 py-1 dark:border-orange-800 dark:bg-orange-950/40">
              10–16: Alto
            </div>
            <div className="rounded border border-red-300 bg-red-50 px-2 py-1 dark:border-red-800 dark:bg-red-950/40">
              17–25: Crítico
            </div>
          </div>

          <div className="rounded-lg border border-red-200 bg-red-50/70 p-3 dark:border-red-900 dark:bg-red-950/30">
            <label className="flex items-start gap-2.5 text-xs font-semibold text-red-900 dark:text-red-200">
              <input
                type="checkbox"
                checked={immediateDanger}
                onChange={(e) => setImmediateDanger(e.target.checked)}
                className="mt-0.5 h-4 w-4"
              />
              <span>
                Extensión de peligro inmediato: requiere detención inmediata de la actividad y comunicación directa (independiente del puntaje P×S).
              </span>
            </label>
          </div>
        </section>

        {/* Risk Form */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#112233] lg:col-span-6">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#142D43] dark:text-white">
              {editingId ? 'Actualizar registro de riesgo' : 'Registrar nuevo riesgo R-###'}
            </h2>
            {editingId && (
              <button type="button" onClick={resetForm} className="text-xs font-medium text-[#367395] underline">
                Cancelar edición
              </button>
            )}
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Actividad / tarea inspeccionada *
              </label>
              <input
                type="text"
                required
                value={activity}
                onChange={(e) => setActivity(e.target.value)}
                placeholder="Ej.: Inspección de cubierta sin barandas perimetrales"
                className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">Peligro *</label>
                <input
                  type="text"
                  required
                  value={hazard}
                  onChange={(e) => setHazard(e.target.value)}
                  placeholder="Ej.: Trabajo en altura > 1,80 m"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">Consecuencia</label>
                <input
                  type="text"
                  value={consequence}
                  onChange={(e) => setConsequence(e.target.value)}
                  placeholder="Ej.: Caída a distinto nivel con lesión grave"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <select
                aria-label="Unidad vinculada"
                value={unitId}
                onChange={(e) => setUnitId(e.target.value)}
                className="min-h-[38px] rounded-lg border border-slate-300 px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="">Unidad (opcional)</option>
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.code} — {u.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Necesidad vinculada"
                value={needId}
                onChange={(e) => setNeedId(e.target.value)}
                className="min-h-[38px] rounded-lg border border-slate-300 px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="">Necesidad (opcional)</option>
                {needs.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.code} — {n.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Medida preventiva / control propuesto
              </label>
              <textarea
                rows={2}
                value={preventiveMeasure}
                onChange={(e) => setPreventiveMeasure(e.target.value)}
                placeholder="Ej.: Señalizar restricción de acceso hasta instalar línea de vida o realizar revisión desde nivel inferior."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">Cargo responsable</label>
                <input
                  type="text"
                  value={responsibleRole}
                  onChange={(e) => setResponsibleRole(e.target.value)}
                  placeholder="Ej.: Encargado de establecimiento"
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">Estado de control</label>
                <select
                  value={controlStatus}
                  onChange={(e) => setControlStatus(e.target.value as RiskEntity['controlStatus'])}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="pendiente">Pendiente</option>
                  <option value="en_implementacion">En implementación</option>
                  <option value="implementado">Implementado</option>
                  <option value="requiere_detencion">Requiere detención inmediata</option>
                </select>
              </div>
            </div>

            {!editingId && (
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={alsoSaveF14}
                  onChange={(e) => setAlsoSaveF14(e.target.checked)}
                  className="h-4 w-4"
                />
                Sincronizar también como ficha oficial F-14 en el expediente
              </label>
            )}

            <button
              type="submit"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#142D43] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1f4261] dark:bg-[#367395]"
            >
              <CheckCircle2 className="h-4 w-4" />
              {editingId ? 'Guardar cambios del riesgo' : 'Guardar riesgo R-###'}
            </button>

            {feedback && (
              <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                {feedback}
              </p>
            )}
          </form>
        </section>
      </div>

      {/* Saved Risks Table */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#112233]">
        <h2 className="text-base font-semibold text-[#142D43] dark:text-white">
          Riesgos evaluados en esta visita ({risks.length})
        </h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-700 dark:text-slate-400">
              <tr>
                <th className="py-2 pr-3">Código</th>
                <th className="py-2 pr-3">Actividad y peligro</th>
                <th className="py-2 pr-3">P × S</th>
                <th className="py-2 pr-3">Clasificación</th>
                <th className="py-2 pr-3">Medida preventiva</th>
                <th className="py-2 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {risks.map((r) => (
                <tr key={r.id}>
                  <td className="py-2.5 pr-3 font-mono font-bold text-[#367395]">
                    {r.code}
                    {r.immediateDanger && (
                      <div className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-bold text-red-600">
                        <ShieldAlert className="h-3 w-3" /> DETENER
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 pr-3">
                    <div className="font-semibold text-[#142D43] dark:text-white">{r.activity}</div>
                    <div className="text-slate-600 dark:text-slate-300">{r.hazard}</div>
                  </td>
                  <td className="py-2.5 pr-3 font-mono tabular-nums">
                    {r.probability ?? '?'} × {r.severity ?? '?'} = {r.riskValue ?? '—'}
                  </td>
                  <td className={`py-2.5 pr-3 ${classificationTone(r.classification)}`}>
                    {r.classification || 'Pendiente'}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300">{r.preventiveMeasure || '—'}</td>
                  <td className="py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => loadRiskForEdit(r)}
                      className="min-h-[32px] rounded border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      Editar
                    </button>
                  </td>
                </tr>
              ))}
              {risks.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500">
                    Aún no hay riesgos evaluados en esta visita.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
