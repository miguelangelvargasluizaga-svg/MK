import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, SlidersHorizontal } from 'lucide-react';
import { savePrioritization, updateLocalConfig } from '../../database/repositories/surveyRepository';
import {
  DEFAULT_PRIORITIZATION_WEIGHTS,
  PRIORITIZATION_CRITERIA_META,
  type PrioritizationCriterionKey,
  type PrioritizationRatings,
  calculatePrioritization,
  validateWeightsSum,
} from '../../domain/calculations/prioritization';
import { formatSpanishNumber } from '../../domain/calculations/spanishNumber';
import type { PrioritizationWeights } from '../../domain/models/types';
import { useActiveSurvey } from '../../hooks/useActiveSurvey';

const EMPTY_RATINGS: PrioritizationRatings = {
  seguridadPersonas: null,
  urgenciaIntervencion: null,
  impactoInstitucional: null,
  salubridadHabitabilidad: null,
  viabilidadTecnicaEconomica: null,
  compatibilidadFinanciador: null,
};

export const PrioritizationPage: React.FC = () => {
  const survey = useActiveSurvey();
  const activeProject = survey?.activeProject;
  const activeVisit = survey?.activeVisit;
  const needs = (survey?.needs || []).filter((n) => !n.archived);
  const prioritizations = (survey?.prioritizations || []).filter((p) => !p.archived);
  const configWeights = survey?.config?.prioritizationWeights || DEFAULT_PRIORITIZATION_WEIGHTS;

  const [selectedNeedId, setSelectedNeedId] = useState('');
  const [ratings, setRatings] = useState<PrioritizationRatings>(EMPTY_RATINGS);
  const [evidenceSummary, setEvidenceSummary] = useState('');
  const [technicalValidation, setTechnicalValidation] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  // Authorized Weights Configuration
  const [showWeightsEditor, setShowWeightsEditor] = useState(false);
  const [draftWeights, setDraftWeights] = useState<PrioritizationWeights>(configWeights);

  useEffect(() => {
    setDraftWeights(configWeights);
  }, [configWeights]);

  useEffect(() => {
    if (!selectedNeedId && needs.length > 0) {
      setSelectedNeedId(needs[0].id);
    }
  }, [needs, selectedNeedId]);

  useEffect(() => {
    if (!selectedNeedId) return;
    const existing = prioritizations.find((p) => p.needId === selectedNeedId);
    if (existing) {
      setRatings(existing.ratings);
      setEvidenceSummary(existing.evidenceSummary);
      setTechnicalValidation(existing.technicalValidation);
    } else {
      setRatings(EMPTY_RATINGS);
      setEvidenceSummary('');
      setTechnicalValidation('');
    }
  }, [selectedNeedId, prioritizations]);

  const calc = useMemo(() => calculatePrioritization(ratings, configWeights), [ratings, configWeights]);
  const weightValidation = useMemo(() => validateWeightsSum(draftWeights), [draftWeights]);

  const { completeList, incompleteList } = useMemo(() => {
    const complete = prioritizations
      .filter((p) => p.finalScore !== null)
      .sort((a, b) => (b.finalScore ?? 0) - (a.finalScore ?? 0));
    const incomplete = prioritizations
      .filter((p) => p.finalScore === null)
      .sort((a, b) => b.partialScore - a.partialScore);
    return { completeList: complete, incompleteList: incomplete };
  }, [prioritizations]);

  const handleSaveEvaluation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !activeVisit || !selectedNeedId) return;
    const saved = await savePrioritization({
      projectId: activeProject.id,
      visitId: activeVisit.id,
      needId: selectedNeedId,
      ratings,
      evidenceSummary,
      technicalValidation,
    });
    setFeedback(
      `Evaluación ${saved.code} guardada. Puntaje parcial: ${formatSpanishNumber(saved.partialScore)}/100 · Ponderación pendiente: ${saved.pendingWeight}% · Final: ${saved.finalScore !== null ? `${formatSpanishNumber(saved.finalScore)}/100` : 'Pendiente'}.`
    );
  };

  const handleSaveWeights = async () => {
    if (!weightValidation.valid) return;
    await updateLocalConfig({
      prioritizationWeights: {
        ...draftWeights,
        version: `Autorizado-${new Date().toISOString().slice(0, 10)}`,
        updatedAt: new Date().toISOString(),
      },
    });
    setShowWeightsEditor(false);
    setFeedback('Pesos oficiales de priorización actualizados (suma verificada = 100%).');
  };

  if (!activeProject || !activeVisit) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#112233]">
        <h1 className="text-xl font-bold">Matriz de Priorización Ponderada (F-15)</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Seleccione o cree un proyecto y visita activa para evaluar necesidades.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#142D43] dark:text-white">
            Matriz de Priorización Ponderada (F-15)
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Criterios del 1 al 5 o Pendiente (null). El puntaje final solo se emite cuando el 100% de criterios están calificados.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowWeightsEditor((v) => !v)}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#112233] dark:text-slate-200"
        >
          <SlidersHorizontal className="h-4 w-4" />
          Configurar pesos ({configWeights.version})
        </button>
      </div>

      {/* Authorized Weight Configurator */}
      {showWeightsEditor && (
        <section className="rounded-xl border border-[#367395]/40 bg-white p-5 dark:bg-[#112233]">
          <h2 className="text-sm font-bold text-[#142D43] dark:text-white">
            Configuración autorizada de pesos de F-15 (deben sumar exactamente 100%)
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {PRIORITIZATION_CRITERIA_META.map((c) => (
              <div key={c.key}>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">{c.label}</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={draftWeights[c.key]}
                  onChange={(e) =>
                    setDraftWeights((prev) => ({
                      ...prev,
                      [c.key]: Number(e.target.value) || 0,
                    }))
                  }
                  className="mt-1 min-h-[38px] w-full rounded border border-slate-300 px-2.5 font-mono text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <span
              className={`font-mono text-xs font-bold ${
                weightValidation.valid ? 'text-[#27826B]' : 'text-red-600'
              }`}
            >
              Suma actual: {weightValidation.total}% {weightValidation.valid ? '(Válido)' : '(Debe ser 100%)'}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setDraftWeights(DEFAULT_PRIORITIZATION_WEIGHTS)}
                className="min-h-[36px] rounded border border-slate-300 px-3 text-xs dark:border-slate-700"
              >
                Restablecer 25/20/20/15/10/10
              </button>
              <button
                type="button"
                disabled={!weightValidation.valid}
                onClick={() => void handleSaveWeights()}
                className="min-h-[36px] rounded bg-[#27826B] px-4 text-xs font-semibold text-white disabled:opacity-40"
              >
                Guardar pesos oficiales
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Evaluator */}
      {needs.length === 0 ? (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          Registre al menos una necesidad (N-###) en Unidades y Necesidades antes de ejecutar la priorización F-15.
        </div>
      ) : (
        <form onSubmit={handleSaveEvaluation} className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#112233] lg:col-span-8">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Necesidad evaluada (N-###)
              </label>
              <select
                value={selectedNeedId}
                onChange={(e) => setSelectedNeedId(e.target.value)}
                className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 px-3 text-sm font-medium dark:border-slate-700 dark:bg-slate-900"
              >
                {needs.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.code} — {n.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-3">
              {PRIORITIZATION_CRITERIA_META.map((crit) => {
                const current = ratings[crit.key];
                const weight = configWeights[crit.key];
                const contrib = calc.contributions[crit.key];
                return (
                  <div
                    key={crit.key}
                    className="rounded-lg border border-slate-200 p-3.5 dark:border-slate-700"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-sm font-semibold text-[#142D43] dark:text-white">
                          {crit.label}
                        </span>
                        <span className="ml-2 font-mono text-xs text-[#367395]">({weight}%)</span>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{crit.description}</p>
                      </div>
                      <span className="font-mono text-xs font-bold tabular-nums text-slate-700 dark:text-slate-200">
                        {contrib !== null ? `+${formatSpanishNumber(contrib)} pts` : `Pendiente (${weight}%)`}
                      </span>
                    </div>

                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {[1, 2, 3, 4, 5].map((val) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setRatings((prev) => ({ ...prev, [crit.key]: val }))}
                          className={`min-h-[38px] min-w-[44px] rounded-lg border font-mono text-sm font-semibold ${
                            current === val
                              ? 'border-[#142D43] bg-[#142D43] text-white dark:border-[#367395] dark:bg-[#367395]'
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                          }`}
                        >
                          {val}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setRatings((prev) => ({ ...prev, [crit.key]: null }))}
                        className={`min-h-[38px] rounded-lg border px-3 text-xs font-semibold ${
                          current === null
                            ? 'border-amber-500 bg-amber-100 text-amber-950 dark:bg-amber-950/60 dark:text-amber-200'
                            : 'border-slate-300 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                        }`}
                      >
                        Pendiente (null)
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Live Summary & Submit */}
          <div className="space-y-4 lg:col-span-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#112233]">
              <h2 className="text-sm font-semibold text-slate-500 dark:text-slate-400">
                Resultado matemático en vivo
              </h2>
              <div className="mt-3 space-y-3">
                <div className="flex items-baseline justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                  <span className="text-xs text-slate-600 dark:text-slate-300">Puntaje parcial calculado</span>
                  <span className="font-mono text-xl font-bold text-[#142D43] tabular-nums dark:text-white">
                    {formatSpanishNumber(calc.partialScore)} / 100
                  </span>
                </div>
                <div className="flex items-baseline justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                  <span className="text-xs text-slate-600 dark:text-slate-300">Ponderación pendiente</span>
                  <span className="font-mono text-base font-semibold text-amber-700 tabular-nums dark:text-amber-400">
                    {calc.pendingWeight}%
                  </span>
                </div>
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">Puntaje final oficial</span>
                  <span className="font-mono text-2xl font-bold text-[#27826B] tabular-nums dark:text-emerald-400">
                    {calc.finalScore !== null ? `${formatSpanishNumber(calc.finalScore)} / 100` : 'Pendiente'}
                  </span>
                </div>
              </div>

              <div className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Evidencia o sustento técnico
                  </label>
                  <textarea
                    rows={2}
                    value={evidenceSummary}
                    onChange={(e) => setEvidenceSummary(e.target.value)}
                    placeholder="Cite FOT/MED/H vinculados que respaldan los puntajes."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Validación técnica / condiciones del financiador
                  </label>
                  <textarea
                    rows={2}
                    value={technicalValidation}
                    onChange={(e) => setTechnicalValidation(e.target.value)}
                    placeholder="Notas de verificación o criterio pendiente."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>

                <button
                  type="submit"
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#27826B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1f6b58]"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Guardar evaluación F-15
                </button>

                {feedback && (
                  <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                    {feedback}
                  </p>
                )}
              </div>
            </div>
          </div>
        </form>
      )}

      {/* Comparison Tables & Visual Chart separating Complete vs Incomplete */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#112233]">
          <h2 className="text-base font-semibold text-[#142D43] dark:text-white">
            Ranking con evaluación completa ({completeList.length})
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Solo las necesidades con el 100% de criterios calificados compiten en el puntaje final.
          </p>
          <div className="mt-4 space-y-3">
            {completeList.map((p) => {
              const need = needs.find((n) => n.id === p.needId);
              const score = p.finalScore ?? 0;
              return (
                <div key={p.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span className="truncate">
                      <span className="font-mono font-bold text-[#367395]">{need?.code || p.code}</span> · {need?.title || 'Necesidad'}
                    </span>
                    <span className="font-mono font-bold tabular-nums">{formatSpanishNumber(score)} / 100</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div className="h-full bg-[#27826B]" style={{ width: `${Math.min(100, score)}%` }} />
                  </div>
                </div>
              );
            })}
            {completeList.length === 0 && (
              <p className="text-xs text-slate-500">Aún no hay evaluaciones F-15 completas al 100%.</p>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#112233]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            <h2 className="text-base font-semibold text-[#142D43] dark:text-white">
              Evaluaciones incompletas / con criterios pendientes ({incompleteList.length})
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Separadas explícitamente para evitar comparar puntajes parciales como si fueran definitivos.
          </p>
          <div className="mt-4 space-y-3">
            {incompleteList.map((p) => {
              const need = needs.find((n) => n.id === p.needId);
              return (
                <div key={p.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span className="truncate">
                      <span className="font-mono font-bold text-amber-700 dark:text-amber-400">{need?.code || p.code}</span> · {need?.title || 'Necesidad'}
                    </span>
                    <span className="font-mono tabular-nums text-amber-700 dark:text-amber-300">
                      Parcial {formatSpanishNumber(p.partialScore)} ({p.pendingWeight}% pend.)
                    </span>
                  </div>
                  <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div className="h-full bg-[#367395]" style={{ width: `${Math.min(100, p.partialScore)}%` }} />
                    <div className="h-full bg-amber-300 dark:bg-amber-700" style={{ width: `${Math.min(100, p.pendingWeight)}%` }} />
                  </div>
                </div>
              );
            })}
            {incompleteList.length === 0 && (
              <p className="text-xs text-slate-500">No hay evaluaciones incompletas.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
