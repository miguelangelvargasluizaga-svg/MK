import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  Camera,
  CheckCircle2,
  CheckSquare,
  ClipboardCheck,
  Compass,
  Database,
  FileSpreadsheet,
  FileText,
  FolderPlus,
  HardDrive,
  Layers,
  PenTool,
  Plus,
  RefreshCw,
  Ruler,
  Settings2,
  ShieldAlert,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { loadDemoProject, removeDemoData } from '../../database/demoSeed';
import { updateLocalConfig } from '../../database/repositories/surveyRepository';
import { formatBytes } from '../../database/storageHealth';
import { useActiveSurvey } from '../../hooks/useActiveSurvey';
import { usePWAStatus } from '../../hooks/usePWAStatus';

export const DashboardPage: React.FC = () => {
  const survey = useActiveSurvey();
  const pwa = usePWAStatus();
  const navigate = useNavigate();
  const [demoBusy, setDemoBusy] = useState(false);

  const activeProject = survey?.activeProject || null;
  const activeVisit = survey?.activeVisit || null;
  const projects = survey?.projects || [];
  const hasDemo = projects.some((p) => p.isDemo);
  const uiMode = survey?.config?.uiMode || 'simple';
  const isAdvanced = uiMode === 'advanced';

  const unitsCount = survey?.units.filter((u) => !u.archived).length || 0;
  const needsCount = survey?.needs.filter((n) => !n.archived).length || 0;
  const formsCount = survey?.formResponses.filter((f) => !f.archived).length || 0;
  const photosCount = survey?.photographs.filter((p) => !p.archived).length || 0;
  const measCount = survey?.measurements.filter((m) => !m.archived).length || 0;
  const sketchesCount = survey?.sketches.filter((s) => !s.archived).length || 0;
  const pendingSketchesCount =
    survey?.sketches.filter((s) => !s.archived && s.attachmentStatus === 'pendiente_adjuntar').length || 0;
  const risksCount = survey?.risks.filter((r) => !r.archived).length || 0;
  const pendingCount = survey?.pendingTasks.filter((t) => !t.archived && t.status === 'abierto').length || 0;

  const audit = survey?.auditReport || null;
  const docProgress = audit?.documentaryProgressPct ?? 0;
  const activeRecs = (audit?.recommendations || []).filter(
    (r) => !r.decision || r.decision.decision === 'pendiente'
  );

  const timestamps = [
    activeProject?.updatedAt,
    activeVisit?.updatedAt,
    ...(survey?.formResponses.map((f) => f.updatedAt) || []),
    ...(survey?.measurements.map((m) => m.updatedAt) || []),
    ...(survey?.risks.map((r) => r.updatedAt) || []),
    ...(survey?.photographs.map((p) => p.updatedAt) || []),
  ].filter(Boolean) as string[];
  const lastSavedAt = timestamps.sort().reverse()[0] || null;

  const backups = survey?.backups || [];
  const lastBackup = backups.length > 0 ? backups[backups.length - 1] : null;
  const sh = pwa.storageHealth;

  const handleLoadDemo = async () => {
    setDemoBusy(true);
    try {
      await loadDemoProject();
    } finally {
      setDemoBusy(false);
    }
  };

  const handleRemoveDemo = async () => {
    setDemoBusy(true);
    try {
      await removeDemoData();
    } finally {
      setDemoBusy(false);
    }
  };

  const toggleUiMode = async () => {
    await updateLocalConfig({ uiMode: isAdvanced ? 'simple' : 'advanced' });
  };

  // Determine current guided step (1, 2, or 3)
  const step1Done = Boolean(activeProject && activeVisit);
  const step2HasData = unitsCount + formsCount + photosCount + sketchesCount + measCount > 0;
  const activeStep: 1 | 2 | 3 = !step1Done ? 1 : !step2HasData ? 2 : 3;

  // =========================================================================
  // SIMPLE / BASIC CELLULAR USER VIEW (1-2-3 Guided Flow + Big Touch Buttons)
  // =========================================================================
  if (!isAdvanced) {
    const warningsTotal = (audit?.observations.length || 0) + pendingSketchesCount;

    return (
      <div className="space-y-5">
        {/* Friendly Welcome & Active Context */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#112233]">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-xl font-bold tracking-tight text-[#142D43] dark:text-white sm:text-2xl">
                {activeProject ? activeProject.name : '¿Qué vas a revisar hoy?'}
              </h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                {activeProject && activeVisit
                  ? `Visita activa: ${activeVisit.title} · Todo se guarda en tu celular aunque no tengas señal.`
                  : 'Sigue estos 3 pasos simples para anotar datos, sacar fotos y guardar tu trabajo.'}
              </p>
            </div>

            {!activeProject && !hasDemo && (
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => navigate('/proyectos')}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#27826B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1f6a57]"
                >
                  <Plus className="h-4 w-4" />
                  Empezar trabajo nuevo
                </button>
                <button
                  type="button"
                  disabled={demoBusy}
                  onClick={() => void handleLoadDemo()}
                  className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-[#142D43] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {demoBusy ? 'Cargando ejemplo...' : 'Ver ejemplo'}
                </button>
              </div>
            )}
          </div>

          {activeProject?.isDemo && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
              <span>
                Estás viendo un <strong>ejemplo de prueba</strong>. Cuando quieras puedes borrarlo sin problema.
              </span>
              <button
                type="button"
                disabled={demoBusy}
                onClick={() => void handleRemoveDemo()}
                className="min-h-[40px] rounded-lg border border-amber-600 bg-white px-3 py-1.5 font-semibold text-amber-900 dark:bg-slate-900 dark:text-amber-200"
              >
                Quitar ejemplo
              </button>
            </div>
          )}
        </section>

        {/* Guided Steps 1 - 2 - 3 */}
        <section aria-label="Pasos guiados 1, 2 y 3" className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {/* STEP 1 */}
          <div
            className={`flex flex-col justify-between rounded-2xl border p-5 transition-colors ${
              activeStep === 1
                ? 'border-[#27826B] bg-white shadow-sm ring-1 ring-[#27826B]/20 dark:bg-[#112233]'
                : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-[#112233]'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#367395]">
                  Paso 1
                </span>
                {step1Done && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#27826B]">
                    <CheckCircle2 className="h-4 w-4" /> Listo
                  </span>
                )}
              </div>
              <h2 className="mt-1.5 text-lg font-bold text-[#142D43] dark:text-white">
                Elegir lugar y visita
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                {step1Done
                  ? `Trabajando en "${activeProject!.name}" (${activeVisit!.title}).`
                  : 'Crea o elige el lugar que vas a visitar hoy antes de empezar.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/proyectos')}
              className={`mt-4 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors ${
                activeStep === 1
                  ? 'bg-[#27826B] text-white hover:bg-[#1f6a57]'
                  : 'border border-slate-300 bg-slate-50 text-[#142D43] hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100'
              }`}
            >
              {step1Done ? 'Cambiar o crear otro' : '1. Elegir o crear lugar'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          {/* STEP 2 */}
          <div
            className={`flex flex-col justify-between rounded-2xl border p-5 transition-colors ${
              activeStep === 2
                ? 'border-[#27826B] bg-white shadow-sm ring-1 ring-[#27826B]/20 dark:bg-[#112233]'
                : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-[#112233]'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#367395]">
                  Paso 2
                </span>
                {step2HasData && (
                  <span className="font-mono text-xs font-semibold text-[#27826B] tabular-nums">
                    {photosCount + sketchesCount + formsCount} registros
                  </span>
                )}
              </div>
              <h2 className="mt-1.5 text-lg font-bold text-[#142D43] dark:text-white">
                Registrar lo que ves
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                Anota áreas, problemas, saca fotos o haz un croquis paso a paso sin complicarte.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate(step1Done ? '/relevamiento-guiado' : '/proyectos')}
              className={`mt-4 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors ${
                activeStep === 2 || step1Done
                  ? 'bg-[#142D43] text-white hover:bg-[#1f4261] dark:bg-[#367395]'
                  : 'border border-slate-300 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800'
              }`}
            >
              <Compass className="h-4 w-4" />
              2. Ir a registrar
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          {/* STEP 3 */}
          <div
            className={`flex flex-col justify-between rounded-2xl border p-5 transition-colors ${
              activeStep === 3 && warningsTotal === 0
                ? 'border-[#27826B] bg-white shadow-sm dark:bg-[#112233]'
                : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-[#112233]'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#367395]">
                  Paso 3
                </span>
                {pendingSketchesCount > 0 && (
                  <span className="text-xs font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                    {pendingSketchesCount} croquis por adjuntar
                  </span>
                )}
              </div>
              <h2 className="mt-1.5 text-lg font-bold text-[#142D43] dark:text-white">
                Revisar y guardar copia
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                {lastBackup
                  ? `Última copia guardada el ${lastBackup.createdAt.slice(0, 10)}. Revisa si faltó algo.`
                  : 'Antes de irte, revisa si quedó algo pendiente y guarda una copia segura.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/auditoria')}
              className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#367395] bg-[#367395]/10 px-4 text-sm font-semibold text-[#142D43] hover:bg-[#367395]/20 dark:text-white"
            >
              <ClipboardCheck className="h-4 w-4 text-[#367395]" />
              3. Revisar antes de salir
            </button>
          </div>
        </section>

        {/* 4 Big Everyday Touch Actions */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#112233]">
          <h2 className="text-base font-bold text-[#142D43] dark:text-white">
            Accesos rápidos del día
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Toca cualquier botón grande para ir directo sin buscar en menús.
          </p>

          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => navigate('/fotografias')}
              className="flex min-h-[76px] flex-col items-start justify-between rounded-2xl border border-slate-200 bg-[#F3F5F7]/70 p-4 text-left transition-colors hover:border-[#367395] active:scale-[0.99] dark:border-slate-700 dark:bg-slate-900/60"
            >
              <div className="flex w-full items-center justify-between">
                <Camera className="h-5 w-5 text-[#367395]" />
                <span className="font-mono text-sm font-bold text-[#142D43] dark:text-white tabular-nums">
                  {photosCount}
                </span>
              </div>
              <span className="mt-2 text-sm font-semibold text-[#142D43] dark:text-white">
                Sacar o subir foto
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/croquis')}
              className="flex min-h-[76px] flex-col items-start justify-between rounded-2xl border border-slate-200 bg-[#F3F5F7]/70 p-4 text-left transition-colors hover:border-[#367395] active:scale-[0.99] dark:border-slate-700 dark:bg-slate-900/60"
            >
              <div className="flex w-full items-center justify-between">
                <PenTool className="h-5 w-5 text-[#27826B]" />
                <span className="font-mono text-sm font-bold text-[#142D43] dark:text-white tabular-nums">
                  {sketchesCount}
                </span>
              </div>
              <span className="mt-2 text-sm font-semibold text-[#142D43] dark:text-white">
                Croquis (dibujar o subir)
              </span>
              {pendingSketchesCount > 0 && (
                <span className="mt-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                  {pendingSketchesCount} por adjuntar luego
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => navigate('/mediciones')}
              className="flex min-h-[76px] flex-col items-start justify-between rounded-2xl border border-slate-200 bg-[#F3F5F7]/70 p-4 text-left transition-colors hover:border-[#367395] active:scale-[0.99] dark:border-slate-700 dark:bg-slate-900/60"
            >
              <div className="flex w-full items-center justify-between">
                <Ruler className="h-5 w-5 text-[#367395]" />
                <span className="font-mono text-sm font-bold text-[#142D43] dark:text-white tabular-nums">
                  {measCount}
                </span>
              </div>
              <span className="mt-2 text-sm font-semibold text-[#142D43] dark:text-white">
                Anotar medida
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/pendientes')}
              className="flex min-h-[76px] flex-col items-start justify-between rounded-2xl border border-slate-200 bg-[#F3F5F7]/70 p-4 text-left transition-colors hover:border-[#367395] active:scale-[0.99] dark:border-slate-700 dark:bg-slate-900/60"
            >
              <div className="flex w-full items-center justify-between">
                <CheckSquare className="h-5 w-5 text-amber-600" />
                <span className="font-mono text-sm font-bold text-[#142D43] dark:text-white tabular-nums">
                  {pendingCount}
                </span>
              </div>
              <span className="mt-2 text-sm font-semibold text-[#142D43] dark:text-white">
                Ver pendientes
              </span>
            </button>
          </div>
        </section>

        {/* Progressive Disclosure Toggle: Opciones avanzadas */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#112233]">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <Settings2 className="mt-0.5 h-5 w-5 shrink-0 text-[#367395]" />
              <div>
                <h2 className="text-sm font-bold text-[#142D43] dark:text-white">
                  Opciones avanzadas (para trabajo técnico en oficina)
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Muestra el catálogo de 16 fichas, matriz de riesgos, priorización, exportación Excel/ZIP y respaldos cifrados.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void toggleUiMode()}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-semibold text-[#142D43] hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <Settings2 className="h-4 w-4 text-[#367395]" />
              Mostrar opciones avanzadas
            </button>
          </div>
        </section>
      </div>
    );
  }

  // =========================================================================
  // ADVANCED TECHNICAL VIEW (All 14 modules, metrics & rule engine)
  // =========================================================================
  return (
    <div className="space-y-6">
      {/* Header & Primary Action */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#142D43] dark:text-white">
            Panel de Control de Campo (Modo Avanzado)
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {activeProject
              ? `${activeProject.code} · ${activeProject.name}`
              : 'Cree un proyecto real o cargue el proyecto demostrativo aislado para comenzar.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void toggleUiMode()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#142D43] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 whitespace-nowrap"
          >
            <Settings2 className="h-4 w-4 text-[#367395]" />
            Volver a vista simple (1-2-3)
          </button>
          <button
            type="button"
            onClick={() => navigate('/relevamiento-guiado')}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#27826B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1f6a57] whitespace-nowrap"
          >
            <Compass className="h-4 w-4" />
            Iniciar relevamiento guiado
          </button>
          <button
            type="button"
            onClick={() => navigate('/proyectos')}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-[#142D43] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 whitespace-nowrap"
          >
            <FolderPlus className="h-4 w-4" />
            Gestionar proyectos
          </button>
        </div>
      </div>

      {/* Demo Project Banner if active */}
      {activeProject?.isDemo && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
          <div>
            <p className="font-semibold">Modo Demostración Activo (Datos ficticios separados)</p>
            <p className="text-xs mt-0.5 opacity-90">
              Este proyecto ilustrativo no se mezcla con sus proyectos reales. Puede eliminarlo en cualquier momento sin afectar datos reales.
            </p>
          </div>
          <button
            type="button"
            disabled={demoBusy}
            onClick={() => void handleRemoveDemo()}
            className="min-h-[40px] rounded-lg border border-amber-600 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:bg-slate-900 dark:text-amber-200"
          >
            Eliminar datos demostrativos
          </button>
        </div>
      )}

      {/* Real-time Offline Readiness & Persistence Strip */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#112233]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Conectividad y Modo Offline</span>
            {pwa.isOnline ? (
              <Wifi className="h-4 w-4 text-[#27826B]" />
            ) : (
              <WifiOff className="h-4 w-4 text-amber-600" />
            )}
          </div>
          <p className="mt-2 text-base font-semibold text-[#142D43] dark:text-white">
            {pwa.isOnline ? 'Con conexión' : 'Sin conexión'}
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            {sh?.offlineReady
              ? 'Lista para trabajar sin conexión (recursos e IndexedDB verificados).'
              : pwa.preparingOffline
                ? 'Preparando recursos offline...'
                : sh?.details || 'Verificando preparación offline.'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#112233]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Almacenamiento Persistente</span>
            <HardDrive className="h-4 w-4 text-[#367395]" />
          </div>
          <p className="mt-2 text-base font-semibold text-[#142D43] dark:text-white tabular-nums">
            {sh ? `${formatBytes(sh.usageBytes)} / ${sh.quotaBytes > 0 ? formatBytes(sh.quotaBytes) : 'N/D'}` : 'Calculando...'}
          </p>
          <div className="mt-1 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
            <span>
              Persistencia:{' '}
              <strong>
                {sh?.persisted === 'concedida'
                  ? 'Concedida'
                  : sh?.persisted === 'denegada'
                    ? 'Denegada'
                    : 'No disponible'}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => void pwa.refreshStorageHealth()}
              className="inline-flex items-center gap-1 text-[#367395] hover:underline"
            >
              <RefreshCw className="h-3 w-3" />
              Verificar
            </button>
          </div>
          {sh?.lowSpaceWarning && (
            <p className="mt-1 text-xs font-semibold text-red-600 dark:text-red-400">
              Alerta: espacio de almacenamiento bajo ({sh.usagePercent}% usado).
            </p>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#112233]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Último Guardado y Respaldo</span>
            <Database className="h-4 w-4 text-[#27826B]" />
          </div>
          <p className="mt-2 text-sm font-semibold text-[#142D43] dark:text-white tabular-nums">
            {lastSavedAt ? `Confirmado: ${lastSavedAt.replace('T', ' ').slice(0, 16)}` : 'Sin registros aún'}
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
            {lastBackup
              ? `Último respaldo: ${lastBackup.createdAt.replace('T', ' ').slice(0, 16)}`
              : 'Respaldo pendiente: genere una copia portable antes de retirarse.'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#112233]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Avance Documental vs. Evidencia</span>
            <ClipboardCheck className="h-4 w-4 text-[#367395]" />
          </div>
          <div className="mt-2 flex items-baseline gap-4">
            <div>
              <span className="text-2xl font-bold text-[#142D43] dark:text-white tabular-nums">{docProgress}%</span>
              <span className="ml-1 text-xs text-slate-500">llenado</span>
            </div>
            <div>
              <span className="text-lg font-semibold text-[#27826B] tabular-nums">
                {audit?.evidenceSufficiencyPct ?? 0}%
              </span>
              <span className="ml-1 text-xs text-slate-500">evidencia</span>
            </div>
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            El % de llenado no certifica seguridad estructural ni viabilidad técnica.
          </p>
        </div>
      </section>

      {/* Active Visit Real Indicators */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#112233]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-[#142D43] dark:text-white">
              Registros Reales en Base de Datos Local
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {activeVisit
                ? `Visita activa: ${activeVisit.code} — ${activeVisit.title} · Fase ${activeVisit.phase === 'fase_1' ? '1 (Campo)' : '2 (Priorización)'}`
                : 'No hay visita activa seleccionada.'}
            </p>
          </div>
          {!hasDemo && (
            <button
              type="button"
              disabled={demoBusy}
              onClick={() => void handleLoadDemo()}
              className="min-h-[38px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-[#142D43] hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {demoBusy ? 'Cargando ejemplo...' : 'Cargar proyecto de demostración'}
            </button>
          )}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {[
            { label: 'Unidades', count: unitsCount, to: '/unidades' },
            { label: 'Necesidades', count: needsCount, to: '/unidades' },
            { label: 'Fichas', count: formsCount, to: '/fichas' },
            { label: 'Fotografías', count: photosCount, to: '/fotografias' },
            { label: 'Mediciones', count: measCount, to: '/mediciones' },
            { label: 'Croquis', count: sketchesCount, to: '/croquis' },
            { label: 'Riesgos', count: risksCount, to: '/riesgos' },
            { label: 'Pendientes', count: pendingCount, to: '/pendientes' },
          ].map((stat) => (
            <button
              key={stat.label}
              type="button"
              onClick={() => navigate(stat.to)}
              className="flex flex-col items-start rounded-lg border border-slate-200 bg-[#F3F5F7]/60 p-3 text-left transition-colors hover:border-[#367395] dark:border-slate-700/80 dark:bg-slate-900/50"
            >
              <span className="text-xs text-slate-600 dark:text-slate-400">{stat.label}</span>
              <span className="mt-1 text-2xl font-bold text-[#142D43] dark:text-white tabular-nums">
                {stat.count}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Quick Shortcuts & Recommendations */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#112233]">
          <h2 className="text-base font-semibold text-[#142D43] dark:text-white">
            Accesos Directos de Campo
          </h2>
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
            {[
              { label: 'Nueva visita', icon: Plus, to: '/proyectos' },
              { label: 'Relevamiento guiado', icon: Compass, to: '/relevamiento-guiado' },
              { label: 'Nueva unidad', icon: Layers, to: '/unidades' },
              { label: 'Nueva necesidad', icon: FileText, to: '/unidades' },
              { label: 'Nuevo hallazgo', icon: AlertTriangle, to: '/unidades' },
              { label: 'Cámara y fotos', icon: Camera, to: '/fotografias' },
              { label: 'Mediciones', icon: Ruler, to: '/mediciones' },
              { label: 'Croquis', icon: PenTool, to: '/croquis' },
              { label: '16 Formularios', icon: FileText, to: '/fichas' },
              { label: 'Riesgos F-14', icon: ShieldAlert, to: '/riesgos' },
              { label: 'Pendientes', icon: CheckSquare, to: '/pendientes' },
              { label: 'Auditoría cierre', icon: ClipboardCheck, to: '/auditoria' },
              { label: 'Exportar ZIP/PDF', icon: FileSpreadsheet, to: '/exportar' },
              { label: 'Respaldo seguro', icon: Archive, to: '/respaldos' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => navigate(item.to)}
                  className="flex min-h-[52px] items-center gap-2.5 rounded-lg border border-slate-200 px-3 py-2.5 text-left text-xs font-semibold text-[#142D43] transition-colors hover:border-[#367395] hover:bg-[#F3F5F7] dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  <Icon className="h-4 w-4 shrink-0 text-[#367395]" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#112233]">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#142D43] dark:text-white">
              Recomendaciones del Asistente
            </h2>
            <span className="font-mono text-xs font-semibold text-[#367395] tabular-nums">
              {activeRecs.length}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Motor de reglas determinista offline (no constituye diagnóstico técnico).
          </p>

          {activeRecs.length === 0 ? (
            <div className="mt-4 flex items-center gap-2 rounded-lg border border-slate-200 p-3 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#27826B]" />
              <span>
                {activeVisit
                  ? 'Sin recomendaciones pendientes de atención.'
                  : 'Cree o seleccione una visita para activar la auditoría continua.'}
              </span>
            </div>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {activeRecs.slice(0, 4).map((rec) => (
                <li
                  key={rec.key}
                  className="rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-700"
                >
                  <div className="flex items-center justify-between gap-2 font-semibold text-[#142D43] dark:text-white">
                    <span>{rec.ruleId} · {rec.targetFormId}</span>
                    <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                      {rec.level.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-600 dark:text-slate-300">{rec.whatIsMissing}</p>
                  <button
                    type="button"
                    onClick={() => navigate(`/fichas/${rec.targetFormId}${rec.unitId ? `?unitId=${rec.unitId}` : ''}`)}
                    className="mt-2 font-semibold text-[#367395] hover:underline"
                  >
                    Abrir {rec.targetFormId} →
                  </button>
                </li>
              ))}
              {activeRecs.length > 4 && (
                <button
                  type="button"
                  onClick={() => navigate('/auditoria')}
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 text-xs font-semibold text-[#142D43] hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Ver las {activeRecs.length} recomendaciones en Auditoría
                </button>
              )}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};
