import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  CheckSquare,
  Compass,
  FileText,
  Layers,
  PenTool,
  Plus,
  Ruler,
  ShieldAlert,
} from 'lucide-react';
import {
  addTechnicalObservation,
  createFinding,
  createInspectionUnit,
  createNeed,
} from '../../database/repositories/surveyRepository';
import type { ComponentCivilType, FormId } from '../../domain/models/types';
import { useActiveSurvey } from '../../hooks/useActiveSurvey';

const COMPONENT_OPTIONS: Array<{
  type: ComponentCivilType;
  label: string;
  recommendedForms: FormId[];
}> = [
  { type: 'edificacion_existente', label: 'Edificación existente', recommendedForms: ['F-04'] },
  { type: 'ambiente_interior', label: 'Ambiente interior', recommendedForms: ['F-04'] },
  { type: 'elemento_estructural', label: 'Elemento estructural', recommendedForms: ['F-05'] },
  { type: 'instalacion_hidrosanitaria', label: 'Instalación hidrosanitaria', recommendedForms: ['F-07'] },
  { type: 'instalacion_electrica', label: 'Instalación eléctrica', recommendedForms: ['F-08'] },
  { type: 'instalacion_gas', label: 'Instalación de gas', recommendedForms: ['F-09'] },
  { type: 'obra_exterior', label: 'Obra exterior', recommendedForms: ['F-10'] },
  { type: 'necesidad_ampliacion', label: 'Necesidad de ampliación', recommendedForms: ['F-03', 'F-11'] },
  { type: 'necesidad_construccion_nueva', label: 'Necesidad de construcción nueva', recommendedForms: ['F-03', 'F-11'] },
  { type: 'otro_componente_autorizado', label: 'Otro componente civil autorizado', recommendedForms: ['F-04', 'F-06'] },
];

export const GuidedInspectionPage: React.FC = () => {
  const survey = useActiveSurvey();
  const navigate = useNavigate();

  const activeProject = survey?.activeProject || null;
  const activeVisit = survey?.activeVisit || null;

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [unitName, setUnitName] = useState('');
  const [unitLoc, setUnitLoc] = useState('');
  const [selectedComponents, setSelectedComponents] = useState<ComponentCivilType[]>(['ambiente_interior']);
  const [scopeConfirmed, setScopeConfirmed] = useState(true);
  const [currentUnitId, setCurrentUnitId] = useState<string | null>(null);

  const [needTitle, setNeedTitle] = useState('');
  const [needSource, setNeedSource] = useState('Inspección directa en sitio');
  const [findingTitle, setFindingTitle] = useState('');
  const [findingCategory, setFindingCategory] = useState<'humedad_patologia' | 'estructural' | 'hidrosanitario' | 'electrico' | 'seguridad_riesgo'>('humedad_patologia');
  const [obsText, setObsText] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!activeProject || !activeVisit) {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50 p-6 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-100">
        <p className="font-semibold">Antes de iniciar el relevamiento guiado, cree o active un proyecto y una visita.</p>
        <button
          type="button"
          onClick={() => navigate('/proyectos')}
          className="mt-3 min-h-[42px] rounded-lg bg-[#142D43] px-4 py-2 text-xs font-semibold text-white"
        >
          Ir a Proyectos y Visitas
        </button>
      </div>
    );
  }

  const hasF01 = (survey?.formResponses || []).some((f) => !f.archived && f.formId === 'F-01');
  const activeUnit = (survey?.units || []).find((u) => u.id === currentUnitId) || null;
  const unitForms = (survey?.formResponses || []).filter((f) => !f.archived && f.unitId === currentUnitId);
  const unitNeeds = (survey?.needs || []).filter((n) => !n.archived && n.unitId === currentUnitId);
  const unitFindings = (survey?.findings || []).filter((f) => !f.archived && f.unitId === currentUnitId);
  const unitPhotos = (survey?.photographs || []).filter((p) => !p.archived && p.unitId === currentUnitId);
  const unitMeas = (survey?.measurements || []).filter((m) => !m.archived && m.unitId === currentUnitId);

  const recommendedFormIds = Array.from(
    new Set(
      (activeUnit?.componentTypes || selectedComponents).flatMap(
        (ct) => COMPONENT_OPTIONS.find((o) => o.type === ct)?.recommendedForms || []
      )
    )
  );

  const handleCreateUnitAndAdvance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unitName.trim() || selectedComponents.length === 0) return;
    const unit = await createInspectionUnit({
      projectId: activeProject.id,
      visitId: activeVisit.id,
      name: unitName,
      componentTypes: selectedComponents,
      locationSummary: unitLoc || 'Sector civil autorizado',
      authorizedScopeConfirmed: scopeConfirmed,
    });
    setCurrentUnitId(unit.id);
    setStep(3);
    setFeedback(`Unidad ${unit.code} registrada. Complete las fichas o evidencias sugeridas.`);
  };

  const isAdvanced = survey?.config?.uiMode === 'advanced';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#142D43] dark:text-white flex items-center gap-2 sm:text-2xl">
            <Compass className="h-6 w-6 text-[#27826B]" />
            {isAdvanced ? 'Iniciar Relevamiento Guiado' : 'Pasos para registrar en campo'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {activeProject.name} · {activeVisit.title}
          </p>
        </div>
        {isAdvanced && (
          <button
            type="button"
            onClick={() => navigate('/fichas')}
            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-[#142D43] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            Modo libre (todas las fichas)
          </button>
        )}
      </div>

      {/* Step Indicator */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { num: 1, label: '1. Datos iniciales' },
          { num: 2, label: '2. Elegir área o sector' },
          { num: 3, label: '3. Anotar y sacar fotos' },
        ].map((s) => (
          <button
            key={s.num}
            type="button"
            onClick={() => setStep(s.num as 1 | 2 | 3)}
            className={`min-h-[48px] rounded-xl border px-3 py-2 text-xs font-semibold text-left transition-colors ${
              step === s.num
                ? 'border-[#142D43] bg-[#142D43] text-white dark:border-[#367395] dark:bg-[#367395]'
                : 'border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-[#112233] dark:text-slate-300'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div role="status" className="rounded-lg border border-[#27826B]/40 bg-[#27826B]/10 px-4 py-2.5 text-xs font-medium text-[#142D43] dark:text-emerald-200">
          {feedback}
        </div>
      )}

      {/* STEP 1 */}
      {step === 1 && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#112233]">
          <h2 className="text-base font-semibold text-[#142D43] dark:text-white">
            Paso 1: Antecedentes generales de la visita ({activeVisit.code})
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Antes de inspeccionar ambientes o componentes, registre la ficha F-01 con permisos de acceso, responsables por cargo y servicios básicos.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <CheckCircle2 className={`h-4 w-4 ${hasF01 ? 'text-[#27826B]' : 'text-slate-400'}`} />
              <span>{hasF01 ? 'Ficha F-01 registrada en esta visita.' : 'Ficha F-01 aún no registrada.'}</span>
            </div>
            <button
              type="button"
              onClick={() => navigate('/fichas/F-01')}
              className="min-h-[42px] rounded-lg bg-[#367395] px-4 py-2 text-xs font-semibold text-white"
            >
              {hasF01 ? 'Revisar o editar F-01' : 'Completar F-01 ahora'}
            </button>
          </div>
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-end">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#142D43] px-5 py-2 text-sm font-semibold text-white dark:bg-[#367395]"
            >
              Continuar a unidad de inspección
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* STEP 2 */}
      {step === 2 && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-5 dark:border-slate-800 dark:bg-[#112233]">
          <h2 className="text-base font-semibold text-[#142D43] dark:text-white">
            Paso 2: Identificar componente civil autorizado
          </h2>

          {(survey?.units || []).length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                O reanude una unidad existente:
              </p>
              <div className="flex flex-wrap gap-2">
                {survey!.units
                  .filter((u) => !u.archived)
                  .map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        setCurrentUnitId(u.id);
                        setStep(3);
                      }}
                      className="min-h-[40px] rounded-lg border border-slate-300 px-3 text-xs font-semibold text-[#142D43] hover:border-[#367395] dark:border-slate-700 dark:text-slate-100"
                    >
                      <span className="font-mono text-[#367395] mr-1">{u.code}</span>
                      {u.name}
                    </button>
                  ))}
              </div>
            </div>
          )}

          <form onSubmit={handleCreateUnitAndAdvance} className="space-y-4 border-t border-slate-100 pt-4 dark:border-slate-800">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="guided-unit-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nombre de la unidad o sector civil *
                </label>
                <input
                  id="guided-unit-name"
                  required
                  value={unitName}
                  onChange={(e) => setUnitName(e.target.value)}
                  placeholder="Ej.: Módulo de cocina / Patio norte / Bloque A"
                  className="mt-1 w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div>
                <label htmlFor="guided-unit-loc" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Referencia de ubicación civil
                </label>
                <input
                  id="guided-unit-loc"
                  value={unitLoc}
                  onChange={(e) => setUnitLoc(e.target.value)}
                  placeholder="Ej.: Planta baja, ala este"
                  className="mt-1 w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Seleccione los tipos de componente presentes en esta unidad:
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {COMPONENT_OPTIONS.map((opt) => {
                  const checked = selectedComponents.includes(opt.type);
                  return (
                    <label
                      key={opt.type}
                      className={`flex min-h-[44px] items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer ${
                        checked
                          ? 'border-[#367395] bg-[#367395]/10 text-[#142D43] dark:text-white'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setSelectedComponents((prev) =>
                              e.target.checked ? [...prev, opt.type] : prev.filter((x) => x !== opt.type)
                            )
                          }
                        />
                        {opt.label}
                      </span>
                      <span className="font-mono text-[11px] text-[#367395]">
                        {opt.recommendedForms.join(', ')}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={scopeConfirmed}
                onChange={(e) => setScopeConfirmed(e.target.checked)}
              />
              Confirmo que esta unidad corresponde a componentes civiles autorizados.
            </label>

            <button
              type="submit"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#27826B] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1f6a57]"
            >
              <Layers className="h-4 w-4" />
              Registrar unidad y ver fichas recomendadas
            </button>
          </form>
        </section>
      )}

      {/* STEP 3 */}
      {step === 3 && (
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#112233]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[#142D43] dark:text-white">
                  {activeUnit ? `Unidad ${activeUnit.code} — ${activeUnit.name}` : 'Fichas recomendadas'}
                </h2>
                <p className="text-xs text-slate-500">
                  Formularios sugeridos según los componentes civiles seleccionados.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setUnitName('');
                  setUnitLoc('');
                  setCurrentUnitId(null);
                  setStep(2);
                }}
                className="min-h-[40px] rounded-lg border border-slate-300 px-3 text-xs font-semibold text-[#142D43] dark:border-slate-700 dark:text-slate-100"
              >
                + Inspeccionar otra unidad
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3">
              {recommendedFormIds.map((fid) => {
                const done = unitForms.some((f) => f.formId === fid);
                return (
                  <button
                    key={fid}
                    type="button"
                    onClick={() =>
                      navigate(`/fichas/${fid}${currentUnitId ? `?unitId=${currentUnitId}` : ''}`)
                    }
                    className={`flex min-h-[52px] items-center justify-between rounded-lg border px-3.5 py-2 text-left text-xs font-semibold ${
                      done
                        ? 'border-[#27826B] bg-[#27826B]/10 text-[#142D43] dark:text-emerald-200'
                        : 'border-slate-300 hover:border-[#367395] dark:border-slate-700'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <FileText className="h-4 w-4 text-[#367395]" />
                      {fid}
                    </span>
                    <span>{done ? 'Registrada' : 'Completar →'}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Fast Field Actions during inspection */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#112233]">
              <h3 className="text-sm font-semibold text-[#142D43] dark:text-white">
                Acciones rápidas en esta unidad
              </h3>

              {/* Quick Need */}
              <div className="space-y-2 border-b border-slate-100 pb-3 dark:border-slate-800">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Crear necesidad rápida (N-###)
                </label>
                <div className="flex gap-2">
                  <input
                    value={needTitle}
                    onChange={(e) => setNeedTitle(e.target.value)}
                    placeholder="Ej.: Reposición de puerta metálica deteriorada"
                    className="flex-1 min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!needTitle.trim()) return;
                      const created = await createNeed({
                        projectId: activeProject.id,
                        visitId: activeVisit.id,
                        unitId: currentUnitId,
                        title: needTitle,
                        problemSummary: needTitle,
                        source: needSource,
                        desiredOutcome: 'Condición funcional segura y operativa',
                      });
                      setNeedTitle('');
                      setFeedback(`Necesidad ${created.code} creada.`);
                    }}
                    className="min-h-[40px] rounded-lg bg-[#142D43] px-3 text-xs font-semibold text-white"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Quick Finding / Pathology */}
              <div className="space-y-2 border-b border-slate-100 pb-3 dark:border-slate-800">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Registrar hallazgo o patología (H-###)
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    value={findingTitle}
                    onChange={(e) => setFindingTitle(e.target.value)}
                    placeholder="Ej.: Fisura diagonal en muro norte"
                    className="flex-1 min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                  <select
                    value={findingCategory}
                    onChange={(e) => setFindingCategory(e.target.value as typeof findingCategory)}
                    className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="humedad_patologia">Humedad / Patología</option>
                    <option value="estructural">Estructural</option>
                    <option value="hidrosanitario">Hidrosanitario</option>
                    <option value="electrico">Eléctrico</option>
                    <option value="seguridad_riesgo">Riesgo / Peligro</option>
                  </select>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!findingTitle.trim()) return;
                      const created = await createFinding({
                        projectId: activeProject.id,
                        visitId: activeVisit.id,
                        unitId: currentUnitId,
                        needId: null,
                        title: findingTitle,
                        description: findingTitle,
                        category: findingCategory,
                        confirmedCause: false,
                        hasEvidence: false,
                      });
                      setFindingTitle('');
                      setFeedback(`Hallazgo ${created.code} registrado; el motor actualizará sus recomendaciones.`);
                    }}
                    className="min-h-[40px] rounded-lg bg-[#367395] px-3 text-xs font-semibold text-white"
                  >
                    Registrar
                  </button>
                </div>
              </div>

              {/* Quick Technical Observation */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Añadir observación técnica
                </label>
                <div className="flex gap-2">
                  <input
                    value={obsText}
                    onChange={(e) => setObsText(e.target.value)}
                    placeholder="Observación de campo..."
                    className="flex-1 min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!obsText.trim()) return;
                      await addTechnicalObservation({
                        projectId: activeProject.id,
                        visitId: activeVisit.id,
                        unitId: currentUnitId,
                        needId: null,
                        text: obsText,
                        category: 'tecnica',
                      });
                      setObsText('');
                      setFeedback('Observación técnica guardada.');
                    }}
                    className="min-h-[40px] rounded-lg border border-slate-300 px-3 text-xs font-semibold"
                  >
                    Añadir
                  </button>
                </div>
              </div>

              {/* Navigation shortcuts to evidence tools */}
              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <button type="button" onClick={() => navigate('/fotografias')} className="min-h-[46px] flex items-center gap-2 rounded-xl border border-slate-200 px-3 text-xs font-semibold dark:border-slate-700">
                  <Camera className="h-4 w-4 text-[#367395]" /> Sacar o subir foto
                </button>
                <button type="button" onClick={() => navigate('/mediciones')} className="min-h-[46px] flex items-center gap-2 rounded-xl border border-slate-200 px-3 text-xs font-semibold dark:border-slate-700">
                  <Ruler className="h-4 w-4 text-[#367395]" /> Anotar medida
                </button>
                <button type="button" onClick={() => navigate('/croquis')} className="min-h-[46px] flex items-center gap-2 rounded-xl border border-slate-200 px-3 text-xs font-semibold dark:border-slate-700">
                  <PenTool className="h-4 w-4 text-[#27826B]" /> Croquis (dibujar o subir)
                </button>
                <button type="button" onClick={() => navigate('/riesgos')} className="min-h-[46px] flex items-center gap-2 rounded-xl border border-slate-200 px-3 text-xs font-semibold dark:border-slate-700">
                  <ShieldAlert className="h-4 w-4 text-red-600" /> Anotar peligro
                </button>
                <button type="button" onClick={() => navigate('/pendientes')} className="col-span-2 min-h-[46px] flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 text-xs font-semibold dark:border-slate-700">
                  <CheckSquare className="h-4 w-4 text-[#27826B]" /> Crear recordatorio pendiente
                </button>
              </div>
            </div>

            {/* Summary of Unit Existing vs Missing */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 dark:border-slate-800 dark:bg-[#112233]">
              <h3 className="text-sm font-semibold text-[#142D43] dark:text-white">
                Resumen de registros en esta unidad
              </h3>
              <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                <li>Fichas registradas: <strong>{unitForms.length}</strong></li>
                <li>Necesidades vinculadas: <strong>{unitNeeds.length}</strong></li>
                <li>Hallazgos vinculados: <strong>{unitFindings.length}</strong></li>
                <li>Fotografías vinculadas: <strong>{unitPhotos.length}</strong></li>
                <li>Mediciones vinculadas: <strong>{unitMeas.length}</strong></li>
              </ul>
              <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Faltantes detectados en esta unidad:
                </p>
                {recommendedFormIds.filter((fid) => !unitForms.some((f) => f.formId === fid)).length === 0 ? (
                  <p className="text-xs text-[#27826B] font-medium">Todas las fichas sugeridas para esta unidad están registradas.</p>
                ) : (
                  <ul className="space-y-1">
                    {recommendedFormIds
                      .filter((fid) => !unitForms.some((f) => f.formId === fid))
                      .map((fid) => (
                        <li key={fid} className="flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          <span>Pendiente completar ficha {fid}</span>
                        </li>
                      ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
