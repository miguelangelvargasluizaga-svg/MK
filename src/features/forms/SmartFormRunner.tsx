import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Copy,
  HelpCircle,
  PlusCircle,
  Save,
  SkipForward,
} from 'lucide-react';
import { db } from '../../database/db';
import { saveFormResponse } from '../../database/repositories/surveyRepository';
import { parseSpanishNumber } from '../../domain/calculations/spanishNumber';
import type { FieldState, FormId, FormResponseEntity } from '../../domain/models/types';
import { evaluateFormResponse } from '../../domain/validation/formValidation';
import { useActiveSurvey } from '../../hooks/useActiveSurvey';
import { getCatalogForm, isFieldRequired, isFieldVisible } from '../../schemas/forms/catalog';

const FIELD_STATE_OPTIONS: Array<{ value: FieldState; label: string }> = [
  { value: 'completado', label: 'Completado' },
  { value: 'pendiente', label: 'Pendiente' },
  { value: 'no_aplica', label: 'No aplica' },
  { value: 'no_verificado', label: 'No verificado' },
  { value: 'no_disponible', label: 'No disponible' },
  { value: 'requiere_estudio', label: 'Requiere estudio especializado' },
];

interface DraftSnapshot {
  recordId: string | undefined;
  projectId: string | undefined;
  visitId: string | undefined;
  unitId: string | null;
  needId: string | null;
  formId: FormId;
  values: Record<string, unknown>;
  fieldStates: Record<string, FieldState>;
  fieldJustifications: Record<string, string>;
  markedNa: boolean;
  naReason: string;
  dirty: boolean;
}

export const SmartFormRunner: React.FC = () => {
  const { formId: rawFormId } = useParams<{ formId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const survey = useActiveSurvey();

  const formId = (rawFormId || 'F-01') as FormId;
  const catalog = getCatalogForm(formId);
  const responseIdParam = searchParams.get('responseId');
  const unitIdParam = searchParams.get('unitId');
  const needIdParam = searchParams.get('needId');
  const fromParam = searchParams.get('from');
  const stepParam = searchParams.get('step');
  const forceNewParam = searchParams.get('new') === '1';

  const [recordId, setRecordId] = useState<string | undefined>(responseIdParam || undefined);
  const [unitId, setUnitId] = useState<string | null>(unitIdParam);
  const [needId, setNeedId] = useState<string | null>(needIdParam);
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [rawNumericInputs, setRawNumericInputs] = useState<Record<string, string>>({});
  const [fieldStates, setFieldStates] = useState<Record<string, FieldState>>({});
  const [fieldJustifications, setFieldJustifications] = useState<Record<string, string>>({});
  const [markedNa, setMarkedNa] = useState(false);
  const [naReason, setNaReason] = useState('');

  const [openHelpFields, setOpenHelpFields] = useState<Record<string, boolean>>({});
  const [openStateFields, setOpenStateFields] = useState<Record<string, boolean>>({});
  const [showLinkEditor, setShowLinkEditor] = useState(false);
  const [activeSectionIdx, setActiveSectionIdx] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [saveMessage, setSaveMessage] = useState<string>('');
  const [showDuplicateModal, setShowDuplicateModal] = useState(false);
  const [duplicateFields, setDuplicateFields] = useState<Record<string, boolean>>({});

  const autoSaveTimer = useRef<number | null>(null);
  const justSavedIdRef = useRef<string | null>(null);
  const isSavingRef = useRef(false);

  const draftRef = useRef<DraftSnapshot>({
    recordId: responseIdParam || undefined,
    projectId: survey?.activeProject?.id,
    visitId: survey?.activeVisit?.id,
    unitId: unitIdParam,
    needId: needIdParam,
    formId,
    values: {},
    fieldStates: {},
    fieldJustifications: {},
    markedNa: false,
    naReason: '',
    dirty: false,
  });

  // Keep draftRef always in sync synchronously for reliable unmount/background flushes
  draftRef.current = {
    recordId,
    projectId: survey?.activeProject?.id,
    visitId: survey?.activeVisit?.id,
    unitId,
    needId,
    formId,
    values,
    fieldStates,
    fieldJustifications,
    markedNa,
    naReason,
    dirty,
  };

  const applyLoadedResponse = useCallback(
    (existing: FormResponseEntity) => {
      setRecordId(existing.id);
      setUnitId(existing.unitId);
      setNeedId(existing.needId);
      setValues(existing.values || {});
      const numStrings: Record<string, string> = {};
      for (const f of catalog.fields) {
        if (f.dataType === 'number' && typeof existing.values[f.fieldId] === 'number') {
          numStrings[f.fieldId] = String(existing.values[f.fieldId]).replace('.', ',');
        }
      }
      setRawNumericInputs(numStrings);
      setFieldStates(existing.fieldStates || {});
      setFieldJustifications(existing.fieldJustifications || {});
      setMarkedNa(existing.status === 'no_aplica');
      setNaReason(existing.naReason || '');
      setDirty(false);
      setSaveState('saved');
      setSaveMessage(`Guardado en tu celular (${existing.code}).`);
    },
    [catalog.fields]
  );

  // Load existing response when route/params change (skipping self-triggered responseId updates)
  useEffect(() => {
    let active = true;

    // Skip reload if responseIdParam just changed because WE persisted a brand-new record
    if (responseIdParam && justSavedIdRef.current === responseIdParam) {
      justSavedIdRef.current = null;
      return () => {
        active = false;
      };
    }

    const loadExisting = async () => {
      if (responseIdParam) {
        const existing = await db.formResponses.get(responseIdParam);
        if (existing && active) {
          applyLoadedResponse(existing);
          setActiveSectionIdx(0);
          return;
        }
      }

      // If no explicit responseId and not forcing a brand-new duplicate, auto-resume matching record
      if (!forceNewParam && survey?.activeVisit) {
        const visitForms = await db.formResponses
          .where('visitId')
          .equals(survey.activeVisit.id)
          .filter((r) => !r.archived && r.formId === formId)
          .toArray();

        let autoMatch: FormResponseEntity | undefined;
        if (catalog.repeatRule === 'una_por_visita') {
          autoMatch = visitForms[0];
        } else if (needIdParam) {
          autoMatch = visitForms.find((r) => r.needId === needIdParam);
        } else if (unitIdParam) {
          autoMatch = visitForms.find((r) => r.unitId === unitIdParam && !r.needId);
        }

        if (autoMatch && active) {
          applyLoadedResponse(autoMatch);
          setActiveSectionIdx(0);
          return;
        }
      }

      if (active) {
        setRecordId(undefined);
        setUnitId(catalog.repeatRule === 'una_por_visita' ? null : unitIdParam);
        setNeedId(catalog.repeatRule === 'una_por_visita' ? null : needIdParam);
        setValues({});
        setRawNumericInputs({});
        setFieldStates({});
        setFieldJustifications({});
        setMarkedNa(false);
        setNaReason('');
        setActiveSectionIdx(0);
        setShowLinkEditor(false);
        setDirty(false);
        setSaveState('idle');
        setSaveMessage('');
      }
    };

    void loadExisting();
    return () => {
      active = false;
    };
  }, [
    formId,
    responseIdParam,
    unitIdParam,
    needIdParam,
    forceNewParam,
    catalog.repeatRule,
    survey?.activeVisit?.id,
    applyLoadedResponse,
  ]);

  const flushDraftFromRef = useCallback(async (updateUrl = true): Promise<FormResponseEntity | null> => {
    const d = draftRef.current;
    if (!d.projectId || !d.visitId) return null;
    if (isSavingRef.current) return null;

    isSavingRef.current = true;
    try {
      const saved = await saveFormResponse({
        id: d.recordId,
        projectId: d.projectId,
        visitId: d.visitId,
        unitId: d.unitId,
        needId: d.needId,
        formId: d.formId,
        values: d.values,
        fieldStates: d.fieldStates,
        fieldJustifications: d.fieldJustifications,
        markedNa: d.markedNa,
        naReason: d.naReason,
      });
      draftRef.current.recordId = saved.id;
      draftRef.current.dirty = false;
      if (updateUrl) {
        setRecordId(saved.id);
        setDirty(false);
        setSaveState('saved');
        setSaveMessage(`Guardado en tu celular ✓ (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`);
        if (!responseIdParam) {
          justSavedIdRef.current = saved.id;
          const nextParams = new URLSearchParams(searchParams);
          nextParams.set('responseId', saved.id);
          nextParams.delete('new');
          setSearchParams(nextParams, { replace: true });
        }
      }
      return saved;
    } catch {
      return null;
    } finally {
      isSavingRef.current = false;
    }
  }, [responseIdParam, searchParams, setSearchParams]);

  // Warn before closing tab/window AND flush dirty changes when backgrounding or unmounting
  useEffect(() => {
    const handleVisibilityOrHide = () => {
      if (document.visibilityState === 'hidden' && draftRef.current.dirty) {
        void flushDraftFromRef(false);
      }
    };
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (draftRef.current.dirty) {
        void flushDraftFromRef(false);
        e.preventDefault();
        e.returnValue = '';
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityOrHide);
    window.addEventListener('pagehide', handleVisibilityOrHide);
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityOrHide);
      window.removeEventListener('pagehide', handleVisibilityOrHide);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      if (autoSaveTimer.current) window.clearTimeout(autoSaveTimer.current);
      if (draftRef.current.dirty) {
        void flushDraftFromRef(false);
      }
    };
  }, [flushDraftFromRef]);

  // Auto-calculate F-04 surface when rectangular method selected
  useEffect(() => {
    if (formId !== 'F-04') return;
    if (values['f04_metodo_superficie'] === 'Cálculo rectangular (largo × ancho)') {
      const l = typeof values['f04_largo'] === 'number' ? values['f04_largo'] : null;
      const w = typeof values['f04_ancho'] === 'number' ? values['f04_ancho'] : null;
      if (l !== null && w !== null) {
        const calc = Number((l * w).toFixed(2));
        if (values['f04_superficie_piso'] !== calc) {
          setValues((prev) => ({ ...prev, f04_superficie_piso: calc }));
          setRawNumericInputs((prev) => ({ ...prev, f04_superficie_piso: String(calc).replace('.', ',') }));
          setFieldStates((prev) => ({ ...prev, f04_superficie_piso: 'completado' }));
          setDirty(true);
        }
      }
    }
  }, [formId, values]);

  // Auto-calculate F-14 risk P x S when using generic F-14 form runner
  useEffect(() => {
    if (formId !== 'F-14') return;
    const p = typeof values['f14_probabilidad'] === 'number' ? values['f14_probabilidad'] : null;
    const s = typeof values['f14_severidad'] === 'number' ? values['f14_severidad'] : null;
    if (p !== null && s !== null && Number.isInteger(p) && Number.isInteger(s)) {
      const prod = p * s;
      const cls = prod <= 4 ? 'Bajo' : prod <= 9 ? 'Moderado' : prod <= 16 ? 'Alto' : 'Crítico';
      if (values['f14_valor_riesgo'] !== prod || values['f14_clasificacion'] !== cls) {
        setValues((prev) => ({ ...prev, f14_valor_riesgo: prod, f14_clasificacion: cls }));
        setRawNumericInputs((prev) => ({ ...prev, f14_valor_riesgo: String(prod) }));
        setDirty(true);
      }
    }
  }, [formId, values]);

  const sections = useMemo(() => {
    const names: string[] = [];
    for (const f of catalog.fields) {
      if (!isFieldVisible(f, values)) continue;
      if (!names.includes(f.section)) names.push(f.section);
    }
    return names.length > 0 ? names : ['General'];
  }, [catalog.fields, values]);

  const evaluation = useMemo(
    () =>
      evaluateFormResponse(
        formId,
        values,
        fieldStates,
        fieldJustifications,
        markedNa,
        naReason
      ),
    [formId, values, fieldStates, fieldJustifications, markedNa, naReason]
  );

  const persistToIndexedDb = useCallback(async (): Promise<FormResponseEntity | null> => {
    if (!survey?.activeProject || !survey?.activeVisit) {
      setSaveState('error');
      setSaveMessage('Elige un lugar y una visita antes de guardar.');
      return null;
    }
    if (autoSaveTimer.current) {
      window.clearTimeout(autoSaveTimer.current);
      autoSaveTimer.current = null;
    }
    setSaveState('saving');
    try {
      const saved = await saveFormResponse({
        id: draftRef.current.recordId,
        projectId: survey.activeProject.id,
        visitId: survey.activeVisit.id,
        unitId: draftRef.current.unitId,
        needId: draftRef.current.needId,
        formId,
        values: draftRef.current.values,
        fieldStates: draftRef.current.fieldStates,
        fieldJustifications: draftRef.current.fieldJustifications,
        markedNa: draftRef.current.markedNa,
        naReason: draftRef.current.naReason,
      });
      draftRef.current.recordId = saved.id;
      draftRef.current.dirty = false;
      setRecordId(saved.id);
      if (!responseIdParam) {
        justSavedIdRef.current = saved.id;
        const nextParams = new URLSearchParams(searchParams);
        nextParams.set('responseId', saved.id);
        nextParams.delete('new');
        setSearchParams(nextParams, { replace: true });
      }
      setDirty(false);
      setSaveState('saved');
      setSaveMessage(
        `Guardado en tu celular ✓ (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`
      );
      return saved;
    } catch (err) {
      setSaveState('error');
      setSaveMessage(
        err instanceof Error
          ? `No se pudo guardar aún: ${err.message}. Tus datos siguen en pantalla; toca Reintentar.`
          : 'No se pudo guardar aún. Toca Reintentar.'
      );
      return null;
    }
  }, [
    survey?.activeProject,
    survey?.activeVisit,
    formId,
    responseIdParam,
    searchParams,
    setSearchParams,
  ]);

  // Fast debounced autosave (every 600ms when dirty)
  useEffect(() => {
    if (!dirty || !survey?.activeProject || !survey?.activeVisit) return;
    if (autoSaveTimer.current) window.clearTimeout(autoSaveTimer.current);
    autoSaveTimer.current = window.setTimeout(() => {
      void persistToIndexedDb();
    }, 600);
    return () => {
      if (autoSaveTimer.current) window.clearTimeout(autoSaveTimer.current);
    };
  }, [dirty, persistToIndexedDb, survey?.activeProject, survey?.activeVisit]);

  const updateFieldValue = (fieldId: string, val: unknown) => {
    const nextValues = { ...values, [fieldId]: val };
    const hasData =
      val !== null &&
      val !== undefined &&
      (typeof val !== 'string' || val.trim().length > 0) &&
      (!Array.isArray(val) || val.length > 0);
    const nextStates: Record<string, FieldState> = {
      ...fieldStates,
      [fieldId]: hasData ? 'completado' : fieldStates[fieldId] === 'no_aplica' ? 'no_aplica' : 'pendiente',
    };

    // Update ref synchronously so immediate back/navigation flushes latest edit
    draftRef.current.values = nextValues;
    draftRef.current.fieldStates = nextStates;
    draftRef.current.dirty = true;

    setValues(nextValues);
    setFieldStates(nextStates);
    setDirty(true);
    setSaveState('idle');
  };

  const jumpToNextPending = () => {
    const firstErr = evaluation.errors[0];
    if (!firstErr) return;
    const fieldDef = catalog.fields.find((f) => f.fieldId === firstErr.fieldId);
    if (fieldDef) {
      const idx = sections.indexOf(fieldDef.section);
      if (idx >= 0) setActiveSectionIdx(idx);
      setTimeout(() => {
        const el = document.getElementById(`field-${fieldDef.fieldId}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el?.focus();
      }, 80);
    }
  };

  const handleDuplicate = async () => {
    if (!survey?.activeProject || !survey?.activeVisit) return;
    const nextValues: Record<string, unknown> = {};
    const nextStates: Record<string, FieldState> = {};
    for (const f of catalog.fields) {
      if (duplicateFields[f.fieldId]) {
        nextValues[f.fieldId] = values[f.fieldId];
        nextStates[f.fieldId] = fieldStates[f.fieldId] || 'pendiente';
      }
    }
    const created = await saveFormResponse({
      projectId: survey.activeProject.id,
      visitId: survey.activeVisit.id,
      unitId,
      needId,
      formId,
      values: nextValues,
      fieldStates: nextStates,
      fieldJustifications: {},
    });
    setShowDuplicateModal(false);
    navigate(`/fichas/${formId}?responseId=${created.id}`);
  };

  if (!survey?.activeProject || !survey?.activeVisit) {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50 p-6 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-100">
        <p className="font-semibold">Primero elige o crea un lugar y una visita activa.</p>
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

  const safeSectionIdx = Math.min(activeSectionIdx, sections.length - 1);
  const currentSection = sections[safeSectionIdx];
  const visibleFields = catalog.fields
    .filter((f) => f.section === currentSection && isFieldVisible(f, values))
    .sort((a, b) => a.order - b.order);

  const units = survey.units.filter((u) => !u.archived);
  const needs = survey.needs.filter((n) => !n.archived);
  const findings = survey.findings.filter((f) => !f.archived);
  const sketches = survey.sketches.filter((s) => !s.archived);

  const isAdvanced = survey.config?.uiMode === 'advanced';
  const isVisitLevel = catalog.repeatRule === 'una_por_visita';
  const linkedUnit = units.find((u) => u.id === unitId) || null;
  const linkedNeed = needs.find((n) => n.id === needId) || null;

  const returnTarget =
    fromParam === 'guia'
      ? `/relevamiento-guiado?step=${stepParam || (linkedUnit ? '3' : '1')}${
          linkedUnit ? `&unitId=${linkedUnit.id}` : unitIdParam ? `&unitId=${unitIdParam}` : ''
        }`
      : isAdvanced
        ? '/fichas'
        : '/relevamiento-guiado';

  const navigateBackSafely = async () => {
    if (draftRef.current.dirty) {
      await persistToIndexedDb();
    }
    navigate(returnTarget);
  };

  // Determine whether the context link block needs to be shown or should stay clean/hidden
  const camePreLinked = Boolean(unitIdParam || needIdParam || linkedUnit || linkedNeed);
  const showUnitSelect = !isVisitLevel && units.length > 0 && (!camePreLinked || showLinkEditor);
  const showNeedSelect =
    !isVisitLevel &&
    needs.length > 0 &&
    (!camePreLinked || showLinkEditor) &&
    (isAdvanced || catalog.repeatRule === 'una_por_necesidad');

  return (
    <div className="space-y-4">
      {/* Top Bar */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <button
            type="button"
            onClick={() => void navigateBackSafely()}
            className="inline-flex min-h-[40px] items-center gap-1.5 text-xs font-semibold text-[#367395] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            {fromParam === 'guia'
              ? 'Volver a la guía'
              : isAdvanced
                ? 'Volver al catálogo de 16 fichas'
                : 'Volver a pasos de registro'}
          </button>
          <h1 className="mt-0.5 text-xl font-bold text-[#142D43] dark:text-white">
            {catalog.shortTitle || catalog.officialName}
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {isVisitLevel
              ? `Visita: ${survey.activeVisit.title}`
              : linkedUnit && !linkedNeed
                ? `Área: ${linkedUnit.name} (${linkedUnit.code})`
                : linkedNeed
                  ? `Problema: ${linkedNeed.title} (${linkedNeed.code})${linkedUnit ? ` · ${linkedUnit.name}` : ''}`
                  : isAdvanced
                    ? `${catalog.officialName} · ${catalog.repeatDescription}`
                    : catalog.repeatDescription}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {evaluation.errors.length > 0 && (
            <button
              type="button"
              onClick={jumpToNextPending}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-amber-400 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200"
            >
              <SkipForward className="h-3.5 w-3.5" />
              Faltan {evaluation.errors.length} datos obligatorios
            </button>
          )}
          {isAdvanced && (
            <button
              type="button"
              onClick={() => {
                const initialSelection: Record<string, boolean> = {};
                catalog.fields.forEach((f) => {
                  initialSelection[f.fieldId] = values[f.fieldId] !== undefined;
                });
                setDuplicateFields(initialSelection);
                setShowDuplicateModal(true);
              }}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#142D43] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <Copy className="h-3.5 w-3.5" />
              Duplicar
            </button>
          )}
        </div>
      </div>

      {/* Live Save Indicator (clear & reassuring) */}
      {(dirty || saveState !== 'idle') && (
        <div
          role="status"
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium ${
            saveState === 'error'
              ? 'border-red-400 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/60 dark:text-red-100'
              : dirty || saveState === 'saving'
                ? 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                : 'border-[#27826B]/40 bg-[#27826B]/10 text-[#142D43] dark:text-emerald-200'
          }`}
        >
          <span className="flex items-center gap-2">
            <CheckCircle2
              className={`h-4 w-4 shrink-0 ${dirty || saveState === 'saving' ? 'text-slate-400' : 'text-[#27826B]'}`}
            />
            {saveState === 'saving'
              ? 'Guardando avance...'
              : dirty
                ? 'Guardando cambios automáticamente...'
                : saveMessage}
          </span>
          {saveState === 'error' && (
            <button
              type="button"
              onClick={() => void persistToIndexedDb()}
              className="rounded-lg bg-red-700 px-3 py-1 text-white font-semibold"
            >
              Reintentar
            </button>
          )}
        </div>
      )}

      {/* Pre-linked Context Chip OR Clean Optional Selectors (Never shown for visit-only forms like F-01/F-16!) */}
      {!isVisitLevel && (camePreLinked || showUnitSelect || showNeedSelect || catalog.allowNotApplicable) && (
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3 dark:border-slate-800 dark:bg-[#112233]">
          {camePreLinked && !showLinkEditor && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="space-y-0.5">
                {linkedUnit && (
                  <p className="text-slate-700 dark:text-slate-200">
                    <span className="text-slate-500 dark:text-slate-400">Área vinculada:</span>{' '}
                    <strong className="text-[#142D43] dark:text-white">
                      {linkedUnit.name} ({linkedUnit.code})
                    </strong>
                  </p>
                )}
                {linkedNeed && (
                  <p className="text-slate-700 dark:text-slate-200">
                    <span className="text-slate-500 dark:text-slate-400">Problema vinculado:</span>{' '}
                    <strong className="text-[#142D43] dark:text-white">
                      {linkedNeed.title} ({linkedNeed.code})
                    </strong>
                  </p>
                )}
              </div>
              {isAdvanced && (units.length > 1 || needs.length > 0) && (
                <button
                  type="button"
                  onClick={() => setShowLinkEditor(true)}
                  className="font-semibold text-[#367395] hover:underline"
                >
                  Cambiar vínculo
                </button>
              )}
            </div>
          )}

          {(showUnitSelect || showNeedSelect) && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {showUnitSelect && (
                <div>
                  <label htmlFor="ctx-unit" className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    ¿A qué área o sector corresponde?
                  </label>
                  <select
                    id="ctx-unit"
                    value={unitId || ''}
                    onChange={(e) => {
                      const v = e.target.value || null;
                      draftRef.current.unitId = v;
                      draftRef.current.dirty = true;
                      setUnitId(v);
                      setDirty(true);
                    }}
                    className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="">General de toda la visita</option>
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.code})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {showNeedSelect && (
                <div>
                  <label htmlFor="ctx-need" className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    ¿A qué problema registrado corresponde?
                  </label>
                  <select
                    id="ctx-need"
                    value={needId || ''}
                    onChange={(e) => {
                      const v = e.target.value || null;
                      draftRef.current.needId = v;
                      draftRef.current.dirty = true;
                      setNeedId(v);
                      setDirty(true);
                    }}
                    className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="">Sin problema específico</option>
                    {needs.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.title} ({n.code})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {catalog.allowNotApplicable && (
            <label className="flex min-h-[42px] items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/60 px-3 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={markedNa}
                onChange={(e) => {
                  draftRef.current.markedNa = e.target.checked;
                  draftRef.current.dirty = true;
                  setMarkedNa(e.target.checked);
                  setDirty(true);
                }}
                className="h-4 w-4"
              />
              No existe este elemento aquí (Marcar como "No aplica")
            </label>
          )}
        </div>
      )}

      {/* Disclaimers (shown compactly; F-09 gas danger always prominent) */}
      {catalog.disclaimer && isAdvanced && (
        <div role="note" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-100">
          {catalog.disclaimer}
        </div>
      )}

      {formId === 'F-09' && values['f09_indicios_peligro'] === true && (
        <div role="alert" className="rounded-xl border border-red-500 bg-red-50 p-4 text-sm font-semibold text-red-900 dark:border-red-700 dark:bg-red-950/70 dark:text-red-100">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-5 w-5 shrink-0 text-red-600" />
            <div>
              PELIGRO EN INSTALACIÓN DE GAS: Retírate de inmediato del lugar inseguro y avisa al responsable. No toques interruptores ni enciendas fuego.
            </div>
          </div>
        </div>
      )}

      {markedNa ? (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 dark:border-slate-800 dark:bg-[#112233]">
          <label htmlFor="form-na-reason" className="block text-sm font-semibold text-[#142D43] dark:text-white">
            Explica por qué no corresponde llenar esta parte *
          </label>
          <textarea
            id="form-na-reason"
            rows={3}
            value={naReason}
            onChange={(e) => {
              draftRef.current.naReason = e.target.value;
              draftRef.current.dirty = true;
              setNaReason(e.target.value);
              setDirty(true);
            }}
            placeholder="Ej.: Este edificio no cuenta con instalación de gas."
            className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </div>
      ) : (
        <>
          {/* Compact Single-Row Scrollable Section Stepper so Questions appear ABOVE THE FOLD on mobile */}
          <div className="rounded-xl border border-slate-200 bg-white p-2.5 space-y-2 dark:border-slate-800 dark:bg-[#112233]">
            <div className="flex items-center justify-between px-1 text-xs">
              <span className="font-bold text-[#142D43] dark:text-white">
                Parte {safeSectionIdx + 1} de {sections.length}: {currentSection.replace(/^\d+\.\s*/, '')}
              </span>
              <span className="font-mono text-[11px] font-semibold text-[#367395] tabular-nums">
                {Math.round(((safeSectionIdx + 1) / sections.length) * 100)}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-[#27826B] transition-all"
                style={{ width: `${Math.round(((safeSectionIdx + 1) / sections.length) * 100)}%` }}
              />
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {sections.map((sec, idx) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setActiveSectionIdx(idx)}
                  className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                    idx === safeSectionIdx
                      ? 'bg-[#142D43] text-white dark:bg-[#367395]'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {sec}
                </button>
              ))}
            </div>
          </div>

          {/* Dynamic Fields */}
          <div className="space-y-4">
            {visibleFields.map((field) => {
              const val = values[field.fieldId];
              const st = fieldStates[field.fieldId] || 'pendiente';
              const just = fieldJustifications[field.fieldId] || '';
              const required = isFieldRequired(field, values);
              const fieldError = evaluation.errors.find((e) => e.fieldId === field.fieldId);
              const helpOpen = Boolean(openHelpFields[field.fieldId]);

              return (
                <div
                  key={field.fieldId}
                  className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5 dark:border-slate-800 dark:bg-[#112233]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <label
                        htmlFor={`field-${field.fieldId}`}
                        className="text-sm font-bold text-[#142D43] dark:text-white"
                      >
                        {field.label}
                        {required && <span className="ml-1 text-red-600" aria-label="Obligatorio">*</span>}
                        {field.unit && (
                          <span className="ml-2 font-mono text-xs font-medium text-[#367395]">
                            ({field.unit})
                          </span>
                        )}
                      </label>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                        {field.description}
                        {isAdvanced && field.isAppExtension && (
                          <span className="ml-1.5 text-[#367395] font-medium">(Extensión de la app)</span>
                        )}
                      </p>
                      {field.example && (
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-semibold">Ejemplo:</span> {field.example}
                        </p>
                      )}
                      {isAdvanced && field.formula && (
                        <p className="mt-0.5 font-mono text-[11px] text-[#27826B]">
                          Fórmula: {field.formula}
                        </p>
                      )}
                    </div>
                    {isAdvanced && (
                      <button
                        type="button"
                        aria-expanded={helpOpen}
                        aria-label={`Ayuda técnica para ${field.label}`}
                        onClick={() =>
                          setOpenHelpFields((prev) => ({
                            ...prev,
                            [field.fieldId]: !prev[field.fieldId],
                          }))
                        }
                        className="min-h-[38px] min-w-[38px] shrink-0 flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                      >
                        <HelpCircle className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  {helpOpen && isAdvanced && (
                    <div className="rounded-lg border border-slate-200 bg-[#F3F5F7] p-3 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                      <p><strong>Ejemplo referencial:</strong> {field.example}</p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Tipo esperado: {field.dataType} · Origen: {field.documentOrigin}
                      </p>
                    </div>
                  )}

                  {/* Field Input Control */}
                  {field.dataType === 'text' && (
                    <input
                      id={`field-${field.fieldId}`}
                      type="text"
                      value={typeof val === 'string' ? val : ''}
                      placeholder={field.example ? `Ej.: ${field.example}` : 'Escribe aquí...'}
                      onChange={(e) => updateFieldValue(field.fieldId, e.target.value)}
                      className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                    />
                  )}

                  {field.dataType === 'textarea' && (
                    <textarea
                      id={`field-${field.fieldId}`}
                      rows={3}
                      value={typeof val === 'string' ? val : ''}
                      placeholder={field.example ? `Ej.: ${field.example}` : 'Escribe lo que observaste...'}
                      onChange={(e) => updateFieldValue(field.fieldId, e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white p-3.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                    />
                  )}

                  {field.dataType === 'date' && (
                    <input
                      id={`field-${field.fieldId}`}
                      type="date"
                      value={typeof val === 'string' ? val : ''}
                      onChange={(e) => updateFieldValue(field.fieldId, e.target.value)}
                      className="w-full max-w-xs min-h-[46px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                    />
                  )}

                  {field.dataType === 'number' && (
                    <div className="flex items-center gap-2 max-w-xs">
                      <input
                        id={`field-${field.fieldId}`}
                        type="text"
                        inputMode="decimal"
                        placeholder={isAdvanced ? 'Vacío = null (sin dato)' : 'Ej.: 4,50'}
                        value={
                          rawNumericInputs[field.fieldId] !== undefined
                            ? rawNumericInputs[field.fieldId]
                            : typeof val === 'number'
                              ? String(val).replace('.', ',')
                              : ''
                        }
                        onChange={(e) => {
                          const raw = e.target.value;
                          setRawNumericInputs((prev) => ({ ...prev, [field.fieldId]: raw }));
                          const parsed = parseSpanishNumber(raw);
                          updateFieldValue(field.fieldId, parsed);
                        }}
                        className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3.5 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-900"
                      />
                      {field.unit && (
                        <span className="font-mono text-xs font-semibold text-slate-600 dark:text-slate-300">
                          {field.unit}
                        </span>
                      )}
                    </div>
                  )}

                  {field.dataType === 'select' && (
                    <select
                      id={`field-${field.fieldId}`}
                      value={typeof val === 'string' ? val : ''}
                      onChange={(e) => updateFieldValue(field.fieldId, e.target.value)}
                      className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value="">Toca para elegir una opción...</option>
                      {(field.options || []).map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  )}

                  {field.dataType === 'multiselect' && (
                    <div id={`field-${field.fieldId}`} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {(field.options || []).map((opt) => {
                        const selected = Array.isArray(val) && val.includes(opt);
                        return (
                          <label
                            key={opt}
                            className={`flex min-h-[44px] items-center gap-2.5 rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer transition-colors ${
                              selected
                                ? 'border-[#367395] bg-[#367395]/10 text-[#142D43] dark:text-white'
                                : 'border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={selected}
                              onChange={(e) => {
                                const curr = Array.isArray(val) ? [...val] : [];
                                const next = e.target.checked
                                  ? [...curr, opt]
                                  : curr.filter((x) => x !== opt);
                                updateFieldValue(field.fieldId, next);
                              }}
                              className="h-4 w-4"
                            />
                            <span>{opt}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}

                  {field.dataType === 'boolean' && (
                    <div id={`field-${field.fieldId}`} className="flex gap-2.5">
                      {[
                        { label: 'Sí', value: true },
                        { label: 'No', value: false },
                      ].map((btn) => (
                        <button
                          key={btn.label}
                          type="button"
                          onClick={() => updateFieldValue(field.fieldId, btn.value)}
                          className={`min-h-[46px] flex-1 sm:flex-none sm:min-w-[100px] rounded-xl border px-4 text-sm font-semibold transition-colors ${
                            val === btn.value
                              ? 'border-[#142D43] bg-[#142D43] text-white dark:border-[#367395] dark:bg-[#367395]'
                              : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {btn.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {field.dataType === 'relation' && (
                    <div>
                      <input
                        id={`field-${field.fieldId}`}
                        list={`list-${field.fieldId}`}
                        value={typeof val === 'string' ? val : ''}
                        onChange={(e) => updateFieldValue(field.fieldId, e.target.value)}
                        placeholder="Elige o escribe el código (ej.: FOT-001, CR-001)"
                        className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3.5 font-mono text-sm dark:border-slate-700 dark:bg-slate-900"
                      />
                      <datalist id={`list-${field.fieldId}`}>
                        {findings.map((h) => (
                          <option key={h.id} value={h.code}>{h.code} — {h.title}</option>
                        ))}
                        {needs.map((n) => (
                          <option key={n.id} value={n.code}>{n.code} — {n.title}</option>
                        ))}
                        {sketches.map((s) => (
                          <option key={s.id} value={s.code}>{s.code} — {s.title}</option>
                        ))}
                      </datalist>
                    </div>
                  )}

                  {/* Field State & Justification (collapsed by default in Simple mode unless non-default) */}
                  {(() => {
                    const hasCustomState =
                      st === 'no_aplica' ||
                      st === 'no_verificado' ||
                      st === 'no_disponible' ||
                      st === 'requiere_estudio';
                    const showStateEditor = isAdvanced || hasCustomState || Boolean(openStateFields[field.fieldId]);
                    if (!showStateEditor) {
                      return (
                        <div className="pt-0.5">
                          <button
                            type="button"
                            onClick={() =>
                              setOpenStateFields((prev) => ({ ...prev, [field.fieldId]: true }))
                            }
                            className="text-xs font-medium text-[#367395] hover:underline"
                          >
                            ¿No aplica o no tienes este dato ahora?
                          </button>
                        </div>
                      );
                    }
                    return (
                      <div className="flex flex-col gap-2 border-t border-slate-100 pt-2.5 sm:flex-row sm:items-center dark:border-slate-800">
                        <div className="flex items-center gap-2">
                          <label
                            htmlFor={`state-${field.fieldId}`}
                            className="text-[11px] font-medium text-slate-500 whitespace-nowrap"
                          >
                            Estado:
                          </label>
                          <select
                            id={`state-${field.fieldId}`}
                            value={st}
                            onChange={(e) => {
                              const nextSt = e.target.value as FieldState;
                              const nextStates = { ...fieldStates, [field.fieldId]: nextSt };
                              draftRef.current.fieldStates = nextStates;
                              draftRef.current.dirty = true;
                              setFieldStates(nextStates);
                              setDirty(true);
                            }}
                            className="min-h-[40px] rounded-lg border border-slate-200 bg-[#F3F5F7] px-2.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                          >
                            {FIELD_STATE_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        {hasCustomState && (
                          <input
                            type="text"
                            value={just}
                            onChange={(e) => {
                              const nextJust = { ...fieldJustifications, [field.fieldId]: e.target.value };
                              draftRef.current.fieldJustifications = nextJust;
                              draftRef.current.dirty = true;
                              setFieldJustifications(nextJust);
                              setDirty(true);
                            }}
                            placeholder="Explica brevemente por qué..."
                            className="flex-1 min-h-[40px] rounded-lg border border-amber-300 bg-amber-50/50 px-3 text-xs dark:border-amber-700 dark:bg-amber-950/30"
                          />
                        )}
                      </div>
                    );
                  })()}

                  {fieldError && (
                    <p className="text-xs font-medium text-red-600 dark:text-red-400">
                      {fieldError.message}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Action Buttons Footer */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#112233]">
        {!markedNa && sections.length > 1 && (
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={safeSectionIdx === 0}
              onClick={() => {
                setActiveSectionIdx((i) => Math.max(0, i - 1));
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 px-3.5 text-xs font-semibold text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200"
            >
              <ArrowLeft className="h-4 w-4" />
              Parte anterior
            </button>
            <button
              type="button"
              disabled={safeSectionIdx >= sections.length - 1}
              onClick={() => {
                setActiveSectionIdx((i) => Math.min(sections.length - 1, i + 1));
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#367395] bg-[#367395]/10 px-3.5 text-xs font-semibold text-[#142D43] disabled:opacity-40 dark:text-white"
            >
              Siguiente parte
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={async () => {
              const saved = await persistToIndexedDb();
              if (saved) navigate(returnTarget);
            }}
            className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#27826B] px-4 text-sm font-semibold text-white hover:bg-[#1f6a57]"
          >
            <CheckCircle2 className="h-4 w-4" />
            {fromParam === 'guia' ? 'Guardar y volver a la guía' : 'Guardar y salir'}
          </button>

          <button
            type="button"
            onClick={() => void persistToIndexedDb()}
            className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-[#142D43] px-4 text-xs font-semibold text-white hover:bg-[#1f4261] dark:bg-[#367395]"
          >
            <Save className="h-4 w-4" />
            Guardar
          </button>

          {isAdvanced && !isVisitLevel && (
            <button
              type="button"
              onClick={async () => {
                const saved = await persistToIndexedDb();
                if (saved) {
                  navigate(`/fichas/${formId}?new=1${unitId ? `&unitId=${unitId}` : ''}`, { replace: true });
                  setRecordId(undefined);
                  setValues({});
                  setRawNumericInputs({});
                  setFieldStates({});
                  setFieldJustifications({});
                  setActiveSectionIdx(0);
                }
              }}
              className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 text-xs font-semibold text-[#142D43] dark:border-slate-700 dark:text-slate-100"
            >
              <PlusCircle className="h-4 w-4" />
              Guardar y crear otro
            </button>
          )}
        </div>
      </div>

      {/* Duplicate with selective fields modal */}
      {showDuplicateModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-700 dark:bg-slate-900">
            <h3 className="text-base font-bold text-[#142D43] dark:text-white">
              Duplicar ficha {formId} con selección de campos reutilizables
            </h3>
            <div className="max-h-60 overflow-y-auto space-y-1.5">
              {catalog.fields.map((f) => (
                <label key={f.fieldId} className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={Boolean(duplicateFields[f.fieldId])}
                    onChange={(e) =>
                      setDuplicateFields((prev) => ({ ...prev, [f.fieldId]: e.target.checked }))
                    }
                  />
                  <span>{f.label}</span>
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDuplicateModal(false)}
                className="min-h-[40px] rounded-lg border border-slate-300 px-3 text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleDuplicate()}
                className="min-h-[40px] rounded-lg bg-[#142D43] px-4 text-xs font-semibold text-white"
              >
                Crear duplicado
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
