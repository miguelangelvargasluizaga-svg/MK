import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatCode,
  formatFormBaseCode,
  formatModulePresentationCode,
  nextProjectCode,
} from '../domain/models/coding.ts';
import { formatSpanishNumber, parseSpanishNumber } from '../domain/calculations/spanishNumber.ts';
import {
  calculateCircularArea,
  calculateCylindricalVolume,
  calculatePrismaticVolume,
  calculateRectangularArea,
  calculateRectangularPerimeter,
  calculateSlopePercent,
  calculateTriangularArea,
  convertUnit,
} from '../domain/calculations/engineering.ts';
import { classifyRiskValue, evaluateRisk } from '../domain/calculations/risks.ts';
import {
  DEFAULT_PRIORITIZATION_WEIGHTS,
  calculatePrioritization,
  validateWeightsSum,
} from '../domain/calculations/prioritization.ts';
import { evaluateFormResponse } from '../domain/validation/formValidation.ts';
import { MASTER_FORM_CATALOG, MISSING_REV02_DOCUMENTS } from '../schemas/forms/catalog.ts';
import { runRecommendationEngine } from '../domain/rules/recommendationEngine.ts';
import { runContinuousAudit } from '../domain/rules/auditEngine.ts';
import type { VisitEntity } from '../domain/models/types.ts';

function makeVisit(overrides: Partial<VisitEntity> = {}): VisitEntity {
  return {
    id: 'v-1',
    projectId: 'p-1',
    code: 'V-001',
    title: 'Visita Inicial',
    visitDate: '2026-11-26',
    visitType: 'inicial',
    phase: 'fase_1',
    status: 'abierta',
    phase1ApprovedAt: null,
    phase1ApprovedByRole: null,
    provisionalClosureReason: null,
    notes: '',
    createdAt: '2026-11-26T10:00:00.000Z',
    updatedAt: '2026-11-26T10:00:00.000Z',
    schemaRevision: 'Rev02-Provisional-App-1.0',
    ...overrides,
  };
}

test('Codificación única e inmutable de entidades y fichas', () => {
  assert.equal(formatCode('INF', 1), 'INF-001');
  assert.equal(formatCode('M', 2), 'M02');
  assert.equal(formatFormBaseCode('F-04', 7), 'F04-007');
  assert.equal(formatModulePresentationCode('M01', 'F04-001'), 'M01-F04-001');
  assert.equal(nextProjectCode(['INF-001', 'INF-004']), 'INF-005');
});

test('Números españoles con coma decimal y preservación estricta de null (nunca 0)', () => {
  assert.equal(parseSpanishNumber('3,45'), 3.45);
  assert.equal(parseSpanishNumber('1.234,50'), 1234.5);
  assert.equal(parseSpanishNumber(''), null);
  assert.equal(parseSpanishNumber(null), null);
  assert.equal(parseSpanishNumber(undefined), null);
  assert.equal(parseSpanishNumber('0'), 0);
  const formatted = formatSpanishNumber(3.45);
  assert.ok(formatted === '3,45' || formatted === '3.45');
  assert.equal(formatSpanishNumber(null), 'Pendiente');
});

test('Cálculos técnicos offline de áreas, volúmenes, pendientes y conversiones', () => {
  assert.equal(calculateRectangularArea(4.5, 3.2).value, 14.4);
  assert.equal(calculateTriangularArea(4, 3).value, 6);
  assert.equal(calculateCircularArea(2).value, Number((Math.PI * 4).toFixed(4)));
  assert.equal(calculateRectangularPerimeter(5, 3).value, 16);
  assert.equal(calculatePrismaticVolume(4, 3, 2.5).value, 30);
  assert.equal(calculateCylindricalVolume(1, 2).value, Number((Math.PI * 2).toFixed(4)));
  assert.equal(calculateSlopePercent(0.5, 10).value, 5);
  assert.equal(calculateSlopePercent(1, 0).value, null);
  assert.equal(convertUnit(250, 'cm', 'm'), 2.5);
  assert.equal(convertUnit(10, 'm', 'l'), null);
});

test('Matriz de riesgos 5x5 F-14: las 25 combinaciones y caso oficial P=3, S=4 => 12 Alto', () => {
  const sample = evaluateRisk(3, 4, false);
  assert.equal(sample.riskValue, 12);
  assert.equal(sample.classification, 'Alto');
  assert.equal(sample.requiresImmediateStop, false);

  for (let p = 1; p <= 5; p++) {
    for (let s = 1; s <= 5; s++) {
      const val = p * s;
      const res = evaluateRisk(p, s, false);
      assert.equal(res.riskValue, val);
      const expected =
        val <= 4 ? 'Bajo' : val <= 9 ? 'Moderado' : val <= 16 ? 'Alto' : 'Crítico';
      assert.equal(res.classification, expected);
      assert.equal(classifyRiskValue(val), expected);
    }
  }

  // Immediate danger overrides numeric score to trigger mandatory stop alert
  const immediate = evaluateRisk(1, 2, true);
  assert.equal(immediate.riskValue, 2);
  assert.equal(immediate.classification, 'Bajo');
  assert.equal(immediate.requiresImmediateStop, true);
  assert.ok(immediate.immediateInstruction?.includes('PELIGRO INMEDIATO'));
});

test('Matriz de priorización F-15: [4, 4, 3, 5, 4, null] => parcial 71/100, pendiente 10%, final null', () => {
  assert.equal(validateWeightsSum(DEFAULT_PRIORITIZATION_WEIGHTS).valid, true);

  const res = calculatePrioritization({
    seguridadPersonas: 4,
    urgenciaIntervencion: 4,
    impactoInstitucional: 3,
    salubridadHabitabilidad: 5,
    viabilidadTecnicaEconomica: 4,
    compatibilidadFinanciador: null,
  });

  assert.equal(res.partialScore, 71);
  assert.equal(res.pendingWeight, 10);
  assert.equal(res.finalScore, null);
  assert.equal(res.isComplete, false);

  const complete = calculatePrioritization({
    seguridadPersonas: 5,
    urgenciaIntervencion: 5,
    impactoInstitucional: 5,
    salubridadHabitabilidad: 5,
    viabilidadTecnicaEconomica: 5,
    compatibilidadFinanciador: 5,
  });
  assert.equal(complete.finalScore, 100);
  assert.equal(complete.pendingWeight, 0);
  assert.equal(complete.isComplete, true);
});

test('Catálogo maestro de 16 fichas y validación estricta de No aplica sin justificación', () => {
  assert.equal(MASTER_FORM_CATALOG.length, 16);
  assert.equal(MISSING_REV02_DOCUMENTS.length, 5);

  const invalidNa = evaluateFormResponse('F-01', {}, {}, {}, true, '');
  assert.equal(invalidNa.valid, false);
  assert.equal(invalidNa.unjustifiedNaCount, 1);

  const validNa = evaluateFormResponse('F-02', {}, {}, {}, true, 'No hubo informantes presentes en recinto.');
  assert.equal(validNa.valid, true);
  assert.equal(validNa.status, 'no_aplica');
});

test('Motor de 16 reglas y auditoría continua detectan reglas e inconsistencias reales', () => {
  const visit = makeVisit();
  const recs = runRecommendationEngine({
    visit,
    units: [
      {
        id: 'u-1',
        projectId: 'p-1',
        visitId: 'v-1',
        code: 'U-001',
        name: 'Bloque Aulas',
        componentTypes: ['ambiente_interior', 'instalacion_electrica'],
        locationSummary: 'Planta baja',
        provisionalModuleId: null,
        confirmedModuleId: null,
        authorizedScopeConfirmed: true,
        createdAt: '2026-11-26T10:00:00.000Z',
        updatedAt: '2026-11-26T10:00:00.000Z',
        schemaRevision: 'Rev02-Provisional-App-1.0',
      },
    ],
    interviews: [],
    needs: [],
    findings: [
      {
        id: 'h-1',
        projectId: 'p-1',
        visitId: 'v-1',
        unitId: 'u-1',
        needId: null,
        code: 'H-001',
        title: 'Humedad y fisura',
        description: 'Presenta humedad ascendente y fisura diagonal en muro.',
        category: 'humedad_patologia',
        confirmedCause: true,
        hasEvidence: false,
        createdAt: '2026-11-26T10:00:00.000Z',
        updatedAt: '2026-11-26T10:00:00.000Z',
        schemaRevision: 'Rev02-Provisional-App-1.0',
      },
    ],
    formResponses: [],
    photographs: [],
    measurements: [],
    risks: [],
    prioritizations: [],
    decisions: [],
  });

  const targetForms = new Set(recs.map((r) => r.targetFormId));
  assert.ok(targetForms.has('F-01'));
  assert.ok(targetForms.has('F-04'));
  assert.ok(targetForms.has('F-06'));
  assert.ok(targetForms.has('F-08'));

  const audit = runContinuousAudit({
    visit,
    units: [],
    interviews: [],
    needs: [],
    findings: [
      {
        id: 'h-1',
        projectId: 'p-1',
        visitId: 'v-1',
        unitId: null,
        needId: null,
        code: 'H-001',
        title: 'Causa sin evidencia',
        description: 'Descripción presente',
        category: 'estructural',
        confirmedCause: true,
        hasEvidence: false,
        createdAt: '2026-11-26T10:00:00.000Z',
        updatedAt: '2026-11-26T10:00:00.000Z',
        schemaRevision: 'Rev02-Provisional-App-1.0',
      },
    ],
    formResponses: [],
    photographs: [],
    measurements: [
      {
        id: 'm-1',
        projectId: 'p-1',
        visitId: 'v-1',
        unitId: null,
        needId: null,
        findingId: null,
        sketchId: null,
        code: 'MED-001',
        magnitude: 'Ancho',
        value: 3.45,
        unit: '', // missing unit -> inconsistency
        instrument: 'Cinta',
        method: 'medido_directamente',
        uncertainty: '',
        formulaUsed: '',
        notes: '',
        isPreliminary: true,
        createdAt: '2026-11-26T10:00:00.000Z',
        updatedAt: '2026-11-26T10:00:00.000Z',
        schemaRevision: 'Rev02-Provisional-App-1.0',
      },
    ],
    risks: [],
    prioritizations: [],
    decisions: [],
    sketches: [],
    complementaryStudies: [],
    pendingTasks: [],
    hasRecentBackup: false,
  });

  assert.equal(audit.hasCriticalErrors, true);
  assert.ok(audit.inconsistenciesCount >= 2);
});

test('Auditoría continua detecta croquis en estado "Se adjuntará luego" y genera alerta navegable no bloqueante', () => {
  const visit = makeVisit();
  const audit = runContinuousAudit({
    visit,
    units: [],
    interviews: [],
    needs: [],
    findings: [],
    formResponses: [],
    photographs: [],
    measurements: [],
    risks: [],
    prioritizations: [],
    decisions: [],
    sketches: [
      {
        id: 'sk-pend-1',
        projectId: 'p-1',
        visitId: 'v-1',
        unitId: null,
        needId: null,
        findingId: null,
        code: 'CR-001',
        title: 'Croquis fachada principal',
        captureMode: 'pendiente_adjuntar',
        attachmentStatus: 'pendiente_adjuntar',
        pendingAttachmentNote: 'Se tomará foto al plano en oficina',
        objects: [],
        svgText: '',
        hasVerifiableScale: false,
        scaleNote: '',
        authorizedCivilOnly: true,
        createdAt: '2026-11-26T10:00:00.000Z',
        updatedAt: '2026-11-26T10:00:00.000Z',
        schemaRevision: 'Rev02-Provisional-App-1.0',
      },
    ],
    complementaryStudies: [],
    pendingTasks: [],
    hasRecentBackup: true,
  });

  const obs = audit.observations.find((o) => o.id === 'sketch-pend:sk-pend-1');
  assert.ok(obs, 'Debe existir observación de croquis pendiente de adjuntar');
  assert.equal(obs.severity, 'advertencia');
  assert.equal(obs.blockingClosure, false);
  assert.equal(obs.targetRoute, '/croquis?sketchId=sk-pend-1');
  assert.ok(audit.pendingEvidenceCount >= 1);
});

