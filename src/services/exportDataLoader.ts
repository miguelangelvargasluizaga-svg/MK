import { db } from '../database/db';
import { runContinuousAudit, type AuditReport } from '../domain/rules/auditEngine';
import type {
  ConfirmedModuleEntity,
  FindingEntity,
  FormResponseEntity,
  InspectionUnitEntity,
  InterviewEntity,
  MeasurementEntity,
  NeedEntity,
  PendingTaskEntity,
  PhotographEntity,
  PrioritizationEntity,
  ProjectEntity,
  ProvisionalModuleEntity,
  RiskEntity,
  SketchEntity,
  UUID,
  VisitEntity,
} from '../domain/models/types';

export interface ProjectExportBundle {
  project: ProjectEntity;
  visits: VisitEntity[];
  activeVisit: VisitEntity | null;
  units: InspectionUnitEntity[];
  provisionalModules: ProvisionalModuleEntity[];
  confirmedModules: ConfirmedModuleEntity[];
  interviews: InterviewEntity[];
  needs: NeedEntity[];
  formResponses: FormResponseEntity[];
  findings: FindingEntity[];
  photographs: PhotographEntity[];
  measurements: MeasurementEntity[];
  sketches: SketchEntity[];
  risks: RiskEntity[];
  prioritizations: PrioritizationEntity[];
  pendingTasks: PendingTaskEntity[];
  auditReport: AuditReport | null;
}

export async function loadProjectExportBundle(
  projectId: UUID,
  visitId?: UUID | null,
  filters?: { unitId?: UUID | null; needId?: UUID | null; moduleId?: UUID | null }
): Promise<ProjectExportBundle> {
  const project = await db.projects.get(projectId);
  if (!project) throw new Error('Proyecto no encontrado para exportación.');

  const allVisits = await db.visits.where('projectId').equals(projectId).toArray();
  const visits = visitId ? allVisits.filter((v) => v.id === visitId) : allVisits;
  const activeVisit = visits[0] || null;
  const visitIds = new Set(visits.map((v) => v.id));

  let units = (await db.inspectionUnits.where('projectId').equals(projectId).toArray()).filter(
    (u) => !u.archived && visitIds.has(u.visitId)
  );
  let needs = (await db.needs.where('projectId').equals(projectId).toArray()).filter(
    (n) => !n.archived && visitIds.has(n.visitId)
  );
  let formResponses = (await db.formResponses.where('projectId').equals(projectId).toArray()).filter(
    (f) => !f.archived && visitIds.has(f.visitId)
  );
  let findings = (await db.findings.where('projectId').equals(projectId).toArray()).filter(
    (f) => !f.archived && visitIds.has(f.visitId)
  );
  let photographs = (await db.photographs.where('projectId').equals(projectId).toArray()).filter(
    (p) => !p.archived && visitIds.has(p.visitId)
  );
  let measurements = (await db.measurements.where('projectId').equals(projectId).toArray()).filter(
    (m) => !m.archived && visitIds.has(m.visitId)
  );
  let sketches = (await db.sketches.where('projectId').equals(projectId).toArray()).filter(
    (s) => !s.archived && visitIds.has(s.visitId)
  );
  let risks = (await db.risks.where('projectId').equals(projectId).toArray()).filter(
    (r) => !r.archived && visitIds.has(r.visitId)
  );
  let prioritizations = (await db.prioritizations.where('projectId').equals(projectId).toArray()).filter(
    (p) => !p.archived && visitIds.has(p.visitId)
  );
  let pendingTasks = (await db.pendingTasks.where('projectId').equals(projectId).toArray()).filter(
    (t) => !t.archived && visitIds.has(t.visitId)
  );
  const interviews = (await db.interviews.where('projectId').equals(projectId).toArray()).filter(
    (i) => !i.archived && visitIds.has(i.visitId)
  );
  const provisionalModules = (await db.provisionalModules.where('projectId').equals(projectId).toArray()).filter(
    (m) => !m.archived
  );
  const confirmedModules = (await db.confirmedModules.where('projectId').equals(projectId).toArray()).filter(
    (m) => !m.archived
  );

  if (filters?.unitId) {
    units = units.filter((u) => u.id === filters.unitId);
    formResponses = formResponses.filter((f) => f.unitId === filters.unitId);
    findings = findings.filter((f) => f.unitId === filters.unitId);
    photographs = photographs.filter((p) => p.unitId === filters.unitId);
    measurements = measurements.filter((m) => m.unitId === filters.unitId);
    sketches = sketches.filter((s) => s.unitId === filters.unitId);
    risks = risks.filter((r) => r.unitId === filters.unitId);
    pendingTasks = pendingTasks.filter((t) => t.unitId === filters.unitId);
  }
  if (filters?.needId) {
    needs = needs.filter((n) => n.id === filters.needId);
    formResponses = formResponses.filter((f) => f.needId === filters.needId);
    findings = findings.filter((f) => f.needId === filters.needId);
    photographs = photographs.filter((p) => p.needId === filters.needId);
    measurements = measurements.filter((m) => m.needId === filters.needId);
    sketches = sketches.filter((s) => s.needId === filters.needId);
    prioritizations = prioritizations.filter((p) => p.needId === filters.needId);
    pendingTasks = pendingTasks.filter((t) => t.needId === filters.needId);
  }
  if (filters?.moduleId) {
    units = units.filter((u) => u.confirmedModuleId === filters.moduleId);
    needs = needs.filter((n) => n.confirmedModuleId === filters.moduleId);
    const modUnitIds = new Set(units.map((u) => u.id));
    const modNeedIds = new Set(needs.map((n) => n.id));
    formResponses = formResponses.filter(
      (f) =>
        f.confirmedModuleId === filters.moduleId ||
        (f.unitId && modUnitIds.has(f.unitId)) ||
        (f.needId && modNeedIds.has(f.needId))
    );
  }

  let auditReport: AuditReport | null = null;
  if (activeVisit) {
    const studies = await db.complementaryStudies.where('visitId').equals(activeVisit.id).toArray();
    const decisions = await db.recommendationDecisions.where('visitId').equals(activeVisit.id).toArray();
    const backupsCount = await db.backups.where('projectId').equals(projectId).count();
    auditReport = runContinuousAudit({
      visit: activeVisit,
      units,
      interviews,
      needs,
      findings,
      formResponses,
      photographs,
      measurements,
      risks,
      prioritizations,
      decisions,
      sketches,
      complementaryStudies: studies,
      pendingTasks,
      hasRecentBackup: backupsCount > 0,
    });
  }

  return {
    project,
    visits,
    activeVisit,
    units,
    provisionalModules,
    confirmedModules,
    interviews,
    needs,
    formResponses,
    findings,
    photographs,
    measurements,
    sketches,
    risks,
    prioritizations,
    pendingTasks,
    auditReport,
  };
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
