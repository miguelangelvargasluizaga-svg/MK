import React, { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  Camera,
  CheckSquare,
  ClipboardCheck,
  Compass,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  HardDrive,
  Home,
  Layers,
  ListChecks,
  Menu,
  Moon,
  PenTool,
  Ruler,
  Settings2,
  ShieldAlert,
  Sun,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { updateLocalConfig } from '../database/repositories/surveyRepository';
import { useActiveSurvey } from '../hooks/useActiveSurvey';
import { usePWAStatus } from '../hooks/usePWAStatus';
import { PWAInstallButton, PWAUpdateBanner } from './PWAInstallBanner';

const SIMPLE_NAV_ITEMS = [
  { to: '/', label: 'Inicio (Pasos 1-2-3)', icon: Home },
  { to: '/proyectos', label: '1. Elegir lugar o visita', icon: FolderKanban },
  { to: '/relevamiento-guiado', label: '2. Registrar en campo', icon: Compass },
  { to: '/fotografias', label: 'Sacar o subir fotos', icon: Camera },
  { to: '/croquis', label: 'Croquis (dibujar o subir)', icon: PenTool },
  { to: '/mediciones', label: 'Anotar medidas', icon: Ruler },
  { to: '/pendientes', label: 'Pendientes', icon: CheckSquare },
  { to: '/auditoria', label: '3. Revisar antes de salir', icon: ClipboardCheck },
  { to: '/respaldos', label: 'Guardar copia segura', icon: Archive },
];

const ADVANCED_NAV_GROUPS = [
  {
    title: 'Campo y Relevamiento',
    items: [
      { to: '/', label: 'Panel principal', icon: Home },
      { to: '/proyectos', label: 'Proyectos y visitas', icon: FolderKanban },
      { to: '/relevamiento-guiado', label: 'Relevamiento guiado', icon: Compass },
      { to: '/unidades', label: 'Unidades y necesidades', icon: Layers },
      { to: '/fichas', label: '16 Fichas técnicas', icon: FileText },
    ],
  },
  {
    title: 'Evidencia y Análisis',
    items: [
      { to: '/fotografias', label: 'Registro fotográfico', icon: Camera },
      { to: '/mediciones', label: 'Mediciones y cálculo', icon: Ruler },
      { to: '/croquis', label: 'Croquis (3 modalidades)', icon: PenTool },
      { to: '/riesgos', label: 'Matriz de riesgos F-14', icon: ShieldAlert },
      { to: '/priorizacion', label: 'Priorización F-15', icon: ListChecks },
    ],
  },
  {
    title: 'Cierre, Exportación y Resguardo',
    items: [
      { to: '/pendientes', label: 'Gestión de pendientes', icon: CheckSquare },
      { to: '/auditoria', label: 'Auditoría antes de retirarse', icon: ClipboardCheck },
      { to: '/exportar', label: 'Exportar expediente', icon: FileSpreadsheet },
      { to: '/respaldos', label: 'Respaldos y manuales', icon: Archive },
    ],
  },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const survey = useActiveSurvey();
  const pwa = usePWAStatus();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  const theme = survey?.config?.theme || 'light';
  const uiMode = survey?.config?.uiMode || 'simple';
  const isAdvanced = uiMode === 'advanced';

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  // Detect Android virtual keyboard so fixed bottom nav does not hide form actions
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const onResize = () => {
      const heightRatio = vv.height / window.innerHeight;
      setKeyboardOpen(heightRatio < 0.75);
    };
    vv.addEventListener('resize', onResize);
    return () => vv.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  const toggleTheme = async () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    await updateLocalConfig({ theme: next });
  };

  const toggleUiMode = async () => {
    const next = isAdvanced ? 'simple' : 'advanced';
    await updateLocalConfig({ uiMode: next });
  };

  const activeProject = survey?.activeProject;
  const activeVisit = survey?.activeVisit;
  const backups = survey?.backups || [];
  const lastBackup = backups.length > 0 ? backups[backups.length - 1] : null;
  const backupPending = Boolean(
    activeProject &&
      (!lastBackup ||
        Date.now() - new Date(lastBackup.createdAt).getTime() >
          (survey?.config?.backupReminderHours || 12) * 3600 * 1000)
  );

  const pendingSketchesCount = (survey?.sketches || []).filter(
    (s) => !s.archived && s.attachmentStatus === 'pendiente_adjuntar'
  ).length;
  const openTasksCount = (survey?.pendingTasks || []).filter(
    (t) => !t.archived && t.status === 'abierto'
  ).length;

  const offlineStateLabel = pwa.preparingOffline
    ? 'Preparando uso sin señal'
    : pwa.storageHealth?.offlineReady
      ? 'Lista sin internet'
      : pwa.storageHealth?.indexedDbWorking
        ? 'Guardado en celular activo'
        : 'Error de almacenamiento';

  const renderNavContent = (isMobileDrawer: boolean) => (
    <>
      {!isAdvanced ? (
        <ul className="space-y-1.5">
          {SIMPLE_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const badge =
              item.to === '/croquis' && pendingSketchesCount > 0
                ? pendingSketchesCount
                : item.to === '/pendientes' && openTasksCount > 0
                  ? openTasksCount
                  : 0;
            return (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `flex ${isMobileDrawer ? 'min-h-[48px]' : 'min-h-[44px]'} items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                      isActive
                        ? 'bg-[#142D43] text-white dark:bg-[#367395]'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800/70'
                    }`
                  }
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {badge > 0 && (
                    <span className="font-mono text-xs font-bold text-amber-600 dark:text-amber-300 tabular-nums">
                      {badge}
                    </span>
                  )}
                </NavLink>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="space-y-5">
          {ADVANCED_NAV_GROUPS.map((group) => (
            <div key={group.title}>
              <h2 className="px-3 text-[11px] font-semibold tracking-wide text-slate-500 dark:text-slate-400">
                {group.title}
              </h2>
              <ul className="mt-1.5 space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        end={item.to === '/'}
                        className={({ isActive }) =>
                          `flex ${isMobileDrawer ? 'min-h-[44px]' : 'min-h-[40px]'} items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                            isActive
                              ? 'bg-[#142D43] text-white dark:bg-[#367395]'
                              : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70'
                          }`
                        }
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}

      <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
        <button
          type="button"
          onClick={() => void toggleUiMode()}
          className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-left text-xs font-semibold text-[#142D43] hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100"
        >
          <span className="flex items-center gap-2">
            <Settings2 className="h-4 w-4 text-[#367395]" />
            <span>{isAdvanced ? 'Volver a vista simple' : 'Opciones avanzadas'}</span>
          </span>
          <span className="text-[11px] font-medium text-[#367395]">
            {isAdvanced ? 'Activo' : 'Abrir'}
          </span>
        </button>
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-[#F3F5F7] text-[#142D43] dark:bg-[#0B1622] dark:text-slate-100 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-72 lg:shrink-0 lg:flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-[#112233]">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <span className="text-lg font-bold tracking-tight text-[#142D43] dark:text-white whitespace-nowrap">
              INFRACHECK
            </span>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {isAdvanced ? 'Vista Técnica Avanzada' : 'Asistente Simple de Campo'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void toggleTheme()}
            aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Navegación principal">
          {renderNavContent(false)}
        </nav>

        <div className="border-t border-slate-200 p-4 text-xs space-y-2 dark:border-slate-800">
          <div className="flex items-center gap-2 font-medium">
            {pwa.isOnline ? (
              <Wifi className="h-4 w-4 text-[#27826B]" />
            ) : (
              <WifiOff className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            )}
            <span>{pwa.isOnline ? 'Con conexión' : 'Sin señal (funciona igual)'}</span>
          </div>
          <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
            <HardDrive className="h-3.5 w-3.5 shrink-0" />
            <span>{offlineStateLabel}</span>
          </div>
          {backupPending && (
            <button
              type="button"
              onClick={() => navigate('/respaldos')}
              className="flex w-full min-h-[40px] items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-left text-xs font-medium text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>Guardar copia de seguridad</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <PWAUpdateBanner
          needRefresh={pwa.needRefresh}
          updateError={pwa.updateError}
          onApplyUpdate={pwa.applySafeUpdate}
          onRecoverUpdate={pwa.recoverFailedUpdate}
        />

        {/* Compact Sticky Header (<=54px on mobile) */}
        <header className="sticky top-0 z-30 flex min-h-[52px] items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-3.5 py-2 backdrop-blur-md dark:border-slate-800 dark:bg-[#112233]/95 lg:px-6">
          {/* Left: Menu + Context */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menú de navegación"
              className="lg:hidden min-h-[44px] min-w-[44px] -ml-1.5 flex items-center justify-center rounded-xl text-[#142D43] hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-[#142D43] dark:text-white truncate">
                <span className="lg:hidden font-bold">INFRACHECK</span>
                <span className="lg:hidden text-slate-300 dark:text-slate-700">·</span>
                <span className="truncate">
                  {activeProject ? activeProject.name : 'Sin lugar elegido'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {activeVisit
                  ? `${activeVisit.title}${activeProject?.isDemo ? ' · Ejemplo' : ''}`
                  : 'Toca Paso 1 para comenzar'}
              </p>
            </div>
          </div>

          {/* Center (Desktop): Offline state */}
          <div className="hidden md:flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
            <span className={pwa.isOnline ? 'text-[#27826B] font-medium' : 'text-amber-700 dark:text-amber-400 font-medium'}>
              {pwa.isOnline ? 'Con internet' : 'Sin internet'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{offlineStateLabel}</span>
          </div>

          {/* Right: Actions */}
          <div className="flex items-center gap-1.5 shrink-0">
            <PWAInstallButton
              isInstallable={pwa.isInstallable}
              isInstalled={pwa.isInstalled}
              isIOS={pwa.isIOS}
              onInstall={pwa.triggerInstall}
            />
            <button
              type="button"
              onClick={() => void toggleTheme()}
              aria-label={theme === 'dark' ? 'Cambiar a pantalla clara' : 'Cambiar a pantalla oscura'}
              className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => navigate('/auditoria')}
              className="hidden sm:inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#142D43] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1f4261] dark:bg-[#367395] dark:hover:bg-[#2d6280] whitespace-nowrap shrink-0"
            >
              <ClipboardCheck className="h-4 w-4" />
              {isAdvanced ? 'Auditoría' : 'Revisar antes de salir'}
            </button>
          </div>
        </header>

        {/* Storage Error Alert if IndexedDB probe failed */}
        {pwa.storageHealth && !pwa.storageHealth.indexedDbWorking && (
          <div role="alert" className="border-b border-red-300 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-900 dark:border-red-900 dark:bg-red-950/60 dark:text-red-200">
            No se pudo verificar el guardado en el teléfono. Guarda una copia de seguridad o libera espacio.
          </div>
        )}

        {/* Main Viewport */}
        <main className={`flex-1 p-4 lg:p-6 ${keyboardOpen ? 'pb-6' : 'pb-24 lg:pb-8'}`}>
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>

      {/* Mobile Bottom Navigation: 4 spacious thumb-zone tabs */}
      {!keyboardOpen && (
        <nav
          aria-label="Navegación inferior móvil"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-40 grid grid-cols-4 h-16 border-t border-slate-200 bg-white/95 pb-safe backdrop-blur-md dark:border-slate-800 dark:bg-[#112233]/95"
        >
          {[
            { to: '/', label: 'Inicio', icon: Home },
            { to: '/relevamiento-guiado', label: 'Registrar', icon: Compass },
            { to: '/croquis', label: 'Croquis', icon: PenTool, badge: pendingSketchesCount },
            { to: '/auditoria', label: 'Revisar', icon: ClipboardCheck },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `relative flex min-h-[56px] flex-col items-center justify-center gap-0.5 px-1 py-1 text-[11px] font-semibold transition-colors ${
                    isActive
                      ? 'text-[#367395] dark:text-[#60a5fa]'
                      : 'text-slate-600 dark:text-slate-400'
                  }`
                }
              >
                <span className="relative">
                  <Icon className="h-[22px] w-[22px]" />
                  {item.badge && item.badge > 0 ? (
                    <span className="absolute -right-2 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-1 font-mono text-[10px] font-bold text-white">
                      {item.badge}
                    </span>
                  ) : null}
                </span>
                <span className="truncate max-w-full tracking-tight">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      )}

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Menú">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-xs" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative z-10 flex w-80 max-w-[85vw] flex-col bg-white dark:bg-[#112233] h-full shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
              <div>
                <span className="text-base font-bold text-[#142D43] dark:text-white">INFRACHECK</span>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isAdvanced ? 'Opciones avanzadas activas' : 'Vista simple de celular'}
                </p>
              </div>
              <button
                type="button"
                aria-label="Cerrar menú"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-4">
              {renderNavContent(true)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
