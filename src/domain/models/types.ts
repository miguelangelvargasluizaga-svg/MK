export type UUID = string;

export type FieldState =
  | 'completado'
  | 'pendiente'
  | 'no_aplica'
  | 'no_verificado'
  | 'no_disponible'
  | 'requiere_estudio';

export type FormId =
  | 'F-01'
  | 'F-02'
  | 'F-03'
  | 'F-04'
  | 'F-05'
  | 'F-06'
  | 'F-07'
  | 'F-08'
  | 'F-09'
  | 'F-10'
  | 'F-11'
  | 'F-12'
  | 'F-13'
  | 'F-14'
  | 'F-15'
  | 'F-16';

export type FieldDataType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'date'
  | 'select'
  | 'multiselect'
  | 'boolean'
  | 'checkbox'
  | 'relation';

export type FormCompletionStatus =
  | 'borrador'
  | 'incompleto'
  | 'completo'
  | 'completo_con_pendientes'
  | 'no_aplica';

export type VisitPhase = 'fase_1' | 'fase_2';
export type VisitStatus = 'abierta' | 'cierre_provisional' | 'cerrada';

export type ComponentCivilType =
  | 'edificacion_existente'
  | 'ambiente_interior'
  | 'elemento_estructural'
  | 'instalacion_hidrosanitaria'
  | 'instalacion_electrica'
  | 'instalacion_gas'
  | 'obra_exterior'
  | 'necesidad_ampliacion'
  | 'necesidad_construccion_nueva'
  | 'otro_componente_autorizado';

export type MeasurementMethod =
  | 'medido_directamente'
  | 'calculado'
  | 'estimado'
  | 'declarado'
  | 'pendiente_verificacion';

export type RiskClassification = 'Bajo' | 'Moderado' | 'Alto' | 'Crítico';

export type PendingCategory =
  | 'resolver_en_visita'
  | 'solicitar_documentacion'
  | 'ensayo_especializado'
  | 'verificar_informacion'
  | 'revisar_posteriormente'
  | 'gestionar_visita_complementaria';

export type PendingStatus = 'abierto' | 'resuelto' | 'aplazado' | 'no_aplica';

export type AuditSeverity =
  | 'error_documental'
  | 'advertencia'
  | 'recomendacion'
  | 'pendiente_justificado'
  | 'revision_especializada';

export type RecommendationLevel =
  | 'obligatorio'
  | 'recomendado'
  | 'opcional'
  | 'no_aplicable'
  | 'pendiente_confirmacion';

export type RecommendationDecision = 'pendiente' | 'aceptada' | 'rechazada' | 'aplazada';

export interface BaseEntity {
  id: UUID;
  createdAt: string;
  updatedAt: string;
  schemaRevision: string;
  archived?: boolean;
}

export interface PrioritizationWeights {
  version: string;
  updatedAt: string;
  seguridadPersonas: number;
  urgenciaIntervencion: number;
  impactoInstitucional: number;
  salubridadHabitabilidad: number;
  viabilidadTecnicaEconomica: number;
  compatibilidadFinanciador: number;
}

export type UiMode = 'simple' | 'advanced';

export interface LocalConfigEntity {
  id: string; // 'singleton'
  theme: 'light' | 'dark';
  uiMode?: UiMode;
  activeProjectId: UUID | null;
  activeVisitId: UUID | null;
  prioritizationWeights: PrioritizationWeights;
  backupReminderHours: number;
  lastBackupAt: string | null;
  lastOfflineCheckAt: string | null;
  offlineReadyVerified: boolean;
  csvDelimiter: ',' | ';';
  pdfPaperSize: 'letter' | 'a4';
  updatedAt: string;
}

export interface ProjectCounters {
  visit: number;
  unit: number;
  interview: number;
  need: number;
  finding: number;
  photograph: number;
  measurement: number;
  sketch: number;
  risk: number;
  pending: number;
  confirmedModule: number;
  formSeq: Record<string, number>;
}

export interface ProjectEntity extends BaseEntity {
  code: string; // INF-001
  name: string;
  institutionOrSector: string;
  departmentOrLocation: string;
  description: string;
  restrictedFacilityMode: boolean;
  isDemo: boolean;
  counters: ProjectCounters;
}

export interface VisitEntity extends BaseEntity {
  projectId: UUID;
  code: string; // V-001
  title: string;
  visitDate: string;
  visitType: 'inicial' | 'complementaria' | 'verificacion';
  phase: VisitPhase;
  status: VisitStatus;
  phase1ApprovedAt: string | null;
  phase1ApprovedByRole: string | null;
  provisionalClosureReason: string | null;
  notes: string;
}

export interface InspectionUnitEntity extends BaseEntity {
  projectId: UUID;
  visitId: UUID;
  code: string; // U-001
  name: string;
  componentTypes: ComponentCivilType[];
  locationSummary: string;
  provisionalModuleId: UUID | null;
  confirmedModuleId: UUID | null;
  authorizedScopeConfirmed: boolean;
}

export interface ProvisionalModuleEntity extends BaseEntity {
  projectId: UUID;
  name: string;
  description: string;
  interventionType: 'mantenimiento' | 'refaccion' | 'rehabilitacion' | 'ampliacion' | 'obra_nueva' | 'por_definir';
  convertedToConfirmedId: UUID | null;
}

export interface ConfirmedModuleEntity extends BaseEntity {
  projectId: UUID;
  code: string; // M01
  name: string;
  description: string;
  interventionType: 'mantenimiento' | 'refaccion' | 'rehabilitacion' | 'ampliacion' | 'obra_nueva';
  sourceProvisionalModuleId: UUID | null;
}

export interface InterviewEntity extends BaseEntity {
  projectId: UUID;
  visitId: UUID;
  code: string; // ENT-001
  roleTitle: string; // Cargo del entrevistado (no PII innecesaria)
  declaredInfo: string;
  observedInfo: string;
  verifiedInfo: string;
  formResponseId: UUID | null;
}

export interface NeedEntity extends BaseEntity {
  projectId: UUID;
  visitId: UUID;
  unitId: UUID | null;
  code: string; // N-001
  title: string;
  problemSummary: string;
  source: string;
  desiredOutcome: string;
  verificationStatus: 'pendiente' | 'parcial' | 'verificada';
  provisionalModuleId: UUID | null;
  confirmedModuleId: UUID | null;
}

export interface FormDefinitionEntity {
  formId: FormId;
  name: string;
  revision: string;
  repeatRule: string;
  fieldCount: number;
  updatedAt: string;
}

export interface FormResponseEntity extends BaseEntity {
  projectId: UUID;
  visitId: UUID;
  unitId: UUID | null;
  needId: UUID | null;
  findingId: UUID | null;
  confirmedModuleId: UUID | null;
  formId: FormId;
  code: string; // e.g., F04-001 or M01-F04-001 (baseCode preserved)
  baseCode: string; // immutable original sequential code e.g. F04-001
  modulePresentationCode: string | null; // e.g. M01-F04-001
  title: string;
  values: Record<string, unknown>;
  fieldStates: Record<string, FieldState>;
  fieldJustifications: Record<string, string>;
  status: FormCompletionStatus;
  naReason?: string;
}

export interface FindingEntity extends BaseEntity {
  projectId: UUID;
  visitId: UUID;
  unitId: UUID | null;
  needId: UUID | null;
  code: string; // H-001
  title: string;
  description: string;
  category:
    | 'estructural'
    | 'humedad_patologia'
    | 'arquitectonico'
    | 'hidrosanitario'
    | 'electrico'
    | 'gas'
    | 'obra_exterior'
    | 'seguridad_riesgo'
    | 'otro';
  confirmedCause: boolean;
  hasEvidence: boolean;
}

export interface PhotographEntity extends BaseEntity {
  projectId: UUID;
  visitId: UUID;
  unitId: UUID | null;
  needId: UUID | null;
  findingId: UUID | null;
  code: string; // FOT-001
  fileCode: string;
  technicalDescription: string;
  capturedAt: string;
  authorizationConfirmed: boolean;
  privacyReviewed: boolean;
  metadataStripped: boolean;
  mimeType: string;
  width: number;
  height: number;
  imageBlob: Blob;
  thumbnailBlob?: Blob;
  annotationsJson?: string;
}

export interface MeasurementEntity extends BaseEntity {
  projectId: UUID;
  visitId: UUID;
  unitId: UUID | null;
  needId: UUID | null;
  findingId: UUID | null;
  sketchId: UUID | null;
  code: string; // MED-001
  magnitude: string;
  value: number | null;
  unit: string;
  instrument: string;
  method: MeasurementMethod;
  uncertainty: string;
  formulaUsed: string;
  notes: string;
  isPreliminary: boolean;
}

export interface SketchObject {
  id: string;
  type: 'freehand' | 'line' | 'rect' | 'circle' | 'arrow' | 'text' | 'dimension';
  x1: number;
  y1: number;
  x2?: number;
  y2?: number;
  points?: Array<{ x: number; y: number }>;
  color: string;
  strokeWidth: number;
  text?: string;
  dimensionLabel?: string;
}

export type SketchCaptureMode = 'dibujo' | 'archivo' | 'pendiente_adjuntar';
export type SketchAttachmentStatus = 'completo' | 'pendiente_adjuntar';

export interface SketchEntity extends BaseEntity {
  projectId: UUID;
  visitId: UUID;
  unitId: UUID | null;
  needId: UUID | null;
  findingId: UUID | null;
  code: string; // CR-001
  title: string;
  captureMode: SketchCaptureMode;
  attachmentStatus: SketchAttachmentStatus;
  objects: SketchObject[];
  svgText: string;
  pngBlob?: Blob;
  uploadedFileBlob?: Blob;
  uploadedFileName?: string;
  uploadedMimeType?: string;
  uploadedFileSize?: number;
  pendingAttachmentNote?: string;
  linkedPendingTaskId?: UUID | null;
  hasVerifiableScale: boolean;
  scaleNote: string;
  authorizedCivilOnly: boolean;
}

export interface RiskEntity extends BaseEntity {
  projectId: UUID;
  visitId: UUID;
  unitId: UUID | null;
  needId: UUID | null;
  code: string; // R-001
  activity: string;
  hazard: string;
  consequence: string;
  probability: number | null; // 1..5
  severity: number | null; // 1..5
  riskValue: number | null; // P x S
  classification: RiskClassification | null;
  immediateDanger: boolean; // Extensión informática obligatoria
  preventiveMeasure: string;
  responsibleRole: string;
  controlStatus: 'pendiente' | 'en_implementacion' | 'implementado' | 'requiere_detencion';
  verificationNotes: string;
  observations: string;
}

export interface PrioritizationEntity extends BaseEntity {
  projectId: UUID;
  visitId: UUID;
  needId: UUID;
  code: string; // F15-001
  ratings: {
    seguridadPersonas: number | null;
    urgenciaIntervencion: number | null;
    impactoInstitucional: number | null;
    salubridadHabitabilidad: number | null;
    viabilidadTecnicaEconomica: number | null;
    compatibilidadFinanciador: number | null;
  };
  weightsSnapshot: PrioritizationWeights;
  partialScore: number; // 0..100
  pendingWeight: number; // 0..100
  finalScore: number | null; // null if pendingWeight > 0
  evidenceSummary: string;
  technicalValidation: string;
}

export interface ComplementaryStudyEntity extends BaseEntity {
  projectId: UUID;
  visitId: UUID;
  unitId: UUID | null;
  needId: UUID | null;
  sourceFormId: FormId;
  studyType: string;
  justification: string;
  status: 'solicitado' | 'en_curso' | 'completado' | 'descartado';
}

export interface ObservationEntity extends BaseEntity {
  projectId: UUID;
  visitId: UUID;
  unitId: UUID | null;
  needId: UUID | null;
  text: string;
  category: 'tecnica' | 'operativa_autorizada' | 'documental';
}

export interface PendingTaskEntity extends BaseEntity {
  projectId: UUID;
  visitId: UUID;
  unitId: UUID | null;
  needId: UUID | null;
  formResponseId: UUID | null;
  formId: FormId | null;
  sketchId?: UUID | null;
  code: string; // PEND-001
  description: string;
  missingInfoType: string;
  category: PendingCategory;
  responsibleRole: string;
  targetDate: string;
  priority: 'alta' | 'media' | 'baja';
  status: PendingStatus;
  observations: string;
  resolutionEvidence: string;
}

export interface AuthorizedDocumentEntity extends BaseEntity {
  projectId: UUID;
  visitId: UUID;
  title: string;
  docType: string;
  authorizedByRole: string;
  notes: string;
  availableOnSite: boolean;
}

export interface ChangeHistoryEntity {
  id: UUID;
  timestamp: string;
  projectId: UUID;
  visitId?: UUID | null;
  entityType: string;
  entityId: UUID;
  entityCode?: string;
  action: 'crear' | 'actualizar' | 'archivar' | 'cerrar' | 'reabrir' | 'restaurar' | 'convertir_modulo';
  summary: string;
}

export interface BackupLogEntity {
  id: UUID;
  createdAt: string;
  scope: 'completo' | 'proyecto' | 'visita';
  projectId: UUID | null;
  visitId: UUID | null;
  encrypted: boolean;
  sha256: string;
  sizeBytes: number;
  fileName: string;
}

export interface ExportLogEntity {
  id: UUID;
  createdAt: string;
  projectId: UUID;
  visitId: UUID | null;
  format: 'pdf' | 'xlsx_libro' | 'xlsx_consolidado' | 'csv' | 'docx' | 'zip';
  fileName: string;
  recordCount: number;
}

export interface RecommendationDecisionRecord {
  id: string; // deterministic rule+target key
  projectId: UUID;
  visitId: UUID;
  ruleId: string;
  targetFormId: FormId;
  decision: RecommendationDecision;
  justification: string;
  updatedAt: string;
}
