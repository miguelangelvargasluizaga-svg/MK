import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decryptBackupString,
  encryptBackupString,
  sanitizeCsvCell,
  sanitizeFileName,
  sha256Hex,
} from '../services/security/cryptoBackup.ts';
import { generateExcelWorkbook, generateSafeCsv } from '../services/excel/excelExportService.ts';
import { generatePdfBlob } from '../services/pdf/pdfExportService.ts';
import { generateWordDocx } from '../services/word/wordExportService.ts';
import { generateExpedienteZip } from '../services/zip/zipExportService.ts';
import type { ProjectExportBundle } from '../services/exportDataLoader.ts';
import { createInitialCounters } from '../domain/models/coding.ts';

function createSampleBundle(): ProjectExportBundle {
  return {
    project: {
      id: 'proj-test-1',
      code: 'INF-001',
      name: 'Unidad Educativa Prueba',
      institutionOrSector: 'Educación',
      departmentOrLocation: 'La Paz / El Alto',
      description: 'Proyecto de prueba automatizada',
      restrictedFacilityMode: false,
      isDemo: false,
      counters: createInitialCounters(),
      createdAt: '2026-11-26T10:00:00.000Z',
      updatedAt: '2026-11-26T10:00:00.000Z',
      schemaRevision: 'Rev02-Provisional-App-1.0',
    },
    visits: [
      {
        id: 'vis-1',
        projectId: 'proj-test-1',
        code: 'V-001',
        title: 'Visita técnica 1',
        visitDate: '2026-11-26',
        visitType: 'inicial',
        phase: 'fase_1',
        status: 'abierta',
        phase1ApprovedAt: null,
        phase1ApprovedByRole: null,
        provisionalClosureReason: null,
        notes: 'Sin novedades',
        createdAt: '2026-11-26T10:00:00.000Z',
        updatedAt: '2026-11-26T10:00:00.000Z',
        schemaRevision: 'Rev02-Provisional-App-1.0',
      },
    ],
    activeVisit: null,
    units: [],
    provisionalModules: [],
    confirmedModules: [],
    interviews: [],
    needs: [
      {
        id: 'need-1',
        projectId: 'proj-test-1',
        visitId: 'vis-1',
        unitId: null,
        code: 'N-001',
        title: 'Refacción cubierta',
        problemSummary: 'Filtración por calamina perforada',
        source: 'Inspección directa',
        desiredOutcome: 'Reposición de cubierta',
        verificationStatus: 'verificada',
        provisionalModuleId: null,
        confirmedModuleId: null,
        createdAt: '2026-11-26T10:00:00.000Z',
        updatedAt: '2026-11-26T10:00:00.000Z',
        schemaRevision: 'Rev02-Provisional-App-1.0',
      },
    ],
    formResponses: [
      {
        id: 'fr-1',
        projectId: 'proj-test-1',
        visitId: 'vis-1',
        unitId: null,
        needId: null,
        findingId: null,
        confirmedModuleId: null,
        formId: 'F-01',
        code: 'F01-001',
        baseCode: 'F01-001',
        modulePresentationCode: null,
        title: 'F-01 Información general',
        values: {
          f01_objeto_visita: 'Relevamiento integral',
          f01_fecha_visita: '2026-11-26',
        },
        fieldStates: {
          f01_objeto_visita: 'completado',
          f01_fecha_visita: 'completado',
        },
        fieldJustifications: {},
        status: 'incompleto',
        createdAt: '2026-11-26T10:00:00.000Z',
        updatedAt: '2026-11-26T10:00:00.000Z',
        schemaRevision: 'Rev02-Provisional-App-1.0',
      },
    ],
    findings: [],
    photographs: [],
    measurements: [
      {
        id: 'med-1',
        projectId: 'proj-test-1',
        visitId: 'vis-1',
        unitId: null,
        needId: 'need-1',
        findingId: null,
        sketchId: null,
        code: 'MED-001',
        magnitude: '=cmd|"/c calc"!A0', // Formula injection attempt
        value: 3.45,
        unit: 'm',
        instrument: 'Cinta métrica',
        method: 'medido_directamente',
        uncertainty: '±2 mm',
        formulaUsed: '',
        notes: '+SUM(A1:A2)',
        isPreliminary: true,
        createdAt: '2026-11-26T10:00:00.000Z',
        updatedAt: '2026-11-26T10:00:00.000Z',
        schemaRevision: 'Rev02-Provisional-App-1.0',
      },
    ],
    sketches: [
      {
        id: 'sk-pdf-1',
        projectId: 'proj-test-1',
        visitId: 'vis-1',
        unitId: null,
        needId: 'need-1',
        findingId: null,
        code: 'CR-001',
        title: 'Croquis PDF adjunto',
        captureMode: 'archivo',
        attachmentStatus: 'completo',
        uploadedFileBlob: new Blob(['%PDF-1.4\n%test'], { type: 'application/pdf' }),
        uploadedFileName: 'croquis_campo.pdf',
        uploadedMimeType: 'application/pdf',
        uploadedFileSize: 15,
        objects: [],
        svgText: '',
        hasVerifiableScale: false,
        scaleNote: 'Archivo PDF adjunto',
        authorizedCivilOnly: true,
        createdAt: '2026-11-26T10:00:00.000Z',
        updatedAt: '2026-11-26T10:00:00.000Z',
        schemaRevision: 'Rev02-Provisional-App-1.0',
      },
      {
        id: 'sk-pend-1',
        projectId: 'proj-test-1',
        visitId: 'vis-1',
        unitId: null,
        needId: null,
        findingId: null,
        code: 'CR-002',
        title: 'Croquis pendiente de adjuntar',
        captureMode: 'pendiente_adjuntar',
        attachmentStatus: 'pendiente_adjuntar',
        pendingAttachmentNote: 'Adjuntar al regresar a oficina',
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
    risks: [
      {
        id: 'risk-1',
        projectId: 'proj-test-1',
        visitId: 'vis-1',
        unitId: null,
        needId: null,
        code: 'R-001',
        activity: 'Revisión de cubierta',
        hazard: 'Caída de altura',
        consequence: 'Lesión grave',
        probability: 3,
        severity: 4,
        riskValue: 12,
        classification: 'Alto',
        immediateDanger: false,
        preventiveMeasure: 'Línea de vida y arnés',
        responsibleRole: 'Ingeniero',
        controlStatus: 'pendiente',
        verificationNotes: '',
        observations: '',
        createdAt: '2026-11-26T10:00:00.000Z',
        updatedAt: '2026-11-26T10:00:00.000Z',
        schemaRevision: 'Rev02-Provisional-App-1.0',
      },
    ],
    prioritizations: [
      {
        id: 'pr-1',
        projectId: 'proj-test-1',
        visitId: 'vis-1',
        needId: 'need-1',
        code: 'F15-001',
        ratings: {
          seguridadPersonas: 4,
          urgenciaIntervencion: 4,
          impactoInstitucional: 3,
          salubridadHabitabilidad: 5,
          viabilidadTecnicaEconomica: 4,
          compatibilidadFinanciador: null,
        },
        weightsSnapshot: {
          version: 'Rev02-Default-1.0',
          updatedAt: '2026-11-26T00:00:00.000Z',
          seguridadPersonas: 25,
          urgenciaIntervencion: 20,
          impactoInstitucional: 20,
          salubridadHabitabilidad: 15,
          viabilidadTecnicaEconomica: 10,
          compatibilidadFinanciador: 10,
        },
        partialScore: 71,
        pendingWeight: 10,
        finalScore: null,
        evidenceSummary: 'Inspección visual',
        technicalValidation: 'Pendiente financiador',
        createdAt: '2026-11-26T10:00:00.000Z',
        updatedAt: '2026-11-26T10:00:00.000Z',
        schemaRevision: 'Rev02-Provisional-App-1.0',
      },
    ],
    pendingTasks: [],
    auditReport: null,
  };
}

test('Sanitización CSV contra inyección de fórmulas y nombres de archivo', () => {
  assert.equal(sanitizeCsvCell('=1+1'), "'=1+1");
  assert.equal(sanitizeCsvCell('+cmd'), "'+cmd");
  assert.equal(sanitizeCsvCell('-2+3'), "'-2+3");
  assert.equal(sanitizeCsvCell('@SUM'), "'@SUM");
  assert.equal(sanitizeCsvCell('Muro norte'), 'Muro norte');
  assert.equal(sanitizeFileName('F-04 / Bloque A: Ñuflo'), 'F-04_Bloque_A_Nuflo');
});

test('Integridad SHA-256 y cifrado/descifrado AES-GCM + detección de corrupción o clave errónea', async () => {
  const payload = JSON.stringify({ project: 'INF-001', test: 'campo' });
  const hash1 = await sha256Hex(payload);
  const hash2 = await sha256Hex(payload);
  assert.equal(hash1, hash2);
  assert.equal(hash1.length, 64);

  const encrypted = await encryptBackupString(payload, 'claveCampo2026');
  const decrypted = await decryptBackupString(encrypted, 'claveCampo2026');
  assert.equal(decrypted, payload);

  await assert.rejects(() => decryptBackupString(encrypted, 'claveIncorrecta'));

  const corrupted = encrypted.replace(/"cipherB64": "([^"]{4})/, '"cipherB64": "AAAA');
  await assert.rejects(() => decryptBackupString(corrupted, 'claveCampo2026'));
});

test('Generación real binaria de PDF, Excel Modalidad A/B, CSV seguro, Word DOCX y ZIP de 12 carpetas', async () => {
  const bundle = createSampleBundle();
  bundle.activeVisit = bundle.visits[0];

  const pdfRes = await generatePdfBlob(bundle, { paperSize: 'letter', kind: 'consolidado_general' });
  const pdfBytes = new Uint8Array(await pdfRes.blob.arrayBuffer());
  assert.ok(pdfBytes.length > 1000);
  assert.equal(String.fromCharCode(...pdfBytes.slice(0, 4)), '%PDF');

  const xlsxA = await generateExcelWorkbook(bundle, 'modalidad_a');
  const xlsxABytes = new Uint8Array(await xlsxA.blob.arrayBuffer());
  assert.ok(xlsxABytes.length > 2000);
  assert.equal(String.fromCharCode(...xlsxABytes.slice(0, 2)), 'PK');

  const xlsxB = await generateExcelWorkbook(bundle, 'modalidad_b');
  const xlsxBBytes = new Uint8Array(await xlsxB.blob.arrayBuffer());
  assert.ok(xlsxBBytes.length > 2000);
  assert.equal(String.fromCharCode(...xlsxBBytes.slice(0, 2)), 'PK');

  const csvRes = generateSafeCsv(bundle, ';');
  const csvText = await csvRes.blob.text();
  assert.ok(csvText.includes(`"'=cmd|`));

  const docxRes = await generateWordDocx(bundle, 'consolidado_general');
  const docxBytes = new Uint8Array(await docxRes.blob.arrayBuffer());
  assert.ok(docxBytes.length > 2000);
  assert.equal(String.fromCharCode(...docxBytes.slice(0, 2)), 'PK');

  const zipRes = await generateExpedienteZip(bundle, {
    paperSize: 'letter',
    includePdf: true,
    includeExcel: true,
    includeWord: true,
    includePhotos: false,
    includeSketches: true,
    includePending: true,
    includeBackup: false,
    organizeByConfirmedModules: false,
  });
  const zipBytes = new Uint8Array(await zipRes.blob.arrayBuffer());
  assert.ok(zipBytes.length > 5000);
  assert.equal(String.fromCharCode(...zipBytes.slice(0, 2)), 'PK');
});
