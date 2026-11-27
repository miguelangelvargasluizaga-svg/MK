import React, { useState } from 'react';
import { Archive, Check, Copy, FolderPlus, Layers, Lock, Plus, RotateCcw } from 'lucide-react';
import { loadDemoProject, removeDemoData } from '../../database/demoSeed';
import {
  archiveProject,
  convertProvisionalToConfirmedModule,
  createProject,
  createProvisionalModule,
  createVisit,
  duplicateProjectConfigOnly,
  updateLocalConfig,
  updateVisitStatus,
} from '../../database/repositories/surveyRepository';
import { db } from '../../database/db';
import { useActiveSurvey } from '../../hooks/useActiveSurvey';
import type { ConfirmedModuleEntity, ProvisionalModuleEntity } from '../../domain/models/types';

export const ProjectsVisitsPage: React.FC = () => {
  const survey = useActiveSurvey();
  const projects = survey?.projects || [];
  const activeProject = survey?.activeProject || null;
  const visits = survey?.visits || [];
  const activeVisit = survey?.activeVisit || null;
  const provModules = survey?.provisionalModules || [];
  const confModules = survey?.confirmedModules || [];
  const needs = survey?.needs || [];
  const units = survey?.units || [];

  const [showArchived, setShowArchived] = useState(false);
  const [pName, setPName] = useState('');
  const [pSector, setPSector] = useState('');
  const [pLoc, setPLoc] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pRestricted, setPRestricted] = useState(false);

  const [vTitle, setVTitle] = useState('');
  const [vDate, setVDate] = useState(new Date().toISOString().slice(0, 10));
  const [vType, setVType] = useState<'inicial' | 'complementaria' | 'verificacion'>('inicial');
  const [vNotes, setVNotes] = useState('');

  const [mName, setMName] = useState('');
  const [mDesc, setMDesc] = useState('');
  const [mType, setMType] = useState<ProvisionalModuleEntity['interventionType']>('por_definir');
  const [selectedNeedIds, setSelectedNeedIds] = useState<string[]>([]);
  const [selectedUnitIds, setSelectedUnitIds] = useState<string[]>([]);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<{ type: string; id: string; label: string } | null>(null);

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pName.trim()) return;
    const created = await createProject({
      name: pName,
      institutionOrSector: pSector || 'Infraestructura civil general',
      departmentOrLocation: pLoc || 'Por especificar',
      description: pDesc,
      restrictedFacilityMode: pRestricted,
    });
    setPName('');
    setPSector('');
    setPLoc('');
    setPDesc('');
    setPRestricted(false);
    setFeedback(`Proyecto ${created.code} creado y activado en IndexedDB.`);
  };

  const handleCreateVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !vTitle.trim()) return;
    const created = await createVisit({
      projectId: activeProject.id,
      title: vTitle,
      visitDate: vDate,
      visitType: vType,
      notes: vNotes,
    });
    setVTitle('');
    setVNotes('');
    setFeedback(`Visita ${created.code} registrada y seleccionada.`);
  };

  const handleCreateProvisionalModule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !mName.trim()) return;
    await createProvisionalModule({
      projectId: activeProject.id,
      name: mName,
      description: mDesc,
      interventionType: mType,
      needIds: selectedNeedIds,
      unitIds: selectedUnitIds,
    });
    setMName('');
    setMDesc('');
    setSelectedNeedIds([]);
    setSelectedUnitIds([]);
    setFeedback('Agrupación provisional creada sin alterar códigos históricos.');
  };

  const handleConvertModule = async (
    provId: string,
    intType: ConfirmedModuleEntity['interventionType']
  ) => {
    const conf = await convertProvisionalToConfirmedModule(provId, intType);
    setFeedback(
      `Módulo confirmado ${conf.code} creado. Se conservaron los códigos originales (N-###, U-###, FOT-###) y se asignaron códigos de presentación ${conf.code}-F##-###.`
    );
  };

  const visibleProjects = projects.filter((p) => (showArchived ? true : !p.archived));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#142D43] dark:text-white">
            Proyectos, Visitas y Módulos
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Flujo flexible: puede iniciar el relevamiento sin definir módulos previos y agrupar necesidades después.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadDemoProject().then(() => setFeedback('Proyecto demostrativo aislado cargado.'))}
            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#142D43] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            Cargar demostración Rev.02
          </button>
          {projects.some((p) => p.isDemo) && (
            <button
              type="button"
              onClick={() => void removeDemoData().then(() => setFeedback('Datos de demostración eliminados.'))}
              className="min-h-[40px] rounded-lg border border-amber-400 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200"
            >
              Eliminar demostración
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div role="status" className="rounded-lg border border-[#27826B]/40 bg-[#27826B]/10 px-4 py-2.5 text-sm font-medium text-[#142D43] dark:text-emerald-200">
          {feedback}
        </div>
      )}

      {/* Confirmation dialog */}
      {confirmTarget && (
        <div role="dialog" aria-modal="true" className="rounded-xl border border-amber-400 bg-amber-50 p-4 dark:border-amber-700 dark:bg-amber-950/60">
          <p className="text-sm font-semibold text-amber-950 dark:text-amber-100">
            Confirmar acción: {confirmTarget.label}
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={async () => {
                if (confirmTarget.type === 'archive') {
                  await archiveProject(confirmTarget.id, true);
                } else if (confirmTarget.type === 'reopen_visit') {
                  await updateVisitStatus(confirmTarget.id, 'abierta');
                }
                setConfirmTarget(null);
              }}
              className="min-h-[40px] rounded-lg bg-[#142D43] px-4 py-1.5 text-xs font-semibold text-white"
            >
              Confirmar
            </button>
            <button
              type="button"
              onClick={() => setConfirmTarget(null)}
              className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-1.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Create Project */}
        <form onSubmit={handleCreateProject} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#112233]">
          <h2 className="text-base font-semibold text-[#142D43] dark:text-white flex items-center gap-2">
            <FolderPlus className="h-4 w-4 text-[#367395]" />
            Nuevo Proyecto (código automático INF-###)
          </h2>
          <div>
            <label htmlFor="proj-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Nombre del proyecto *
            </label>
            <input
              id="proj-name"
              required
              value={pName}
              onChange={(e) => setPName(e.target.value)}
              placeholder="Ej.: Infraestructura Civil Establecimiento Norte"
              className="mt-1 w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="proj-sector" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Sector / Entidad
              </label>
              <input
                id="proj-sector"
                value={pSector}
                onChange={(e) => setPSector(e.target.value)}
                placeholder="Ej.: Salud / Educación / Institucional"
                className="mt-1 w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label htmlFor="proj-loc" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Ubicación referencial
              </label>
              <input
                id="proj-loc"
                value={pLoc}
                onChange={(e) => setPLoc(e.target.value)}
                placeholder="Ej.: Municipio / Provincia"
                className="mt-1 w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>
          <div>
            <label htmlFor="proj-desc" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Alcance general autorizado
            </label>
            <textarea
              id="proj-desc"
              rows={2}
              value={pDesc}
              onChange={(e) => setPDesc(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={pRestricted}
              onChange={(e) => setPRestricted(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300"
            />
            <span>
              <strong>Modo recinto institucional restringido:</strong> limita el relevamiento estrictamente a componentes civiles autorizados, sin datos operativos ni geolocalización.
            </span>
          </label>
          <button
            type="submit"
            className="w-full min-h-[44px] rounded-lg bg-[#142D43] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1f4261] dark:bg-[#367395]"
          >
            Crear y activar proyecto
          </button>
        </form>

        {/* Project List */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#112233]">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#142D43] dark:text-white">
              Proyectos Registrados ({visibleProjects.length})
            </h2>
            <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
              />
              Mostrar archivados
            </label>
          </div>
          {visibleProjects.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No hay proyectos creados todavía. Cree su primer proyecto o cargue el proyecto demostrativo.
            </p>
          ) : (
            <ul className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
              {visibleProjects.map((proj) => {
                const isActive = activeProject?.id === proj.id;
                return (
                  <li
                    key={proj.id}
                    className={`rounded-lg border p-3.5 ${
                      isActive
                        ? 'border-[#367395] bg-[#367395]/5 dark:bg-[#367395]/15'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#367395]">{proj.code}</span>
                          {proj.restrictedFacilityMode && <Lock className="h-3.5 w-3.5 text-amber-600" aria-label="Modo restringido" />}
                          {proj.isDemo && <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">Demo</span>}
                          {proj.archived && <span className="text-xs text-slate-500">(Archivado)</span>}
                        </div>
                        <p className="text-sm font-semibold text-[#142D43] dark:text-white">{proj.name}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {proj.institutionOrSector} · {proj.departmentOrLocation}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {!isActive && !proj.archived && (
                          <button
                            type="button"
                            onClick={async () => {
                              const firstVisit = await db.visits.where('projectId').equals(proj.id).first();
                              await updateLocalConfig({
                                activeProjectId: proj.id,
                                activeVisitId: firstVisit?.id || null,
                              });
                            }}
                            className="min-h-[36px] rounded-lg bg-[#142D43] px-3 py-1 text-xs font-semibold text-white"
                          >
                            Activar
                          </button>
                        )}
                        {isActive && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#27826B]">
                            <Check className="h-3.5 w-3.5" /> Activo
                          </span>
                        )}
                        <button
                          type="button"
                          title="Duplicar solo configuración"
                          onClick={async () => {
                            const dup = await duplicateProjectConfigOnly(proj.id, `${proj.name} (Copia config.)`);
                            setFeedback(`Configuración duplicada como ${dup.code} sin copiar datos de campo.`);
                          }}
                          className="min-h-[36px] rounded-lg border border-slate-300 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                        >
                          <Copy className="h-3.5 w-3.5 inline mr-1" />
                          Duplicar config.
                        </button>
                        {!proj.archived ? (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmTarget({
                                type: 'archive',
                                id: proj.id,
                                label: `Archivar proyecto ${proj.code}`,
                              })
                            }
                            className="min-h-[36px] rounded-lg border border-slate-300 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                          >
                            <Archive className="h-3.5 w-3.5 inline mr-1" />
                            Archivar
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void archiveProject(proj.id, false)}
                            className="min-h-[36px] rounded-lg border border-slate-300 px-2.5 py-1 text-xs text-[#27826B]"
                          >
                            Restaurar
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Visits Management for Active Project */}
      {activeProject && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#112233]">
          <h2 className="text-base font-semibold text-[#142D43] dark:text-white">
            Visitas Técnicas de {activeProject.code}
          </h2>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <form onSubmit={handleCreateVisit} className="space-y-3 border-b pb-4 lg:border-b-0 lg:border-r lg:pr-6 border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Registrar nueva visita (V-###)
              </h3>
              <div>
                <label htmlFor="visit-title" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Título / descripción de la visita *
                </label>
                <input
                  id="visit-title"
                  required
                  value={vTitle}
                  onChange={(e) => setVTitle(e.target.value)}
                  placeholder="Ej.: Visita inicial de diagnóstico civil"
                  className="mt-1 w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="visit-date" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Fecha
                  </label>
                  <input
                    id="visit-date"
                    type="date"
                    value={vDate}
                    onChange={(e) => setVDate(e.target.value)}
                    className="mt-1 w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="visit-type" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Tipo de visita
                  </label>
                  <select
                    id="visit-type"
                    value={vType}
                    onChange={(e) => setVType(e.target.value as typeof vType)}
                    className="mt-1 w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="inicial">Inicial</option>
                    <option value="complementaria">Complementaria</option>
                    <option value="verificacion">Verificación</option>
                  </select>
                </div>
              </div>
              <button
                type="submit"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#27826B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1f6a57]"
              >
                <Plus className="h-4 w-4" />
                Crear y activar visita
              </button>
            </form>

            <div className="space-y-2.5">
              <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Historial de visitas ({visits.length})
              </h3>
              {visits.length === 0 ? (
                <p className="text-sm text-slate-500">No hay visitas registradas en este proyecto.</p>
              ) : (
                <ul className="space-y-2">
                  {visits.map((v) => {
                    const isAct = activeVisit?.id === v.id;
                    return (
                      <li
                        key={v.id}
                        className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 ${
                          isAct ? 'border-[#367395] bg-[#367395]/5' : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-mono font-bold text-[#367395]">{v.code}</span>
                            <span>·</span>
                            <span>{v.visitDate}</span>
                            <span>·</span>
                            <span className="font-medium">{v.status.replace('_', ' ')}</span>
                          </div>
                          <p className="text-sm font-semibold text-[#142D43] dark:text-white">{v.title}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          {!isAct && (
                            <button
                              type="button"
                              onClick={() =>
                                void updateLocalConfig({
                                  activeProjectId: activeProject.id,
                                  activeVisitId: v.id,
                                })
                              }
                              className="min-h-[36px] rounded-lg bg-[#142D43] px-3 py-1 text-xs font-semibold text-white"
                            >
                              Reanudar
                            </button>
                          )}
                          {v.status !== 'abierta' && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmTarget({
                                  type: 'reopen_visit',
                                  id: v.id,
                                  label: `Reabrir la visita ${v.code} para edición`,
                                })
                              }
                              className="min-h-[36px] rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
                            >
                              <RotateCcw className="h-3.5 w-3.5 inline mr-1" />
                              Reabrir
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Provisional and Confirmed Modules */}
      {activeProject && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#112233]">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#367395]" />
            <h2 className="text-base font-semibold text-[#142D43] dark:text-white">
              Agrupaciones Provisionales y Módulos Confirmados (M01, M02…)
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Puede agrupar necesidades provisionalmente durante el análisis y luego convertirlas a módulos confirmados sin perder códigos ni relaciones originales.
          </p>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <form onSubmit={handleCreateProvisionalModule} className="space-y-3">
              <div>
                <label htmlFor="mod-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nombre de agrupación provisional
                </label>
                <input
                  id="mod-name"
                  value={mName}
                  onChange={(e) => setMName(e.target.value)}
                  placeholder="Ej.: Refacción de Cubiertas y Drenaje"
                  className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div>
                <label htmlFor="mod-type" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Tipo de intervención preliminar
                </label>
                <select
                  id="mod-type"
                  value={mType}
                  onChange={(e) => setMType(e.target.value as ProvisionalModuleEntity['interventionType'])}
                  className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="por_definir">Por definir</option>
                  <option value="mantenimiento">Mantenimiento</option>
                  <option value="refaccion">Refacción</option>
                  <option value="rehabilitacion">Rehabilitación</option>
                  <option value="ampliacion">Ampliación</option>
                  <option value="obra_nueva">Obra nueva</option>
                </select>
              </div>
              {needs.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Vincular necesidades:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {needs.map((n) => (
                      <label key={n.id} className="inline-flex items-center gap-1.5 text-xs border border-slate-200 rounded-md px-2 py-1 dark:border-slate-700">
                        <input
                          type="checkbox"
                          checked={selectedNeedIds.includes(n.id)}
                          onChange={(e) =>
                            setSelectedNeedIds((prev) =>
                              e.target.checked ? [...prev, n.id] : prev.filter((x) => x !== n.id)
                            )
                          }
                        />
                        <span className="font-mono">{n.code}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
              {units.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Vincular unidades:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {units.map((u) => (
                      <label key={u.id} className="inline-flex items-center gap-1.5 text-xs border border-slate-200 rounded-md px-2 py-1 dark:border-slate-700">
                        <input
                          type="checkbox"
                          checked={selectedUnitIds.includes(u.id)}
                          onChange={(e) =>
                            setSelectedUnitIds((prev) =>
                              e.target.checked ? [...prev, u.id] : prev.filter((x) => x !== u.id)
                            )
                          }
                        />
                        <span className="font-mono">{u.code}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
              <button
                type="submit"
                className="min-h-[42px] rounded-lg bg-[#367395] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2a5c78]"
              >
                Crear agrupación provisional
              </button>
            </form>

            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Módulos provisionales ({provModules.length}) y confirmados ({confModules.length})
              </h3>
              {provModules.map((pm) => {
                const alreadyConfirmed = confModules.find((c) => c.id === pm.convertedToConfirmedId);
                return (
                  <div key={pm.id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[#142D43] dark:text-white">{pm.name}</p>
                        <p className="text-xs text-slate-500">Tipo: {pm.interventionType.replace('_', ' ')}</p>
                      </div>
                      {alreadyConfirmed ? (
                        <span className="font-mono text-xs font-bold text-[#27826B]">
                          Convertido a {alreadyConfirmed.code}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            void handleConvertModule(
                              pm.id,
                              pm.interventionType === 'por_definir' ? 'refaccion' : pm.interventionType
                            )
                          }
                          className="min-h-[36px] rounded-lg bg-[#27826B] px-3 py-1 text-xs font-semibold text-white"
                        >
                          Confirmar como M##
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
              {confModules.map((cm) => (
                <div key={cm.id} className="rounded-lg border border-[#27826B]/40 bg-[#27826B]/5 p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-[#27826B]">{cm.code}</span>
                    <span className="text-xs text-slate-500">{cm.interventionType}</span>
                  </div>
                  <p className="text-sm font-semibold text-[#142D43] dark:text-white mt-0.5">{cm.name}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
