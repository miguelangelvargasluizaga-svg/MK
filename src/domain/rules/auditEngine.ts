import type {
  AuditSeverity,
  ComplementaryStudyEntity,
  FormResponseEntity,
  PendingTaskEntity,
  SketchEntity,
} from '../models/types';
import { evaluateFormResponse } from '../validation/formValidation';
import {
  type EngineRecommendation,
  runRecommendationEngine,
  type SurveySnapshot,
} from './recommendationEngine';

export interface AuditObservation {
  id: string;
  severity: AuditSeverity;
  category: string;
  message: string;
  targetRoute: string;
  targetCode?: string;
  unitId?: string | null;
  needId?: string | null;
  blockingClosure: boolean;
  canResolveLaterOffSite: boolean;
}

export interface AuditReport {
  generatedAt: string;
  completeFormsCount: number;
  incompleteFormsCount: number;
  recommendedMissingFormsCount: number;
  missingFieldsCount: number;
  missingMeasurementsCount: number;
  pendingEvidenceCount: number;
  inconsistenciesCount: number;
  specializedReviewsCount: number;
  requiresReturnVisitTasks: PendingTaskEntity[];
  offSiteResolvableTasks: PendingTaskEntity[];
  documentaryProgressPct: number;
  evidenceSufficiencyPct: number;
  hasCriticalErrors: boolean;
  hasBackupForVisit: boolean;
  observations: AuditObservation[];
  recommendations: EngineRecommendation[];
  disclaimer: string;
}

export interface ExtendedAuditInput extends SurveySnapshot {
  sketches: SketchEntity[];
  complementaryStudies: ComplementaryStudyEntity[];
  pendingTasks: PendingTaskEntity[];
  hasRecentBackup: boolean;
}

export function runContinuousAudit(input: ExtendedAuditInput): AuditReport {
  const observations: AuditObservation[] = [];
  const recommendations = runRecommendationEngine(input);

  const activeForms = input.formResponses.filter((f) => !f.archived);
  const activeUnits = input.units.filter((u) => !u.archived);
  const activeNeeds = input.needs.filter((n) => !n.archived);
  const activeFindings = input.findings.filter((f) => !f.archived);
  const activePhotos = input.photographs.filter((p) => !p.archived);
  const activeMeasurements = input.measurements.filter((m) => !m.archived);
  const activeRisks = input.risks.filter((r) => !r.archived);
  const activePending = input.pendingTasks.filter((t) => !t.archived && t.status === 'abierto');

  const unitIds = new Set(activeUnits.map((u) => u.id));
  const needIds = new Set(activeNeeds.map((n) => n.id));
  const findingIds = new Set(activeFindings.map((f) => f.id));

  let completeFormsCount = 0;
  let incompleteFormsCount = 0;
  let missingFieldsCount = 0;
  let totalRequiredAcrossForms = 0;
  let completedRequiredAcrossForms = 0;
  let inconsistenciesCount = 0;
  let specializedReviewsCount = 0;
  let pendingEvidenceCount = 0;
  let missingMeasurementsCount = 0;

  // 1. Evaluate all created forms
  for (const form of activeForms) {
    const evalRes = evaluateFormResponse(
      form.formId,
      form.values,
      form.fieldStates,
      form.fieldJustifications,
      form.status === 'no_aplica',
      form.naReason || ''
    );

    totalRequiredAcrossForms += evalRes.totalRequiredCount;
    // Notice: unjustified NA does NOT artificially inflate documentary progress
    completedRequiredAcrossForms += evalRes.completedRequiredCount;

    if (evalRes.valid) {
      completeFormsCount += 1;
    } else {
      incompleteFormsCount += 1;
      missingFieldsCount += evalRes.errors.length;
      observations.push({
        id: `form-err:${form.id}`,
        severity: 'error_documental',
        category: 'Campos obligatorios',
        message: `${form.code} (${form.formId}) tiene ${evalRes.errors.length} campo(s) obligatorio(s) o justificación pendiente.`,
        targetRoute: `/fichas/${form.formId}?responseId=${form.id}`,
        targetCode: form.code,
        unitId: form.unitId,
        needId: form.needId,
        blockingClosure: true,
        canResolveLaterOffSite: false,
      });
    }

    if (evalRes.justifiedPendingCount > 0) {
      observations.push({
        id: `form-just:${form.id}`,
        severity: 'pendiente_justificado',
        category: 'Pendiente justificado',
        message: `${form.code} mantiene ${evalRes.justifiedPendingCount} campo(s) justificado(s) como pendiente/no disponible/estudio.`,
        targetRoute: `/fichas/${form.formId}?responseId=${form.id}`,
        targetCode: form.code,
        unitId: form.unitId,
        needId: form.needId,
        blockingClosure: false,
        canResolveLaterOffSite: true,
      });
    }

    // Dangling references check
    if (form.unitId && !unitIds.has(form.unitId)) {
      inconsistenciesCount += 1;
      observations.push({
        id: `dangling-unit:${form.id}`,
        severity: 'error_documental',
        category: 'Integridad referencial',
        message: `${form.code} hace referencia a una unidad de inspección inexistente o archivada.`,
        targetRoute: `/fichas/${form.formId}?responseId=${form.id}`,
        targetCode: form.code,
        blockingClosure: true,
        canResolveLaterOffSite: false,
      });
    }
    if (form.needId && !needIds.has(form.needId)) {
      inconsistenciesCount += 1;
      observations.push({
        id: `dangling-need:${form.id}`,
        severity: 'error_documental',
        category: 'Integridad referencial',
        message: `${form.code} hace referencia a una necesidad inexistente o archivada.`,
        targetRoute: `/fichas/${form.formId}?responseId=${form.id}`,
        targetCode: form.code,
        blockingClosure: true,
        canResolveLaterOffSite: false,
      });
    }

    // F-06 confirmed cause without evidence
    if (
      form.formId === 'F-06' &&
      form.values['f06_causa_confirmada'] === true &&
      String(form.values['f06_evidencia'] || '').trim().length === 0
    ) {
      inconsistenciesCount += 1;
      observations.push({
        id: `f06-evidence:${form.id}`,
        severity: 'error_documental',
        category: 'Inconsistencia patológica',
        message: `${form.code}: se marcó causa confirmada sin evidencia registrada.`,
        targetRoute: `/fichas/F-06?responseId=${form.id}`,
        targetCode: form.code,
        unitId: form.unitId,
        needId: form.needId,
        blockingClosure: true,
        canResolveLaterOffSite: false,
      });
    }

    // F-05 or F-08 or F-09 specialized study triggers
    if (form.formId === 'F-05' || form.formId === 'F-08' || form.formId === 'F-09') {
      const est = String(
        form.values['f05_estudios_adicionales'] ||
          form.values['f08_verificaciones_especializadas'] ||
          form.values['f09_verificacion_competente'] ||
          ''
      ).trim();
      if (est.length > 0) {
        specializedReviewsCount += 1;
        observations.push({
          id: `spec:${form.id}`,
          severity: 'revision_especializada',
          category: 'Revisión especializada',
          message: `${form.code} (${form.formId}) solicita verificación por especialista: ${est.slice(0, 90)}.`,
          targetRoute: `/fichas/${form.formId}?responseId=${form.id}`,
          targetCode: form.code,
          unitId: form.unitId,
          needId: form.needId,
          blockingClosure: false,
          canResolveLaterOffSite: true,
        });
      }
    }
  }

  // Duplicate form detection (F-01 > 1 per visit, F-16 > 1 per visit, duplicate F-04 on same unit)
  const f01Count = activeForms.filter((f) => f.formId === 'F-01').length;
  if (f01Count > 1) {
    inconsistenciesCount += 1;
    observations.push({
      id: `dup-f01:${input.visit.id}`,
      severity: 'advertencia',
      category: 'Posible duplicidad',
      message: `Existen ${f01Count} fichas F-01 en la misma visita ${input.visit.code}. Solo debe haber una por visita.`,
      targetRoute: `/fichas`,
      blockingClosure: false,
      canResolveLaterOffSite: true,
    });
  }
  const f16Count = activeForms.filter((f) => f.formId === 'F-16').length;
  if (f16Count > 1) {
    inconsistenciesCount += 1;
    observations.push({
      id: `dup-f16:${input.visit.id}`,
      severity: 'advertencia',
      category: 'Posible duplicidad',
      message: `Existen ${f16Count} fichas F-16 en la visita ${input.visit.code}.`,
      targetRoute: `/fichas`,
      blockingClosure: false,
      canResolveLaterOffSite: true,
    });
  }
  for (const unit of activeUnits) {
    const unitF04 = activeForms.filter((f) => f.formId === 'F-04' && f.unitId === unit.id);
    if (unitF04.length > 1) {
      inconsistenciesCount += 1;
      observations.push({
        id: `dup-f04:${unit.id}`,
        severity: 'advertencia',
        category: 'Posible duplicidad',
        message: `La unidad ${unit.code} tiene ${unitF04.length} fichas F-04 asociadas.`,
        targetRoute: `/fichas`,
        unitId: unit.id,
        blockingClosure: false,
        canResolveLaterOffSite: true,
      });
    }
    const unitFormsAny = activeForms.filter((f) => f.unitId === unit.id);
    if (unitFormsAny.length === 0) {
      inconsistenciesCount += 1;
      observations.push({
        id: `unit-empty:${unit.id}`,
        severity: 'advertencia',
        category: 'Unidad sin fichas',
        message: `La unidad ${unit.code} (${unit.name}) no tiene formularios técnicos pertinentes vinculados.`,
        targetRoute: `/relevamiento-guiado`,
        targetCode: unit.code,
        unitId: unit.id,
        blockingClosure: false,
        canResolveLaterOffSite: false,
      });
    }
  }

  // 2. Photos checks
  for (const photo of activePhotos) {
    if (!photo.technicalDescription.trim()) {
      inconsistenciesCount += 1;
      pendingEvidenceCount += 1;
      observations.push({
        id: `photo-desc:${photo.id}`,
        severity: 'error_documental',
        category: 'Fotografía sin descripción',
        message: `La fotografía ${photo.code} no tiene descripción técnica.`,
        targetRoute: `/fotografias`,
        targetCode: photo.code,
        unitId: photo.unitId,
        needId: photo.needId,
        blockingClosure: true,
        canResolveLaterOffSite: false,
      });
    }
    if (!photo.authorizationConfirmed || !photo.privacyReviewed) {
      observations.push({
        id: `photo-priv:${photo.id}`,
        severity: 'advertencia',
        category: 'Autorización y privacidad',
        message: `La fotografía ${photo.code} requiere confirmación de autorización y revisión de privacidad.`,
        targetRoute: `/fotografias`,
        targetCode: photo.code,
        blockingClosure: true,
        canResolveLaterOffSite: false,
      });
    }
  }

  // 3. Measurements checks
  for (const meas of activeMeasurements) {
    if (meas.value !== null && !meas.unit.trim()) {
      inconsistenciesCount += 1;
      observations.push({
        id: `meas-unit:${meas.id}`,
        severity: 'error_documental',
        category: 'Medición sin unidad',
        message: `La medición ${meas.code} (${meas.magnitude}) tiene valor numérico pero carece de unidad.`,
        targetRoute: `/mediciones`,
        targetCode: meas.code,
        unitId: meas.unitId,
        needId: meas.needId,
        blockingClosure: true,
        canResolveLaterOffSite: false,
      });
    }
    if (meas.value === null || meas.method === 'pendiente_verificacion') {
      missingMeasurementsCount += 1;
      observations.push({
        id: `meas-pend:${meas.id}`,
        severity: 'pendiente_justificado',
        category: 'Medición pendiente',
        message: `La medición ${meas.code} (${meas.magnitude}) está pendiente de dato o verificación en campo.`,
        targetRoute: `/mediciones`,
        targetCode: meas.code,
        blockingClosure: false,
        canResolveLaterOffSite: false,
      });
    }
  }

  // 4. Findings checks
  for (const finding of activeFindings) {
    if (!finding.description.trim()) {
      inconsistenciesCount += 1;
      observations.push({
        id: `finding-desc:${finding.id}`,
        severity: 'error_documental',
        category: 'Hallazgo sin descripción',
        message: `El hallazgo ${finding.code} (${finding.title}) no tiene descripción.`,
        targetRoute: `/unidades`,
        targetCode: finding.code,
        unitId: finding.unitId,
        needId: finding.needId,
        blockingClosure: true,
        canResolveLaterOffSite: false,
      });
    }
    if (finding.confirmedCause && !finding.hasEvidence) {
      inconsistenciesCount += 1;
      pendingEvidenceCount += 1;
      observations.push({
        id: `finding-ev:${finding.id}`,
        severity: 'error_documental',
        category: 'Causa sin evidencia',
        message: `El hallazgo ${finding.code} marca causa confirmada sin evidencia adjunta (FOT/MED).`,
        targetRoute: `/fotografias`,
        targetCode: finding.code,
        unitId: finding.unitId,
        needId: finding.needId,
        blockingClosure: true,
        canResolveLaterOffSite: false,
      });
    }
    if (finding.needId && !needIds.has(finding.needId)) {
      inconsistenciesCount += 1;
    }
  }

  // 5. Needs checks
  for (const need of activeNeeds) {
    if (!need.source.trim()) {
      inconsistenciesCount += 1;
      observations.push({
        id: `need-src:${need.id}`,
        severity: 'error_documental',
        category: 'Necesidad sin fuente',
        message: `La necesidad ${need.code} (${need.title}) no registra fuente de información.`,
        targetRoute: `/unidades`,
        targetCode: need.code,
        unitId: need.unitId,
        needId: need.id,
        blockingClosure: true,
        canResolveLaterOffSite: false,
      });
    }
    const hasLinkedEvidence =
      activePhotos.some((p) => p.needId === need.id) ||
      activeMeasurements.some((m) => m.needId === need.id) ||
      activeFindings.some((f) => f.needId === need.id && findingIds.has(f.id));
    if (!hasLinkedEvidence) {
      pendingEvidenceCount += 1;
      observations.push({
        id: `need-ev:${need.id}`,
        severity: 'advertencia',
        category: 'Evidencia de necesidad',
        message: `La necesidad ${need.code} aún no cuenta con fotografía, medición o hallazgo vinculado.`,
        targetRoute: `/fotografias`,
        targetCode: need.code,
        needId: need.id,
        blockingClosure: false,
        canResolveLaterOffSite: false,
      });
    }
  }

  // 6. Risks checks
  for (const risk of activeRisks) {
    if (risk.probability === null || risk.severity === null) {
      inconsistenciesCount += 1;
      observations.push({
        id: `risk-ps:${risk.id}`,
        severity: 'error_documental',
        category: 'Riesgo incompleto',
        message: `El riesgo ${risk.code} no tiene Probabilidad o Severidad asignada.`,
        targetRoute: `/riesgos`,
        targetCode: risk.code,
        blockingClosure: true,
        canResolveLaterOffSite: false,
      });
    }
  }

  // 7. Prioritizations in Phase 2
  if (input.visit.phase === 'fase_2') {
    for (const prio of input.prioritizations.filter((p) => !p.archived)) {
      if (prio.pendingWeight > 0) {
        inconsistenciesCount += 1;
        observations.push({
          id: `prio-pend:${prio.id}`,
          severity: 'pendiente_justificado',
          category: 'Priorización incompleta',
          message: `${prio.code} mantiene ${prio.pendingWeight}% de ponderación pendiente (puntaje final pendiente).`,
          targetRoute: `/priorizacion`,
          targetCode: prio.code,
          needId: prio.needId,
          blockingClosure: false,
          canResolveLaterOffSite: true,
        });
      }
    }
  }

  // 8. Pending recommendations
  const activeRecommendations = recommendations.filter(
    (r) => !r.decision || r.decision.decision === 'pendiente'
  );
  for (const rec of activeRecommendations) {
    observations.push({
      id: `rec:${rec.key}`,
      severity: 'recomendacion',
      category: rec.ruleId,
      message: rec.whatIsMissing,
      targetRoute: `/fichas/${rec.targetFormId}${rec.unitId ? `?unitId=${rec.unitId}` : ''}${rec.needId ? `${rec.unitId ? '&' : '?'}needId=${rec.needId}` : ''}`,
      targetCode: rec.triggerRecordCode,
      unitId: rec.unitId,
      needId: rec.needId,
      blockingClosure: rec.level === 'obligatorio',
      canResolveLaterOffSite: rec.targetFormId === 'F-15',
    });
  }

  // 9. Sketches pending attachment check
  const activeSketches = input.sketches.filter((s) => !s.archived);
  for (const sk of activeSketches) {
    if (sk.attachmentStatus === 'pendiente_adjuntar' || sk.captureMode === 'pendiente_adjuntar') {
      pendingEvidenceCount += 1;
      observations.push({
        id: `sketch-pend:${sk.id}`,
        severity: 'advertencia',
        category: 'Croquis pendiente de adjuntar',
        message: `El croquis ${sk.code} ("${sk.title}") quedó marcado para adjuntar luego.${sk.pendingAttachmentNote ? ` Nota: ${sk.pendingAttachmentNote}` : ''}`,
        targetRoute: `/croquis?sketchId=${sk.id}`,
        targetCode: sk.code,
        unitId: sk.unitId,
        needId: sk.needId,
        blockingClosure: false,
        canResolveLaterOffSite: true,
      });
    }
  }

  // 10. Backup reminder check
  if (!input.hasRecentBackup) {
    observations.push({
      id: `backup-missing:${input.visit.id}`,
      severity: 'advertencia',
      category: 'Respaldo preventivo',
      message: 'No se ha generado un respaldo portable reciente de esta visita antes de retirarse de campo.',
      targetRoute: `/respaldos`,
      blockingClosure: false,
      canResolveLaterOffSite: false,
    });
  }

  // Compute real documentary progress & evidence sufficiency separately
  const applicableRequirements =
    totalRequiredAcrossForms +
    activeRecommendations.filter((r) => r.level === 'obligatorio' || r.level === 'recomendado').length;
  const documentaryProgressPct =
    applicableRequirements === 0
      ? 0
      : Math.min(100, Math.round((completedRequiredAcrossForms / applicableRequirements) * 100));

  const evidenceNumerator =
    activeNeeds.filter(
      (n) =>
        activePhotos.some((p) => p.needId === n.id) ||
        activeMeasurements.some((m) => m.needId === n.id)
    ).length +
    activePhotos.filter((p) => p.technicalDescription.trim().length > 0 && p.authorizationConfirmed).length;
  const evidenceDenominator = activeNeeds.length + activePhotos.length;
  const evidenceSufficiencyPct =
    evidenceDenominator === 0 ? (activeForms.length > 0 ? 50 : 0) : Math.round((evidenceNumerator / evidenceDenominator) * 100);

  const requiresReturnVisitTasks = activePending.filter(
    (t) =>
      t.category === 'resolver_en_visita' ||
      t.category === 'gestionar_visita_complementaria' ||
      t.category === 'ensayo_especializado'
  );
  const offSiteResolvableTasks = activePending.filter(
    (t) =>
      t.category === 'solicitar_documentacion' ||
      t.category === 'verificar_informacion' ||
      t.category === 'revisar_posteriormente'
  );

  const hasCriticalErrors = observations.some((o) => o.severity === 'error_documental');

  return {
    generatedAt: new Date().toISOString(),
    completeFormsCount,
    incompleteFormsCount,
    recommendedMissingFormsCount: activeRecommendations.length,
    missingFieldsCount,
    missingMeasurementsCount,
    pendingEvidenceCount,
    inconsistenciesCount,
    specializedReviewsCount:
      specializedReviewsCount + input.complementaryStudies.filter((s) => s.status === 'solicitado').length,
    requiresReturnVisitTasks,
    offSiteResolvableTasks,
    documentaryProgressPct,
    evidenceSufficiencyPct,
    hasCriticalErrors,
    hasBackupForVisit: input.hasRecentBackup,
    observations,
    recommendations,
    disclaimer:
      'El avance documental mide el llenado de registros y sus justificaciones; NO certifica estabilidad estructural, seguridad eléctrica ni viabilidad constructiva definitiva.',
  };
}
