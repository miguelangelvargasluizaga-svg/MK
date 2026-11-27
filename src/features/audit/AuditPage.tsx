import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  FileCheck,
  ShieldCheck,
} from 'lucide-react';
import {
  approvePhaseTransition,
  saveFormResponse,
  saveRecommendationDecision,
  updateVisitStatus,
} from '../../database/repositories/surveyRepository';
import type { AuditSeverity, RecommendationDecision } from '../../domain/models/types';
import { useActiveSurvey } from '../../hooks/useActiveSurvey';

const SEVERITY_LABELS: Record<AuditSeverity, { label: string; tone: string }> = {
  error_documental: {
    label: 'Error documental (bloqueante)',
    tone: 'border-red-300 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200',
  },
  advertencia: {
    label: 'Advertencia técnica',
    tone: 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200',
  },
  recomendacion: {
    label: 'Recomendación del motor',
    tone: 'border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200',
  },
  pendiente_justificado: {
    label: 'Pendiente justificado',
    tone: 'border-slate-300 bg-slate-50 text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200',
  },
  revision_especializada: {
    label: 'Revisión especializada',
    tone: 'border-purple-300 bg-purple-50 text-purple-900 dark:border-purple-800 dark:bg-purple-950/40 dark:text-purple-200',
  },
};

export const AuditPage: React.FC = () => {
  const survey = useActiveSurvey();
  const navigate = useNavigate();
  const activeProject = survey?.activeProject;
  const activeVisit = survey?.activeVisit;
  const report = survey?.auditReport;

  const [severityFilter, setSeverityFilter] = useState<string>('');
  const [decisionJustifications, setDecisionJustifications] = useState<Record<string, string>>({});
  const [provisionalReason, setProvisionalReason] = useState('');
  const [phaseApproverRole, setPhaseApproverRole] = useState('Ingeniero responsable de campo');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [showAdvancedAudit, setShowAdvancedAudit] = useState(false);

  const isAdvanced = survey?.config?.uiMode === 'advanced';
  const showTechPanels = isAdvanced || showAdvancedAudit;
  const pendingSketches = (survey?.sketches || []).filter(
    (s) => !s.archived && s.attachmentStatus === 'pendiente_adjuntar'
  );

  const filteredObservations = useMemo(() => {
    if (!report) return [];
    return report.observations.filter((o) => (!severityFilter ? true : o.severity === severityFilter));
  }, [report, severityFilter]);

  const handleDecision = async (
    key: string,
    ruleId: string,
    targetFormId: any,
    decision: RecommendationDecision
  ) => {
    if (!activeProject || !activeVisit) return;
    const just = (decisionJustifications[key] || '').trim();
    if ((decision === 'rechazada' || decision === 'aplazada') && !just) {
      setFeedback('Para rechazar o aplazar una recomendación del motor debe registrar una justificación.');
      return;
    }
    await saveRecommendationDecision({
      key,
      projectId: activeProject.id,
      visitId: activeVisit.id,
      ruleId,
      targetFormId,
      decision,
      justification: just || (decision === 'aceptada' ? 'Aceptada por el ingeniero en auditoría' : ''),
    });
    setFeedback(`Decisión "${decision}" registrada para la regla ${ruleId}.`);
  };

  const handleAutoCreateF16 = async () => {
    if (!activeProject || !activeVisit || !report) return;
    const existingF16 = survey?.formResponses.find((f) => !f.archived && f.formId === 'F-16');
    const summaryText = [
      `Fichas completas: ${report.completeFormsCount} | Incompletas: ${report.incompleteFormsCount}`,
      `Inconsistencias detectadas: ${report.inconsistenciesCount}`,
      `Pendientes de retorno/sitio: ${report.requiresReturnVisitTasks.length}`,
      `Pendientes de gabinete: ${report.offSiteResolvableTasks.length}`,
      `Avance documental: ${report.documentaryProgressPct}% | Suficiencia de evidencia: ${report.evidenceSufficiencyPct}%`,
    ].join('\n');

    const saved = await saveFormResponse({
      id: existingF16?.id,
      projectId: activeProject.id,
      visitId: activeVisit.id,
      unitId: null,
      needId: null,
      formId: 'F-16',
      title: `F-16 · Cierre de visita ${activeVisit.code}`,
      values: {
        ...(existingF16?.values || {}),
        f16_resumen_hallazgos: summaryText,
        f16_fichas_completas: report.completeFormsCount,
        f16_fichas_incompletas: report.incompleteFormsCount,
        f16_pendientes_sitio: report.requiresReturnVisitTasks.map((t) => `${t.code}: ${t.description}`).join('; ') || 'Ninguno',
        f16_pendientes_gabinete: report.offSiteResolvableTasks.map((t) => `${t.code}: ${t.description}`).join('; ') || 'Ninguno',
        f16_respaldo_generado: report.hasBackupForVisit,
      },
      fieldStates: {
        ...(existingF16?.fieldStates || {}),
        f16_resumen_hallazgos: 'completado',
        f16_fichas_completas: 'completado',
        f16_fichas_incompletas: 'completado',
        f16_respaldo_generado: 'completado',
      },
      fieldJustifications: existingF16?.fieldJustifications || {},
    });

    setFeedback(`Ficha F-16 (${saved.code}) prellenada con el resumen de auditoría.`);
    navigate(`/fichas/F-16?responseId=${saved.id}`);
  };

  if (!activeProject || !activeVisit || !report) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#112233]">
        <h1 className="text-xl font-bold">Auditoría Antes de Retirarse</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Seleccione o cree un proyecto y visita activa para ejecutar la auditoría continua.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#142D43] dark:text-white sm:text-2xl">
            {isAdvanced
              ? 'Asistente de Relevamiento y Auditoría Antes de Retirarse'
              : 'Revisar antes de salir'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {isAdvanced
              ? `Control continuo de las 16 reglas determinísticas, 11 consistencias referenciales y condiciones de cierre de la visita ${activeVisit.code}.`
              : `Comprueba si faltó algún dato, croquis o copia de seguridad antes de terminar en "${activeProject.name}".`}
          </p>
        </div>
        {isAdvanced ? (
          <button
            type="button"
            onClick={() => void handleAutoCreateF16()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#142D43] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1f4261] dark:bg-[#367395]"
          >
            <FileCheck className="h-4 w-4" />
            Generar / actualizar ficha F-16
          </button>
        ) : (
          <Link
            to="/respaldos"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#27826B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1f6a57]"
          >
            Guardar copia segura ahora
            <ArrowRight className="h-4 w-4" />
          </Link>
        )}
      </div>

      {/* Prominent Pending Sketches Alert if any were marked "Se adjuntará luego" */}
      {pendingSketches.length > 0 && (
        <section className="rounded-2xl border border-amber-300 bg-amber-50 p-4 space-y-3 dark:border-amber-800 dark:bg-amber-950/40">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-400" />
            <div>
              <h2 className="text-sm font-bold text-amber-950 dark:text-amber-100">
                Tienes {pendingSketches.length} croquis marcados para adjuntar luego
              </h2>
              <p className="text-xs text-amber-900 dark:text-amber-200">
                Puedes subir una foto o PDF, o dibujarlo cuando quieras. Toca uno para completarlo ahora:
              </p>
            </div>
          </div>
          <div className="space-y-2">
            {pendingSketches.map((sk) => (
              <div
                key={sk.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-white p-3 text-xs dark:border-amber-800 dark:bg-slate-900"
              >
                <div>
                  <span className="font-mono font-bold text-[#367395] mr-2">{sk.code}</span>
                  <span className="font-semibold text-[#142D43] dark:text-white">{sk.title}</span>
                  {sk.pendingAttachmentNote && (
                    <p className="mt-0.5 text-slate-500 dark:text-slate-400">{sk.pendingAttachmentNote}</p>
                  )}
                </div>
                <Link
                  to={`/croquis?sketchId=${sk.id}`}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-amber-600 px-3.5 font-semibold text-white hover:bg-amber-700"
                >
                  Subir o dibujar ahora <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Metrics Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#112233]">
          <p className="text-xs text-slate-500 dark:text-slate-400">Avance documental real</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#142D43] tabular-nums dark:text-white">
            {report.documentaryProgressPct}%
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {report.completeFormsCount} completas · {report.incompleteFormsCount} incompletas
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#112233]">
          <p className="text-xs text-slate-500 dark:text-slate-400">Suficiencia de evidencia</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#27826B] tabular-nums">
            {report.evidenceSufficiencyPct}%
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Evidencias pendientes: {report.pendingEvidenceCount}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#112233]">
          <p className="text-xs text-slate-500 dark:text-slate-400">Inconsistencias / errores</p>
          <p className="mt-1 font-mono text-2xl font-bold text-red-700 tabular-nums dark:text-red-400">
            {report.inconsistenciesCount}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Campos faltantes: {report.missingFieldsCount} · Med. pend.: {report.missingMeasurementsCount}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#112233]">
          <p className="text-xs text-slate-500 dark:text-slate-400">Pendientes por ámbito</p>
          <p className="mt-1 font-mono text-2xl font-bold text-amber-700 tabular-nums dark:text-amber-400">
            {report.requiresReturnVisitTasks.length} / {report.offSiteResolvableTasks.length}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Sitio (requieren retorno) / Gabinete (off-site)
          </p>
        </div>
      </div>

      {isAdvanced && (
        <p className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-[#112233] dark:text-slate-300">
          {report.disclaimer}
        </p>
      )}

      {feedback && (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          {feedback}
        </p>
      )}

      {!isAdvanced && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setShowAdvancedAudit((v) => !v)}
            className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-[#367395] dark:border-slate-700 dark:bg-[#112233]"
          >
            {showAdvancedAudit
              ? 'Ocultar controles avanzados de cierre y 16 reglas'
              : 'Ver controles avanzados (cierre formal, Fase 2 y 16 reglas)'}
          </button>
        </div>
      )}

      {showTechPanels && (
        <>

      {/* Phase 1 -> Phase 2 Explicit Approval */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#112233]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#142D43] dark:text-white">
              Estado de fase y cierre de visita ({activeVisit.phase === 'fase_1' ? 'Fase 1: Levantamiento en sitio' : 'Fase 2: Análisis, consolidación y priorización'})
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              Estado actual: <span className="font-semibold uppercase">{activeVisit.status.replace('_', ' ')}</span>
              {activeVisit.phase1ApprovedAt && ` · Fase 2 aprobada el ${activeVisit.phase1ApprovedAt.slice(0, 10)} (${activeVisit.phase1ApprovedByRole})`}
            </p>
          </div>
          {!report.hasBackupForVisit && (
            <Link
              to="/respaldos"
              className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-amber-400 bg-amber-50 px-3 text-xs font-semibold text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
            >
              <AlertTriangle className="h-4 w-4" />
              Generar respaldo antes de retirarse
            </Link>
          )}
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          {activeVisit.phase === 'fase_1' && (
            <div className="rounded-lg border border-slate-200 p-3.5 dark:border-slate-700">
              <p className="text-xs font-semibold text-[#142D43] dark:text-white">Aprobar transición Fase 1 → Fase 2</p>
              <input
                type="text"
                value={phaseApproverRole}
                onChange={(e) => setPhaseApproverRole(e.target.value)}
                placeholder="Cargo del ingeniero que aprueba"
                className="mt-2 min-h-[36px] w-full rounded border border-slate-300 px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
              />
              <button
                type="button"
                onClick={async () => {
                  await approvePhaseTransition(activeVisit.id, phaseApproverRole);
                  setFeedback('Transición explícita Fase 1 → Fase 2 aprobada. Ya puede consolidar módulos confirmados y F-15.');
                }}
                className="mt-2 min-h-[38px] w-full rounded bg-[#367395] px-3 text-xs font-semibold text-white hover:bg-[#2a5c78]"
              >
                Aprobar paso a Fase 2
              </button>
            </div>
          )}

          <div className="rounded-lg border border-slate-200 p-3.5 dark:border-slate-700">
            <p className="text-xs font-semibold text-[#142D43] dark:text-white">Cierre provisional justificado</p>
            <input
              type="text"
              value={provisionalReason}
              onChange={(e) => setProvisionalReason(e.target.value)}
              placeholder="Ej.: Falta acceso a cubierta y plano eléctrico (pendiente de visita 2)"
              className="mt-2 min-h-[36px] w-full rounded border border-slate-300 px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
            />
            <button
              type="button"
              onClick={async () => {
                if (!provisionalReason.trim()) {
                  setFeedback('Debe ingresar una justificación explícita para el cierre provisional.');
                  return;
                }
                await updateVisitStatus(activeVisit.id, 'cierre_provisional', provisionalReason.trim());
                setFeedback(`Visita ${activeVisit.code} marcada con cierre provisional justificado.`);
              }}
              className="mt-2 min-h-[38px] w-full rounded border border-amber-500 bg-amber-50 px-3 text-xs font-semibold text-amber-950 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-200"
            >
              Registrar cierre provisional
            </button>
          </div>

          <div className="rounded-lg border border-slate-200 p-3.5 dark:border-slate-700">
            <p className="text-xs font-semibold text-[#142D43] dark:text-white">Cierre completo de visita</p>
            <p className="mt-1 text-[11px] text-slate-500">
              {report.hasCriticalErrors
                ? 'Bloqueado: resuelva primero todos los errores documentales bloqueantes.'
                : 'Sin errores documentales bloqueantes. Puede cerrar formalmente la visita.'}
            </p>
            <button
              type="button"
              disabled={report.hasCriticalErrors}
              onClick={async () => {
                await updateVisitStatus(activeVisit.id, 'cerrada');
                setFeedback(`Visita ${activeVisit.code} cerrada formalmente.`);
              }}
              className="mt-3 inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded bg-[#27826B] px-3 text-xs font-semibold text-white disabled:opacity-40"
            >
              <ShieldCheck className="h-4 w-4" />
              Cerrar visita completa
            </button>
          </div>
        </div>
      </section>

      {/* Deterministic 16-Rule Recommendation Engine */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#112233]">
        <h2 className="text-base font-semibold text-[#142D43] dark:text-white">
          Motor de Recomendaciones Técnicas (16 reglas · {report.recommendations.length} activas)
        </h2>
        <div className="mt-3 space-y-3">
          {report.recommendations.map((rec) => {
            const currentDecision = rec.decision?.decision || 'pendiente';
            return (
              <div
                key={rec.key}
                className="rounded-lg border border-slate-200 p-3.5 dark:border-slate-700"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-[#367395]">{rec.ruleId}</span>
                      <span className="font-semibold text-[#142D43] dark:text-white">
                        Sugiere {rec.targetFormId}
                      </span>
                      <span className="uppercase text-[11px] font-semibold text-slate-500">
                        Nivel: {rec.level} · Estado: {currentDecision}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-slate-700 dark:text-slate-200">{rec.whatIsMissing}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Motivo: {rec.whyRecommended} · Disparador: {rec.triggerRecordCode}
                    </p>
                  </div>

                  <Link
                    to={`/fichas/${rec.targetFormId}${rec.unitId ? `?unitId=${rec.unitId}` : ''}${rec.needId ? `${rec.unitId ? '&' : '?'}needId=${rec.needId}` : ''}`}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded bg-[#142D43] px-3 text-xs font-semibold text-white dark:bg-[#367395]"
                  >
                    Abrir {rec.targetFormId} <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                  <input
                    type="text"
                    value={decisionJustifications[rec.key] ?? rec.decision?.justification ?? ''}
                    onChange={(e) =>
                      setDecisionJustifications((prev) => ({ ...prev, [rec.key]: e.target.value }))
                    }
                    placeholder="Justificación técnica (obligatoria para rechazar o aplazar)"
                    className="min-h-[34px] flex-1 min-w-[200px] rounded border border-slate-300 px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => void handleDecision(rec.key, rec.ruleId, rec.targetFormId, 'aceptada')}
                    className="min-h-[34px] rounded bg-[#27826B] px-2.5 text-xs font-semibold text-white"
                  >
                    Aceptar
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDecision(rec.key, rec.ruleId, rec.targetFormId, 'aplazada')}
                    className="min-h-[34px] rounded border border-slate-300 px-2.5 text-xs dark:border-slate-700"
                  >
                    Aplazar
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDecision(rec.key, rec.ruleId, rec.targetFormId, 'rechazada')}
                    className="min-h-[34px] rounded border border-red-300 px-2.5 text-xs text-red-700 dark:border-red-800 dark:text-red-300"
                  >
                    Rechazar
                  </button>
                </div>
              </div>
            );
          })}
          {report.recommendations.length === 0 && (
            <div className="flex items-center gap-2 text-sm text-[#27826B]">
              <CheckCircle2 className="h-4 w-4" />
              No quedan recomendaciones técnicas pendientes de atender para los registros actuales.
            </div>
          )}
        </div>
      </section>
        </>
      )}

      {/* Observations List */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#112233]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-[#367395]" />
            <h2 className="text-base font-semibold text-[#142D43] dark:text-white">
              Observaciones de auditoría ({filteredObservations.length})
            </h2>
          </div>
          <select
            aria-label="Filtrar severidad"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="min-h-[36px] rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="">Todas las severidades</option>
            {Object.entries(SEVERITY_LABELS).map(([k, info]) => (
              <option key={k} value={k}>
                {info.label}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-4 space-y-2.5">
          {filteredObservations.map((obs) => {
            const meta = SEVERITY_LABELS[obs.severity];
            return (
              <div
                key={obs.id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-xs ${meta.tone}`}
              >
                <div className="space-y-0.5">
                  <div className="font-semibold">
                    {meta.label} · {obs.category} {obs.targetCode ? `(${obs.targetCode})` : ''}
                  </div>
                  <div>{obs.message}</div>
                </div>
                <Link
                  to={obs.targetRoute}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded bg-white/90 px-3 font-semibold text-[#142D43] shadow-sm hover:bg-white dark:bg-slate-900 dark:text-white"
                >
                  Resolver <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            );
          })}
          {filteredObservations.length === 0 && (
            <p className="py-4 text-center text-sm text-[#27826B]">
              Sin observaciones pendientes con el filtro actual.
            </p>
          )}
        </div>
      </section>
    </div>
  );
};
