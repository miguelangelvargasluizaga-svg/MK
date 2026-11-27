import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Layers, MessageSquare, Plus } from 'lucide-react';
import {
  createFinding,
  createInspectionUnit,
  createInterview,
  createNeed,
} from '../../database/repositories/surveyRepository';
import type { ComponentCivilType, FindingEntity } from '../../domain/models/types';
import { useActiveSurvey } from '../../hooks/useActiveSurvey';

export const UnitsNeedsPage: React.FC = () => {
  const survey = useActiveSurvey();
  const navigate = useNavigate();
  const activeProject = survey?.activeProject || null;
  const activeVisit = survey?.activeVisit || null;

  const [tab, setTab] = useState<'unidades' | 'necesidades' | 'hallazgos' | 'entrevistas'>('unidades');

  const [uName, setUName] = useState('');
  const [uLoc, setULoc] = useState('');
  const [uType, setUType] = useState<ComponentCivilType>('ambiente_interior');

  const [nTitle, setNTitle] = useState('');
  const [nProblem, setNProblem] = useState('');
  const [nSource, setNSource] = useState('');
  const [nOutcome, setNOutcome] = useState('');
  const [nUnitId, setNUnitId] = useState('');

  const [hTitle, setHTitle] = useState('');
  const [hDesc, setHDesc] = useState('');
  const [hCat, setHCat] = useState<FindingEntity['category']>('humedad_patologia');
  const [hUnitId, setHUnitId] = useState('');
  const [hNeedId, setHNeedId] = useState('');

  const [eRole, setERole] = useState('');
  const [eDecl, setEDecl] = useState('');
  const [eObs, setEObs] = useState('');
  const [eVer, setEVer] = useState('');

  if (!activeProject || !activeVisit) {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50 p-6 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-100">
        <p className="font-semibold">Seleccione o cree un proyecto y una visita activa primero.</p>
        <button type="button" onClick={() => navigate('/proyectos')} className="mt-3 min-h-[42px] rounded-lg bg-[#142D43] px-4 text-xs font-semibold text-white">
          Ir a Proyectos y Visitas
        </button>
      </div>
    );
  }

  const units = (survey?.units || []).filter((u) => !u.archived);
  const needs = (survey?.needs || []).filter((n) => !n.archived);
  const findings = (survey?.findings || []).filter((f) => !f.archived);
  const interviews = (survey?.interviews || []).filter((i) => !i.archived);
  const formResponses = (survey?.formResponses || []).filter((r) => !r.archived);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#142D43] dark:text-white">
          Unidades, Necesidades, Hallazgos y Entrevistas
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Flujo trazable: Unidad (U-###) → Necesidad (N-###) → Hallazgo (H-###) → Entrevista (ENT-###).
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5 dark:border-slate-800 dark:bg-[#112233]">
        {[
          { id: 'unidades', label: `Unidades (${units.length})` },
          { id: 'necesidades', label: `Necesidades (${needs.length})` },
          { id: 'hallazgos', label: `Hallazgos (${findings.length})` },
          { id: 'entrevistas', label: `Entrevistas (${interviews.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`min-h-[40px] rounded-lg px-3.5 text-xs font-semibold transition-colors ${
              tab === t.id
                ? 'bg-[#142D43] text-white dark:bg-[#367395]'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'unidades' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!uName.trim()) return;
              await createInspectionUnit({
                projectId: activeProject.id,
                visitId: activeVisit.id,
                name: uName,
                componentTypes: [uType],
                locationSummary: uLoc,
                authorizedScopeConfirmed: true,
              });
              setUName('');
              setULoc('');
            }}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 dark:border-slate-800 dark:bg-[#112233]"
          >
            <h2 className="text-base font-semibold flex items-center gap-2">
              <Layers className="h-4 w-4 text-[#367395]" /> Nueva Unidad de Inspección (U-###)
            </h2>
            <input required value={uName} onChange={(e) => setUName(e.target.value)} placeholder="Nombre del ambiente o sector civil *" className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900" />
            <input value={uLoc} onChange={(e) => setULoc(e.target.value)} placeholder="Ubicación referencial" className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900" />
            <select value={uType} onChange={(e) => setUType(e.target.value as ComponentCivilType)} className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900">
              <option value="ambiente_interior">Ambiente interior</option>
              <option value="edificacion_existente">Edificación existente</option>
              <option value="elemento_estructural">Elemento estructural</option>
              <option value="instalacion_hidrosanitaria">Instalación hidrosanitaria</option>
              <option value="instalacion_electrica">Instalación eléctrica</option>
              <option value="instalacion_gas">Instalación de gas</option>
              <option value="obra_exterior">Obra exterior</option>
              <option value="necesidad_ampliacion">Necesidad de ampliación</option>
              <option value="necesidad_construccion_nueva">Necesidad de construcción nueva</option>
            </select>
            <button type="submit" className="min-h-[44px] w-full rounded-lg bg-[#142D43] text-sm font-semibold text-white">Crear Unidad</button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2.5 dark:border-slate-800 dark:bg-[#112233]">
            {units.length === 0 ? <p className="text-sm text-slate-500">Sin unidades aún.</p> : units.map((u) => (
              <div key={u.id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700 flex justify-between items-center gap-2">
                <div>
                  <span className="font-mono text-xs font-bold text-[#367395]">{u.code}</span>
                  <p className="text-sm font-semibold">{u.name}</p>
                  <p className="text-xs text-slate-500">{u.componentTypes.join(', ')}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const existingF04 = formResponses.find((r) => r.formId === 'F-04' && r.unitId === u.id);
                    navigate(
                      existingF04
                        ? `/fichas/F-04?responseId=${existingF04.id}&unitId=${u.id}`
                        : `/fichas/F-04?unitId=${u.id}`
                    );
                  }}
                  className="min-h-[36px] rounded-lg border border-slate-300 px-3 text-xs font-semibold"
                >
                  Abrir F-04
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'necesidades' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!nTitle.trim()) return;
              await createNeed({
                projectId: activeProject.id,
                visitId: activeVisit.id,
                unitId: nUnitId || null,
                title: nTitle,
                problemSummary: nProblem || nTitle,
                source: nSource || 'Inspección directa',
                desiredOutcome: nOutcome || 'Operación segura y funcional',
              });
              setNTitle('');
              setNProblem('');
              setNSource('');
              setNOutcome('');
            }}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 dark:border-slate-800 dark:bg-[#112233]"
          >
            <h2 className="text-base font-semibold flex items-center gap-2">
              <Plus className="h-4 w-4 text-[#27826B]" /> Nueva Necesidad (N-###)
            </h2>
            <select value={nUnitId} onChange={(e) => setNUnitId(e.target.value)} className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900">
              <option value="">(General del proyecto/visita)</option>
              {units.map((u) => <option key={u.id} value={u.id}>{u.code} — {u.name}</option>)}
            </select>
            <input required value={nTitle} onChange={(e) => setNTitle(e.target.value)} placeholder="Título breve de la necesidad *" className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900" />
            <textarea rows={2} value={nProblem} onChange={(e) => setNProblem(e.target.value)} placeholder="Problema observado y afectación" className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-900" />
            <input required value={nSource} onChange={(e) => setNSource(e.target.value)} placeholder="Fuente de información (ej. Inspección directa / ENT-001) *" className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900" />
            <input value={nOutcome} onChange={(e) => setNOutcome(e.target.value)} placeholder="Resultado funcional deseado" className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900" />
            <button type="submit" className="min-h-[44px] w-full rounded-lg bg-[#27826B] text-sm font-semibold text-white">Registrar Necesidad</button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2.5 dark:border-slate-800 dark:bg-[#112233]">
            {needs.length === 0 ? <p className="text-sm text-slate-500">Sin necesidades aún.</p> : needs.map((n) => (
              <div key={n.id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700 flex justify-between items-center gap-2">
                <div>
                  <span className="font-mono text-xs font-bold text-[#27826B]">{n.code}</span>
                  <p className="text-sm font-semibold">{n.title}</p>
                  <p className="text-xs text-slate-500">Fuente: {n.source || 'Sin fuente'}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const existingF03 = formResponses.find((r) => r.formId === 'F-03' && r.needId === n.id);
                    navigate(
                      existingF03
                        ? `/fichas/F-03?responseId=${existingF03.id}&needId=${n.id}`
                        : `/fichas/F-03?needId=${n.id}`
                    );
                  }}
                  className="min-h-[36px] rounded-lg border border-slate-300 px-3 text-xs font-semibold"
                >
                  Ficha F-03
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'hallazgos' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!hTitle.trim() || !hDesc.trim()) return;
              await createFinding({
                projectId: activeProject.id,
                visitId: activeVisit.id,
                unitId: hUnitId || null,
                needId: hNeedId || null,
                title: hTitle,
                description: hDesc,
                category: hCat,
                confirmedCause: false,
                hasEvidence: false,
              });
              setHTitle('');
              setHDesc('');
            }}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 dark:border-slate-800 dark:bg-[#112233]"
          >
            <h2 className="text-base font-semibold flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600" /> Nuevo Hallazgo (H-###)
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <select value={hUnitId} onChange={(e) => setHUnitId(e.target.value)} className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900">
                <option value="">Unidad (opcional)</option>
                {units.map((u) => <option key={u.id} value={u.id}>{u.code} — {u.name}</option>)}
              </select>
              <select value={hNeedId} onChange={(e) => setHNeedId(e.target.value)} className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900">
                <option value="">Necesidad (opcional)</option>
                {needs.map((n) => <option key={n.id} value={n.id}>{n.code} — {n.title}</option>)}
              </select>
            </div>
            <select value={hCat} onChange={(e) => setHCat(e.target.value as typeof hCat)} className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900">
              <option value="humedad_patologia">Humedad / Patología (activa F-06)</option>
              <option value="estructural">Estructural (activa F-05)</option>
              <option value="hidrosanitario">Hidrosanitario (activa F-07)</option>
              <option value="electrico">Eléctrico (activa F-08)</option>
              <option value="gas">Gas (activa F-09)</option>
              <option value="obra_exterior">Obra exterior (activa F-10)</option>
              <option value="seguridad_riesgo">Riesgo / Peligro (activa F-14)</option>
            </select>
            <input required value={hTitle} onChange={(e) => setHTitle(e.target.value)} placeholder="Título del hallazgo *" className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900" />
            <textarea required rows={3} value={hDesc} onChange={(e) => setHDesc(e.target.value)} placeholder="Descripción técnica observable *" className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-900" />
            <button type="submit" className="min-h-[44px] w-full rounded-lg bg-[#142D43] text-sm font-semibold text-white">Registrar Hallazgo</button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2.5 dark:border-slate-800 dark:bg-[#112233]">
            {findings.length === 0 ? <p className="text-sm text-slate-500">Sin hallazgos aún.</p> : findings.map((h) => (
              <div key={h.id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                <div className="flex justify-between text-xs">
                  <span className="font-mono font-bold text-[#367395]">{h.code}</span>
                  <span className="text-slate-500">{h.category.replace('_', ' ')}</span>
                </div>
                <p className="text-sm font-semibold mt-0.5">{h.title}</p>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{h.description}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'entrevistas' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!eRole.trim()) return;
              await createInterview({
                projectId: activeProject.id,
                visitId: activeVisit.id,
                roleTitle: eRole,
                declaredInfo: eDecl,
                observedInfo: eObs,
                verifiedInfo: eVer,
              });
              setERole('');
              setEDecl('');
              setEObs('');
              setEVer('');
            }}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 dark:border-slate-800 dark:bg-[#112233]"
          >
            <h2 className="text-base font-semibold flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-[#367395]" /> Nueva Entrevista (ENT-###)
            </h2>
            <input required value={eRole} onChange={(e) => setERole(e.target.value)} placeholder="Cargo del entrevistado (no PII innecesaria) *" className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900" />
            <textarea rows={2} value={eDecl} onChange={(e) => setEDecl(e.target.value)} placeholder="Información declarada por el entrevistado" className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-900" />
            <textarea rows={2} value={eObs} onChange={(e) => setEObs(e.target.value)} placeholder="Información observada en sitio" className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-900" />
            <textarea rows={2} value={eVer} onChange={(e) => setEVer(e.target.value)} placeholder="Información verificada mediante prueba/medición" className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-900" />
            <button type="submit" className="min-h-[44px] w-full rounded-lg bg-[#142D43] text-sm font-semibold text-white">Registrar Entrevista</button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2.5 dark:border-slate-800 dark:bg-[#112233]">
            {interviews.length === 0 ? <p className="text-sm text-slate-500">Sin entrevistas aún.</p> : interviews.map((ent) => (
              <div key={ent.id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                <div className="flex justify-between items-center">
                  <span className="font-mono text-xs font-bold text-[#367395]">{ent.code}</span>
                  <button
                    type="button"
                    onClick={() => {
                      const existingF02 = ent.formResponseId
                        ? formResponses.find((r) => r.id === ent.formResponseId)
                        : formResponses.find((r) => r.formId === 'F-02');
                      navigate(existingF02 ? `/fichas/F-02?responseId=${existingF02.id}` : '/fichas/F-02');
                    }}
                    className="text-xs font-semibold text-[#367395] hover:underline"
                  >
                    Abrir F-02
                  </button>
                </div>
                <p className="text-sm font-semibold">{ent.roleTitle}</p>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1"><strong>Declarado:</strong> {ent.declaredInfo || '—'}</p>
                <p className="text-xs text-slate-600 dark:text-slate-400"><strong>Observado:</strong> {ent.observedInfo || '—'}</p>
                <p className="text-xs text-slate-600 dark:text-slate-400"><strong>Verificado:</strong> {ent.verifiedInfo || '—'}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
