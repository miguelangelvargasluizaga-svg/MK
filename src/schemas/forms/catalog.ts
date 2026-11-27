import type { FormId } from '../../domain/models/types';
import type { CatalogFormDefinition, MissingSourceDocumentRecord } from './catalogTypes';
import { FORMS_PART_1 } from './formsPart1';
import { FORMS_PART_2 } from './formsPart2';

export const MASTER_CATALOG_VERSION = 'Rev02-Provisional-App-1.0';

export const MISSING_REV02_DOCUMENTS: MissingSourceDocumentRecord[] = [
  {
    fileName: '01_Manual_maestro_Rev02.pdf',
    status: 'no_adjunto',
    impact: 'No se pudo verificar la redacción literal de definiciones operativas ni tablas anexas del manual.',
    provisionalBasis: 'Estructurado según las especificaciones técnicas de los §§ 8–18 del Prompt Maestro.',
  },
  {
    fileName: '02_Fichas_de_campo_Rev02.pdf',
    status: 'no_adjunto',
    impact: 'No se pudo contrastar campo por campo el formato impreso original de las 16 fichas.',
    provisionalBasis: 'Campos y reglas implementados conforme al § 8, § 16 y § 17 del Prompt Maestro.',
  },
  {
    fileName: '03_Libro_maestro_relevamiento_Rev02.xlsx',
    status: 'no_adjunto',
    impact: 'No se pudieron extraer nombres exactos de hojas, columnas o listas de validación del archivo Excel.',
    provisionalBasis: 'Modalidades A y B de ExcelJS implementadas desde el Catálogo Maestro unificado.',
  },
  {
    fileName: '04_Hojas_de_croquis_Rev02.pdf',
    status: 'no_adjunto',
    impact: 'No se pudo verificar el cajetín o simbología gráfica impresa de las hojas de croquis.',
    provisionalBasis: 'Editor de croquis CR-### implementado conforme al § 15 del Prompt Maestro.',
  },
  {
    fileName: '05_Guia_ejemplos_Rev02.pdf',
    status: 'no_adjunto',
    impact: 'No se pudieron importar textualmente los ejemplos ficticios originales del PDF guía.',
    provisionalBasis: 'Ejemplos de ayuda contextual y proyecto demostrativo elaborados con terminología técnica boliviana.',
  },
];

export const MASTER_FORM_CATALOG: CatalogFormDefinition[] = [
  ...FORMS_PART_1,
  ...FORMS_PART_2,
];

export const FORM_CATALOG_BY_ID: Record<FormId, CatalogFormDefinition> =
  MASTER_FORM_CATALOG.reduce((acc, form) => {
    acc[form.formId] = form;
    return acc;
  }, {} as Record<FormId, CatalogFormDefinition>);

export function getCatalogForm(formId: FormId): CatalogFormDefinition {
  return FORM_CATALOG_BY_ID[formId];
}

export function isFieldVisible(
  field: CatalogFormDefinition['fields'][number],
  values: Record<string, unknown>
): boolean {
  if (!field.visibilityCondition) return true;
  const targetVal = values[field.visibilityCondition.fieldId];
  switch (field.visibilityCondition.operator) {
    case 'equals':
      return targetVal === field.visibilityCondition.value;
    case 'not_equals':
      return targetVal !== field.visibilityCondition.value;
    case 'includes':
      return Array.isArray(targetVal) && targetVal.includes(field.visibilityCondition.value);
    case 'truthy':
      return Boolean(targetVal);
    default:
      return true;
  }
}

export function isFieldRequired(
  field: CatalogFormDefinition['fields'][number],
  values: Record<string, unknown>
): boolean {
  if (!isFieldVisible(field, values)) return false;
  if (field.required) return true;
  if (!field.requiredCondition) return false;
  const targetVal = values[field.requiredCondition.fieldId];
  switch (field.requiredCondition.operator) {
    case 'equals':
      return targetVal === field.requiredCondition.value;
    case 'not_equals':
      return targetVal !== field.requiredCondition.value;
    case 'includes':
      return Array.isArray(targetVal) && targetVal.includes(field.requiredCondition.value);
    case 'truthy':
      return targetVal !== null && targetVal !== undefined && targetVal !== '';
    default:
      return false;
  }
}
