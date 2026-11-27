import React, { useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Database,
  Download,
  FileWarning,
  Lock,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Upload,
} from 'lucide-react';
import { formatBytes } from '../../database/storageHealth';
import { MISSING_REV02_DOCUMENTS } from '../../schemas/forms/catalog';
import {
  type BackupInspectionResult,
  createPortableBackup,
  inspectBackupContent,
  restoreValidatedBackup,
} from '../../services/backups/backupService';
import { triggerBlobDownload } from '../../services/exportDataLoader';
import { useActiveSurvey } from '../../hooks/useActiveSurvey';
import { usePWAStatus } from '../../hooks/usePWAStatus';

export const BackupsPage: React.FC = () => {
  const survey = useActiveSurvey();
  const pwa = usePWAStatus();
  const activeProject = survey?.activeProject;
  const activeVisit = survey?.activeVisit;
  const backups = survey?.backups || [];

  const [scope, setScope] = useState<'completo' | 'proyecto' | 'visita'>('proyecto');
  const [encryptPassword, setEncryptPassword] = useState('');
  const [backupFeedback, setBackupFeedback] = useState<string | null>(null);

  // Restore inspector state
  const [rawBackupText, setRawBackupText] = useState<string | null>(null);
  const [restorePassword, setRestorePassword] = useState('');
  const [inspection, setInspection] = useState<BackupInspectionResult | null>(null);
  const [strategy, setStrategy] = useState<'skip_duplicates' | 'overwrite_matching'>('skip_duplicates');
  const [restoreFeedback, setRestoreFeedback] = useState<string | null>(null);

  const [activeDocTab, setActiveDocTab] = useState<'auditoria_rev02' | 'manual' | 'android' | 'limitaciones'>(
    'auditoria_rev02'
  );

  const handleGenerateBackup = async () => {
    setBackupFeedback(null);
    const effectiveScope =
      scope === 'visita' && !activeVisit
        ? 'completo'
        : scope === 'proyecto' && !activeProject
          ? 'completo'
          : scope;

    const result = await createPortableBackup({
      scope: effectiveScope,
      projectId: activeProject?.id,
      visitId: activeVisit?.id,
      password: encryptPassword,
    });
    triggerBlobDownload(
      new Blob([result.content], { type: 'application/json;charset=utf-8' }),
      result.fileName
    );
    setBackupFeedback(
      `Respaldo ${result.fileName} (${formatBytes(result.sizeBytes)}) generado. SHA-256: ${result.sha256.slice(0, 16)}...`
    );
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawBackupText(text);
    setRestoreFeedback(null);
    const res = await inspectBackupContent(text, restorePassword || undefined);
    setInspection(res);
    e.target.value = '';
  };

  const handleReinspectWithPassword = async () => {
    if (!rawBackupText) return;
    const res = await inspectBackupContent(rawBackupText, restorePassword);
    setInspection(res);
  };

  const handleRestoreConfirmed = async () => {
    if (!inspection?.valid || !inspection.envelope) return;
    const result = await restoreValidatedBackup(inspection.envelope, strategy);
    setRestoreFeedback(
      `Restauración atómica completada: ${result.importedRecords} registros importados y verificados con SHA-256.`
    );
    setInspection(null);
    setRawBackupText(null);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#142D43] dark:text-white">
          Respaldos Portables, Restauración y Documentación Técnica
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Resguardo íntegro de la base de datos local con verificación SHA-256 y cifrado AES-GCM opcional.
        </p>
      </div>

      {/* Offline Health Diagnostic */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#112233]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Database className="h-5 w-5 text-[#27826B]" />
            <div>
              <h2 className="text-base font-semibold text-[#142D43] dark:text-white">
                Verificación real de disponibilidad offline y almacenamiento
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                IndexedDB: {pwa.storageHealth?.indexedDbWorking ? 'Escritura/lectura verificada' : 'Error'} ·
                Service Worker: {pwa.storageHealth?.serviceWorkerReady ? 'Activo' : 'En registro'} ·
                Caché local: {pwa.storageHealth?.cacheReady ? 'Verificada' : 'En preparación'} ·
                Almacenamiento persistente: {pwa.storageHealth?.persisted === 'concedida' ? 'Concedido' : pwa.storageHealth?.persisted || 'Estándar'}
                {pwa.storageHealth?.quotaBytes
                  ? ` · Uso ${formatBytes(pwa.storageHealth.usageBytes || 0)} / ${formatBytes(pwa.storageHealth.quotaBytes)}`
                  : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void pwa.refreshStorageHealth()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-xs font-semibold dark:border-slate-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Probar disponibilidad offline
          </button>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Generate Backup */}
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#112233]">
          <div className="flex items-center gap-2">
            <Archive className="h-5 w-5 text-[#142D43] dark:text-[#60a5fa]" />
            <h2 className="text-base font-semibold">Generar respaldo portable (SHA-256)</h2>
          </div>

          <div>
            <label className="block text-xs font-semibold">Alcance del respaldo</label>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as 'completo' | 'proyecto' | 'visita')}
              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="completo">Base completa del dispositivo (todos los proyectos)</option>
              <option value="proyecto" disabled={!activeProject}>
                Proyecto activo ({activeProject ? activeProject.code : 'sin proyecto'})
              </option>
              <option value="visita" disabled={!activeVisit}>
                Visita activa ({activeVisit ? activeVisit.code : 'sin visita'})
              </option>
            </select>
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold">
              <Lock className="h-3.5 w-3.5" /> Contraseña AES-GCM opcional (PBKDF2 120.000 iter.)
            </label>
            <input
              type="password"
              value={encryptPassword}
              onChange={(e) => setEncryptPassword(e.target.value)}
              placeholder="Dejar vacío para JSON sin cifrado (con SHA-256)"
              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
            />
            {encryptPassword.trim().length > 0 && (
              <p className="mt-1.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                Advertencia: si pierde esta contraseña no existe recuperación remota ni puerta trasera para descifrar el respaldo.
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => void handleGenerateBackup()}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#27826B] px-4 text-sm font-semibold text-white hover:bg-[#1f6b58]"
          >
            <Download className="h-4 w-4" />
            Exportar respaldo portable ahora
          </button>

          {backupFeedback && (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
              {backupFeedback}
            </p>
          )}

          <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
            <h3 className="text-xs font-semibold text-slate-500">Historial reciente ({backups.length})</h3>
            <ul className="mt-1.5 space-y-1 text-xs text-slate-600 dark:text-slate-300">
              {backups.slice(-5).reverse().map((b) => (
                <li key={b.id} className="flex items-center justify-between">
                  <span className="truncate font-mono">{b.fileName}</span>
                  <span className="shrink-0 font-mono text-[11px] text-slate-500">
                    {formatBytes(b.sizeBytes)} · {b.encrypted ? 'AES' : 'SHA'}
                  </span>
                </li>
              ))}
              {backups.length === 0 && <li className="text-slate-500">Aún no se registran respaldos.</li>}
            </ul>
          </div>
        </section>

        {/* Restore Inspector */}
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#112233]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#367395]" />
            <h2 className="text-base font-semibold">Inspector de restauración segura (10 pasos)</h2>
          </div>

          <label className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
            <Upload className="h-4 w-4" />
            Seleccionar archivo .infracheck.json o .infracheck.enc.json
            <input type="file" accept=".json" onChange={handleFileSelected} className="hidden" />
          </label>

          {inspection?.requiresPassword && (
            <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 dark:border-amber-800 dark:bg-amber-950/40">
              <p className="text-xs font-semibold text-amber-950 dark:text-amber-200">{inspection.error}</p>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={restorePassword}
                  onChange={(e) => setRestorePassword(e.target.value)}
                  placeholder="Contraseña de descifrado"
                  className="min-h-[38px] flex-1 rounded border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
                <button
                  type="button"
                  onClick={() => void handleReinspectWithPassword()}
                  className="min-h-[38px] rounded bg-[#142D43] px-3 text-xs font-semibold text-white"
                >
                  Descifrar y verificar
                </button>
              </div>
            </div>
          )}

          {inspection && !inspection.valid && !inspection.requiresPassword && (
            <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-xs font-medium text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
              {inspection.error}
            </div>
          )}

          {inspection?.valid && (
            <div className="space-y-3 rounded-lg border border-emerald-300 bg-emerald-50/70 p-4 text-xs dark:border-emerald-800 dark:bg-emerald-950/30">
              <div className="flex items-center gap-2 font-bold text-[#27826B] dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                Integridad SHA-256 verificada · Esquema v{inspection.dbSchemaVersion}
              </div>
              <p>
                Alcance: <strong>{inspection.scope}</strong> · Creado: {inspection.createdAt.slice(0, 16).replace('T', ' ')}
              </p>
              <div className="grid grid-cols-3 gap-1.5 font-mono text-[11px]">
                {Object.entries(inspection.manifest).map(([k, v]) => (
                  <div key={k} className="rounded bg-white/80 px-2 py-1 dark:bg-slate-900/70">
                    {k}: {v}
                  </div>
                ))}
              </div>
              {(inspection.duplicateProjectIds.length > 0 || inspection.duplicateVisitIds.length > 0) && (
                <p className="text-amber-800 dark:text-amber-300">
                  Colisiones detectadas en este dispositivo: {inspection.duplicateProjectIds.join(', ')} {inspection.duplicateVisitIds.join(', ')}
                </p>
              )}

              <div>
                <label className="block font-semibold">Estrategia de restauración atómica</label>
                <select
                  value={strategy}
                  onChange={(e) => setStrategy(e.target.value as 'skip_duplicates' | 'overwrite_matching')}
                  className="mt-1 min-h-[38px] w-full rounded border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="skip_duplicates">Omitir registros duplicados (conservar locales)</option>
                  <option value="overwrite_matching">Sobrescribir registros coincidentes por UUID</option>
                </select>
              </div>

              <button
                type="button"
                onClick={() => void handleRestoreConfirmed()}
                className="min-h-[42px] w-full rounded-lg bg-[#142D43] px-4 text-xs font-semibold text-white hover:bg-[#1f4261] dark:bg-[#367395]"
              >
                Confirmar e importar respaldo en IndexedDB
              </button>
            </div>
          )}

          {restoreFeedback && (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
              {restoreFeedback}
            </p>
          )}
        </section>
      </div>

      {/* Embedded Audit, Manuals & Android Protocol */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#112233]">
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
          {(
            [
              ['auditoria_rev02', 'Auditoría documental Rev.02'],
              ['manual', 'Manual operativo de campo'],
              ['android', 'Protocolo instalación Android PWA'],
              ['limitaciones', 'Alcance y limitaciones'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveDocTab(id)}
              className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold ${
                activeDocTab === id
                  ? 'bg-[#142D43] text-white dark:bg-[#367395]'
                  : 'border border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {activeDocTab === 'auditoria_rev02' && (
          <div className="mt-4 space-y-3 text-xs">
            <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              <FileWarning className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                Los 5 documentos externos de la Revisión 02 enumerados abajo no fueron adjuntados en el entorno de trabajo. El catálogo de 16 fichas se implementó provisionalmente desde el Prompt Maestro y queda preparado para sustituir textos literales en cuanto se adjunten los archivos reales.
              </p>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-700">
                <tr>
                  <th className="py-2 pr-3">Documento oficial esperado</th>
                  <th className="py-2 pr-3">Estado</th>
                  <th className="py-2 pr-3">Impacto real</th>
                  <th className="py-2">Base provisional adoptada</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {MISSING_REV02_DOCUMENTS.map((doc) => (
                  <tr key={doc.fileName}>
                    <td className="py-2 pr-3 font-mono font-semibold text-[#142D43] dark:text-white">{doc.fileName}</td>
                    <td className="py-2 pr-3 font-semibold text-amber-700 dark:text-amber-400">No adjunto</td>
                    <td className="py-2 pr-3">{doc.impact}</td>
                    <td className="py-2">{doc.provisionalBasis}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeDocTab === 'manual' && (
          <div className="mt-4 space-y-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
            <h3 className="font-bold text-[#142D43] dark:text-white">Flujo operativo en sitio sin conexión</h3>
            <p>1. Antes de salir: verifique en esta pantalla que IndexedDB y Service Worker indiquen &quot;Lista para trabajar sin conexión&quot; y solicite la confirmación de visita.</p>
            <p>2. Fase 1 en campo: cree el Proyecto y la Visita, registre Entrevistas (F-02), Unidades de Inspección, Necesidades (F-03) y Fichas F-04 a F-14, adjuntando fotografías autorizadas sin GPS y croquis CR-###.</p>
            <p>3. Antes de retirarse: abra &quot;Auditoría antes de retirarse&quot;, revise alertas bloqueantes, complete o clasifique pendientes (sitio vs. gabinete), prellene F-16 y descargue un respaldo SHA-256.</p>
            <p>4. Fase 2 en oficina o campo avanzado: apruebe explícitamente la transición a Fase 2, consolide módulos provisionales en M01/M02 preservando códigos originales, ejecute F-15 y exporte el expediente ZIP/PDF/XLSX/DOCX.</p>
          </div>
        )}

        {activeDocTab === 'android' && (
          <div className="mt-4 space-y-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
            <div className="flex items-center gap-2 font-bold text-[#142D43] dark:text-white">
              <Smartphone className="h-4 w-4 text-[#27826B]" />
              Protocolo de instalación y prueba física en Android (Chrome)
            </div>
            <p>1. Sirva la aplicación compilada mediante HTTPS (o localhost por ADB port-forwarding). Las PWAs con Service Worker y cámara requieren contexto seguro.</p>
            <p>2. En Google Chrome para Android, abra la URL y pulse el botón &quot;Instalar aplicación&quot; o menú ⋮ → &quot;Instalar aplicación&quot;.</p>
            <p>3. Con la aplicación abierta, verifique en Panel o Respaldos que el indicador muestre &quot;Lista para trabajar sin conexión&quot;.</p>
            <p>4. Active el Modo Avión en el teléfono, cierre por completo y reabra la app instalada desde el ícono de inicio; cree un registro de prueba, tome una fotografía y confirme su persistencia en IndexedDB tras reiniciar.</p>
          </div>
        )}

        {activeDocTab === 'limitaciones' && (
          <div className="mt-4 space-y-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
            <div className="flex items-center gap-2 font-bold text-[#142D43] dark:text-white">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Limitaciones técnicas y alcance metodológico
            </div>
            <p>• Esta herramienta apoya el relevamiento técnico y diagnóstico preliminar; NO reemplaza cálculo estructural, ensayos destructivos/no destructivos, planos CAD/topográficos ni certificaciones profesionales.</p>
            <p>• Si el navegador elimina datos del sitio manualmente o está en modo incógnito, los datos locales se pierden; realice respaldos portables frecuentes.</p>
            <p>• Los pesos de priorización F-15 y las definiciones de severidad F-14 usan valores metodológicos por defecto mientras no se adjunten los 5 PDFs/XLSX de la Revisión 02.</p>
          </div>
        )}
      </section>
    </div>
  );
};
