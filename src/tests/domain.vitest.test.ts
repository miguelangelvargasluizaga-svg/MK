import { describe, expect, it } from 'vitest';
import { calculatePrioritization, validateWeightsSum, DEFAULT_PRIORITIZATION_WEIGHTS } from '../domain/calculations/prioritization';
import { evaluateRisk } from '../domain/calculations/risks';
import { parseSpanishNumber } from '../domain/calculations/spanishNumber';
import { MASTER_FORM_CATALOG, MISSING_REV02_DOCUMENTS } from '../schemas/forms/catalog';
import { evaluateFormResponse } from '../domain/validation/formValidation';
import { decryptBackupString, encryptBackupString, sanitizeCsvCell } from '../services/security/cryptoBackup';
import { runContinuousAudit } from '../domain/rules/auditEngine';

describe('INFRACHECK Core Domain & Security Suite', () => {
  it('calculates F-14 P=3, S=4 as 12 Alto and honors immediateDanger override', () => {
    const r = evaluateRisk(3, 4, false);
    expect(r.riskValue).toBe(12);
    expect(r.classification).toBe('Alto');
    expect(r.requiresImmediateStop).toBe(false);

    const stop = evaluateRisk(1, 1, true);
    expect(stop.requiresImmediateStop).toBe(true);
  });

  it('calculates F-15 [4,4,3,5,4,null] as partial 71/100, pending 10%, final null', () => {
    expect(validateWeightsSum(DEFAULT_PRIORITIZATION_WEIGHTS).valid).toBe(true);
    const res = calculatePrioritization({
      seguridadPersonas: 4,
      urgenciaIntervencion: 4,
      impactoInstitucional: 3,
      salubridadHabitabilidad: 5,
      viabilidadTecnicaEconomica: 4,
      compatibilidadFinanciador: null,
    });
    expect(res.partialScore).toBe(71);
    expect(res.pendingWeight).toBe(10);
    expect(res.finalScore).toBeNull();
  });

  it('preserves null for blank numeric inputs and parses Spanish comma decimals', () => {
    expect(parseSpanishNumber('')).toBeNull();
    expect(parseSpanishNumber(null)).toBeNull();
    expect(parseSpanishNumber('3,45')).toBe(3.45);
  });

  it('enforces 16 forms in catalog and tracks 5 missing Rev.02 docs honestly', () => {
    expect(MASTER_FORM_CATALOG).toHaveLength(16);
    expect(MISSING_REV02_DOCUMENTS).toHaveLength(5);
    expect(evaluateFormResponse('F-01', {}, {}, {}, true, '').valid).toBe(false);
  });

  it('protects CSV formulas and round-trips AES-GCM backup encryption', async () => {
    expect(sanitizeCsvCell('=SUM(A1)')).toBe("'=SUM(A1)");
    const cipher = await encryptBackupString('{"ok":true}', 'campo2026');
    const plain = await decryptBackupString(cipher, 'campo2026');
    expect(plain).toBe('{"ok":true}');
  });

  it('flags deferred sketches (pendiente_adjuntar) in continuous audit with direct link', () => {
    const audit = runContinuousAudit({
      visit: {
        id: 'v-1',
        projectId: 'p-1',
        code: 'V-001',
        title: 'Visita 1',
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
      },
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
          id: 'sk-1',
          projectId: 'p-1',
          visitId: 'v-1',
          unitId: null,
          needId: null,
          findingId: null,
          code: 'CR-001',
          title: 'Croquis aula 1',
          captureMode: 'pendiente_adjuntar',
          attachmentStatus: 'pendiente_adjuntar',
          pendingAttachmentNote: 'Pendiente de escaneo',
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

    const obs = audit.observations.find((o) => o.id === 'sketch-pend:sk-1');
    expect(obs).toBeDefined();
    expect(obs?.severity).toBe('advertencia');
    expect(obs?.blockingClosure).toBe(false);
    expect(obs?.targetRoute).toBe('/croquis?sketchId=sk-1');
  });
});
