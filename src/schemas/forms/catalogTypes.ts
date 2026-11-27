import type { FieldDataType, FormId } from '../../domain/models/types';

export interface CatalogFieldCondition {
  fieldId: string;
  operator: 'equals' | 'not_equals' | 'includes' | 'truthy';
  value?: unknown;
}

export interface CatalogFieldValidation {
  min?: number;
  max?: number;
  minLength?: number;
  integerOnly?: boolean;
  allowNullWithJustification?: boolean;
}

export interface CatalogFieldDefinition {
  fieldId: string;
  label: string;
  section: string;
  description: string;
  example: string;
  dataType: FieldDataType;
  unit?: string;
  unitOptions?: string[];
  options?: string[];
  required: boolean;
  requiredCondition?: CatalogFieldCondition;
  visibilityCondition?: CatalogFieldCondition;
  validation?: CatalogFieldValidation;
  dependencies?: string[];
  formula?: string;
  crossReferences?: FormId[];
  order: number;
  documentOrigin: string;
  isAppExtension: boolean;
}

export interface CatalogFormDefinition {
  formId: FormId;
  officialName: string;
  shortTitle: string;
  documentRevision: string;
  repeatRule: 'una_por_visita' | 'una_por_entrevistado' | 'una_por_necesidad' | 'una_por_unidad' | 'una_por_patologia' | 'una_por_instalacion' | 'una_por_sector' | 'una_por_foto' | 'una_por_medicion' | 'una_por_riesgo';
  repeatDescription: string;
  phaseScope: 'fase_1' | 'fase_2' | 'ambas';
  allowNotApplicable: boolean;
  disclaimer?: string;
  crossReferences: FormId[];
  fields: CatalogFieldDefinition[];
}

export interface MissingSourceDocumentRecord {
  fileName: string;
  status: 'no_adjunto';
  impact: string;
  provisionalBasis: string;
}
