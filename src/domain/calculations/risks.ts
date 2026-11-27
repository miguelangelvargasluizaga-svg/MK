import type { RiskClassification } from '../models/types';

export interface ScaleOption {
  value: number;
  label: string;
  description: string;
}

export const PROBABILITY_SCALE: ScaleOption[] = [
  { value: 1, label: 'Rara', description: 'Puede ocurrir solo en circunstancias excepcionales.' },
  { value: 2, label: 'Poco probable', description: 'Podría ocurrir en algún momento, con baja frecuencia.' },
  { value: 3, label: 'Posible', description: 'Puede ocurrir ocasionalmente durante la operación o uso.' },
  { value: 4, label: 'Probable', description: 'Ocurrirá probablemente en la mayoría de las circunstancias.' },
  { value: 5, label: 'Muy probable / frecuente', description: 'Se espera que ocurra de manera continua o frecuente.' },
];

export const SEVERITY_SCALE: ScaleOption[] = [
  { value: 1, label: 'Insignificante', description: 'Sin lesiones o molestias menores sin daño material relevante (provisional Rev. 02).' },
  { value: 2, label: 'Menor', description: 'Lesión leve sin incapacidad o deterioro físico menor localizado (provisional Rev. 02).' },
  { value: 3, label: 'Moderada', description: 'Lesión con atención médica o afectación funcional moderada de la unidad (provisional Rev. 02).' },
  { value: 4, label: 'Mayor', description: 'Lesión grave o afectación severa de uso, salubridad o componente civil (provisional Rev. 02).' },
  { value: 5, label: 'Catastrófica', description: 'Riesgo de fatalidad, incapacidad permanente o colapso/falla crítica (provisional Rev. 02).' },
];

export interface RiskEvaluationResult {
  riskValue: number | null;
  classification: RiskClassification | null;
  requiresImmediateStop: boolean;
  immediateInstruction: string | null;
  disclaimer: string;
}

export function classifyRiskValue(value: number): RiskClassification {
  if (value >= 1 && value <= 4) return 'Bajo';
  if (value >= 5 && value <= 9) return 'Moderado';
  if (value >= 10 && value <= 16) return 'Alto';
  return 'Crítico';
}

export function evaluateRisk(
  probability: number | null,
  severity: number | null,
  immediateDanger = false
): RiskEvaluationResult {
  const disclaimer =
    'Escalas metodológicas y preliminares de relevamiento; no constituyen una certificación oficial de seguridad industrial ni estructural.';

  const validP =
    probability !== null &&
    Number.isInteger(probability) &&
    probability >= 1 &&
    probability <= 5;
  const validS =
    severity !== null &&
    Number.isInteger(severity) &&
    severity >= 1 &&
    severity <= 5;

  const riskValue = validP && validS ? probability * severity : null;
  const classification = riskValue !== null ? classifyRiskValue(riskValue) : null;

  const requiresImmediateStop = immediateDanger || (riskValue !== null && riskValue >= 17);
  const immediateInstruction = immediateDanger
    ? 'PELIGRO INMEDIATO DETECTADO: Detener inmediatamente la actividad o restringir el acceso en la zona insegura y comunicar de forma directa al responsable competente, independientemente del puntaje numérico.'
    : classification === 'Crítico'
      ? 'RIESGO CRÍTICO: Restringir la exposición y comunicar con prioridad inmediata al responsable competente.'
      : null;

  return {
    riskValue,
    classification,
    requiresImmediateStop,
    immediateInstruction,
    disclaimer,
  };
}
