import { CURRENT_SCHEMA_VERSION, db } from '../../database/db';
import { generateUuid } from '../../domain/models/coding';
import type {
  AuthorizedDocumentEntity,
  ComplementaryStudyEntity,
  ConfirmedModuleEntity,
  FindingEntity,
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
  UUID,
  VisitEntity,
} from '../../domain/models/types';
import { MASTER_CATALOG_VERSION } from '../../schemas/forms/catalog';
import { decryptBackupString, encryptBackupString, sha256Hex } from '../security/cryptoBackup';

interface SerializedPhoto extends Omit<PhotographEntity, 'imageBlob' | 'thumbnailBlob'> {
  imageBase64: string;
  thumbnailBase64?: string;
}

interface SerializedSketch extends Omit<SketchEntity, 'pngBlob' | 'uploadedFileBlob'> {
  pngBase64?: string;
  uploadedFileBase64?: string;
}

export interface BackupPayloadData {
  config?: LocalConfigEntity;
  projects: ProjectEntity[];
  visits: VisitEntity[];
  inspectionUnits: InspectionUnitEntity[];
  provisionalModules: ProvisionalModuleEntity[];
  confirmedModules: ConfirmedModuleEntity[];
  interviews: InterviewEntity[];
  needs: NeedEntity[];
  formResponses: FormResponseEntity[];
  findings: FindingEntity[];
  photographs: SerializedPhoto[];
  measurements: MeasurementEntity[];
  sketches: SerializedSketch[];
  risks: RiskEntity[];
  prioritizations: PrioritizationEntity[];
  complementaryStudies: ComplementaryStudyEntity[];
  observations: ObservationEntity[];
  pendingTasks: PendingTaskEntity[];
  authorizedDocuments: AuthorizedDocumentEntity[];
  recommendationDecisions: RecommendationDecisionRecord[];
}

export interface PortableBackupEnvelope {
  format: 'INFRACHECK_BACKUP';
  backupVersion: 1;
  scope: 'completo' | 'proyecto' | 'visita';
  dbSchemaVersion: number;
  formCatalogVersion: string;
  createdAt: string;
  manifest: Record<string, number>;
  sha256: string;
  data: BackupPayloadData;
}

export interface BackupInspectionResult {
  valid: boolean;
  requiresPassword: boolean;
  integrityVerified: boolean;
  scope: 'completo' | 'proyecto' | 'visita';
  dbSchemaVersion: number;
  formCatalogVersion: string;
  createdAt: string;
  manifest: Record<string, number>;
  duplicateProjectIds: string[];
  duplicateVisitIds: string[];
  duplicateProjectCodes: string[];
  envelope?: PortableBackupEnvelope;
  error?: string;
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBlob(b64: string, mimeType: string): Blob {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || 'application/octet-stream' });
}

export async function createPortableBackup(options: {
  scope: 'completo' | 'proyecto' | 'visita';
  projectId?: UUID | null;
  visitId?: UUID | null;
  password?: string;
}): Promise<{ content: string; fileName: string; sha256: string; encrypted: boolean; sizeBytes: number }> {
  const now = new Date().toISOString();

  let projects = await db.projects.toArray();
  let visits = await db.visits.toArray();
  let inspectionUnits = await db.inspectionUnits.toArray();
  let provisionalModules = await db.provisionalModules.toArray();
  let confirmedModules = await db.confirmedModules.toArray();
  let interviews = await db.interviews.toArray();
  let needs = await db.needs.toArray();
  let formResponses = await db.formResponses.toArray();
  let findings = await db.findings.toArray();
  let photographs = await db.photographs.toArray();
  let measurements = await db.measurements.toArray();
  let sketches = await db.sketches.toArray();
  let risks = await db.risks.toArray();
  let prioritizations = await db.prioritizations.toArray();
  let complementaryStudies = await db.complementaryStudies.toArray();
  let observations = await db.observations.toArray();
  let pendingTasks = await db.pendingTasks.toArray();
  let authorizedDocuments = await db.authorizedDocuments.toArray();
  let recommendationDecisions = await db.recommendationDecisions.toArray();
  const config = options.scope === 'completo' ? await db.localConfig.get('singleton') : undefined;

  if (options.scope === 'proyecto' && options.projectId) {
    const pid = options.projectId;
    projects = projects.filter((r) => r.id === pid);
    visits = visits.filter((r) => r.projectId === pid);
    inspectionUnits = inspectionUnits.filter((r) => r.projectId === pid);
    provisionalModules = provisionalModules.filter((r) => r.projectId === pid);
    confirmedModules = confirmedModules.filter((r) => r.projectId === pid);
    interviews = interviews.filter((r) => r.projectId === pid);
    needs = needs.filter((r) => r.projectId === pid);
    formResponses = formResponses.filter((r) => r.projectId === pid);
    findings = findings.filter((r) => r.projectId === pid);
    photographs = photographs.filter((r) => r.projectId === pid);
    measurements = measurements.filter((r) => r.projectId === pid);
    sketches = sketches.filter((r) => r.projectId === pid);
    risks = risks.filter((r) => r.projectId === pid);
    prioritizations = prioritizations.filter((r) => r.projectId === pid);
    complementaryStudies = complementaryStudies.filter((r) => r.projectId === pid);
    observations = observations.filter((r) => r.projectId === pid);
    pendingTasks = pendingTasks.filter((r) => r.projectId === pid);
    authorizedDocuments = authorizedDocuments.filter((r) => r.projectId === pid);
    recommendationDecisions = recommendationDecisions.filter((r) => r.projectId === pid);
  } else if (options.scope === 'visita' && options.visitId) {
    const vid = options.visitId;
    visits = visits.filter((r) => r.id === vid);
    const pid = visits[0]?.projectId;
    projects = projects.filter((r) => r.id === pid);
    inspectionUnits = inspectionUnits.filter((r) => r.visitId === vid);
    provisionalModules = provisionalModules.filter((r) => r.projectId === pid);
    confirmedModules = confirmedModules.filter((r) => r.projectId === pid);
    interviews = interviews.filter((r) => r.visitId === vid);
    needs = needs.filter((r) => r.visitId === vid);
    formResponses = formResponses.filter((r) => r.visitId === vid);
    findings = findings.filter((r) => r.visitId === vid);
    photographs = photographs.filter((r) => r.visitId === vid);
    measurements = measurements.filter((r) => r.visitId === vid);
    sketches = sketches.filter((r) => r.visitId === vid);
    risks = risks.filter((r) => r.visitId === vid);
    prioritizations = prioritizations.filter((r) => r.visitId === vid);
    complementaryStudies = complementaryStudies.filter((r) => r.visitId === vid);
    observations = observations.filter((r) => r.visitId === vid);
    pendingTasks = pendingTasks.filter((r) => r.visitId === vid);
    authorizedDocuments = authorizedDocuments.filter((r) => r.visitId === vid);
    recommendationDecisions = recommendationDecisions.filter((r) => r.visitId === vid);
  }

  const serializedPhotos: SerializedPhoto[] = await Promise.all(
    photographs.map(async ({ imageBlob, thumbnailBlob, ...rest }) => ({
      ...rest,
      imageBase64: await blobToBase64(imageBlob),
      thumbnailBase64: thumbnailBlob ? await blobToBase64(thumbnailBlob) : undefined,
    }))
  );

  const serializedSketches: SerializedSketch[] = await Promise.all(
    sketches.map(async ({ pngBlob, uploadedFileBlob, ...rest }) => ({
      ...rest,
      pngBase64: pngBlob ? await blobToBase64(pngBlob) : undefined,
      uploadedFileBase64: uploadedFileBlob ? await blobToBase64(uploadedFileBlob) : undefined,
    }))
  );

  const data: BackupPayloadData = {
    config,
    projects,
    visits,
    inspectionUnits,
    provisionalModules,
    confirmedModules,
    interviews,
    needs,
    formResponses,
    findings,
    photographs: serializedPhotos,
    measurements,
    sketches: serializedSketches,
    risks,
    prioritizations,
    complementaryStudies,
    observations,
    pendingTasks,
    authorizedDocuments,
    recommendationDecisions,
  };

  const dataJson = JSON.stringify(data);
  const sha256 = await sha256Hex(dataJson);

  const manifest: Record<string, number> = {
    proyectos: projects.length,
    visitas: visits.length,
    unidades: inspectionUnits.length,
    modulosProvisionales: provisionalModules.length,
    modulosConfirmados: confirmedModules.length,
    entrevistas: interviews.length,
    necesidades: needs.length,
    fichas: formResponses.length,
    hallazgos: findings.length,
    fotografias: serializedPhotos.length,
    mediciones: measurements.length,
    croquis: serializedSketches.length,
    riesgos: risks.length,
    priorizaciones: prioritizations.length,
    estudios: complementaryStudies.length,
    observaciones: observations.length,
    pendientes: pendingTasks.length,
    documentos: authorizedDocuments.length,
  };

  const envelope: PortableBackupEnvelope = {
    format: 'INFRACHECK_BACKUP',
    backupVersion: 1,
    scope: options.scope,
    dbSchemaVersion: CURRENT_SCHEMA_VERSION,
    formCatalogVersion: MASTER_CATALOG_VERSION,
    createdAt: now,
    manifest,
    sha256,
    data,
  };

  const plainContent = JSON.stringify(envelope, null, 2);
  const encrypted = Boolean(options.password && options.password.trim().length > 0);
  const finalContent = encrypted
    ? await encryptBackupString(plainContent, options.password!.trim())
    : plainContent;

  const dateTag = now.slice(0, 10);
  const scopeTag =
    options.scope === 'completo'
      ? 'COMPLETO'
      : options.scope === 'proyecto'
        ? projects[0]?.code || 'PROYECTO'
        : `${projects[0]?.code || 'PROY'}_${visits[0]?.code || 'VISITA'}`;
  const ext = encrypted ? 'infracheck.enc.json' : 'infracheck.json';
  const fileName = `Respaldo_${scopeTag}_${dateTag}.${ext}`;
  const sizeBytes = new TextEncoder().encode(finalContent).byteLength;

  await db.backups.add({
    id: generateUuid(),
    createdAt: now,
    scope: options.scope,
    projectId: options.projectId ?? null,
    visitId: options.visitId ?? null,
    encrypted,
    sha256,
    sizeBytes,
    fileName,
  });
  await db.localConfig.update('singleton', {
    lastBackupAt: now,
    updatedAt: now,
  });

  return { content: finalContent, fileName, sha256, encrypted, sizeBytes };
}

export async function inspectBackupContent(
  rawText: string,
  password?: string
): Promise<BackupInspectionResult> {
  let parsedUnknown: Record<string, unknown>;
  try {
    parsedUnknown = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    return {
      valid: false,
      requiresPassword: false,
      integrityVerified: false,
      scope: 'completo',
      dbSchemaVersion: 0,
      formCatalogVersion: '',
      createdAt: '',
      manifest: {},
      duplicateProjectIds: [],
      duplicateVisitIds: [],
      duplicateProjectCodes: [],
      error: 'El archivo seleccionado no es un JSON de respaldo válido.',
    };
  }

  let workingText = rawText;
  if (parsedUnknown.format === 'INFRACHECK_ENCRYPTED_BACKUP') {
    if (!password) {
      return {
        valid: false,
        requiresPassword: true,
        integrityVerified: false,
        scope: 'completo',
        dbSchemaVersion: 0,
        formCatalogVersion: '',
        createdAt: '',
        manifest: {},
        duplicateProjectIds: [],
        duplicateVisitIds: [],
        duplicateProjectCodes: [],
        error: 'Este respaldo está cifrado con AES-GCM. Ingrese la contraseña para inspeccionarlo.',
      };
    }
    try {
      workingText = await decryptBackupString(rawText, password);
    } catch (err) {
      return {
        valid: false,
        requiresPassword: true,
        integrityVerified: false,
        scope: 'completo',
        dbSchemaVersion: 0,
        formCatalogVersion: '',
        createdAt: '',
        manifest: {},
        duplicateProjectIds: [],
        duplicateVisitIds: [],
        duplicateProjectCodes: [],
        error: err instanceof Error ? err.message : 'Error al descifrar el respaldo.',
      };
    }
  }

  let envelope: PortableBackupEnvelope;
  try {
    envelope = JSON.parse(workingText) as PortableBackupEnvelope;
  } catch {
    return {
      valid: false,
      requiresPassword: false,
      integrityVerified: false,
      scope: 'completo',
      dbSchemaVersion: 0,
      formCatalogVersion: '',
      createdAt: '',
      manifest: {},
      duplicateProjectIds: [],
      duplicateVisitIds: [],
      duplicateProjectCodes: [],
      error: 'Estructura interna del respaldo dañada.',
    };
  }

  if (envelope.format !== 'INFRACHECK_BACKUP' || !envelope.data || !Array.isArray(envelope.data.projects)) {
    return {
      valid: false,
      requiresPassword: false,
      integrityVerified: false,
      scope: 'completo',
      dbSchemaVersion: 0,
      formCatalogVersion: '',
      createdAt: '',
      manifest: {},
      duplicateProjectIds: [],
      duplicateVisitIds: [],
      duplicateProjectCodes: [],
      error: 'El archivo no corresponde al esquema oficial de respaldo INFRACHECK.',
    };
  }

  const recomputedHash = await sha256Hex(JSON.stringify(envelope.data));
  const integrityVerified = recomputedHash === envelope.sha256;
  if (!integrityVerified) {
    return {
      valid: false,
      requiresPassword: false,
      integrityVerified: false,
      scope: envelope.scope,
      dbSchemaVersion: envelope.dbSchemaVersion,
      formCatalogVersion: envelope.formCatalogVersion,
      createdAt: envelope.createdAt,
      manifest: envelope.manifest || {},
      duplicateProjectIds: [],
      duplicateVisitIds: [],
      duplicateProjectCodes: [],
      error: 'Error de integridad SHA-256: el respaldo está corrupto o fue modificado manualmente.',
    };
  }

  const existingProjects = await db.projects.toArray();
  const existingVisits = await db.visits.toArray();
  const existingProjIdSet = new Set(existingProjects.map((p) => p.id));
  const existingProjCodeSet = new Set(existingProjects.map((p) => p.code));
  const existingVisitIdSet = new Set(existingVisits.map((v) => v.id));

  const duplicateProjectIds = envelope.data.projects
    .filter((p) => existingProjIdSet.has(p.id))
    .map((p) => p.code);
  const duplicateProjectCodes = envelope.data.projects
    .filter((p) => !existingProjIdSet.has(p.id) && existingProjCodeSet.has(p.code))
    .map((p) => p.code);
  const duplicateVisitIds = envelope.data.visits
    .filter((v) => existingVisitIdSet.has(v.id))
    .map((v) => v.code);

  return {
    valid: true,
    requiresPassword: false,
    integrityVerified: true,
    scope: envelope.scope,
    dbSchemaVersion: envelope.dbSchemaVersion,
    formCatalogVersion: envelope.formCatalogVersion,
    createdAt: envelope.createdAt,
    manifest: envelope.manifest,
    duplicateProjectIds,
    duplicateVisitIds,
    duplicateProjectCodes,
    envelope,
  };
}

export async function restoreValidatedBackup(
  envelope: PortableBackupEnvelope,
  strategy: 'skip_duplicates' | 'overwrite_matching'
): Promise<{ importedRecords: number }> {
  const data = envelope.data;
  let importedRecords = 0;

  const photosWithBlobs: PhotographEntity[] = data.photographs.map(({ imageBase64, thumbnailBase64, ...rest }) => ({
    ...rest,
    imageBlob: base64ToBlob(imageBase64, rest.mimeType),
    thumbnailBlob: thumbnailBase64 ? base64ToBlob(thumbnailBase64, rest.mimeType) : undefined,
  }));

  const sketchesWithBlobs: SketchEntity[] = data.sketches.map(
    ({ pngBase64, uploadedFileBase64, ...rest }) => ({
      ...rest,
      captureMode: rest.captureMode || 'dibujo',
      attachmentStatus: rest.attachmentStatus || 'completo',
      pngBlob: pngBase64 ? base64ToBlob(pngBase64, 'image/png') : undefined,
      uploadedFileBlob: uploadedFileBase64
        ? base64ToBlob(uploadedFileBase64, rest.uploadedMimeType || 'application/octet-stream')
        : undefined,
    })
  );

  await db.transaction(
    'rw',
    [
      db.projects,
      db.visits,
      db.inspectionUnits,
      db.provisionalModules,
      db.confirmedModules,
      db.interviews,
      db.needs,
      db.formResponses,
      db.findings,
      db.photographs,
      db.measurements,
      db.sketches,
      db.risks,
      db.prioritizations,
      db.complementaryStudies,
      db.observations,
      db.pendingTasks,
      db.authorizedDocuments,
      db.recommendationDecisions,
      db.changeHistory,
      db.localConfig,
    ],
    async () => {
      const mergeTable = async <T extends { id: string }>(
        table: { get: (id: string) => Promise<T | undefined>; put: (item: T) => Promise<string> },
        items: T[]
      ) => {
        for (const item of items) {
          const exists = await table.get(item.id);
          if (exists && strategy === 'skip_duplicates') continue;
          await table.put(item);
          importedRecords += 1;
        }
      };

      await mergeTable(db.projects, data.projects || []);
      await mergeTable(db.visits, data.visits || []);
      await mergeTable(db.inspectionUnits, data.inspectionUnits || []);
      await mergeTable(db.provisionalModules, data.provisionalModules || []);
      await mergeTable(db.confirmedModules, data.confirmedModules || []);
      await mergeTable(db.interviews, data.interviews || []);
      await mergeTable(db.needs, data.needs || []);
      await mergeTable(db.formResponses, data.formResponses || []);
      await mergeTable(db.findings, data.findings || []);
      await mergeTable(db.photographs, photosWithBlobs);
      await mergeTable(db.measurements, data.measurements || []);
      await mergeTable(db.sketches, sketchesWithBlobs);
      await mergeTable(db.risks, data.risks || []);
      await mergeTable(db.prioritizations, data.prioritizations || []);
      await mergeTable(db.complementaryStudies, data.complementaryStudies || []);
      await mergeTable(db.observations, data.observations || []);
      await mergeTable(db.pendingTasks, data.pendingTasks || []);
      await mergeTable(db.authorizedDocuments, data.authorizedDocuments || []);
      await mergeTable(db.recommendationDecisions, data.recommendationDecisions || []);

      if (data.projects.length > 0) {
        const firstProj = data.projects[0];
        const firstVisit = data.visits.find((v) => v.projectId === firstProj.id) || data.visits[0];
        await db.localConfig.update('singleton', {
          activeProjectId: firstProj.id,
          activeVisitId: firstVisit?.id || null,
          updatedAt: new Date().toISOString(),
        });
        await db.changeHistory.add({
          id: generateUuid(),
          timestamp: new Date().toISOString(),
          projectId: firstProj.id,
          visitId: firstVisit?.id || null,
          entityType: 'respaldo',
          entityId: firstProj.id,
          entityCode: firstProj.code,
          action: 'restaurar',
          summary: `Respaldo restaurado (${importedRecords} registros verificados SHA-256)`,
        });
      }
    }
  );

  return { importedRecords };
}
