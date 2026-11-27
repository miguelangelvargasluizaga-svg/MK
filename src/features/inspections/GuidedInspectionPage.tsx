import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  CheckSquare,
  ClipboardCheck,
  Compass,
  FileText,
  Layers,
  MessageSquare,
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
import type { ComponentCivilType, FormId, FormResponseEntity } from '../../domain/models/types';
import { runRecommendationEngine } from '../../domain/rules/recommendationEngine';
import { useActiveSurvey } from '../../hooks/useActiveSurvey';
import { getCatalogForm } from '../../schemas/forms/catalog';

const COMPONENT_OPTIONS: Array<{
  type: ComponentCivilType;
  label: string;
  plainHint: string;
  recommendedForms: FormId[];
}> = [
  {
    type: 'ambiente_interior',
    label: 'Cuarto, aula, cocina o sala interior',
    plainHint: 'Pisos, paredes, techos, puertas y ventanas',
    recommendedForms: ['F-04'],
  },
  {
    type: 'edificacion_existente',
    label: 'Edificio o construcción completa',
    plainHint: 'Revisión general del inmueble',
    recommendedForms: ['F-04'],
  },
  {
    type: 'elemento_estructural',
    label: 'Columnas, vigas, losas o muros portantes',
    plainHint: 'Partes que sostienen la construcción',
    recommendedForms: ['F-05'],
  },
  {
    type: 'instalacion_hidrosanitaria',
    label: 'Baños, agua potable o desagües',
    plainHint: 'Grifos, inodoros, tanques y tuberías',
    recommendedForms: ['F-07'],
  },
  {
    type: 'instalacion_electrica',
    label: 'Electricidad, focos, cables o tablero',
    plainHint: 'Interruptores, enchufes y llaves',
    recommendedForms: ['F-08'],
  },
  {
    type: 'instalacion_gas',
    label: 'Instalación de gas',
    plainHint: 'Cañerías de gas o garrafas',
    recommendedForms: ['F-09'],
  },
  {
    type: 'obra_exterior',
    label: 'Patio, veredas, muros externos o drenaje',
    plainHint: 'Espacios afuera del edificio',
    recommendedForms: ['F-10'],
  },
  {
    type: 'necesidad_ampliacion',
    label: 'Hace falta ampliar un ambiente',
    plainHint: 'Agrandar o añadir espacio nuevo',
    recommendedForms: ['F-03', 'F-11'],
  },
  {
    type: 'necesidad_construccion_nueva',
    label: 'Hace falta construir algo nuevo',
    plainHint: 'Obra nueva desde cero',
    recommendedForms: ['F-03', 'F-11'],
  },
  {
    type: 'otro_componente_autorizado',
    label: 'Otro sector autorizado',
    plainHint: 'Revisión general y daños visibles',
    recommendedForms: ['F-04', 'F-06'],
  },
];

interface ChecklistFormItem {
  key: string;
  formId: FormId;
  title: string;
  reason: string;
  unitId: string | null;
  needId: string | null;
  existing: FormResponseEntity | null;
}

function getFormStatusInfo(existing: FormResponseEntity | null): {
  label: string;
  done: boolean;
  inProgress: boolean;
} {
  if (!existing) return { label: 'Falta llenar', done: false, inProgress: false };
  if (
    existing.status === 'completo' ||
    existing.status === 'completo_con_pendientes' ||
    existing.status === 'no_aplica'
  ) {
    return {
      label:
        existing.status === 'no_aplica'
          ? 'No aplica ✓'
          : existing.status === 'completo_con_pendientes'
            ? 'Guardado con pendientes ✓'
            : 'Completo ✓',
      done: true,
      inProgress: false,
    };
  }
  return { label: 'En progreso — continuar', done: false, inProgress: true };
}

export const GuidedInspectionPage: React.FC = () => {
  const survey = useActiveSurvey();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeProject = survey?.activeProject || null;
  const activeVisit = survey?.activeVisit || null;

  const stepParam = Number(searchParams.get('step') || '0');
  const unitIdParam = searchParams.get('unitId');

  const [step, setStepState] = useState<1 | 2 | 3>(
    stepParam === 1 || stepParam === 2 || stepParam === 3 ? stepParam : 1
  );
  const [currentUnitId, setCurrentUnitIdState] = useState<string | null>(unitIdParam);

  const [unitName, setUnitName] = useState('');
  const [unitLoc, setUnitLoc] = useState('');
  const [selectedComponents, setSelectedComponents] = useState<ComponentCivilType[]>(['ambiente_interior']);
  const [scopeConfirmed, setScopeConfirmed] = useState(true);

  const [needTitle, setNeedTitle] = useState('');
  const [findingTitle, setFindingTitle] = useState('');
  const [findingCategory, setFindingCategory] = useState<
    'humedad_patologia' | 'estructural' | 'hidrosanitario' | 'electrico' | 'seguridad_riesgo'
  >('humedad_patologia');
  const [obsText, setObsText] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  // Sync step & unitId with URL searchParams so back navigation preserves exact context
  const updateGuideRoute = (nextStep: 1 | 2 | 3, nextUnitId: string | null) => {
    setStepState(nextStep);
    setCurrentUnitIdState(nextUnitId);
    const params = new URLSearchParams();
    params.set('step', String(nextStep));
    if (nextUnitId) params.set('unitId', nextUnitId);
    setSearchParams(params, { replace: true });
  };

  useEffect(() => {
    if (stepParam === 1 || stepParam === 2 || stepParam === 3) {
      setStepState(stepParam);
    }
    if (unitIdParam !== currentUnitId) {
      setCurrentUnitIdState(unitIdParam);
    }
  }, [stepParam, unitIdParam, currentUnitId]);

  const activeForms = useMemo(
    () => (survey?.formResponses || []).filter((f) => !f.archived),
    [survey?.formResponses]
  );
  const units = useMemo(() => (survey?.units || []).filter((u) => !u.archived), [survey?.units]);
  const needs = useMemo(() => (survey?.needs || []).filter((n) => !n.archived), [survey?.needs]);
  const findings = useMemo(() => (survey?.findings || []).filter((f) => !f.archived), [survey?.findings]);

  // Live deterministic recommendations so no required form is ever skipped
  const recommendations = useMemo(() => {
    if (!activeVisit || !survey) return [];
    return runRecommendationEngine({
      visit: activeVisit,
      units: survey.units,
      interviews: survey.interviews,
      needs: survey.needs,
      findings: survey.findings,
      formResponses: survey.formResponses,
      photographs: survey.photographs,
      measurements: survey.measurements,
      risks: survey.risks,
      prioritizations: survey.prioritizations,
      decisions: survey.decisions,
    });
  }, [activeVisit, survey]);

  if (!activeProject || !activeVisit) {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50 p-6 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-100">
        <p className="font-semibold">Primero elige o crea un lugar y una visita en el Paso 1 del inicio.</p>
        <button
          type="button"
          onClick={() => navigate('/proyectos')}
          className="mt-3 min-h-[44px] rounded-xl bg-[#27826B] px-4 py-2 text-xs font-semibold text-white"
        >
          Ir a Elegir lugar
        </button>
      </div>
    );
  }

  const f01Existing = activeForms.find((f) => f.formId === 'F-01') || null;
  const f01Status = getFormStatusInfo(f01Existing);
  const f02Records = activeForms.filter((f) => f.formId === 'F-02');
  const f16Existing = activeForms.find((f) => f.formId === 'F-16') || null;

  const activeUnit = units.find((u) => u.id === currentUnitId) || null;
  const unitForms = activeForms.filter((f) => f.unitId === currentUnitId);
  const unitNeeds = needs.filter((n) => n.unitId === currentUnitId);
  const unitFindings = findings.filter((f) => f.unitId === currentUnitId);
  const unitPhotos = (survey?.photographs || []).filter((p) => !p.archived && p.unitId === currentUnitId);
  const unitMeas = (survey?.measurements || []).filter((m) => !m.archived && m.unitId === currentUnitId);

  // Build complete ordered checklist for Step 3 without skipping component forms OR engine-triggered forms
  const step3Checklist: ChecklistFormItem[] = [];
  const seenKeys = new Set<string>();

  const addChecklistItem = (
    formId: FormId,
    reason: string,
    itemUnitId: string | null,
    itemNeedId: string | null
  ) => {
    const key = `${formId}:${itemUnitId || ''}:${itemNeedId || ''}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);

    const existing =
      activeForms.find((f) => {
        if (f.formId !== formId) return false;
        if (itemNeedId) return f.needId === itemNeedId;
        if (itemUnitId) return f.unitId === itemUnitId && !f.needId;
        return !f.unitId && !f.needId;
      }) || null;

    const catalog = getCatalogForm(formId);
    step3Checklist.push({
      key,
      formId,
      title: `${catalog.shortTitle} (${formId})`,
      reason,
      unitId: itemUnitId,
      needId: itemNeedId,
      existing,
    });
  };

  // 1) Component-driven forms for the selected unit
  if (activeUnit) {
    for (const ct of activeUnit.componentTypes) {
      const opt = COMPONENT_OPTIONS.find((o) => o.type === ct);
      for (const fid of opt?.recommendedForms || []) {
        if (fid === 'F-03') continue; // F-03 is linked per need below
        addChecklistItem(fid, `Porque elegiste: ${opt?.label || ct}`, activeUnit.id, null);
      }
    }
  } else {
    for (const ct of selectedComponents) {
      const opt = COMPONENT_OPTIONS.find((o) => o.type === ct);
      for (const fid of opt?.recommendedForms || []) {
        if (fid === 'F-03') continue;
        addChecklistItem(fid, `Según el tipo seleccionado`, null, null);
      }
    }
  }

  // 2) Needs created in this unit always require F-03
  for (const n of unitNeeds) {
    addChecklistItem('F-03', `Por el problema anotado: "${n.title}" (${n.code})`, activeUnit?.id || null, n.id);
  }

  // 3) Live recommendations from the rule engine for this unit (or visit-wide F-03/F-12/F-13/F-14)
  for (const rec of recommendations) {
    if (rec.targetFormId === 'F-01' || rec.targetFormId === 'F-02' || rec.targetFormId === 'F-16') continue;
    const matchesUnit = !activeUnit || !rec.unitId || rec.unitId === activeUnit.id;
    if (!matchesUnit) continue;
    if (rec.decision?.decision === 'rechazada' || rec.decision?.decision === 'aplazada') continue;
    addChecklistItem(rec.targetFormId, rec.whatIsMissing, rec.unitId ?? activeUnit?.id ?? null, rec.needId);
  }

  const nextPendingItem = step3Checklist.find((item) => !getFormStatusInfo(item.existing).done) || null;
  const completedInStep3 = step3Checklist.filter((item) => getFormStatusInfo(item.existing).done).length;

  const openFormInGuide = (
    formId: FormId,
    opts: { responseId?: string | null; unitId?: string | null; needId?: string | null; stepNum: 1 | 2 | 3 }
  ) => {
    const params = new URLSearchParams();
    if (opts.responseId) params.set('responseId', opts.responseId);
    if (opts.unitId) params.set('unitId', opts.unitId);
    if (opts.needId) params.set('needId', opts.needId);
    params.set('from', 'guia');
    params.set('step', String(opts.stepNum));
    navigate(`/fichas/${formId}?${params.toString()}`);
  };

  const handleCreateUnitAndAdvance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unitName.trim() || selectedComponents.length === 0) return;
    const unit = await createInspectionUnit({
      projectId: activeProject.id,
      visitId: activeVisit.id,
      name: unitName,
      componentTypes: selectedComponents,
      locationSummary: unitLoc || 'Sector autorizado',
      authorizedScopeConfirmed: scopeConfirmed,
    });
    updateGuideRoute(3, unit.id);
    setFeedback(`Área "${unit.name}" guardada. Ahora completa en orden la lista de formularios.`);
  };

  const isAdvanced = survey?.config?.uiMode === 'advanced';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#142D43] dark:text-white flex items-center gap-2 sm:text-2xl">
            <Compass className="h-6 w-6 text-[#27826B]" />
            {isAdvanced ? 'Relevamiento Guiado' : 'Guía paso a paso'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            {activeProject.name} · {activeVisit.title}
          </p>
        </div>
        {isAdvanced && (
          <button
            type="button"
            onClick={() => navigate('/fichas')}
            className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-[#142D43] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            Modo libre (todas las fichas)
          </button>
        )}
      </div>

      {/* Step Indicator */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { num: 1, label: '1. Datos iniciales', done: f01Status.done },
          { num: 2, label: '2. Elegir área', done: units.length > 0 },
          { num: 3, label: '3. Llenar y fotos', done: step3Checklist.length > 0 && !nextPendingItem },
        ].map((s) => (
          <button
            key={s.num}
            type="button"
            onClick={() => updateGuideRoute(s.num as 1 | 2 | 3, currentUnitId)}
            className={`min-h-[48px] rounded-xl border px-3 py-2 text-xs font-semibold text-left transition-colors ${
              step === s.num
                ? 'border-[#142D43] bg-[#142D43] text-white dark:border-[#367395] dark:bg-[#367395]'
                : s.done
                  ? 'border-[#27826B]/50 bg-[#27826B]/10 text-[#142D43] dark:text-emerald-200'
                  : 'border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-[#112233] dark:text-slate-300'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div role="status" className="rounded-xl border border-[#27826B]/40 bg-[#27826B]/10 px-4 py-2.5 text-xs font-medium text-[#142D43] dark:text-emerald-200">
          {feedback}
        </div>
      )}

      {/* STEP 1: F-01 + F-02 (Never skipped!) */}
      {step === 1 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#112233]">
          <div>
            <h2 className="text-base font-bold text-[#142D43] dark:text-white">
              Paso 1: Datos generales y entrevista inicial
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              Completa estos dos pasos antes de pasar a revisar los ambientes. Si ya empezaste alguno, al tocarlo continuarás donde lo dejaste.
            </p>
          </div>

          {/* 1A: F-01 */}
          <div className="rounded-xl border border-slate-200 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-700">
            <div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className={`h-4 w-4 ${f01Status.done ? 'text-[#27826B]' : 'text-amber-500'}`} />
                <span className="text-sm font-bold text-[#142D43] dark:text-white">
                  1A. Información general del lugar (F-01)
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Estado: <strong>{f01Status.label}</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                openFormInGuide('F-01', {
                  responseId: f01Existing?.id,
                  stepNum: 1,
                })
              }
              className={`min-h-[46px] rounded-xl px-4 py-2 text-xs font-semibold text-white ${
                f01Status.done ? 'bg-[#27826B]' : 'bg-[#142D43] dark:bg-[#367395]'
              }`}
            >
              {f01Existing ? 'Continuar / revisar F-01' : 'Llenar F-01 ahora'}
            </button>
          </div>

          {/* 1B: F-02 (Previously skipped in the Guide!) */}
          <div className="rounded-xl border border-slate-200 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-700">
            <div>
              <div className="flex items-center gap-2">
                <MessageSquare className={`h-4 w-4 ${f02Records.length > 0 ? 'text-[#27826B]' : 'text-[#367395]'}`} />
                <span className="text-sm font-bold text-[#142D43] dark:text-white">
                  1B. Entrevista con encargado o responsable (F-02)
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {f02Records.length > 0
                  ? `${f02Records.length} entrevista(s) anotada(s).`
                  : 'Anota lo que te contó la persona encargada del lugar (opcional si no hubo nadie).'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {f02Records.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    openFormInGuide('F-02', {
                      responseId: f02Records[0].id,
                      stepNum: 1,
                    })
                  }
                  className="min-h-[46px] rounded-xl border border-[#27826B] bg-[#27826B]/10 px-4 py-2 text-xs font-semibold text-[#142D43] dark:text-emerald-200"
                >
                  Editar entrevista
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  openFormInGuide('F-02', {
                    stepNum: 1,
                  })
                }
                className="min-h-[46px] rounded-xl border border-[#367395] bg-white px-4 py-2 text-xs font-semibold text-[#142D43] hover:bg-slate-50 dark:bg-slate-800 dark:text-white"
              >
                {f02Records.length > 0 ? '+ Otra entrevista' : 'Anotar entrevista (F-02)'}
              </button>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-end">
            <button
              type="button"
              onClick={() => updateGuideRoute(2, currentUnitId)}
              className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#27826B] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1f6a57]"
            >
              Ir al Paso 2: Elegir área o sector
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* STEP 2 */}
      {step === 2 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-5 dark:border-slate-800 dark:bg-[#112233]">
          <div>
            <h2 className="text-base font-bold text-[#142D43] dark:text-white">
              Paso 2: Elige el área que vas a revisar
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              Toca un área que ya creaste para seguir llenando sus formularios, o registra un área nueva abajo.
            </p>
          </div>

          {units.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Áreas ya registradas ({units.length}):
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {units.map((u) => {
                  const uFormsCount = activeForms.filter((f) => f.unitId === u.id).length;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => updateGuideRoute(3, u.id)}
                      className="flex min-h-[56px] items-center justify-between gap-2 rounded-xl border border-slate-300 bg-slate-50/70 px-4 py-2.5 text-left hover:border-[#27826B] dark:border-slate-700 dark:bg-slate-900/50"
                    >
                      <div>
                        <p className="text-sm font-bold text-[#142D43] dark:text-white">{u.name}</p>
                        <p className="text-xs text-slate-500">
                          {u.code} · {uFormsCount} formulario(s) guardado(s)
                        </p>
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0 text-[#27826B]" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <form onSubmit={handleCreateUnitAndAdvance} className="space-y-4 border-t border-slate-100 pt-4 dark:border-slate-800">
            <p className="text-xs font-bold text-[#142D43] dark:text-white">
              O crea un área nueva:
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="guided-unit-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nombre del área o lugar *
                </label>
                <input
                  id="guided-unit-name"
                  required
                  value={unitName}
                  onChange={(e) => setUnitName(e.target.value)}
                  placeholder="Ej.: Cocina / Baños / Aula 2 / Patio"
                  className="mt-1 w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div>
                <label htmlFor="guided-unit-loc" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  ¿Dónde queda? (opcional)
                </label>
                <input
                  id="guided-unit-loc"
                  value={unitLoc}
                  onChange={(e) => setUnitLoc(e.target.value)}
                  placeholder="Ej.: Planta baja, al fondo"
                  className="mt-1 w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                ¿Qué vas a revisar en esta área? (marca uno o varios):
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {COMPONENT_OPTIONS.map((opt) => {
                  const checked = selectedComponents.includes(opt.type);
                  return (
                    <label
                      key={opt.type}
                      className={`flex min-h-[52px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs cursor-pointer transition-colors ${
                        checked
                          ? 'border-[#367395] bg-[#367395]/10 text-[#142D43] dark:text-white'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <span className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setSelectedComponents((prev) =>
                              e.target.checked ? [...prev, opt.type] : prev.filter((x) => x !== opt.type)
                            )
                          }
                          className="mt-0.5 h-4 w-4"
                        />
                        <span>
                          <span className="block font-semibold">{opt.label}</span>
                          <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                            {opt.plainHint}
                          </span>
                        </span>
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-[#367395] shrink-0">
                        {opt.recommendedForms.join(', ')}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {isAdvanced && (
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={scopeConfirmed}
                  onChange={(e) => setScopeConfirmed(e.target.checked)}
                />
                Confirmo que esta unidad corresponde a componentes civiles autorizados.
              </label>
            )}

            <button
              type="submit"
              className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#27826B] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1f6a57]"
            >
              <Layers className="h-4 w-4" />
              Guardar área y empezar formularios
            </button>
          </form>
        </section>
      )}

      {/* STEP 3 */}
      {step === 3 && (
        <div className="space-y-5">
          {/* Primary Guided Form Checklist — Never skips any recommended form */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#112233]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#142D43] dark:text-white">
                  {activeUnit ? `Área: ${activeUnit.name} (${activeUnit.code})` : 'Formularios para llenar'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {completedInStep3} de {step3Checklist.length} formulario(s) completo(s) en orden.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setUnitName('');
                  setUnitLoc('');
                  updateGuideRoute(2, null);
                }}
                className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-xs font-semibold text-[#142D43] dark:border-slate-700 dark:text-slate-100"
              >
                Cambiar o crear otra área
              </button>
            </div>

            {/* Single Big "Next Form" CTA so user never misses or skips forms */}
            {nextPendingItem ? (
              <div className="rounded-xl border border-[#27826B] bg-[#27826B]/10 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#27826B]">
                    Siguiente en tu guía
                  </span>
                  <p className="text-sm font-bold text-[#142D43] dark:text-white">
                    {nextPendingItem.title}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {nextPendingItem.reason}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    openFormInGuide(nextPendingItem.formId, {
                      responseId: nextPendingItem.existing?.id,
                      unitId: nextPendingItem.unitId,
                      needId: nextPendingItem.needId,
                      stepNum: 3,
                    })
                  }
                  className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#27826B] px-5 text-sm font-semibold text-white hover:bg-[#1f6a57]"
                >
                  {nextPendingItem.existing ? 'Continuar llenando' : 'Llenar ahora'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="rounded-xl border border-[#27826B]/50 bg-[#27826B]/10 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-[#27826B]" />
                  <div>
                    <p className="text-sm font-bold text-[#142D43] dark:text-white">
                      Todos los formularios de esta área están completos
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Si ya sacaste fotos y croquis, puedes revisar todo o llenar el cierre final (F-16).
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      openFormInGuide('F-16', {
                        responseId: f16Existing?.id,
                        stepNum: 3,
                      })
                    }
                    className="min-h-[44px] rounded-xl bg-[#142D43] px-4 text-xs font-semibold text-white dark:bg-[#367395]"
                  >
                    {f16Existing ? 'Revisar cierre (F-16)' : 'Llenar cierre (F-16)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/auditoria')}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#367395] bg-white px-4 text-xs font-semibold text-[#142D43] dark:bg-slate-800 dark:text-white"
                  >
                    <ClipboardCheck className="h-4 w-4 text-[#367395]" />
                    Revisar todo
                  </button>
                </div>
              </div>
            )}

            {/* Full Ordered List of Forms (with real saved status + resume existing record) */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {step3Checklist.map((item, idx) => {
                const st = getFormStatusInfo(item.existing);
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() =>
                      openFormInGuide(item.formId, {
                        responseId: item.existing?.id,
                        unitId: item.unitId,
                        needId: item.needId,
                        stepNum: 3,
                      })
                    }
                    className={`flex min-h-[64px] items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                      st.done
                        ? 'border-[#27826B]/60 bg-[#27826B]/10 text-[#142D43] dark:text-emerald-200'
                        : st.inProgress
                          ? 'border-amber-400 bg-amber-50/70 text-[#142D43] dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-100'
                          : 'border-slate-300 bg-white hover:border-[#367395] dark:border-slate-700 dark:bg-slate-900/40'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 shrink-0 text-[#367395]" />
                        <span className="text-xs font-bold truncate">
                          {idx + 1}. {item.title}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400 truncate">
                        {item.reason}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 text-xs font-semibold ${
                        st.done ? 'text-[#27826B]' : st.inProgress ? 'text-amber-700 dark:text-amber-300' : 'text-[#367395]'
                      }`}
                    >
                      {st.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Fast Field Actions during inspection */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#112233]">
              <h3 className="text-sm font-bold text-[#142D43] dark:text-white">
                Agregar problema, daño o evidencia en esta área
              </h3>

              {/* Quick Need -> automatically adds F-03 to checklist above */}
              <div className="space-y-1.5 border-b border-slate-100 pb-3 dark:border-slate-800">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Anotar problema o arreglo necesario (crea ficha F-03)
                </label>
                <div className="flex gap-2">
                  <input
                    value={needTitle}
                    onChange={(e) => setNeedTitle(e.target.value)}
                    placeholder="Ej.: Cambiar puerta dañada o arreglar techo"
                    className="flex-1 min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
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
                        source: 'Inspección directa en sitio',
                        desiredOutcome: 'Condición funcional segura y operativa',
                      });
                      setNeedTitle('');
                      setFeedback(`Problema ${created.code} guardado y agregado a tu lista de formularios (F-03).`);
                    }}
                    className="min-h-[44px] rounded-xl bg-[#142D43] px-3.5 text-xs font-semibold text-white"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Quick Finding -> automatically adds F-06 / F-05 / F-14 to checklist above */}
              <div className="space-y-1.5 border-b border-slate-100 pb-3 dark:border-slate-800">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Anotar daño o peligro encontrado (activa F-06, F-05 o F-14)
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    value={findingTitle}
                    onChange={(e) => setFindingTitle(e.target.value)}
                    placeholder="Ej.: Grieta en pared o mancha de humedad"
                    className="flex-1 min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                  <select
                    value={findingCategory}
                    onChange={(e) => setFindingCategory(e.target.value as typeof findingCategory)}
                    className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="humedad_patologia">Humedad / Grieta</option>
                    <option value="estructural">Daño estructural</option>
                    <option value="hidrosanitario">Fuga de agua / Baño</option>
                    <option value="electrico">Falla eléctrica</option>
                    <option value="seguridad_riesgo">Peligro para personas</option>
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
                      setFeedback(`Daño ${created.code} guardado y añadido arriba si requiere formulario extra.`);
                    }}
                    className="min-h-[44px] rounded-xl bg-[#367395] px-4 text-xs font-semibold text-white"
                  >
                    Guardar
                  </button>
                </div>
              </div>

              {/* Quick Technical Observation */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Nota rápida del lugar (opcional)
                </label>
                <div className="flex gap-2">
                  <input
                    value={obsText}
                    onChange={(e) => setObsText(e.target.value)}
                    placeholder="Escribe una nota breve..."
                    className="flex-1 min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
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
                      setFeedback('Nota guardada.');
                    }}
                    className="min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-xs font-semibold"
                  >
                    Añadir
                  </button>
                </div>
              </div>

              {/* Navigation shortcuts to evidence tools */}
              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <button type="button" onClick={() => navigate('/fotografias')} className="min-h-[48px] flex items-center gap-2 rounded-xl border border-slate-200 px-3 text-xs font-semibold dark:border-slate-700">
                  <Camera className="h-4 w-4 text-[#367395]" /> Sacar o subir foto
                </button>
                <button type="button" onClick={() => navigate('/mediciones')} className="min-h-[48px] flex items-center gap-2 rounded-xl border border-slate-200 px-3 text-xs font-semibold dark:border-slate-700">
                  <Ruler className="h-4 w-4 text-[#367395]" /> Anotar medida
                </button>
                <button type="button" onClick={() => navigate('/croquis')} className="min-h-[48px] flex items-center gap-2 rounded-xl border border-slate-200 px-3 text-xs font-semibold dark:border-slate-700">
                  <PenTool className="h-4 w-4 text-[#27826B]" /> Croquis (dibujar o subir)
                </button>
                <button type="button" onClick={() => navigate('/riesgos')} className="min-h-[48px] flex items-center gap-2 rounded-xl border border-slate-200 px-3 text-xs font-semibold dark:border-slate-700">
                  <ShieldAlert className="h-4 w-4 text-red-600" /> Anotar peligro
                </button>
                <button type="button" onClick={() => navigate('/pendientes')} className="col-span-2 min-h-[48px] flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 text-xs font-semibold dark:border-slate-700">
                  <CheckSquare className="h-4 w-4 text-[#27826B]" /> Crear recordatorio pendiente
                </button>
              </div>
            </div>

            {/* Summary of Unit Existing vs Missing */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 dark:border-slate-800 dark:bg-[#112233]">
              <h3 className="text-sm font-bold text-[#142D43] dark:text-white">
                Resumen guardado en esta área
              </h3>
              <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                <li>Formularios guardados: <strong>{unitForms.length}</strong></li>
                <li>Problemas anotados: <strong>{unitNeeds.length}</strong></li>
                <li>Daños o hallazgos: <strong>{unitFindings.length}</strong></li>
                <li>Fotografías: <strong>{unitPhotos.length}</strong></li>
                <li>Mediciones: <strong>{unitMeas.length}</strong></li>
              </ul>
              <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Cierre final de la visita:
                </p>
                <button
                  type="button"
                  onClick={() =>
                    openFormInGuide('F-16', {
                      responseId: f16Existing?.id,
                      stepNum: 3,
                    })
                  }
                  className="min-h-[44px] w-full rounded-xl border border-[#367395] bg-[#367395]/10 px-4 text-xs font-semibold text-[#142D43] dark:text-white"
                >
                  {f16Existing ? 'Revisar Verificación de cierre (F-16)' : 'Llenar Verificación de cierre (F-16)'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
