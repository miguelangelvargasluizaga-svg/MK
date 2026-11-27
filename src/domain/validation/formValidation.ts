import { z } from 'zod';
import { parseSpanishNumber } from '../calculations/spanishNumber';
import type { FieldState, FormCompletionStatus, FormId } from '../models/types';
import { getCatalogForm, isFieldRequired, isFieldVisible } from '../../schemas/forms/catalog';

export interface FieldValidationError {
  fieldId: string;
  label: string;
  message: string;
}

export interface FormEvaluationResult {
  valid: boolean;
  errors: FieldValidationError[];
  completedRequiredCount: number;
  totalRequiredCount: number;
  justifiedPendingCount: number;
  unjustifiedNaCount: number;
  status: FormCompletionStatus;
}

export const nonEmptyTextSchema = z.string().trim().min(1, 'Campo obligatorio');

export function evaluateFormResponse(
  formId: FormId,
  values: Record<string, unknown>,
  fieldStates: Record<string, FieldState>,
  fieldJustifications: Record<string, string>,
  formMarkedNa = false,
  formNaReason = ''
): FormEvaluationResult {
  const catalog = getCatalogForm(formId);

  if (formMarkedNa) {
    if (!formNaReason || formNaReason.trim().length < 5) {
      return {
        valid: false,
        errors: [
          {
            fieldId: '_naReason',
            label: 'Motivo de No aplica',
            message: 'Debe registrar una justificación clara para marcar la ficha como No aplica.',
          },
        ],
        completedRequiredCount: 0,
        totalRequiredCount: 1,
        justifiedPendingCount: 0,
        unjustifiedNaCount: 1,
        status: 'incompleto',
      };
    }
    return {
      valid: true,
      errors: [],
      completedRequiredCount: 1,
      totalRequiredCount: 1,
      justifiedPendingCount: 0,
      unjustifiedNaCount: 0,
      status: 'no_aplica',
    };
  }

  const errors: FieldValidationError[] = [];
  let completedRequiredCount = 0;
  let totalRequiredCount = 0;
  let justifiedPendingCount = 0;
  let unjustifiedNaCount = 0;

  for (const field of catalog.fields) {
    if (!isFieldVisible(field, values)) continue;

    const rawValue = values[field.fieldId];
    const state = fieldStates[field.fieldId] || 'pendiente';
    const justification = (fieldJustifications[field.fieldId] || '').trim();
    const required = isFieldRequired(field, values);

    const hasValue = (() => {
      if (rawValue === null || rawValue === undefined) return false;
      if (typeof rawValue === 'string') return rawValue.trim().length > 0;
      if (Array.isArray(rawValue)) return rawValue.length > 0;
      if (typeof rawValue === 'boolean') return true;
      if (typeof rawValue === 'number') return Number.isFinite(rawValue);
      return Boolean(rawValue);
    })();

    // Validate number format & bounds when provided
    if (field.dataType === 'number' && rawValue !== null && rawValue !== undefined && rawValue !== '') {
      const parsed = parseSpanishNumber(rawValue);
      if (parsed === null) {
        errors.push({
          fieldId: field.fieldId,
          label: field.label,
          message: 'Ingrese un valor numérico válido (admite coma o punto decimal).',
        });
      } else {
        if (field.validation?.integerOnly && !Number.isInteger(parsed)) {
          errors.push({
            fieldId: field.fieldId,
            label: field.label,
            message: 'Debe ingresar un número entero.',
          });
        }
        if (field.validation?.min !== undefined && parsed < field.validation.min) {
          errors.push({
            fieldId: field.fieldId,
            label: field.label,
            message: `El valor mínimo permitido es ${field.validation.min}.`,
          });
        }
        if (field.validation?.max !== undefined && parsed > field.validation.max) {
          errors.push({
            fieldId: field.fieldId,
            label: field.label,
            message: `El valor máximo permitido es ${field.validation.max}.`,
          });
        }
      }
    }

    if (state === 'no_aplica' && !justification) {
      unjustifiedNaCount += 1;
      errors.push({
        fieldId: field.fieldId,
        label: field.label,
        message: 'Al marcar "No aplica" debe indicar una justificación técnica.',
      });
    }

    if (required) {
      totalRequiredCount += 1;
      if (hasValue && (state === 'completado' || state === 'pendiente')) {
        completedRequiredCount += 1;
      } else if (
        state === 'no_aplica' ||
        state === 'no_verificado' ||
        state === 'no_disponible' ||
        state === 'requiere_estudio'
      ) {
        if (justification.length > 0) {
          justifiedPendingCount += 1;
        } else {
          errors.push({
            fieldId: field.fieldId,
            label: field.label,
            message: `El estado "${state.replace('_', ' ')}" requiere una breve justificación.`,
          });
        }
      } else {
        errors.push({
          fieldId: field.fieldId,
          label: field.label,
          message: 'Campo obligatorio pendiente de llenado o justificación.',
        });
      }
    }
  }

  let status: FormCompletionStatus = 'borrador';
  if (errors.length === 0 && totalRequiredCount > 0) {
    status = justifiedPendingCount > 0 ? 'completo_con_pendientes' : 'completo';
  } else if (completedRequiredCount > 0 || justifiedPendingCount > 0) {
    status = 'incompleto';
  }

  return {
    valid: errors.length === 0,
    errors,
    completedRequiredCount,
    totalRequiredCount,
    justifiedPendingCount,
    unjustifiedNaCount,
    status,
  };
}
