import React, { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { initializeDatabaseDefaults } from './database/db';
import { AuditPage } from './features/audit/AuditPage';
import { BackupsPage } from './features/backups/BackupsPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { ExportsPage } from './features/exports/ExportsPage';
import { FormsCatalogPage } from './features/forms/FormsCatalogPage';
import { SmartFormRunner } from './features/forms/SmartFormRunner';
import { GuidedInspectionPage } from './features/inspections/GuidedInspectionPage';
import { UnitsNeedsPage } from './features/inspections/UnitsNeedsPage';
import { MeasurementsPage } from './features/measurements/MeasurementsPage';
import { PendingTasksPage } from './features/pending/PendingTasksPage';
import { PhotographsPage } from './features/photographs/PhotographsPage';
import { PrioritizationPage } from './features/prioritization/PrioritizationPage';
import { ProjectsVisitsPage } from './features/projects/ProjectsVisitsPage';
import { RisksPage } from './features/risks/RisksPage';
import { SketchEditorPage } from './features/sketches/SketchEditorPage';

export default function App() {
  const [dbReady, setDbReady] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);

  useEffect(() => {
    initializeDatabaseDefaults()
      .then(() => setDbReady(true))
      .catch((err) => {
        setDbError(err instanceof Error ? err.message : 'Error inicializando IndexedDB.');
        setDbReady(true);
      });
  }, []);

  if (!dbReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F3F5F7] text-[#142D43] dark:bg-[#0B1622] dark:text-slate-100">
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-5 text-sm font-medium shadow-sm dark:border-slate-800 dark:bg-[#112233]">
          Iniciando base de datos local IndexedDB de INFRACHECK...
        </div>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <AppShell>
        {dbError && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-red-300 bg-red-50 p-4 text-xs font-medium text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
          >
            Error al abrir la base de datos local: {dbError}
          </div>
        )}
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/proyectos" element={<ProjectsVisitsPage />} />
          <Route path="/relevamiento-guiado" element={<GuidedInspectionPage />} />
          <Route path="/unidades" element={<UnitsNeedsPage />} />
          <Route path="/fichas" element={<FormsCatalogPage />} />
          <Route path="/fichas/:formId" element={<SmartFormRunner />} />
          <Route path="/fotografias" element={<PhotographsPage />} />
          <Route path="/mediciones" element={<MeasurementsPage />} />
          <Route path="/croquis" element={<SketchEditorPage />} />
          <Route path="/riesgos" element={<RisksPage />} />
          <Route path="/priorizacion" element={<PrioritizationPage />} />
          <Route path="/pendientes" element={<PendingTasksPage />} />
          <Route path="/auditoria" element={<AuditPage />} />
          <Route path="/exportar" element={<ExportsPage />} />
          <Route path="/respaldos" element={<BackupsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
    </BrowserRouter>
  );
}
