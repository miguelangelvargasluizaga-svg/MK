import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock, Plus, Search, XCircle } from 'lucide-react';
import { savePendingTask } from '../../database/repositories/surveyRepository';
import type { PendingCategory, PendingStatus, PendingTaskEntity } from '../../domain/models/types';
import { useActiveSurvey } from '../../hooks/useActiveSurvey';

const CATEGORY_LABELS: Record<PendingCategory, string> = {
  resolver_en_visita: 'Resolver antes de retirarse de campo',
  solicitar_documentacion: 'Solicitar documentación posterior',
  ensayo_especializado: 'Requiere ensayo o especialista',
  verificar_informacion: 'Verificar información declarada',
  revisar_posteriormente: 'Revisar en gabinete / oficina',
  gestionar_visita_complementaria: 'Gestionar visita complementaria',
};

const STATUS_LABELS: Record<PendingStatus, string> = {
  abierto: 'Abierto',
  resuelto: 'Resuelto',
  aplazado: 'Aplazado',
  no_aplica: 'No aplica',
};

export const PendingTasksPage: React.FC = () => {
  const survey = useActiveSurvey();
  const activeProject = survey?.activeProject;
  const activeVisit = survey?.activeVisit;
  const units = (survey?.units || []).filter((u) => !u.archived);
  const needs = (survey?.needs || []).filter((n) => !n.archived);
  const tasks = (survey?.pendingTasks || []).filter((t) => !t.archived);

  const [searchText, setSearchText] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('');
  const [filterCategory, setFilterCategory] = useState<string>('');
  const [filterPriority, setFilterPriority] = useState<string>('');

  // Form create/edit
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [description, setDescription] = useState('');
  const [missingInfoType, setMissingInfoType] = useState('Dato técnico / verificación');
  const [category, setCategory] = useState<PendingCategory>('resolver_en_visita');
  const [responsibleRole, setResponsibleRole] = useState('Ingeniero de campo');
  const [targetDate, setTargetDate] = useState('');
  const [priority, setPriority] = useState<PendingTaskEntity['priority']>('alta');
  const [unitId, setUnitId] = useState('');
  const [needId, setNeedId] = useState('');
  const [observations, setObservations] = useState('');
  const [resolutionEvidence, setResolutionEvidence] = useState('');
  const [status, setStatus] = useState<PendingStatus>('abierto');
  const [feedback, setFeedback] = useState<string | null>(null);

  // Quick resolution modal state
  const [resolvingTask, setResolvingTask] = useState<PendingTaskEntity | null>(null);
  const [quickEvidence, setQuickEvidence] = useState('');
  const [quickTargetStatus, setQuickTargetStatus] = useState<PendingStatus>('resuelto');

  const filteredTasks = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return tasks.filter((t) => {
      if (filterStatus && t.status !== filterStatus) return false;
      if (filterCategory && t.category !== filterCategory) return false;
      if (filterPriority && t.priority !== filterPriority) return false;
      if (q) {
        const hay = `${t.code} ${t.description} ${t.missingInfoType} ${t.responsibleRole}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tasks, searchText, filterStatus, filterCategory, filterPriority]);

  const counts = useMemo(() => {
    return {
      open: tasks.filter((t) => t.status === 'abierto').length,
      onSite: tasks.filter(
        (t) =>
          t.status === 'abierto' &&
          (t.category === 'resolver_en_visita' ||
            t.category === 'gestionar_visita_complementaria' ||
            t.category === 'ensayo_especializado')
      ).length,
      resolved: tasks.filter((t) => t.status === 'resuelto').length,
    };
  }, [tasks]);

  const resetForm = () => {
    setEditingId(undefined);
    setDescription('');
    setMissingInfoType('Dato técnico / verificación');
    setCategory('resolver_en_visita');
    setResponsibleRole('Ingeniero de campo');
    setTargetDate('');
    setPriority('alta');
    setUnitId('');
    setNeedId('');
    setObservations('');
    setResolutionEvidence('');
    setStatus('abierto');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !activeVisit) return;
    if (!description.trim()) {
      setFeedback('Describa el elemento pendiente.');
      return;
    }
    const saved = await savePendingTask({
      id: editingId,
      projectId: activeProject.id,
      visitId: activeVisit.id,
      unitId: unitId || null,
      needId: needId || null,
      description,
      missingInfoType,
      category,
      responsibleRole,
      targetDate,
      priority,
      status,
      observations,
      resolutionEvidence,
    });
    setFeedback(`Pendiente ${saved.code} guardado (${STATUS_LABELS[saved.status]}).`);
    resetForm();
  };

  const handleConfirmQuickResolution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvingTask || !activeProject || !activeVisit) return;
    if (!quickEvidence.trim()) {
      setFeedback('Debe registrar evidencia o justificación al resolver, aplazar o marcar No aplica.');
      return;
    }
    await savePendingTask({
      id: resolvingTask.id,
      projectId: resolvingTask.projectId,
      visitId: resolvingTask.visitId,
      unitId: resolvingTask.unitId,
      needId: resolvingTask.needId,
      formResponseId: resolvingTask.formResponseId,
      formId: resolvingTask.formId,
      description: resolvingTask.description,
      missingInfoType: resolvingTask.missingInfoType,
      category: resolvingTask.category,
      responsibleRole: resolvingTask.responsibleRole,
      targetDate: resolvingTask.targetDate,
      priority: resolvingTask.priority,
      status: quickTargetStatus,
      observations: resolvingTask.observations,
      resolutionEvidence: quickEvidence.trim(),
    });
    setFeedback(`Pendiente ${resolvingTask.code} actualizado a ${STATUS_LABELS[quickTargetStatus]}.`);
    setResolvingTask(null);
    setQuickEvidence('');
  };

  if (!activeProject || !activeVisit) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#112233]">
        <h1 className="text-xl font-bold">Bandeja de Pendientes (PEND-###)</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Seleccione o cree un proyecto y visita activa para gestionar tareas pendientes.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#142D43] dark:text-white">
            Gestión de Pendientes de Campo (PEND-###)
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Clasificación operativa para distinguir lo que debe resolverse antes de retirarse de lo gestionable en gabinete.
          </p>
        </div>

        <div className="flex gap-4 text-xs">
          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-[#112233]">
            <span className="text-slate-500">Abiertos: </span>
            <span className="font-mono font-bold text-amber-700 dark:text-amber-400">{counts.open}</span>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-[#112233]">
            <span className="text-slate-500">En sitio / retorno: </span>
            <span className="font-mono font-bold text-red-700 dark:text-red-400">{counts.onSite}</span>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-[#112233]">
            <span className="text-slate-500">Resueltos: </span>
            <span className="font-mono font-bold text-[#27826B]">{counts.resolved}</span>
          </div>
        </div>
      </div>

      {/* Create / Edit Task */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#112233]">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#142D43] dark:text-white">
            {editingId ? 'Editar pendiente' : 'Registrar nuevo pendiente PEND-###'}
          </h2>
          {editingId && (
            <button type="button" onClick={resetForm} className="text-xs font-medium text-[#367395] underline">
              Cancelar edición
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2 lg:col-span-4">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              Descripción de la tarea o información faltante *
            </label>
            <input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ej.: Solicitar plano as-built de red eléctrica o verificar puesta a tierra en tablero principal"
              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">Categoría operativa</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as PendingCategory)}
              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
            >
              {Object.entries(CATEGORY_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">Prioridad</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as PendingTaskEntity['priority'])}
              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="alta">Alta</option>
              <option value="media">Media</option>
              <option value="baja">Baja</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">Cargo responsable</label>
            <input
              type="text"
              value={responsibleRole}
              onChange={(e) => setResponsibleRole(e.target.value)}
              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">Fecha objetivo</label>
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <select
            aria-label="Unidad"
            value={unitId}
            onChange={(e) => setUnitId(e.target.value)}
            className="min-h-[38px] rounded-lg border border-slate-300 px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="">Unidad (opcional)</option>
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.code} — {u.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Necesidad"
            value={needId}
            onChange={(e) => setNeedId(e.target.value)}
            className="min-h-[38px] rounded-lg border border-slate-300 px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="">Necesidad (opcional)</option>
            {needs.map((n) => (
              <option key={n.id} value={n.id}>
                {n.code} — {n.title}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={missingInfoType}
            onChange={(e) => setMissingInfoType(e.target.value)}
            placeholder="Tipo de dato faltante"
            className="min-h-[38px] rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
          />

          <button
            type="submit"
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-[#142D43] px-4 text-xs font-semibold text-white hover:bg-[#1f4261] dark:bg-[#367395]"
          >
            <Plus className="h-4 w-4" />
            {editingId ? 'Actualizar pendiente' : 'Registrar pendiente'}
          </button>
        </form>

        {feedback && (
          <p className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
            {feedback}
          </p>
        )}
      </section>

      {/* Quick Resolution Drawer */}
      {resolvingTask && (
        <form
          onSubmit={handleConfirmQuickResolution}
          className="rounded-xl border-2 border-[#367395] bg-white p-4 dark:bg-[#112233]"
        >
          <h3 className="text-sm font-bold text-[#142D43] dark:text-white">
            Gestionar cierre de {resolvingTask.code}: {resolvingTask.description}
          </h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-4">
            <select
              value={quickTargetStatus}
              onChange={(e) => setQuickTargetStatus(e.target.value as PendingStatus)}
              className="min-h-[40px] rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="resuelto">Resuelto</option>
              <option value="aplazado">Aplazado</option>
              <option value="no_aplica">No aplica</option>
            </select>
            <input
              type="text"
              required
              value={quickEvidence}
              onChange={(e) => setQuickEvidence(e.target.value)}
              placeholder="Evidencia o justificación obligatoria de resolución/aplazamiento"
              className="min-h-[40px] rounded-lg border border-slate-300 px-3 text-xs sm:col-span-2 dark:border-slate-700 dark:bg-slate-900"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                className="min-h-[40px] flex-1 rounded-lg bg-[#27826B] px-3 text-xs font-semibold text-white"
              >
                Confirmar
              </button>
              <button
                type="button"
                onClick={() => setResolvingTask(null)}
                className="min-h-[40px] rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700"
              >
                Cancelar
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Inbox & Filters */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#112233]">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Buscar por código, descripción o responsable..."
              className="min-h-[38px] w-full rounded-lg border border-slate-300 pl-9 pr-3 text-xs dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <select
            aria-label="Filtrar estado"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="min-h-[38px] rounded-lg border border-slate-300 px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="">Todos los estados</option>
            {Object.entries(STATUS_LABELS).map(([k, lbl]) => (
              <option key={k} value={k}>
                {lbl}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar categoría"
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="min-h-[38px] rounded-lg border border-slate-300 px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="">Todas las categorías</option>
            {Object.entries(CATEGORY_LABELS).map(([k, lbl]) => (
              <option key={k} value={k}>
                {lbl}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar prioridad"
            value={filterPriority}
            onChange={(e) => setFilterPriority(e.target.value)}
            className="min-h-[38px] rounded-lg border border-slate-300 px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="">Todas las prioridades</option>
            <option value="alta">Alta</option>
            <option value="media">Media</option>
            <option value="baja">Baja</option>
          </select>
        </div>

        <div className="mt-4 space-y-2.5">
          {filteredTasks.map((t) => (
            <article
              key={t.id}
              className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-slate-200 p-3.5 dark:border-slate-700"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono font-bold text-[#367395]">{t.code}</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {STATUS_LABELS[t.status]}
                  </span>
                  <span className="text-slate-400">·</span>
                  <span className="uppercase font-semibold text-slate-600 dark:text-slate-300">
                    Prioridad {t.priority}
                  </span>
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-500">{CATEGORY_LABELS[t.category]}</span>
                </div>
                <p className="text-sm font-medium text-[#142D43] dark:text-white">{t.description}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Responsable: {t.responsibleRole || 'Por definir'}
                  {t.targetDate ? ` · Fecha objetivo: ${t.targetDate}` : ''}
                  {t.resolutionEvidence ? ` · Evidencia: ${t.resolutionEvidence}` : ''}
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {t.sketchId && t.status === 'abierto' && (
                  <Link
                    to={`/croquis?sketchId=${t.sketchId}`}
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-amber-600 px-3 text-xs font-semibold text-white hover:bg-amber-700"
                  >
                    Subir croquis <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                )}
                {t.status === 'abierto' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setResolvingTask(t);
                        setQuickTargetStatus('resuelto');
                        setQuickEvidence('');
                      }}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded bg-[#27826B] px-2.5 text-xs font-semibold text-white"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Resolver
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setResolvingTask(t);
                        setQuickTargetStatus('aplazado');
                        setQuickEvidence('');
                      }}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded border border-slate-300 px-2.5 text-xs dark:border-slate-700"
                    >
                      <Clock className="h-3.5 w-3.5" /> Aplazar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setResolvingTask(t);
                        setQuickTargetStatus('no_aplica');
                        setQuickEvidence('');
                      }}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded border border-slate-300 px-2.5 text-xs dark:border-slate-700"
                    >
                      <XCircle className="h-3.5 w-3.5" /> No aplica
                    </button>
                  </>
                )}
              </div>
            </article>
          ))}
          {filteredTasks.length === 0 && (
            <p className="py-6 text-center text-sm text-slate-500">
              No hay pendientes que coincidan con el filtro aplicado.
            </p>
          )}
        </div>
      </section>
    </div>
  );
};
