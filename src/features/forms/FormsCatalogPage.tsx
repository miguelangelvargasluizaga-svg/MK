import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText, Plus, Search } from 'lucide-react';
import { useActiveSurvey } from '../../hooks/useActiveSurvey';
import { MASTER_CATALOG_VERSION, MASTER_FORM_CATALOG } from '../../schemas/forms/catalog';

export const FormsCatalogPage: React.FC = () => {
  const survey = useActiveSurvey();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [phaseFilter, setPhaseFilter] = useState<'todas' | 'fase_1' | 'fase_2'>('todas');

  const responses = (survey?.formResponses || []).filter((r) => !r.archived);

  const filteredForms = MASTER_FORM_CATALOG.filter((f) => {
    const matchesSearch =
      f.formId.toLowerCase().includes(search.toLowerCase()) ||
      f.officialName.toLowerCase().includes(search.toLowerCase());
    const matchesPhase =
      phaseFilter === 'todas' || f.phaseScope === 'ambas' || f.phaseScope === phaseFilter;
    return matchesSearch && matchesPhase;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#142D43] dark:text-white">
            Catálogo Maestro de las 16 Fichas Técnicas
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Acceso libre directo a cualquier ficha · Revisión {MASTER_CATALOG_VERSION}.
          </p>
        </div>
      </div>

      {/* Search & Phase Filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar ficha por código o nombre (F-04, patologías...)"
            className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </div>
        <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800">
          {[
            { id: 'todas', label: 'Todas' },
            { id: 'fase_1', label: 'Fase 1 (Campo)' },
            { id: 'fase_2', label: 'Fase 2 (Gabinete)' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPhaseFilter(tab.id as typeof phaseFilter)}
              className={`min-h-[36px] rounded-md px-3 text-xs font-semibold transition-colors ${
                phaseFilter === tab.id
                  ? 'bg-white text-[#142D43] shadow-sm dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Grid of 16 forms */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {filteredForms.map((form) => {
          const formRecords = responses.filter((r) => r.formId === form.formId);
          return (
            <div
              key={form.formId}
              className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col justify-between gap-4 dark:border-slate-800 dark:bg-[#112233]"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-bold text-[#367395]">{form.formId}</span>
                    <h2 className="text-base font-semibold text-[#142D43] dark:text-white">
                      {form.shortTitle}
                    </h2>
                  </div>
                  <span className="font-mono text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                    {formRecords.length} reg.
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  {form.repeatDescription}
                </p>

                {formRecords.length > 0 && (
                  <ul className="mt-3 space-y-1.5 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                    {formRecords.map((rec) => (
                      <li key={rec.id} className="flex items-center justify-between gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => navigate(`/fichas/${form.formId}?responseId=${rec.id}`)}
                          className="font-mono font-semibold text-[#367395] hover:underline truncate"
                        >
                          {rec.code}
                        </button>
                        <span className="text-slate-500 dark:text-slate-400">
                          {rec.status.replace(/_/g, ' ')} · {rec.updatedAt.slice(0, 10)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-slate-500">
                  {form.fields.length} campos configurados
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (form.repeatRule === 'una_por_visita' && formRecords.length > 0) {
                      navigate(`/fichas/${form.formId}?responseId=${formRecords[0].id}`);
                    } else {
                      navigate(`/fichas/${form.formId}?new=1`);
                    }
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#142D43] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1f4261] dark:bg-[#367395]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {form.repeatRule === 'una_por_visita' && formRecords.length > 0
                    ? `Abrir ${form.formId}`
                    : `Nueva ${form.formId}`}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Specialized modules notice */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600 flex items-center gap-2.5 dark:border-slate-800 dark:bg-[#112233] dark:text-slate-300">
        <FileText className="h-4 w-4 shrink-0 text-[#367395]" />
        <span>
          Nota: Además del llenado estándar aquí, F-12 dispone de módulo de Cámara/Privacidad, F-13 de Calculadora/Croquis, F-14 de Matriz 5×5 interactiva, F-15 de Matriz Ponderada y F-16 de Auditoría de Cierre.
        </span>
      </div>
    </div>
  );
};
