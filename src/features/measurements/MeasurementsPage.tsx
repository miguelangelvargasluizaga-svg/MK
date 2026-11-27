import React, { useMemo, useState } from 'react';
import { Calculator, CheckCircle2, Ruler, Trash2 } from 'lucide-react';
import { db } from '../../database/db';
import { saveFormResponse, saveMeasurement } from '../../database/repositories/surveyRepository';
import {
  calculateCircularArea,
  calculateCylindricalVolume,
  calculatePrismaticVolume,
  calculateRectangularArea,
  calculateRectangularPerimeter,
  calculateSlopePercent,
  calculateTriangularArea,
  convertUnit,
} from '../../domain/calculations/engineering';
import { formatSpanishNumber, parseSpanishNumber } from '../../domain/calculations/spanishNumber';
import type { MeasurementMethod } from '../../domain/models/types';
import { useActiveSurvey } from '../../hooks/useActiveSurvey';

type CalcMode =
  | 'area_rect'
  | 'area_tri'
  | 'area_circ'
  | 'perimetro'
  | 'vol_prism'
  | 'vol_cil'
  | 'pendiente'
  | 'conversion';

const METHOD_LABELS: Record<MeasurementMethod, string> = {
  medido_directamente: 'Medido directamente en sitio',
  calculado: 'Calculado desde mediciones directas',
  estimado: 'Estimado visualmente',
  declarado: 'Declarado por entrevista',
  pendiente_verificacion: 'Pendiente de verificación',
};

export const MeasurementsPage: React.FC = () => {
  const survey = useActiveSurvey();
  const activeProject = survey?.activeProject;
  const activeVisit = survey?.activeVisit;
  const units = (survey?.units || []).filter((u) => !u.archived);
  const needs = (survey?.needs || []).filter((n) => !n.archived);
  const findings = (survey?.findings || []).filter((f) => !f.archived);
  const measurements = (survey?.measurements || []).filter((m) => !m.archived);

  const [mode, setMode] = useState<CalcMode>('area_rect');
  const [valA, setValA] = useState('');
  const [valB, setValB] = useState('');
  const [valC, setValC] = useState('');
  const [baseUnit, setBaseUnit] = useState('m');
  const [convFrom, setConvFrom] = useState('cm');
  const [convTo, setConvTo] = useState('m');

  // Form fields for saving MED-###
  const [magnitude, setMagnitude] = useState('');
  const [manualValue, setManualValue] = useState('');
  const [manualUnit, setManualUnit] = useState('m');
  const [instrument, setInstrument] = useState('Cinta métrica / Distanciómetro láser');
  const [method, setMethod] = useState<MeasurementMethod>('calculado');
  const [uncertainty, setUncertainty] = useState('');
  const [notes, setNotes] = useState('');
  const [unitId, setUnitId] = useState('');
  const [needId, setNeedId] = useState('');
  const [findingId, setFindingId] = useState('');
  const [alsoCreateF13, setAlsoCreateF13] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  const numA = parseSpanishNumber(valA);
  const numB = parseSpanishNumber(valB);
  const numC = parseSpanishNumber(valC);

  const calcResult = useMemo(() => {
    switch (mode) {
      case 'area_rect':
        return calculateRectangularArea(numA, numB, baseUnit);
      case 'area_tri':
        return calculateTriangularArea(numA, numB, baseUnit);
      case 'area_circ':
        return calculateCircularArea(numA, baseUnit);
      case 'perimetro':
        return calculateRectangularPerimeter(numA, numB, baseUnit);
      case 'vol_prism':
        return calculatePrismaticVolume(numA, numB, numC, baseUnit);
      case 'vol_cil':
        return calculateCylindricalVolume(numA, numC, baseUnit);
      case 'pendiente':
        return calculateSlopePercent(numA, numB);
      case 'conversion': {
        const converted = convertUnit(numA, convFrom, convTo);
        return {
          value: converted,
          unit: convTo,
          formulaText: `Conversión ${valA || '?'} ${convFrom} → ${convTo}`,
          disclaimer: 'Conversión de unidades exactas de referencia en campo.',
        };
      }
    }
  }, [mode, numA, numB, numC, baseUnit, convFrom, convTo, valA]);

  const applyCalcToForm = () => {
    if (calcResult.value === null) return;
    setManualValue(formatSpanishNumber(calcResult.value));
    setManualUnit(calcResult.unit);
    if (!magnitude.trim()) {
      const defaults: Record<CalcMode, string> = {
        area_rect: 'Área de ambiente o superficie',
        area_tri: 'Área triangular de cubierta o muro',
        area_circ: 'Área circular de pozo o elemento',
        perimetro: 'Perímetro de muro o ambiente',
        vol_prism: 'Volumen geométrico preliminar',
        vol_cil: 'Volumen de tanque o columna cilíndrica',
        pendiente: 'Pendiente longitudinal o de cubierta',
        conversion: 'Medición convertida',
      };
      setMagnitude(defaults[mode]);
    }
    setMethod(mode === 'conversion' ? 'medido_directamente' : 'calculado');
  };

  const handleSaveMeasurement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !activeVisit) return;
    const parsed = manualValue.trim() === '' ? null : parseSpanishNumber(manualValue);
    if (!magnitude.trim()) {
      setFeedback('Indique la magnitud medida o calculada.');
      return;
    }
    if (parsed !== null && !manualUnit.trim()) {
      setFeedback('Toda medición con valor numérico requiere indicar su unidad.');
      return;
    }

    const formulaUsed = calcResult.value !== null ? calcResult.formulaText : '';
    const saved = await saveMeasurement({
      projectId: activeProject.id,
      visitId: activeVisit.id,
      unitId: unitId || null,
      needId: needId || null,
      findingId: findingId || null,
      sketchId: null,
      magnitude: magnitude.trim(),
      value: parsed,
      unit: manualUnit.trim(),
      instrument: instrument.trim(),
      method,
      uncertainty: uncertainty.trim(),
      formulaUsed,
      notes: notes.trim(),
    });

    if (alsoCreateF13) {
      await saveFormResponse({
        projectId: activeProject.id,
        visitId: activeVisit.id,
        unitId: unitId || null,
        needId: needId || null,
        findingId: findingId || null,
        formId: 'F-13',
        title: `F-13 · ${saved.magnitude}`,
        values: {
          f13_elemento: saved.magnitude,
          f13_magnitud: saved.magnitude,
          f13_valor: saved.value,
          f13_unidad: saved.unit,
          f13_metodo: saved.method,
          f13_instrumento: saved.instrument,
          f13_formula: saved.formulaUsed,
          f13_notas: saved.notes,
        },
        fieldStates: {
          f13_elemento: 'completado',
          f13_magnitud: 'completado',
          f13_valor: saved.value === null ? 'pendiente' : 'completado',
          f13_unidad: saved.unit ? 'completado' : 'pendiente',
          f13_metodo: 'completado',
          f13_instrumento: saved.instrument ? 'completado' : 'pendiente',
        },
        fieldJustifications: {},
      });
    }

    setFeedback(
      `Medición ${saved.code} guardada${alsoCreateF13 ? ' y vinculada en una ficha F-13' : ''}.`
    );
    setMagnitude('');
    setManualValue('');
    setNotes('');
  };

  if (!activeProject || !activeVisit) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#112233]">
        <h1 className="text-xl font-bold">Calculadora Técnica y Mediciones</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Seleccione o cree un proyecto y visita activa para registrar mediciones MED-###.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#142D43] dark:text-white">
          Calculadora Técnica Offline y Mediciones (MED / F-13)
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Acepta coma decimal (ej. 3,45). Si no se dispone del dato, déjelo vacío (se registra como null/Pendiente, nunca como 0).
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Calculator */}
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#112233] lg:col-span-6">
          <div className="flex items-center gap-2">
            <Calculator className="h-5 w-5 text-[#367395]" />
            <h2 className="text-base font-semibold text-[#142D43] dark:text-white">
              Calculadora de campo (100% offline)
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(
              [
                ['area_rect', 'Área rect.'],
                ['area_tri', 'Área triáng.'],
                ['area_circ', 'Área círc.'],
                ['perimetro', 'Perímetro'],
                ['vol_prism', 'Vol. prism.'],
                ['vol_cil', 'Vol. cilínd.'],
                ['pendiente', 'Pendiente %'],
                ['conversion', 'Conversor'],
              ] as Array<[CalcMode, string]>
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setMode(k)}
                className={`min-h-[40px] rounded-lg border px-2 py-1.5 text-xs font-semibold transition-colors ${
                  mode === k
                    ? 'border-[#142D43] bg-[#142D43] text-white dark:border-[#367395] dark:bg-[#367395]'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {mode !== 'pendiente' && mode !== 'conversion' && (
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">Unidad lineal base</label>
              <select
                value={baseUnit}
                onChange={(e) => setBaseUnit(e.target.value)}
                className="mt-1 min-h-[38px] rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="m">Metros (m)</option>
                <option value="cm">Centímetros (cm)</option>
                <option value="mm">Milímetros (mm)</option>
              </select>
            </div>
          )}

          {mode === 'conversion' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">De</label>
                <select
                  value={convFrom}
                  onChange={(e) => setConvFrom(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="mm">mm</option>
                  <option value="cm">cm</option>
                  <option value="m">m</option>
                  <option value="cm²">cm²</option>
                  <option value="m²">m²</option>
                  <option value="ha">ha</option>
                  <option value="l">l (litros)</option>
                  <option value="m³">m³</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">A</label>
                <select
                  value={convTo}
                  onChange={(e) => setConvTo(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="mm">mm</option>
                  <option value="cm">cm</option>
                  <option value="m">m</option>
                  <option value="cm²">cm²</option>
                  <option value="m²">m²</option>
                  <option value="ha">ha</option>
                  <option value="l">l (litros)</option>
                  <option value="m³">m³</option>
                </select>
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {mode === 'area_tri'
                  ? 'Base'
                  : mode === 'area_circ' || mode === 'vol_cil'
                    ? 'Radio'
                    : mode === 'pendiente'
                      ? 'Desnivel vertical'
                      : mode === 'conversion'
                        ? 'Valor'
                        : 'Largo'}
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={valA}
                onChange={(e) => setValA(e.target.value)}
                placeholder="Ej.: 4,50"
                className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            {mode !== 'area_circ' && mode !== 'vol_cil' && mode !== 'conversion' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {mode === 'area_tri'
                    ? 'Altura'
                    : mode === 'pendiente'
                      ? 'Distancia horizontal'
                      : 'Ancho'}
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={valB}
                  onChange={(e) => setValB(e.target.value)}
                  placeholder="Ej.: 3,20"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            )}

            {(mode === 'vol_prism' || mode === 'vol_cil') && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">Altura</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={valC}
                  onChange={(e) => setValC(e.target.value)}
                  placeholder="Ej.: 2,80"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            )}
          </div>

          <div className="rounded-lg border border-slate-200 bg-[#F3F5F7] p-4 dark:border-slate-700 dark:bg-slate-900">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">Resultado calculado</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#142D43] tabular-nums dark:text-white">
              {calcResult.value !== null ? `${formatSpanishNumber(calcResult.value)} ${calcResult.unit}` : 'Pendiente / Incompatible'}
            </p>
            <p className="mt-1 font-mono text-xs text-slate-600 dark:text-slate-300">{calcResult.formulaText}</p>
            <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">{calcResult.disclaimer}</p>
            <button
              type="button"
              disabled={calcResult.value === null}
              onClick={applyCalcToForm}
              className="mt-3 inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#367395] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2a5c78] disabled:opacity-40"
            >
              <Ruler className="h-4 w-4" />
              Copiar resultado al registro MED-###
            </button>
          </div>
        </section>

        {/* Save Measurement Form */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#112233] lg:col-span-6">
          <h2 className="text-base font-semibold text-[#142D43] dark:text-white">
            Registrar medición en expediente (MED-###)
          </h2>

          <form onSubmit={handleSaveMeasurement} className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Magnitud o elemento medido *
              </label>
              <input
                type="text"
                required
                value={magnitude}
                onChange={(e) => setMagnitude(e.target.value)}
                placeholder="Ej.: Longitud de fisura en viga V-01"
                className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Valor (vacío = Pendiente)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={manualValue}
                  onChange={(e) => setManualValue(e.target.value)}
                  placeholder="Ej.: 2,35"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">Unidad</label>
                <input
                  type="text"
                  value={manualUnit}
                  onChange={(e) => setManualUnit(e.target.value)}
                  placeholder="m, m², m³, %, mm..."
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">Método</label>
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value as MeasurementMethod)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                >
                  {Object.entries(METHOD_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">Instrumento</label>
                <input
                  type="text"
                  value={instrument}
                  onChange={(e) => setInstrument(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <select
                aria-label="Unidad vinculada"
                value={unitId}
                onChange={(e) => setUnitId(e.target.value)}
                className="min-h-[38px] rounded-lg border border-slate-300 px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="">Unidad (opc.)</option>
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.code}
                  </option>
                ))}
              </select>
              <select
                aria-label="Necesidad vinculada"
                value={needId}
                onChange={(e) => setNeedId(e.target.value)}
                className="min-h-[38px] rounded-lg border border-slate-300 px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="">Necesidad (opc.)</option>
                {needs.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.code}
                  </option>
                ))}
              </select>
              <select
                aria-label="Hallazgo vinculado"
                value={findingId}
                onChange={(e) => setFindingId(e.target.value)}
                className="min-h-[38px] rounded-lg border border-slate-300 px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="">Hallazgo (opc.)</option>
                {findings.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.code}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={uncertainty}
                onChange={(e) => setUncertainty(e.target.value)}
                placeholder="Incertidumbre (opc., ej.: ±2 mm)"
                className="min-h-[38px] rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
              />
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Observaciones técnicas"
                className="min-h-[38px] rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={alsoCreateF13}
                onChange={(e) => setAlsoCreateF13(e.target.checked)}
                className="h-4 w-4"
              />
              Generar también registro en ficha F-13 (Registro de mediciones y cálculos)
            </label>

            <button
              type="submit"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#27826B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1f6b58]"
            >
              <CheckCircle2 className="h-4 w-4" />
              Guardar medición MED-###
            </button>

            {feedback && (
              <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                {feedback}
              </p>
            )}
          </form>
        </section>
      </div>

      {/* Measurements Table */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#112233]">
        <h2 className="text-base font-semibold text-[#142D43] dark:text-white">
          Mediciones registradas en la visita ({measurements.length})
        </h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-700 dark:text-slate-400">
              <tr>
                <th className="py-2 pr-3">Código</th>
                <th className="py-2 pr-3">Magnitud</th>
                <th className="py-2 pr-3">Valor</th>
                <th className="py-2 pr-3">Método</th>
                <th className="py-2 pr-3">Instrumento</th>
                <th className="py-2 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {measurements.map((m) => (
                <tr key={m.id}>
                  <td className="py-2.5 pr-3 font-mono font-semibold text-[#367395]">{m.code}</td>
                  <td className="py-2.5 pr-3 font-medium text-[#142D43] dark:text-white">
                    <div>{m.magnitude}</div>
                    {m.formulaUsed && <div className="font-mono text-[11px] text-slate-500">{m.formulaUsed}</div>}
                  </td>
                  <td className="py-2.5 pr-3 font-mono tabular-nums">
                    {m.value !== null ? `${formatSpanishNumber(m.value)} ${m.unit}` : 'Pendiente'}
                  </td>
                  <td className="py-2.5 pr-3">{METHOD_LABELS[m.method]}</td>
                  <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300">{m.instrument || '—'}</td>
                  <td className="py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        void db.measurements.update(m.id, {
                          archived: true,
                          updatedAt: new Date().toISOString(),
                        })
                      }
                      aria-label={`Archivar ${m.code}`}
                      className="inline-flex min-h-[32px] items-center rounded border border-slate-200 px-2 text-slate-500 hover:text-red-600 dark:border-slate-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
              {measurements.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500">
                    No existen mediciones registradas en esta visita.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
