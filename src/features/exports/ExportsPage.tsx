import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Download,
  FileSpreadsheet,
  FileText,
  FolderArchive,
  XCircle,
} from 'lucide-react';
import { db } from '../../database/db';
import { formatBytes } from '../../database/storageHealth';
import { generateUuid } from '../../domain/models/coding';
import { loadProjectExportBundle, triggerBlobDownload } from '../../services/exportDataLoader';
import { generateExcelWorkbook, generateSafeCsv } from '../../services/excel/excelExportService';
import { type PdfExportKind, generatePdfBlob } from '../../services/pdf/pdfExportService';
import { type WordExportKind, generateWordDocx } from '../../services/word/wordExportService';
import {
  type ZipExportOptions,
  estimateZipSizeBytes,
  generateExpedienteZip,
} from '../../services/zip/zipExportService';
import { useActiveSurvey } from '../../hooks/useActiveSurvey';

export const ExportsPage: React.FC = () => {
  const survey = useActiveSurvey();
  const activeProject = survey?.activeProject;
  const visits = (survey?.visits || []).filter((v) => !v.archived);
  const units = (survey?.units || []).filter((u) => !u.archived);
  const needs = (survey?.needs || []).filter((n) => !n.archived);
  const confirmedModules = (survey?.confirmedModules || []).filter((m) => !m.archived);
  const formResponses = (survey?.formResponses || []).filter((f) => !f.archived);

  const [scopeVisitId, setScopeVisitId] = useState<string>('');
  const [scopeUnitId, setScopeUnitId] = useState<string>('');
  const [scopeNeedId, setScopeNeedId] = useState<string>('');
  const [scopeModuleId, setScopeModuleId] = useState<string>('');
  const [privacyConfirmed, setPrivacyConfirmed] = useState(false);

  const [paperSize, setPaperSize] = useState<'letter' | 'a4'>(survey?.config?.pdfPaperSize || 'letter');
  const [pdfKind, setPdfKind] = useState<PdfExportKind>('consolidado_general');
  const [singleFormId, setSingleFormId] = useState<string>('');
  const [csvDelimiter, setCsvDelimiter] = useState<',' | ';'>(survey?.config?.csvDelimiter || ';');
  const [wordKind, setWordKind] = useState<WordExportKind>('consolidado_general');

  // ZIP options
  const [zipOpts, setZipOpts] = useState<ZipExportOptions>({
    paperSize: 'letter',
    includePdf: true,
    includeExcel: true,
    includeWord: true,
    includePhotos: true,
    includeSketches: true,
    includePending: true,
    includeBackup: true,
    organizeByConfirmedModules: true,
    backupPassword: '',
  });
  const [estimatedZipBytes, setEstimatedZipBytes] = useState<number | null>(null);
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const abortCtrlRef = useRef<AbortController | null>(null);

  const buildBundle = async () => {
    if (!activeProject) throw new Error('Sin proyecto activo');
    return loadProjectExportBundle(activeProject.id, scopeVisitId || null, {
      unitId: scopeUnitId || null,
      needId: scopeNeedId || null,
      moduleId: scopeModuleId || null,
    });
  };

  const logExport = async (
    format: 'pdf' | 'xlsx_libro' | 'xlsx_consolidado' | 'csv' | 'docx' | 'zip',
    fileName: string,
    recordCount: number
  ) => {
    if (!activeProject) return;
    await db.exportsLog.add({
      id: generateUuid(),
      createdAt: new Date().toISOString(),
      projectId: activeProject.id,
      visitId: scopeVisitId || null,
      format,
      fileName,
      recordCount,
    });
  };

  const ensurePrivacyConfirmed = () => {
    if (!privacyConfirmed) {
      setStatusMessage('Confirme primero que el expediente no incluye personas no autorizadas ni zonas restringidas.');
      return false;
    }
    return true;
  };

  const handleExportPdf = async () => {
    if (!ensurePrivacyConfirmed()) return;
    setBusyMessage('Generando PDF vectorial offline...');
    setStatusMessage(null);
    try {
      const bundle = await buildBundle();
      const singleForm =
        pdfKind === 'ficha_individual'
          ? bundle.formResponses.find((f) => f.id === singleFormId) || bundle.formResponses[0]
          : undefined;
      if (pdfKind === 'ficha_individual' && !singleForm) {
        setStatusMessage('No hay fichas disponibles en el alcance seleccionado.');
        return;
      }
      const { blob, fileName } = await generatePdfBlob(bundle, {
        paperSize,
        kind: pdfKind,
        singleForm,
      });
      triggerBlobDownload(blob, fileName);
      await logExport('pdf', fileName, bundle.formResponses.length);
      setStatusMessage(`PDF generado y descargado: ${fileName}`);
    } finally {
      setBusyMessage(null);
    }
  };

  const handleExportExcel = async (mode: 'modalidad_a' | 'modalidad_b') => {
    if (!ensurePrivacyConfirmed()) return;
    setBusyMessage(`Generando libro Excel (${mode === 'modalidad_a' ? 'Modalidad A' : 'Modalidad B'})...`);
    setStatusMessage(null);
    try {
      const bundle = await buildBundle();
      const { blob, fileName } = await generateExcelWorkbook(bundle, mode);
      triggerBlobDownload(blob, fileName);
      await logExport(mode === 'modalidad_a' ? 'xlsx_libro' : 'xlsx_consolidado', fileName, bundle.formResponses.length);
      setStatusMessage(`Archivo Excel editable descargado: ${fileName}`);
    } finally {
      setBusyMessage(null);
    }
  };

  const handleExportCsv = async () => {
    if (!ensurePrivacyConfirmed()) return;
    setBusyMessage('Generando CSV UTF-8 con protección contra inyección de fórmulas...');
    try {
      const bundle = await buildBundle();
      const { blob, fileName } = generateSafeCsv(bundle, csvDelimiter);
      triggerBlobDownload(blob, fileName);
      await logExport('csv', fileName, bundle.formResponses.length);
      setStatusMessage(`CSV seguro descargado: ${fileName}`);
    } finally {
      setBusyMessage(null);
    }
  };

  const handleExportWord = async () => {
    if (!ensurePrivacyConfirmed()) return;
    setBusyMessage('Generando documento editable Word (.docx)...');
    try {
      const bundle = await buildBundle();
      const singleForm =
        wordKind === 'ficha_individual'
          ? bundle.formResponses.find((f) => f.id === singleFormId) || bundle.formResponses[0]
          : undefined;
      const { blob, fileName } = await generateWordDocx(bundle, wordKind, singleForm);
      triggerBlobDownload(blob, fileName);
      await logExport('docx', fileName, bundle.formResponses.length);
      setStatusMessage(`Documento Word editable descargado: ${fileName}`);
    } finally {
      setBusyMessage(null);
    }
  };

  const handleEstimateZip = async () => {
    const bundle = await buildBundle();
    const est = estimateZipSizeBytes(bundle, { ...zipOpts, paperSize });
    setEstimatedZipBytes(est);
  };

  const handleExportZip = async () => {
    if (!ensurePrivacyConfirmed()) return;
    const ctrl = new AbortController();
    abortCtrlRef.current = ctrl;
    setBusyMessage('Empaquetando expediente completo en ZIP (12 carpetas)...');
    setStatusMessage(null);
    try {
      const bundle = await buildBundle();
      const { blob, fileName } = await generateExpedienteZip(bundle, { ...zipOpts, paperSize }, ctrl.signal);
      triggerBlobDownload(blob, fileName);
      await logExport('zip', fileName, bundle.formResponses.length + bundle.photographs.length);
      setStatusMessage(`Expediente ZIP generado (${formatBytes(blob.size)}): ${fileName}`);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Error generando el ZIP.');
    } finally {
      abortCtrlRef.current = null;
      setBusyMessage(null);
    }
  };

  const activeScopeSummary = useMemo(() => {
    return `${scopeVisitId ? '1 visita seleccionada' : 'Todas las visitas'} · ${formResponses.length} fichas visibles en visita activa`;
  }, [scopeVisitId, formResponses.length]);

  if (!activeProject) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#112233]">
        <h1 className="text-xl font-bold">Exportar Expediente de Relevamiento</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Seleccione o cree un proyecto antes de exportar documentos.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#142D43] dark:text-white">
          Exportar Expediente de Relevamiento (100% Offline)
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Generación local en PDF, Excel (.xlsx) con fórmulas activas, CSV protegido, Word editable (.docx) y paquete ZIP completo.
        </p>
      </div>

      {/* Scope Filters & Mandatory Privacy Check */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#112233]">
        <h2 className="text-base font-semibold text-[#142D43] dark:text-white">
          1. Alcance de exportación y validación previa ({activeScopeSummary})
        </h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <select
            aria-label="Filtrar por visita"
            value={scopeVisitId}
            onChange={(e) => setScopeVisitId(e.target.value)}
            className="min-h-[40px] rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="">Todo el proyecto ({visits.length} visitas)</option>
            {visits.map((v) => (
              <option key={v.id} value={v.id}>
                {v.code} — {v.title}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por unidad"
            value={scopeUnitId}
            onChange={(e) => setScopeUnitId(e.target.value)}
            className="min-h-[40px] rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="">Todas las unidades ({units.length})</option>
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.code} — {u.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por necesidad"
            value={scopeNeedId}
            onChange={(e) => setScopeNeedId(e.target.value)}
            className="min-h-[40px] rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="">Todas las necesidades ({needs.length})</option>
            {needs.map((n) => (
              <option key={n.id} value={n.id}>
                {n.code} — {n.title}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por módulo confirmado"
            value={scopeModuleId}
            onChange={(e) => setScopeModuleId(e.target.value)}
            className="min-h-[40px] rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="">Todos los módulos ({confirmedModules.length})</option>
            {confirmedModules.map((m) => (
              <option key={m.id} value={m.id}>
                {m.code} — {m.name}
              </option>
            ))}
          </select>
        </div>

        <label className="mt-4 flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs font-medium text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <input
            type="checkbox"
            checked={privacyConfirmed}
            onChange={(e) => setPrivacyConfirmed(e.target.checked)}
            className="mt-0.5 h-4 w-4"
          />
          <span>
            Confirmo antes de exportar que los archivos y fotografías corresponden únicamente a infraestructura autorizada y no incluyen rostros no autorizados, datos personales sensibles ni zonas restringidas.
          </span>
        </label>
      </section>

      {busyMessage && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-sky-300 bg-sky-50 px-4 py-3 text-xs font-semibold text-sky-950 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200">
          <span>{busyMessage}</span>
          {abortCtrlRef.current && (
            <button
              type="button"
              onClick={() => abortCtrlRef.current?.abort()}
              className="inline-flex items-center gap-1 rounded bg-red-600 px-3 py-1.5 text-white"
            >
              <XCircle className="h-3.5 w-3.5" /> Cancelar
            </button>
          )}
        </div>
      )}

      {statusMessage && (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          {statusMessage}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* PDF Card */}
        <section className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#112233]">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-[#142D43] dark:text-[#60a5fa]" />
              <h2 className="text-base font-semibold">Informes en PDF</h2>
            </div>

            <div>
              <label className="block text-xs font-semibold">Tipo de informe PDF</label>
              <select
                value={pdfKind}
                onChange={(e) => setPdfKind(e.target.value as PdfExportKind)}
                className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="consolidado_general">Consolidado general completo</option>
                <option value="ficha_individual">Ficha técnica individual</option>
                <option value="registro_fotografico">Registro fotográfico técnico</option>
                <option value="croquis">Croquis técnicos</option>
                <option value="matriz_riesgos">Matriz de riesgos F-14</option>
                <option value="matriz_priorizacion">Matriz de priorización F-15</option>
                <option value="informe_pendientes">Informe de pendientes</option>
                <option value="informe_auditoria">Informe de auditoría</option>
              </select>
            </div>

            {pdfKind === 'ficha_individual' && formResponses.length > 0 && (
              <select
                aria-label="Ficha individual"
                value={singleFormId}
                onChange={(e) => setSingleFormId(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-slate-300 px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
              >
                {formResponses.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.code} — {f.title}
                  </option>
                ))}
              </select>
            )}

            <div>
              <label className="block text-xs font-semibold">Tamaño de papel</label>
              <select
                value={paperSize}
                onChange={(e) => setPaperSize(e.target.value as 'letter' | 'a4')}
                className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="letter">Carta (Letter)</option>
                <option value="a4">A4</option>
              </select>
            </div>
          </div>

          <button
            type="button"
            disabled={Boolean(busyMessage)}
            onClick={() => void handleExportPdf()}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[#142D43] px-4 text-xs font-semibold text-white hover:bg-[#1f4261] disabled:opacity-50 dark:bg-[#367395]"
          >
            <Download className="h-4 w-4" />
            Descargar PDF
          </button>
        </section>

        {/* Excel & CSV Card */}
        <section className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#112233]">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="h-5 w-5 text-[#27826B]" />
              <h2 className="text-base font-semibold">Excel (.xlsx) y CSV Seguro</h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Modalidad A crea una hoja por cada ficha F-01 a F-16. Modalidad B crea la base consolidada con fórmulas activas para F-14 y F-15.
            </p>
            <div>
              <label className="block text-xs font-semibold">Separador CSV</label>
              <select
                value={csvDelimiter}
                onChange={(e) => setCsvDelimiter(e.target.value as ',' | ';')}
                className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
              >
                <option value=";">Punto y coma (;) — Excel en español</option>
                <option value=",">Coma (,) — Estándar internacional</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              disabled={Boolean(busyMessage)}
              onClick={() => void handleExportExcel('modalidad_a')}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-[#27826B] px-3 text-xs font-semibold text-white hover:bg-[#1f6b58]"
            >
              <Download className="h-4 w-4" />
              Excel Modalidad A (Libro de 16 fichas)
            </button>
            <button
              type="button"
              disabled={Boolean(busyMessage)}
              onClick={() => void handleExportExcel('modalidad_b')}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-[#367395] px-3 text-xs font-semibold text-white hover:bg-[#2a5c78]"
            >
              <Download className="h-4 w-4" />
              Excel Modalidad B (Consolidado + fórmulas)
            </button>
            <button
              type="button"
              disabled={Boolean(busyMessage)}
              onClick={() => void handleExportCsv()}
              className="inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 text-xs font-semibold dark:border-slate-700"
            >
              Descargar CSV UTF-8 seguro
            </button>
          </div>
        </section>

        {/* Word DOCX Card */}
        <section className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#112233]">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-[#367395]" />
              <h2 className="text-base font-semibold">Word Editable (.docx)</h2>
            </div>
            <div>
              <label className="block text-xs font-semibold">Plantilla de documento Word</label>
              <select
                value={wordKind}
                onChange={(e) => setWordKind(e.target.value as WordExportKind)}
                className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="consolidado_general">Consolidado general completo</option>
                <option value="informe_relevamiento">Informe general de relevamiento</option>
                <option value="diagnostico_preliminar">Informe técnico de diagnóstico preliminar</option>
                <option value="registro_fotografico">Informe de registro fotográfico</option>
                <option value="inventario_hallazgos">Inventario de hallazgos y necesidades</option>
                <option value="informe_pendientes">Informe de pendientes</option>
                <option value="ficha_individual">Ficha técnica individual</option>
              </select>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Incluye tablas nativas editables, encabezados de proyecto y fotografías autorizadas incrustadas.
            </p>
          </div>

          <button
            type="button"
            disabled={Boolean(busyMessage)}
            onClick={() => void handleExportWord()}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[#142D43] px-4 text-xs font-semibold text-white hover:bg-[#1f4261] dark:bg-[#367395]"
          >
            <Download className="h-4 w-4" />
            Descargar Word (.docx)
          </button>
        </section>
      </div>

      {/* Massive 12-Folder ZIP Packager */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#112233]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <FolderArchive className="h-5 w-5 text-[#142D43] dark:text-[#60a5fa]" />
            <h2 className="text-base font-semibold">
              Paquete Masivo del Expediente en ZIP (12 carpetas estructuradas)
            </h2>
          </div>
          {estimatedZipBytes !== null && (
            <span className="font-mono text-xs font-semibold text-[#367395]">
              Peso estimado: {formatBytes(estimatedZipBytes)}
            </span>
          )}
        </div>

        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          {(
            [
              ['includePdf', 'Incluir formularios e informes PDF'],
              ['includeExcel', 'Incluir libros Excel (A y B) y CSV'],
              ['includeWord', 'Incluir informes Word (.docx)'],
              ['includePhotos', 'Incluir fotografías originales y PDF'],
              ['includeSketches', 'Incluir croquis SVG, PNG y JSON'],
              ['includePending', 'Incluir informe de pendientes'],
              ['includeBackup', 'Incluir respaldo portable JSON/SHA-256'],
              ['organizeByConfirmedModules', 'Subcarpetas por Módulos Confirmados'],
            ] as Array<[keyof ZipExportOptions, string]>
          ).map(([key, label]) => (
            <label key={key} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={Boolean(zipOpts[key])}
                onChange={(e) => setZipOpts((prev) => ({ ...prev, [key]: e.target.checked }))}
                className="h-4 w-4"
              />
              <span>{label}</span>
            </label>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          {zipOpts.includeBackup && (
            <input
              type="password"
              value={zipOpts.backupPassword || ''}
              onChange={(e) => setZipOpts((prev) => ({ ...prev, backupPassword: e.target.value }))}
              placeholder="Contraseña AES-GCM opcional para el respaldo dentro del ZIP"
              className="min-h-[40px] w-80 rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
            />
          )}
          <button
            type="button"
            onClick={() => void handleEstimateZip()}
            className="min-h-[40px] rounded-lg border border-slate-300 px-3.5 text-xs font-semibold dark:border-slate-700"
          >
            Calcular tamaño aproximado
          </button>
          <button
            type="button"
            disabled={Boolean(busyMessage)}
            onClick={() => void handleExportZip()}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#27826B] px-5 text-xs font-semibold text-white hover:bg-[#1f6b58] disabled:opacity-50"
          >
            <Archive className="h-4 w-4" />
            Generar y descargar ZIP completo
          </button>
        </div>

        <p className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          Cancelar un paquete ZIP aborta únicamente el empaquetado temporal sin alterar ni borrar registros de IndexedDB.
        </p>
      </section>
    </div>
  );
};
