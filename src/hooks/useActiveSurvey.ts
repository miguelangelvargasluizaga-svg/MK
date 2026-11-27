import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../database/db';
import { runContinuousAudit } from '../domain/rules/auditEngine';

export function useActiveSurvey() {
  const data = useLiveQuery(async () => {
    const config = await db.localConfig.get('singleton');
    const projects = await db.projects.toArray();
    const activeProject =
      projects.find((p) => p.id === config?.activeProjectId) ||
      projects.find((p) => !p.archived) ||
      null;

    const projectVisits = activeProject
      ? await db.visits.where('projectId').equals(activeProject.id).toArray()
      : [];
    const activeVisit =
      projectVisits.find((v) => v.id === config?.activeVisitId) ||
      projectVisits.find((v) => !v.archived) ||
      null;

    if (!activeProject || !activeVisit) {
      return {
        config,
        projects,
        activeProject,
        visits: projectVisits,
        activeVisit,
        units: [],
        provisionalModules: activeProject
          ? await db.provisionalModules.where('projectId').equals(activeProject.id).toArray()
          : [],
        confirmedModules: activeProject
          ? await db.confirmedModules.where('projectId').equals(activeProject.id).toArray()
          : [],
        interviews: [],
        needs: [],
        formResponses: [],
        findings: [],
        photographs: [],
        measurements: [],
        sketches: [],
        risks: [],
        prioritizations: [],
        pendingTasks: [],
        complementaryStudies: [],
        observations: [],
        decisions: [],
        backups: await db.backups.toArray(),
        auditReport: null,
      };
    }

    const [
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
      complementaryStudies,
      observations,
      decisions,
      backups,
    ] = await Promise.all([
      db.inspectionUnits.where('visitId').equals(activeVisit.id).toArray(),
      db.provisionalModules.where('projectId').equals(activeProject.id).toArray(),
      db.confirmedModules.where('projectId').equals(activeProject.id).toArray(),
      db.interviews.where('visitId').equals(activeVisit.id).toArray(),
      db.needs.where('visitId').equals(activeVisit.id).toArray(),
      db.formResponses.where('visitId').equals(activeVisit.id).toArray(),
      db.findings.where('visitId').equals(activeVisit.id).toArray(),
      db.photographs.where('visitId').equals(activeVisit.id).toArray(),
      db.measurements.where('visitId').equals(activeVisit.id).toArray(),
      db.sketches.where('visitId').equals(activeVisit.id).toArray(),
      db.risks.where('visitId').equals(activeVisit.id).toArray(),
      db.prioritizations.where('visitId').equals(activeVisit.id).toArray(),
      db.pendingTasks.where('visitId').equals(activeVisit.id).toArray(),
      db.complementaryStudies.where('visitId').equals(activeVisit.id).toArray(),
      db.observations.where('visitId').equals(activeVisit.id).toArray(),
      db.recommendationDecisions.where('visitId').equals(activeVisit.id).toArray(),
      db.backups.toArray(),
    ]);

    const projectBackups = backups.filter((b) => b.projectId === activeProject.id || b.scope === 'completo');
    const hasRecentBackup = projectBackups.length > 0;

    const auditReport = runContinuousAudit({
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
      complementaryStudies,
      pendingTasks,
      hasRecentBackup,
    });

    return {
      config,
      projects,
      activeProject,
      visits: projectVisits,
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
      complementaryStudies,
      observations,
      decisions,
      backups,
      auditReport,
    };
  }, []);

  return data;
}
