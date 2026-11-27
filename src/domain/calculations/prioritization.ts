import type { PrioritizationWeights } from '../models/types';

export const DEFAULT_PRIORITIZATION_WEIGHTS: PrioritizationWeights = {
  version: 'Rev02-Default-1.0',
  updatedAt: '2026-01-01T00:00:00.000Z',
  seguridadPersonas: 25,
  urgenciaIntervencion: 20,
  impactoInstitucional: 20,
  salubridadHabitabilidad: 15,
  viabilidadTecnicaEconomica: 10,
  compatibilidadFinanciador: 10,
};

export interface PrioritizationRatings {
  seguridadPersonas: number | null;
  urgenciaIntervencion: number | null;
  impactoInstitucional: number | null;
  salubridadHabitabilidad: number | null;
  viabilidadTecnicaEconomica: number | null;
  compatibilidadFinanciador: number | null;
}

export type PrioritizationCriterionKey = keyof PrioritizationRatings;

export const PRIORITIZATION_CRITERIA_META: Array<{
  key: PrioritizationCriterionKey;
  label: string;
  description: string;
}> = [
  {
    key: 'seguridadPersonas',
    label: 'Seguridad de las personas',
    description: 'Grado de exposición o riesgo físico directo para ocupantes y personal.',
  },
  {
    key: 'urgenciaIntervencion',
    label: 'Urgencia de intervención',
    description: 'Velocidad de deterioro o riesgo de agravamiento si no se interviene.',
  },
  {
    key: 'impactoInstitucional',
    label: 'Impacto institucional',
    description: 'Afectación a la continuidad del servicio o funcionamiento esencial.',
  },
  {
    key: 'salubridadHabitabilidad',
    label: 'Salubridad y habitabilidad',
    description: 'Condiciones higiénicas, ventilación, agua, saneamiento y confort básico.',
  },
  {
    key: 'viabilidadTecnicaEconomica',
    label: 'Viabilidad técnica y económica',
    description: 'Factibilidad constructiva preliminar en sitio y relación costo-beneficio.',
  },
  {
    key: 'compatibilidadFinanciador',
    label: 'Compatibilidad con el financiador',
    description: 'Alineamiento con requisitos del financiador registrados en F-01 (sin suposiciones).',
  },
];

export interface PrioritizationCalculation {
  contributions: Record<PrioritizationCriterionKey, number | null>;
  partialScore: number;
  pendingWeight: number;
  finalScore: number | null;
  isComplete: boolean;
  evaluatedCount: number;
}

export function validateWeightsSum(weights: PrioritizationWeights): {
  valid: boolean;
  total: number;
} {
  const total =
    weights.seguridadPersonas +
    weights.urgenciaIntervencion +
    weights.impactoInstitucional +
    weights.salubridadHabitabilidad +
    weights.viabilidadTecnicaEconomica +
    weights.compatibilidadFinanciador;
  return {
    valid: Math.abs(total - 100) < 0.0001,
    total,
  };
}

export function calculatePrioritization(
  ratings: PrioritizationRatings,
  weights: PrioritizationWeights = DEFAULT_PRIORITIZATION_WEIGHTS
): PrioritizationCalculation {
  const keys: PrioritizationCriterionKey[] = [
    'seguridadPersonas',
    'urgenciaIntervencion',
    'impactoInstitucional',
    'salubridadHabitabilidad',
    'viabilidadTecnicaEconomica',
    'compatibilidadFinanciador',
  ];

  const contributions: Record<PrioritizationCriterionKey, number | null> = {
    seguridadPersonas: null,
    urgenciaIntervencion: null,
    impactoInstitucional: null,
    salubridadHabitabilidad: null,
    viabilidadTecnicaEconomica: null,
    compatibilidadFinanciador: null,
  };

  let partialScore = 0;
  let pendingWeight = 0;
  let evaluatedCount = 0;

  for (const key of keys) {
    const rating = ratings[key];
    const weight = weights[key];

    if (
      rating !== null &&
      rating !== undefined &&
      Number.isInteger(rating) &&
      rating >= 1 &&
      rating <= 5
    ) {
      const contrib = (rating / 5) * weight;
      contributions[key] = Number(contrib.toFixed(4));
      partialScore += contrib;
      evaluatedCount += 1;
    } else {
      contributions[key] = null;
      pendingWeight += weight;
    }
  }

  const roundedPartial = Number(partialScore.toFixed(2));
  const roundedPending = Number(pendingWeight.toFixed(2));
  const isComplete = evaluatedCount === keys.length;

  return {
    contributions,
    partialScore: roundedPartial,
    pendingWeight: roundedPending,
    finalScore: isComplete ? roundedPartial : null,
    isComplete,
    evaluatedCount,
  };
}
