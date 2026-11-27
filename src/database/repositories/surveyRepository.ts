import { db } from '../db';
import {
  createInitialCounters,
  formatCode,
  formatFormBaseCode,
  formatModulePresentationCode,
  generateUuid,
  nextProjectCode,
} from '../../domain/models/coding';
import type {
  AuthorizedDocumentEntity,
  ChangeHistoryEntity,
  ComplementaryStudyEntity,
  ComponentCivilType,
  ConfirmedModuleEntity,
  FieldState,
  FindingEntity,
  FormId,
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
  RecommendationDecision,
  RiskEntity,
  SketchAttachmentStatus,
  SketchCaptureMode,
  SketchEntity,
  UUID,
  VisitEntity,
} from '../../domain/models/types';
import { evaluateFormResponse } from '../../domain/validation/formValidation';
import { MASTER_CATALOG_VERSION, getCatalogForm } from '../../schemas/forms/catalog';
import { calculatePrioritization } from '../../domain/calculations/prioritization';
import { evaluateRisk } from '../../domain/calculations/risks';

async function recordChange(entry: Omit<ChangeHistoryEntity, 'id' | 'timestamp'>): Promise<void> {
  await db.changeHistory.add({
    id: generateUuid(),
    timestamp: new Date().toISOString(),
    ...entry,
  });
}

export async function updateLocalConfig(patch: Partial<LocalConfigEntity>): Promise<LocalConfigEntity> {
  const now = new Date().toISOString();
  await db.localConfig.update('singleton', { ...patch, updatedAt: now });
  const updated = await db.localConfig.get('singleton');
  return updated!;
}

export async function createProject(input: {
  name: string;
  institutionOrSector: string;
  departmentOrLocation: string;
  description: string;
  restrictedFacilityMode: boolean;
  isDemo?: boolean;
}): Promise<ProjectEntity> {
  const now = new Date().toISOString();
  return db.transaction('rw', [db.projects, db.localConfig, db.changeHistory], async () => {
    const existing = await db.projects.toArray();
    const code = input.isDemo
      ? 'INF-DEMO-001'
      : nextProjectCode(existing.filter((p) => !p.isDemo).map((p) => p.code));

    const project: ProjectEntity = {
      id: generateUuid(),
      code,
      name: input.name.trim(),
      institutionOrSector: input.institutionOrSector.trim(),
      departmentOrLocation: input.departmentOrLocation.trim(),
      description: input.description.trim(),
      restrictedFacilityMode: input.restrictedFacilityMode,
      isDemo: Boolean(input.isDemo),
      counters: createInitialCounters(),
      createdAt: now,
      updatedAt: now,
      schemaRevision: MASTER_CATALOG_VERSION,
      archived: false,
    };

    await db.projects.add(project);
    await db.localConfig.update('singleton', {
      activeProjectId: project.id,
      activeVisitId: null,
      updatedAt: now,
    });
    await recordChange({
      projectId: project.id,
      entityType: 'proyecto',
      entityId: project.id,
      entityCode: project.code,
      action: 'crear',
      summary: `Proyecto creado: ${project.code} — ${project.name}`,
    });

    return project;
  });
}

export async function duplicateProjectConfigOnly(sourceProjectId: UUID, newName: string): Promise<ProjectEntity> {
  const source = await db.projects.get(sourceProjectId);
  if (!source) throw new Error('Proyecto origen no encontrado.');
  return createProject({
    name: newName,
    institutionOrSector: source.institutionOrSector,
    departmentOrLocation: source.departmentOrLocation,
    description: `${source.description} (Configuración duplicada desde ${source.code} sin registros de campo)`,
    restrictedFacilityMode: source.restrictedFacilityMode,
    isDemo: false,
  });
}

export async function archiveProject(projectId: UUID, archived: boolean): Promise<void> {
  const now = new Date().toISOString();
  await db.transaction('rw', [db.projects, db.changeHistory], async () => {
    const p = await db.projects.get(projectId);
    if (!p) return;
    await db.projects.update(projectId, { archived, updatedAt: now });
    await recordChange({
      projectId,
      entityType: 'proyecto',
      entityId: projectId,
      entityCode: p.code,
      action: 'archivar',
      summary: archived ? `Proyecto archivado: ${p.code}` : `Proyecto reactivado: ${p.code}`,
    });
  });
}

export async function createVisit(input: {
  projectId: UUID;
  title: string;
  visitDate: string;
  visitType: 'inicial' | 'complementaria' | 'verificacion';
  notes?: string;
}): Promise<VisitEntity> {
  const now = new Date().toISOString();
  return db.transaction('rw', [db.projects, db.visits, db.localConfig, db.changeHistory], async () => {
    const project = await db.projects.get(input.projectId);
    if (!project) throw new Error('Proyecto no encontrado.');

    const nextSeq = (project.counters.visit || 0) + 1;
    const code = formatCode('V', nextSeq);

    const visit: VisitEntity = {
      id: generateUuid(),
      projectId: project.id,
      code,
      title: input.title.trim(),
      visitDate: input.visitDate,
      visitType: input.visitType,
      phase: 'fase_1',
      status: 'abierta',
      phase1ApprovedAt: null,
      phase1ApprovedByRole: null,
      provisionalClosureReason: null,
      notes: (input.notes || '').trim(),
      createdAt: now,
      updatedAt: now,
      schemaRevision: MASTER_CATALOG_VERSION,
      archived: false,
    };

    await db.projects.update(project.id, {
      counters: { ...project.counters, visit: nextSeq },
      updatedAt: now,
    });
    await db.visits.add(visit);
    await db.localConfig.update('singleton', {
      activeProjectId: project.id,
      activeVisitId: visit.id,
      updatedAt: now,
    });
    await recordChange({
      projectId: project.id,
      visitId: visit.id,
      entityType: 'visita',
      entityId: visit.id,
      entityCode: visit.code,
      action: 'crear',
      summary: `Visita técnica creada: ${visit.code} — ${visit.title}`,
    });

    return visit;
  });
}

export async function updateVisitStatus(
  visitId: UUID,
  status: 'abierta' | 'cierre_provisional' | 'cerrada',
  reason?: string
): Promise<void> {
  const now = new Date().toISOString();
  await db.transaction('rw', [db.visits, db.changeHistory], async () => {
    const v = await db.visits.get(visitId);
    if (!v) return;
    await db.visits.update(visitId, {
      status,
      provisionalClosureReason: status === 'cierre_provisional' ? (reason || 'Cierre provisional en campo') : v.provisionalClosureReason,
      updatedAt: now,
    });
    await recordChange({
      projectId: v.projectId,
      visitId: v.id,
      entityType: 'visita',
      entityId: v.id,
      entityCode: v.code,
      action: status === 'abierta' ? 'reabrir' : 'cerrar',
      summary: `Estado de visita ${v.code} cambiado a ${status}`,
    });
  });
}

export async function approvePhaseTransition(visitId: UUID, approvedByRole: string): Promise<void> {
  const now = new Date().toISOString();
  await db.transaction('rw', [db.visits, db.changeHistory], async () => {
    const v = await db.visits.get(visitId);
    if (!v) return;
    await db.visits.update(visitId, {
      phase: 'fase_2',
      phase1ApprovedAt: now,
      phase1ApprovedByRole: approvedByRole.trim() || 'Ingeniero responsable',
      updatedAt: now,
    });
    await recordChange({
      projectId: v.projectId,
      visitId: v.id,
      entityType: 'visita',
      entityId: v.id,
      entityCode: v.code,
      action: 'actualizar',
      summary: `Aprobación explícita de transición Fase 1 → Fase 2 en ${v.code}`,
    });
  });
}

export async function createInspectionUnit(input: {
  projectId: UUID;
  visitId: UUID;
  name: string;
  componentTypes: ComponentCivilType[];
  locationSummary: string;
  authorizedScopeConfirmed: boolean;
}): Promise<InspectionUnitEntity> {
  const now = new Date().toISOString();
  return db.transaction('rw', [db.projects, db.inspectionUnits, db.changeHistory], async () => {
    const project = await db.projects.get(input.projectId);
    if (!project) throw new Error('Proyecto no encontrado.');
    const nextSeq = (project.counters.unit || 0) + 1;
    const code = formatCode('U', nextSeq);

    const unit: InspectionUnitEntity = {
      id: generateUuid(),
      projectId: input.projectId,
      visitId: input.visitId,
      code,
      name: input.name.trim(),
      componentTypes: input.componentTypes,
      locationSummary: input.locationSummary.trim(),
      provisionalModuleId: null,
      confirmedModuleId: null,
      authorizedScopeConfirmed: input.authorizedScopeConfirmed,
      createdAt: now,
      updatedAt: now,
      schemaRevision: MASTER_CATALOG_VERSION,
      archived: false,
    };

    await db.projects.update(project.id, {
      counters: { ...project.counters, unit: nextSeq },
      updatedAt: now,
    });
    await db.inspectionUnits.add(unit);
    await recordChange({
      projectId: input.projectId,
      visitId: input.visitId,
      entityType: 'unidad',
      entityId: unit.id,
      entityCode: unit.code,
      action: 'crear',
      summary: `Unidad de inspección creada: ${unit.code} — ${unit.name}`,
    });
    return unit;
  });
}

export async function createInterview(input: {
  projectId: UUID;
  visitId: UUID;
  roleTitle: string;
  declaredInfo: string;
  observedInfo: string;
  verifiedInfo: string;
}): Promise<InterviewEntity> {
  const now = new Date().toISOString();
  return db.transaction('rw', [db.projects, db.interviews, db.changeHistory], async () => {
    const project = await db.projects.get(input.projectId);
    if (!project) throw new Error('Proyecto no encontrado.');
    const nextSeq = (project.counters.interview || 0) + 1;
    const code = formatCode('ENT', nextSeq);

    const interview: InterviewEntity = {
      id: generateUuid(),
      projectId: input.projectId,
      visitId: input.visitId,
      code,
      roleTitle: input.roleTitle.trim(),
      declaredInfo: input.declaredInfo.trim(),
      observedInfo: input.observedInfo.trim(),
      verifiedInfo: input.verifiedInfo.trim(),
      formResponseId: null,
      createdAt: now,
      updatedAt: now,
      schemaRevision: MASTER_CATALOG_VERSION,
      archived: false,
    };

    await db.projects.update(project.id, {
      counters: { ...project.counters, interview: nextSeq },
      updatedAt: now,
    });
    await db.interviews.add(interview);
    await recordChange({
      projectId: input.projectId,
      visitId: input.visitId,
      entityType: 'entrevista',
      entityId: interview.id,
      entityCode: interview.code,
      action: 'crear',
      summary: `Entrevista creada: ${interview.code} (${interview.roleTitle})`,
    });
    return interview;
  });
}

export async function createNeed(input: {
  projectId: UUID;
  visitId: UUID;
  unitId: UUID | null;
  title: string;
  problemSummary: string;
  source: string;
  desiredOutcome: string;
  provisionalModuleId?: UUID | null;
}): Promise<NeedEntity> {
  const now = new Date().toISOString();
  return db.transaction('rw', [db.projects, db.needs, db.changeHistory], async () => {
    const project = await db.projects.get(input.projectId);
    if (!project) throw new Error('Proyecto no encontrado.');
    const nextSeq = (project.counters.need || 0) + 1;
    const code = formatCode('N', nextSeq);

    const need: NeedEntity = {
      id: generateUuid(),
      projectId: input.projectId,
      visitId: input.visitId,
      unitId: input.unitId,
      code,
      title: input.title.trim(),
      problemSummary: input.problemSummary.trim(),
      source: input.source.trim(),
      desiredOutcome: input.desiredOutcome.trim(),
      verificationStatus: 'pendiente',
      provisionalModuleId: input.provisionalModuleId ?? null,
      confirmedModuleId: null,
      createdAt: now,
      updatedAt: now,
      schemaRevision: MASTER_CATALOG_VERSION,
      archived: false,
    };

    await db.projects.update(project.id, {
      counters: { ...project.counters, need: nextSeq },
      updatedAt: now,
    });
    await db.needs.add(need);
    await recordChange({
      projectId: input.projectId,
      visitId: input.visitId,
      entityType: 'necesidad',
      entityId: need.id,
      entityCode: need.code,
      action: 'crear',
      summary: `Necesidad registrada: ${need.code} — ${need.title}`,
    });
    return need;
  });
}

export async function createFinding(input: {
  projectId: UUID;
  visitId: UUID;
  unitId: UUID | null;
  needId: UUID | null;
  title: string;
  description: string;
  category: FindingEntity['category'];
  confirmedCause: boolean;
  hasEvidence: boolean;
}): Promise<FindingEntity> {
  const now = new Date().toISOString();
  return db.transaction('rw', [db.projects, db.findings, db.changeHistory], async () => {
    const project = await db.projects.get(input.projectId);
    if (!project) throw new Error('Proyecto no encontrado.');
    const nextSeq = (project.counters.finding || 0) + 1;
    const code = formatCode('H', nextSeq);

    const finding: FindingEntity = {
      id: generateUuid(),
      projectId: input.projectId,
      visitId: input.visitId,
      unitId: input.unitId,
      needId: input.needId,
      code,
      title: input.title.trim(),
      description: input.description.trim(),
      category: input.category,
      confirmedCause: input.confirmedCause,
      hasEvidence: input.hasEvidence,
      createdAt: now,
      updatedAt: now,
      schemaRevision: MASTER_CATALOG_VERSION,
      archived: false,
    };

    await db.projects.update(project.id, {
      counters: { ...project.counters, finding: nextSeq },
      updatedAt: now,
    });
    await db.findings.add(finding);
    await recordChange({
      projectId: input.projectId,
      visitId: input.visitId,
      entityType: 'hallazgo',
      entityId: finding.id,
      entityCode: finding.code,
      action: 'crear',
      summary: `Hallazgo registrado: ${finding.code} — ${finding.title}`,
    });
    return finding;
  });
}

export async function createProvisionalModule(input: {
  projectId: UUID;
  name: string;
  description: string;
  interventionType: ProvisionalModuleEntity['interventionType'];
  needIds?: UUID[];
  unitIds?: UUID[];
}): Promise<ProvisionalModuleEntity> {
  const now = new Date().toISOString();
  return db.transaction(
    'rw',
    [db.provisionalModules, db.needs, db.inspectionUnits, db.changeHistory],
    async () => {
      const mod: ProvisionalModuleEntity = {
        id: generateUuid(),
        projectId: input.projectId,
        name: input.name.trim(),
        description: input.description.trim(),
        interventionType: input.interventionType,
        convertedToConfirmedId: null,
        createdAt: now,
        updatedAt: now,
        schemaRevision: MASTER_CATALOG_VERSION,
        archived: false,
      };
      await db.provisionalModules.add(mod);

      for (const needId of input.needIds || []) {
        await db.needs.update(needId, { provisionalModuleId: mod.id, updatedAt: now });
      }
      for (const unitId of input.unitIds || []) {
        await db.inspectionUnits.update(unitId, { provisionalModuleId: mod.id, updatedAt: now });
      }

      await recordChange({
        projectId: input.projectId,
        entityType: 'modulo_provisional',
        entityId: mod.id,
        action: 'crear',
        summary: `Agrupación provisional creada: ${mod.name}`,
      });
      return mod;
    }
  );
}

export async function convertProvisionalToConfirmedModule(
  provisionalModuleId: UUID,
  interventionType: ConfirmedModuleEntity['interventionType']
): Promise<ConfirmedModuleEntity> {
  const now = new Date().toISOString();
  return db.transaction(
    'rw',
    [
      db.projects,
      db.provisionalModules,
      db.confirmedModules,
      db.needs,
      db.inspectionUnits,
      db.formResponses,
      db.changeHistory,
    ],
    async () => {
      const prov = await db.provisionalModules.get(provisionalModuleId);
      if (!prov) throw new Error('Módulo provisional no encontrado.');
      const project = await db.projects.get(prov.projectId);
      if (!project) throw new Error('Proyecto no encontrado.');

      const nextSeq = (project.counters.confirmedModule || 0) + 1;
      const code = formatCode('M', nextSeq);

      const confirmed: ConfirmedModuleEntity = {
        id: generateUuid(),
        projectId: project.id,
        code,
        name: prov.name,
        description: prov.description,
        interventionType,
        sourceProvisionalModuleId: prov.id,
        createdAt: now,
        updatedAt: now,
        schemaRevision: MASTER_CATALOG_VERSION,
        archived: false,
      };

      await db.projects.update(project.id, {
        counters: { ...project.counters, confirmedModule: nextSeq },
        updatedAt: now,
      });
      await db.confirmedModules.add(confirmed);
      await db.provisionalModules.update(prov.id, {
        convertedToConfirmedId: confirmed.id,
        updatedAt: now,
      });

      // Preserve all original codes & UUIDs while linking to confirmedModuleId and updating presentation code
      const linkedNeeds = await db.needs.where('provisionalModuleId').equals(prov.id).toArray();
      const linkedNeedIds = new Set(linkedNeeds.map((n) => n.id));
      for (const need of linkedNeeds) {
        await db.needs.update(need.id, { confirmedModuleId: confirmed.id, updatedAt: now });
      }

      const linkedUnits = await db.inspectionUnits.where('provisionalModuleId').equals(prov.id).toArray();
      const linkedUnitIds = new Set(linkedUnits.map((u) => u.id));
      for (const unit of linkedUnits) {
        await db.inspectionUnits.update(unit.id, { confirmedModuleId: confirmed.id, updatedAt: now });
      }

      const projectForms = await db.formResponses.where('projectId').equals(project.id).toArray();
      for (const form of projectForms) {
        if ((form.unitId && linkedUnitIds.has(form.unitId)) || (form.needId && linkedNeedIds.has(form.needId))) {
          const presentation = formatModulePresentationCode(confirmed.code, form.baseCode);
          await db.formResponses.update(form.id, {
            confirmedModuleId: confirmed.id,
            modulePresentationCode: presentation,
            updatedAt: now,
          });
        }
      }

      await recordChange({
        projectId: project.id,
        entityType: 'modulo_confirmado',
        entityId: confirmed.id,
        entityCode: confirmed.code,
        action: 'convertir_modulo',
        summary: `Agrupación "${prov.name}" convertida a módulo confirmado ${confirmed.code} conservando códigos originales`,
      });

      return confirmed;
    }
  );
}

export async function saveFormResponse(input: {
  id?: UUID;
  projectId: UUID;
  visitId: UUID;
  unitId: UUID | null;
  needId: UUID | null;
  findingId?: UUID | null;
  confirmedModuleId?: UUID | null;
  formId: FormId;
  title?: string;
  values: Record<string, unknown>;
  fieldStates: Record<string, FieldState>;
  fieldJustifications: Record<string, string>;
  markedNa?: boolean;
  naReason?: string;
}): Promise<FormResponseEntity> {
  const now = new Date().toISOString();
  const evalResult = evaluateFormResponse(
    input.formId,
    input.values,
    input.fieldStates,
    input.fieldJustifications,
    Boolean(input.markedNa),
    input.naReason || ''
  );

  return db.transaction(
    'rw',
    [db.projects, db.formResponses, db.confirmedModules, db.changeHistory],
    async () => {
      if (input.id) {
        const existing = await db.formResponses.get(input.id);
        if (existing) {
          const updated: FormResponseEntity = {
            ...existing,
            unitId: input.unitId,
            needId: input.needId,
            findingId: input.findingId ?? existing.findingId,
            confirmedModuleId: input.confirmedModuleId ?? existing.confirmedModuleId,
            title: input.title ?? existing.title,
            values: input.values,
            fieldStates: input.fieldStates,
            fieldJustifications: input.fieldJustifications,
            status: evalResult.status,
            naReason: input.naReason,
            updatedAt: now,
          };
          await db.formResponses.put(updated);
          return updated;
        }
      }

      const project = await db.projects.get(input.projectId);
      if (!project) throw new Error('Proyecto no encontrado.');

      const currentFormSeq = project.counters.formSeq?.[input.formId] || 0;
      const nextFormSeq = currentFormSeq + 1;
      const baseCode = formatFormBaseCode(input.formId, nextFormSeq);

      let moduleCode: string | null = null;
      if (input.confirmedModuleId) {
        const mod = await db.confirmedModules.get(input.confirmedModuleId);
        moduleCode = mod?.code || null;
      }

      const presentationCode = moduleCode ? formatModulePresentationCode(moduleCode, baseCode) : null;
      const catalogForm = getCatalogForm(input.formId);

      const record: FormResponseEntity = {
        id: input.id || generateUuid(),
        projectId: input.projectId,
        visitId: input.visitId,
        unitId: input.unitId,
        needId: input.needId,
        findingId: input.findingId ?? null,
        confirmedModuleId: input.confirmedModuleId ?? null,
        formId: input.formId,
        code: presentationCode || baseCode,
        baseCode,
        modulePresentationCode: presentationCode,
        title: input.title || catalogForm.officialName,
        values: input.values,
        fieldStates: input.fieldStates,
        fieldJustifications: input.fieldJustifications,
        status: evalResult.status,
        naReason: input.naReason,
        createdAt: now,
        updatedAt: now,
        schemaRevision: MASTER_CATALOG_VERSION,
        archived: false,
      };

      await db.projects.update(project.id, {
        counters: {
          ...project.counters,
          formSeq: {
            ...project.counters.formSeq,
            [input.formId]: nextFormSeq,
          },
        },
        updatedAt: now,
      });
      await db.formResponses.add(record);
      await recordChange({
        projectId: input.projectId,
        visitId: input.visitId,
        entityType: 'ficha',
        entityId: record.id,
        entityCode: record.code,
        action: 'crear',
        summary: `Ficha ${record.formId} creada (${record.code})`,
      });
      return record;
    }
  );
}

export async function savePhotograph(input: {
  projectId: UUID;
  visitId: UUID;
  unitId: UUID | null;
  needId: UUID | null;
  findingId: UUID | null;
  technicalDescription: string;
  authorizationConfirmed: boolean;
  privacyReviewed: boolean;
  metadataStripped: boolean;
  mimeType: string;
  width: number;
  height: number;
  imageBlob: Blob;
  thumbnailBlob?: Blob;
  annotationsJson?: string;
}): Promise<PhotographEntity> {
  const now = new Date().toISOString();
  return db.transaction(
    'rw',
    [db.projects, db.photographs, db.findings, db.changeHistory],
    async () => {
      const project = await db.projects.get(input.projectId);
      if (!project) throw new Error('Proyecto no encontrado.');
      const nextSeq = (project.counters.photograph || 0) + 1;
      const code = formatCode('FOT', nextSeq);

      const photo: PhotographEntity = {
        id: generateUuid(),
        projectId: input.projectId,
        visitId: input.visitId,
        unitId: input.unitId,
        needId: input.needId,
        findingId: input.findingId,
        code,
        fileCode: `${project.code}_${code}`,
        technicalDescription: input.technicalDescription.trim(),
        capturedAt: now,
        authorizationConfirmed: input.authorizationConfirmed,
        privacyReviewed: input.privacyReviewed,
        metadataStripped: input.metadataStripped,
        mimeType: input.mimeType,
        width: input.width,
        height: input.height,
        imageBlob: input.imageBlob,
        thumbnailBlob: input.thumbnailBlob,
        annotationsJson: input.annotationsJson,
        createdAt: now,
        updatedAt: now,
        schemaRevision: MASTER_CATALOG_VERSION,
        archived: false,
      };

      await db.projects.update(project.id, {
        counters: { ...project.counters, photograph: nextSeq },
        updatedAt: now,
      });
      await db.photographs.add(photo);
      if (input.findingId) {
        await db.findings.update(input.findingId, { hasEvidence: true, updatedAt: now });
      }
      await recordChange({
        projectId: input.projectId,
        visitId: input.visitId,
        entityType: 'fotografia',
        entityId: photo.id,
        entityCode: photo.code,
        action: 'crear',
        summary: `Fotografía autorizada registrada: ${photo.code}`,
      });
      return photo;
    }
  );
}

export async function saveMeasurement(input: {
  id?: UUID;
  projectId: UUID;
  visitId: UUID;
  unitId: UUID | null;
  needId: UUID | null;
  findingId: UUID | null;
  sketchId: UUID | null;
  magnitude: string;
  value: number | null;
  unit: string;
  instrument: string;
  method: MeasurementEntity['method'];
  uncertainty: string;
  formulaUsed: string;
  notes: string;
}): Promise<MeasurementEntity> {
  const now = new Date().toISOString();
  return db.transaction('rw', [db.projects, db.measurements, db.changeHistory], async () => {
    if (input.id) {
      const existing = await db.measurements.get(input.id);
      if (existing) {
        const updated: MeasurementEntity = {
          ...existing,
          ...input,
          updatedAt: now,
        };
        await db.measurements.put(updated);
        return updated;
      }
    }

    const project = await db.projects.get(input.projectId);
    if (!project) throw new Error('Proyecto no encontrado.');
    const nextSeq = (project.counters.measurement || 0) + 1;
    const code = formatCode('MED', nextSeq);

    const record: MeasurementEntity = {
      id: generateUuid(),
      projectId: input.projectId,
      visitId: input.visitId,
      unitId: input.unitId,
      needId: input.needId,
      findingId: input.findingId,
      sketchId: input.sketchId,
      code,
      magnitude: input.magnitude.trim(),
      value: input.value,
      unit: input.unit.trim(),
      instrument: input.instrument.trim(),
      method: input.method,
      uncertainty: input.uncertainty.trim(),
      formulaUsed: input.formulaUsed.trim(),
      notes: input.notes.trim(),
      isPreliminary: true,
      createdAt: now,
      updatedAt: now,
      schemaRevision: MASTER_CATALOG_VERSION,
      archived: false,
    };

    await db.projects.update(project.id, {
      counters: { ...project.counters, measurement: nextSeq },
      updatedAt: now,
    });
    await db.measurements.add(record);
    await recordChange({
      projectId: input.projectId,
      visitId: input.visitId,
      entityType: 'medicion',
      entityId: record.id,
      entityCode: record.code,
      action: 'crear',
      summary: `Medición registrada: ${record.code} — ${record.magnitude}`,
    });
    return record;
  });
}

export async function saveSketch(input: {
  id?: UUID;
  projectId: UUID;
  visitId: UUID;
  unitId: UUID | null;
  needId: UUID | null;
  findingId: UUID | null;
  title: string;
  captureMode?: SketchCaptureMode;
  objects: SketchEntity['objects'];
  svgText: string;
  pngBlob?: Blob;
  uploadedFileBlob?: Blob;
  uploadedFileName?: string;
  uploadedMimeType?: string;
  uploadedFileSize?: number;
  pendingAttachmentNote?: string;
  hasVerifiableScale: boolean;
  scaleNote: string;
}): Promise<SketchEntity> {
  const now = new Date().toISOString();
  const mode: SketchCaptureMode = input.captureMode || 'dibujo';
  const attachmentStatus: SketchAttachmentStatus =
    mode === 'pendiente_adjuntar' ? 'pendiente_adjuntar' : 'completo';

  return db.transaction(
    'rw',
    [db.projects, db.sketches, db.pendingTasks, db.changeHistory],
    async () => {
      const project = await db.projects.get(input.projectId);
      if (!project) throw new Error('Proyecto no encontrado.');

      const existing = input.id ? await db.sketches.get(input.id) : undefined;
      const sketchId = existing?.id || input.id || generateUuid();
      let code = existing?.code;
      let nextSketchSeq = project.counters.sketch || 0;
      let nextPendingSeq = project.counters.pending || 0;
      let countersChanged = false;

      if (!existing) {
        nextSketchSeq += 1;
        code = formatCode('CR', nextSketchSeq);
        countersChanged = true;
      }

      const finalTitle = input.title.trim() || `Croquis ${code}`;
      let linkedPendingTaskId: UUID | null = existing?.linkedPendingTaskId ?? null;

      if (attachmentStatus === 'pendiente_adjuntar') {
        const noteText = (input.pendingAttachmentNote || '').trim();
        if (linkedPendingTaskId) {
          const existingTask = await db.pendingTasks.get(linkedPendingTaskId);
          if (existingTask) {
            await db.pendingTasks.update(linkedPendingTaskId, {
              unitId: input.unitId,
              needId: input.needId,
              description: `Adjuntar croquis pendiente: ${finalTitle} (${code})`,
              observations: noteText || existingTask.observations,
              status: 'abierto',
              updatedAt: now,
            });
          } else {
            linkedPendingTaskId = null;
          }
        }
        if (!linkedPendingTaskId) {
          nextPendingSeq += 1;
          countersChanged = true;
          const pendCode = formatCode('PEND', nextPendingSeq);
          const taskId = generateUuid();
          await db.pendingTasks.add({
            id: taskId,
            projectId: input.projectId,
            visitId: input.visitId,
            unitId: input.unitId,
            needId: input.needId,
            formResponseId: null,
            formId: null,
            sketchId,
            code: pendCode,
            description: `Adjuntar croquis pendiente: ${finalTitle} (${code})`,
            missingInfoType: 'Croquis / archivo pendiente de adjuntar',
            category: 'revisar_posteriormente',
            responsibleRole: 'Usuario / Inspector de campo',
            targetDate: '',
            priority: 'media',
            status: 'abierto',
            observations: noteText || 'Marcado como "Se adjuntará luego" desde campo.',
            resolutionEvidence: '',
            createdAt: now,
            updatedAt: now,
            schemaRevision: MASTER_CATALOG_VERSION,
            archived: false,
          });
          linkedPendingTaskId = taskId;
        }
      } else if (linkedPendingTaskId) {
        // Completing a previously deferred sketch resolves its automatic pending reminder
        const existingTask = await db.pendingTasks.get(linkedPendingTaskId);
        if (existingTask && existingTask.status === 'abierto') {
          await db.pendingTasks.update(linkedPendingTaskId, {
            status: 'resuelto',
            resolutionEvidence:
              mode === 'archivo'
                ? `Archivo adjuntado en ${code}: ${input.uploadedFileName || 'archivo local'}`
                : `Croquis dibujado en pantalla (${code})`,
            updatedAt: now,
          });
        }
      }

      if (countersChanged) {
        await db.projects.update(project.id, {
          counters: {
            ...project.counters,
            sketch: nextSketchSeq,
            pending: nextPendingSeq,
          },
          updatedAt: now,
        });
      }

      const record: SketchEntity = {
        id: sketchId,
        projectId: input.projectId,
        visitId: input.visitId,
        unitId: input.unitId,
        needId: input.needId,
        findingId: input.findingId,
        code: code!,
        title: finalTitle,
        captureMode: mode,
        attachmentStatus,
        objects: input.objects,
        svgText: input.svgText,
        pngBlob: input.pngBlob,
        uploadedFileBlob: mode === 'archivo' ? (input.uploadedFileBlob ?? existing?.uploadedFileBlob) : undefined,
        uploadedFileName: mode === 'archivo' ? (input.uploadedFileName ?? existing?.uploadedFileName) : undefined,
        uploadedMimeType: mode === 'archivo' ? (input.uploadedMimeType ?? existing?.uploadedMimeType) : undefined,
        uploadedFileSize: mode === 'archivo' ? (input.uploadedFileSize ?? existing?.uploadedFileSize) : undefined,
        pendingAttachmentNote:
          mode === 'pendiente_adjuntar' ? (input.pendingAttachmentNote || '').trim() : undefined,
        linkedPendingTaskId,
        hasVerifiableScale: input.hasVerifiableScale,
        scaleNote: input.scaleNote.trim(),
        authorizedCivilOnly: existing?.authorizedCivilOnly ?? true,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
        schemaRevision: MASTER_CATALOG_VERSION,
        archived: false,
      };

      await db.sketches.put(record);
      await recordChange({
        projectId: input.projectId,
        visitId: input.visitId,
        entityType: 'croquis',
        entityId: record.id,
        entityCode: record.code,
        action: existing ? 'actualizar' : 'crear',
        summary:
          attachmentStatus === 'pendiente_adjuntar'
            ? `Croquis registrado para adjuntar luego: ${record.code} — ${record.title}`
            : mode === 'archivo'
              ? `Croquis cargado desde archivo: ${record.code} — ${record.uploadedFileName || record.title}`
              : `Croquis dibujado en pantalla: ${record.code} — ${record.title}`,
      });
      return record;
    }
  );
}

export async function saveRisk(input: {
  id?: UUID;
  projectId: UUID;
  visitId: UUID;
  unitId: UUID | null;
  needId: UUID | null;
  activity: string;
  hazard: string;
  consequence: string;
  probability: number | null;
  severity: number | null;
  immediateDanger: boolean;
  preventiveMeasure: string;
  responsibleRole: string;
  controlStatus: RiskEntity['controlStatus'];
  verificationNotes: string;
  observations: string;
}): Promise<RiskEntity> {
  const now = new Date().toISOString();
  const evaluation = evaluateRisk(input.probability, input.severity, input.immediateDanger);

  return db.transaction('rw', [db.projects, db.risks, db.changeHistory], async () => {
    if (input.id) {
      const existing = await db.risks.get(input.id);
      if (existing) {
        const updated: RiskEntity = {
          ...existing,
          ...input,
          riskValue: evaluation.riskValue,
          classification: evaluation.classification,
          updatedAt: now,
        };
        await db.risks.put(updated);
        return updated;
      }
    }

    const project = await db.projects.get(input.projectId);
    if (!project) throw new Error('Proyecto no encontrado.');
    const nextSeq = (project.counters.risk || 0) + 1;
    const code = formatCode('R', nextSeq);

    const record: RiskEntity = {
      id: generateUuid(),
      projectId: input.projectId,
      visitId: input.visitId,
      unitId: input.unitId,
      needId: input.needId,
      code,
      activity: input.activity.trim(),
      hazard: input.hazard.trim(),
      consequence: input.consequence.trim(),
      probability: input.probability,
      severity: input.severity,
      riskValue: evaluation.riskValue,
      classification: evaluation.classification,
      immediateDanger: input.immediateDanger,
      preventiveMeasure: input.preventiveMeasure.trim(),
      responsibleRole: input.responsibleRole.trim(),
      controlStatus: input.controlStatus,
      verificationNotes: input.verificationNotes.trim(),
      observations: input.observations.trim(),
      createdAt: now,
      updatedAt: now,
      schemaRevision: MASTER_CATALOG_VERSION,
      archived: false,
    };

    await db.projects.update(project.id, {
      counters: { ...project.counters, risk: nextSeq },
      updatedAt: now,
    });
    await db.risks.add(record);
    await recordChange({
      projectId: input.projectId,
      visitId: input.visitId,
      entityType: 'riesgo',
      entityId: record.id,
      entityCode: record.code,
      action: 'crear',
      summary: `Riesgo registrado: ${record.code} (${record.classification || 'Pendiente'})`,
    });
    return record;
  });
}

export async function savePrioritization(input: {
  id?: UUID;
  projectId: UUID;
  visitId: UUID;
  needId: UUID;
  ratings: PrioritizationEntity['ratings'];
  evidenceSummary: string;
  technicalValidation: string;
}): Promise<PrioritizationEntity> {
  const now = new Date().toISOString();
  return db.transaction('rw', [db.localConfig, db.prioritizations, db.changeHistory], async () => {
    const cfg = await db.localConfig.get('singleton');
    const weights = cfg?.prioritizationWeights;
    const calc = calculatePrioritization(input.ratings, weights);

    const existing = input.id
      ? await db.prioritizations.get(input.id)
      : await db.prioritizations
          .where('needId')
          .equals(input.needId)
          .first();

    if (existing) {
      const updated: PrioritizationEntity = {
        ...existing,
        ratings: input.ratings,
        weightsSnapshot: weights || existing.weightsSnapshot,
        partialScore: calc.partialScore,
        pendingWeight: calc.pendingWeight,
        finalScore: calc.finalScore,
        evidenceSummary: input.evidenceSummary.trim(),
        technicalValidation: input.technicalValidation.trim(),
        updatedAt: now,
      };
      await db.prioritizations.put(updated);
      return updated;
    }

    const count = await db.prioritizations.where('projectId').equals(input.projectId).count();
    const code = formatFormBaseCode('F-15', count + 1);
    const record: PrioritizationEntity = {
      id: generateUuid(),
      projectId: input.projectId,
      visitId: input.visitId,
      needId: input.needId,
      code,
      ratings: input.ratings,
      weightsSnapshot: weights!,
      partialScore: calc.partialScore,
      pendingWeight: calc.pendingWeight,
      finalScore: calc.finalScore,
      evidenceSummary: input.evidenceSummary.trim(),
      technicalValidation: input.technicalValidation.trim(),
      createdAt: now,
      updatedAt: now,
      schemaRevision: MASTER_CATALOG_VERSION,
      archived: false,
    };

    await db.prioritizations.add(record);
    await recordChange({
      projectId: input.projectId,
      visitId: input.visitId,
      entityType: 'priorizacion',
      entityId: record.id,
      entityCode: record.code,
      action: 'crear',
      summary: `Evaluación F-15 creada: ${record.code} (Parcial ${record.partialScore}/100)`,
    });
    return record;
  });
}

export async function savePendingTask(input: {
  id?: UUID;
  projectId: UUID;
  visitId: UUID;
  unitId: UUID | null;
  needId: UUID | null;
  formResponseId?: UUID | null;
  formId?: FormId | null;
  description: string;
  missingInfoType: string;
  category: PendingTaskEntity['category'];
  responsibleRole: string;
  targetDate: string;
  priority: PendingTaskEntity['priority'];
  status: PendingTaskEntity['status'];
  observations: string;
  resolutionEvidence: string;
}): Promise<PendingTaskEntity> {
  const now = new Date().toISOString();
  return db.transaction('rw', [db.projects, db.pendingTasks, db.changeHistory], async () => {
    if (input.id) {
      const existing = await db.pendingTasks.get(input.id);
      if (existing) {
        const updated: PendingTaskEntity = {
          ...existing,
          ...input,
          updatedAt: now,
        };
        await db.pendingTasks.put(updated);
        return updated;
      }
    }

    const project = await db.projects.get(input.projectId);
    if (!project) throw new Error('Proyecto no encontrado.');
    const nextSeq = (project.counters.pending || 0) + 1;
    const code = formatCode('PEND', nextSeq);

    const task: PendingTaskEntity = {
      id: generateUuid(),
      projectId: input.projectId,
      visitId: input.visitId,
      unitId: input.unitId,
      needId: input.needId,
      formResponseId: input.formResponseId ?? null,
      formId: input.formId ?? null,
      sketchId: null,
      code,
      description: input.description.trim(),
      missingInfoType: input.missingInfoType.trim(),
      category: input.category,
      responsibleRole: input.responsibleRole.trim(),
      targetDate: input.targetDate,
      priority: input.priority,
      status: input.status,
      observations: input.observations.trim(),
      resolutionEvidence: input.resolutionEvidence.trim(),
      createdAt: now,
      updatedAt: now,
      schemaRevision: MASTER_CATALOG_VERSION,
      archived: false,
    };

    await db.projects.update(project.id, {
      counters: { ...project.counters, pending: nextSeq },
      updatedAt: now,
    });
    await db.pendingTasks.add(task);
    await recordChange({
      projectId: input.projectId,
      visitId: input.visitId,
      entityType: 'pendiente',
      entityId: task.id,
      entityCode: task.code,
      action: 'crear',
      summary: `Pendiente registrado: ${task.code} — ${task.description}`,
    });
    return task;
  });
}

export async function saveRecommendationDecision(input: {
  key: string;
  projectId: UUID;
  visitId: UUID;
  ruleId: string;
  targetFormId: FormId;
  decision: RecommendationDecision;
  justification: string;
}): Promise<void> {
  await db.recommendationDecisions.put({
    id: input.key,
    projectId: input.projectId,
    visitId: input.visitId,
    ruleId: input.ruleId,
    targetFormId: input.targetFormId,
    decision: input.decision,
    justification: input.justification.trim(),
    updatedAt: new Date().toISOString(),
  });
}

export async function addComplementaryStudy(input: {
  projectId: UUID;
  visitId: UUID;
  unitId: UUID | null;
  needId: UUID | null;
  sourceFormId: FormId;
  studyType: string;
  justification: string;
}): Promise<ComplementaryStudyEntity> {
  const now = new Date().toISOString();
  const rec: ComplementaryStudyEntity = {
    id: generateUuid(),
    projectId: input.projectId,
    visitId: input.visitId,
    unitId: input.unitId,
    needId: input.needId,
    sourceFormId: input.sourceFormId,
    studyType: input.studyType.trim(),
    justification: input.justification.trim(),
    status: 'solicitado',
    createdAt: now,
    updatedAt: now,
    schemaRevision: MASTER_CATALOG_VERSION,
    archived: false,
  };
  await db.complementaryStudies.add(rec);
  return rec;
}

export async function addTechnicalObservation(input: {
  projectId: UUID;
  visitId: UUID;
  unitId: UUID | null;
  needId: UUID | null;
  text: string;
  category: ObservationEntity['category'];
}): Promise<ObservationEntity> {
  const now = new Date().toISOString();
  const rec: ObservationEntity = {
    id: generateUuid(),
    projectId: input.projectId,
    visitId: input.visitId,
    unitId: input.unitId,
    needId: input.needId,
    text: input.text.trim(),
    category: input.category,
    createdAt: now,
    updatedAt: now,
    schemaRevision: MASTER_CATALOG_VERSION,
    archived: false,
  };
  await db.observations.add(rec);
  return rec;
}

export async function addAuthorizedDocument(input: {
  projectId: UUID;
  visitId: UUID;
  title: string;
  docType: string;
  authorizedByRole: string;
  notes: string;
  availableOnSite: boolean;
}): Promise<AuthorizedDocumentEntity> {
  const now = new Date().toISOString();
  const rec: AuthorizedDocumentEntity = {
    id: generateUuid(),
    ...input,
    createdAt: now,
    updatedAt: now,
    schemaRevision: MASTER_CATALOG_VERSION,
    archived: false,
  };
  await db.authorizedDocuments.add(rec);
  return rec;
}
