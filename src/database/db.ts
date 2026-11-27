import Dexie, { type Table } from 'dexie';
import type {
  AuthorizedDocumentEntity,
  BackupLogEntity,
  ChangeHistoryEntity,
  ComplementaryStudyEntity,
  ConfirmedModuleEntity,
  ExportLogEntity,
  FindingEntity,
  FormDefinitionEntity,
  FormResponseEntity,
  InspectionUnitEntity,
  InterviewEntity,
  LocalConfigEntity,
  MeasurementEntity,
  NeedEntity,
  ObservationEntity,
  PendingTaskEntity,
  PhotographEntity,
  PrioritizationEntity,
  ProjectEntity,
  ProvisionalModuleEntity,
  RecommendationDecisionRecord,
  RiskEntity,
  SketchEntity,
  VisitEntity,
} from '../domain/models/types';
import { DEFAULT_PRIORITIZATION_WEIGHTS } from '../domain/calculations/prioritization';
import { MASTER_CATALOG_VERSION, MASTER_FORM_CATALOG } from '../schemas/forms/catalog';

export const DB_NAME = 'InfraCheckDB';
export const CURRENT_SCHEMA_VERSION = 3;

export class InfraCheckDatabase extends Dexie {
  localConfig!: Table<LocalConfigEntity, string>;
  projects!: Table<ProjectEntity, string>;
  visits!: Table<VisitEntity, string>;
  inspectionUnits!: Table<InspectionUnitEntity, string>;
  provisionalModules!: Table<ProvisionalModuleEntity, string>;
  confirmedModules!: Table<ConfirmedModuleEntity, string>;
  interviews!: Table<InterviewEntity, string>;
  needs!: Table<NeedEntity, string>;
  formDefinitions!: Table<FormDefinitionEntity, string>;
  formResponses!: Table<FormResponseEntity, string>;
  findings!: Table<FindingEntity, string>;
  photographs!: Table<PhotographEntity, string>;
  measurements!: Table<MeasurementEntity, string>;
  sketches!: Table<SketchEntity, string>;
  risks!: Table<RiskEntity, string>;
  prioritizations!: Table<PrioritizationEntity, string>;
  complementaryStudies!: Table<ComplementaryStudyEntity, string>;
  observations!: Table<ObservationEntity, string>;
  pendingTasks!: Table<PendingTaskEntity, string>;
  authorizedDocuments!: Table<AuthorizedDocumentEntity, string>;
  changeHistory!: Table<ChangeHistoryEntity, string>;
  backups!: Table<BackupLogEntity, string>;
  exportsLog!: Table<ExportLogEntity, string>;
  recommendationDecisions!: Table<RecommendationDecisionRecord, string>;

  constructor() {
    super(DB_NAME);

    this.version(1).stores({
      localConfig: 'id',
      projects: 'id, code, isDemo, archived, updatedAt',
      visits: 'id, projectId, code, status, phase, visitDate',
      inspectionUnits: 'id, projectId, visitId, code, provisionalModuleId, confirmedModuleId',
      provisionalModules: 'id, projectId, convertedToConfirmedId',
      confirmedModules: 'id, projectId, code',
      interviews: 'id, projectId, visitId, code',
      needs: 'id, projectId, visitId, unitId, code, provisionalModuleId, confirmedModuleId',
      formDefinitions: 'formId, revision',
      formResponses: 'id, projectId, visitId, unitId, needId, findingId, confirmedModuleId, formId, code, baseCode, status, updatedAt',
      findings: 'id, projectId, visitId, unitId, needId, code, category',
      photographs: 'id, projectId, visitId, unitId, needId, findingId, code, capturedAt',
      measurements: 'id, projectId, visitId, unitId, needId, findingId, sketchId, code',
      sketches: 'id, projectId, visitId, unitId, needId, findingId, code',
      risks: 'id, projectId, visitId, unitId, needId, code, classification',
      prioritizations: 'id, projectId, visitId, needId, code',
      complementaryStudies: 'id, projectId, visitId, unitId, needId, sourceFormId, status',
      observations: 'id, projectId, visitId, unitId, needId, category',
      pendingTasks: 'id, projectId, visitId, unitId, needId, formId, code, category, status, priority',
      authorizedDocuments: 'id, projectId, visitId',
      changeHistory: 'id, projectId, visitId, entityType, entityId, timestamp',
      backups: 'id, projectId, visitId, createdAt, scope',
      exportsLog: 'id, projectId, visitId, createdAt, format',
      recommendationDecisions: 'id, projectId, visitId, ruleId, targetFormId',
    });

    // Controlled migration v1 -> v2: preserves all records without deleting DB
    this.version(2)
      .stores({
        localConfig: 'id',
        projects: 'id, code, isDemo, archived, updatedAt',
        visits: 'id, projectId, code, status, phase, visitDate',
        inspectionUnits: 'id, projectId, visitId, code, provisionalModuleId, confirmedModuleId',
        provisionalModules: 'id, projectId, convertedToConfirmedId',
        confirmedModules: 'id, projectId, code',
        interviews: 'id, projectId, visitId, code',
        needs: 'id, projectId, visitId, unitId, code, provisionalModuleId, confirmedModuleId',
        formDefinitions: 'formId, revision',
        formResponses: 'id, projectId, visitId, unitId, needId, findingId, confirmedModuleId, formId, code, baseCode, status, updatedAt',
        findings: 'id, projectId, visitId, unitId, needId, code, category',
        photographs: 'id, projectId, visitId, unitId, needId, findingId, code, capturedAt',
        measurements: 'id, projectId, visitId, unitId, needId, findingId, sketchId, code',
        sketches: 'id, projectId, visitId, unitId, needId, findingId, code',
        risks: 'id, projectId, visitId, unitId, needId, code, classification',
        prioritizations: 'id, projectId, visitId, needId, code',
        complementaryStudies: 'id, projectId, visitId, unitId, needId, sourceFormId, status',
        observations: 'id, projectId, visitId, unitId, needId, category',
        pendingTasks: 'id, projectId, visitId, unitId, needId, formId, code, category, status, priority',
        authorizedDocuments: 'id, projectId, visitId',
        changeHistory: 'id, projectId, visitId, entityType, entityId, timestamp',
        backups: 'id, projectId, visitId, createdAt, scope',
        exportsLog: 'id, projectId, visitId, createdAt, format',
        recommendationDecisions: 'id, projectId, visitId, ruleId, targetFormId',
      })
      .upgrade(async (tx) => {
        const config = await tx.table('localConfig').get('singleton');
        if (config && !config.pdfPaperSize) {
          await tx.table('localConfig').update('singleton', {
            pdfPaperSize: 'letter',
            csvDelimiter: ';',
          });
        }
      });

    // Controlled migration v2 -> v3: adds uiMode default & 3-mode sketch compatibility without deleting DB
    this.version(3)
      .stores({
        localConfig: 'id',
        projects: 'id, code, isDemo, archived, updatedAt',
        visits: 'id, projectId, code, status, phase, visitDate',
        inspectionUnits: 'id, projectId, visitId, code, provisionalModuleId, confirmedModuleId',
        provisionalModules: 'id, projectId, convertedToConfirmedId',
        confirmedModules: 'id, projectId, code',
        interviews: 'id, projectId, visitId, code',
        needs: 'id, projectId, visitId, unitId, code, provisionalModuleId, confirmedModuleId',
        formDefinitions: 'formId, revision',
        formResponses: 'id, projectId, visitId, unitId, needId, findingId, confirmedModuleId, formId, code, baseCode, status, updatedAt',
        findings: 'id, projectId, visitId, unitId, needId, code, category',
        photographs: 'id, projectId, visitId, unitId, needId, findingId, code, capturedAt',
        measurements: 'id, projectId, visitId, unitId, needId, findingId, sketchId, code',
        sketches: 'id, projectId, visitId, unitId, needId, findingId, code, captureMode, attachmentStatus',
        risks: 'id, projectId, visitId, unitId, needId, code, classification',
        prioritizations: 'id, projectId, visitId, needId, code',
        complementaryStudies: 'id, projectId, visitId, unitId, needId, sourceFormId, status',
        observations: 'id, projectId, visitId, unitId, needId, category',
        pendingTasks: 'id, projectId, visitId, unitId, needId, formId, sketchId, code, category, status, priority',
        authorizedDocuments: 'id, projectId, visitId',
        changeHistory: 'id, projectId, visitId, entityType, entityId, timestamp',
        backups: 'id, projectId, visitId, createdAt, scope',
        exportsLog: 'id, projectId, visitId, createdAt, format',
        recommendationDecisions: 'id, projectId, visitId, ruleId, targetFormId',
      })
      .upgrade(async (tx) => {
        const config = await tx.table('localConfig').get('singleton');
        if (config && !config.uiMode) {
          await tx.table('localConfig').update('singleton', { uiMode: 'simple' });
        }
        const sketchesTable = tx.table('sketches');
        const allSketches = await sketchesTable.toArray();
        for (const sk of allSketches) {
          if (!sk.captureMode || !sk.attachmentStatus) {
            await sketchesTable.update(sk.id, {
              captureMode: sk.captureMode || 'dibujo',
              attachmentStatus: sk.attachmentStatus || 'completo',
            });
          }
        }
      });
  }
}

export const db = new InfraCheckDatabase();

export async function initializeDatabaseDefaults(): Promise<LocalConfigEntity> {
  const now = new Date().toISOString();

  await db.transaction('rw', db.localConfig, db.formDefinitions, async () => {
    const existing = await db.localConfig.get('singleton');
    if (!existing) {
      await db.localConfig.put({
        id: 'singleton',
        theme: 'light',
        uiMode: 'simple',
        activeProjectId: null,
        activeVisitId: null,
        prioritizationWeights: DEFAULT_PRIORITIZATION_WEIGHTS,
        backupReminderHours: 12,
        lastBackupAt: null,
        lastOfflineCheckAt: null,
        offlineReadyVerified: false,
        csvDelimiter: ';',
        pdfPaperSize: 'letter',
        updatedAt: now,
      });
    } else if (!existing.uiMode) {
      await db.localConfig.update('singleton', { uiMode: 'simple', updatedAt: now });
    }

    // Sync Master Form Catalog metadata into formDefinitions table
    const defs: FormDefinitionEntity[] = MASTER_FORM_CATALOG.map((form) => ({
      formId: form.formId,
      name: form.officialName,
      revision: MASTER_CATALOG_VERSION,
      repeatRule: form.repeatDescription,
      fieldCount: form.fields.length,
      updatedAt: now,
    }));
    await db.formDefinitions.bulkPut(defs);
  });

  const cfg = await db.localConfig.get('singleton');
  return cfg!;
}
