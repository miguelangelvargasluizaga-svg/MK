import type {
  FindingEntity,
  FormId,
  FormResponseEntity,
  InspectionUnitEntity,
  InterviewEntity,
  MeasurementEntity,
  NeedEntity,
  PhotographEntity,
  PrioritizationEntity,
  RecommendationDecisionRecord,
  RecommendationLevel,
  RiskEntity,
  VisitEntity,
} from '../models/types';

export interface SurveySnapshot {
  visit: VisitEntity;
  units: InspectionUnitEntity[];
  interviews: InterviewEntity[];
  needs: NeedEntity[];
  findings: FindingEntity[];
  formResponses: FormResponseEntity[];
  photographs: PhotographEntity[];
  measurements: MeasurementEntity[];
  risks: RiskEntity[];
  prioritizations: PrioritizationEntity[];
  decisions: RecommendationDecisionRecord[];
}

export interface EngineRecommendation {
  key: string;
  ruleId: string;
  level: RecommendationLevel;
  targetFormId: FormId;
  whatIsMissing: string;
  whyRecommended: string;
  triggerRecordCode: string;
  triggerRecordId: string;
  unitId: string | null;
  needId: string | null;
  decision: RecommendationDecisionRecord | null;
}

const PATHOLOGY_KEYWORDS = [
  'humedad',
  'fisura',
  'grieta',
  'corros',
  'desprendimiento',
  'eflorescencia',
  'deterioro',
  'salitre',
  'filtraci',
];

const HYDRO_KEYWORDS = ['fuga', 'goteo', 'sanitari', 'inodoro', 'desagüe', 'alcantarill', 'evacuaci', 'agua'];
const ELEC_KEYWORDS = ['iluminaci', 'luminaria', 'interruptor', 'tomacorriente', 'eléctric', 'tablero', 'cable'];
const GAS_KEYWORDS = ['gas', 'glp', 'garrafa', 'cañería amarilla', 'olor a gas'];

function containsKeyword(text: string, keywords: string[]): boolean {
  const lower = text.toLowerCase();
  return keywords.some((k) => lower.includes(k));
}

export function runRecommendationEngine(snapshot: SurveySnapshot): EngineRecommendation[] {
  const recommendations: EngineRecommendation[] = [];
  const decisionMap = new Map(snapshot.decisions.map((d) => [d.id, d]));

  const hasForm = (formId: FormId, unitId?: string | null, needId?: string | null) =>
    snapshot.formResponses.some(
      (f) =>
        !f.archived &&
        f.formId === formId &&
        (unitId === undefined || f.unitId === unitId) &&
        (needId === undefined || f.needId === needId)
    );

  const pushRec = (rec: Omit<EngineRecommendation, 'decision'>) => {
    const decision = decisionMap.get(rec.key) || null;
    recommendations.push({ ...rec, decision });
  };

  // REGLA 01: Cada visita requiere su ficha F-01
  if (!hasForm('F-01')) {
    pushRec({
      key: `REGLA-01:${snapshot.visit.id}:F-01`,
      ruleId: 'REGLA 01',
      level: 'obligatorio',
      targetFormId: 'F-01',
      whatIsMissing: 'Falta la ficha F-01. Información general de la visita.',
      whyRecommended: 'Toda visita técnica requiere registrar antecedentes, objeto, permisos y servicios básicos.',
      triggerRecordCode: snapshot.visit.code,
      triggerRecordId: snapshot.visit.id,
      unitId: null,
      needId: null,
    });
  }

  // REGLA 02: Si se registra una entrevista, debe existir una ficha F-02
  for (const interview of snapshot.interviews.filter((i) => !i.archived)) {
    const linked = snapshot.formResponses.some(
      (f) => !f.archived && f.formId === 'F-02' && f.id === interview.formResponseId
    );
    if (!linked && !hasForm('F-02')) {
      pushRec({
        key: `REGLA-02:${interview.id}:F-02`,
        ruleId: 'REGLA 02',
        level: 'obligatorio',
        targetFormId: 'F-02',
        whatIsMissing: `Falta ficha F-02 asociada a la entrevista ${interview.code}.`,
        whyRecommended: 'Toda entrevista a responsables debe diferenciarse en información declarada, observada y verificada.',
        triggerRecordCode: interview.code,
        triggerRecordId: interview.id,
        unitId: null,
        needId: null,
      });
    }
  }

  // REGLA 03: Cada necesidad identificada debe estar respaldada por su ficha F-03
  for (const need of snapshot.needs.filter((n) => !n.archived)) {
    if (!hasForm('F-03', undefined, need.id)) {
      pushRec({
        key: `REGLA-03:${need.id}:F-03`,
        ruleId: 'REGLA 03',
        level: 'obligatorio',
        targetFormId: 'F-03',
        whatIsMissing: `Falta ficha F-03 de respaldo para la necesidad ${need.code}.`,
        whyRecommended: 'Cada necesidad debe documentar problema, afectación, evidencia, fuente y resultado funcional deseado.',
        triggerRecordCode: need.code,
        triggerRecordId: need.id,
        unitId: need.unitId,
        needId: need.id,
      });
    }
  }

  // REGLAS 04..10 por Unidad de Inspección
  for (const unit of snapshot.units.filter((u) => !u.archived)) {
    const types = unit.componentTypes || [];
    const unitFindings = snapshot.findings.filter((f) => !f.archived && f.unitId === unit.id);
    const unitForms = snapshot.formResponses.filter((f) => !f.archived && f.unitId === unit.id);
    const unitBlobText = [
      unit.name,
      unit.locationSummary,
      ...unitFindings.map((f) => `${f.title} ${f.description}`),
      ...unitForms.map((f) => JSON.stringify(f.values)),
    ].join(' ');

    // REGLA 04: Inspección arquitectónica
    if (
      (types.includes('ambiente_interior') || types.includes('edificacion_existente')) &&
      !hasForm('F-04', unit.id)
    ) {
      pushRec({
        key: `REGLA-04:${unit.id}:F-04`,
        ruleId: 'REGLA 04',
        level: 'recomendado',
        targetFormId: 'F-04',
        whatIsMissing: `Falta ficha F-04 (Inspección arquitectónica) para ${unit.code}.`,
        whyRecommended: 'La unidad incluye edificación existente o ambiente interior autorizado.',
        triggerRecordCode: unit.code,
        triggerRecordId: unit.id,
        unitId: unit.id,
        needId: null,
      });
    }

    // REGLA 05: Evaluación estructural preliminar
    const hasStructuralSignal =
      types.includes('elemento_estructural') ||
      unitFindings.some((f) => f.category === 'estructural') ||
      unitForms.some((f) => f.formId === 'F-04' && f.values['f04_indicios_deterioro_estructural'] === true);
    if (hasStructuralSignal && !hasForm('F-05', unit.id)) {
      pushRec({
        key: `REGLA-05:${unit.id}:F-05`,
        ruleId: 'REGLA 05',
        level: 'recomendado',
        targetFormId: 'F-05',
        whatIsMissing: `Se recomienda ficha F-05 (Evaluación estructural preliminar) en ${unit.code}.`,
        whyRecommended: 'Se registraron elementos estructurales o indicios de posible deterioro estructural (requiere evaluación especializada si procede).',
        triggerRecordCode: unit.code,
        triggerRecordId: unit.id,
        unitId: unit.id,
        needId: null,
      });
    }

    // REGLA 06: Patologías constructivas
    const hasPathologySignal =
      unitFindings.some((f) => f.category === 'humedad_patologia') ||
      containsKeyword(unitBlobText, PATHOLOGY_KEYWORDS);
    if (hasPathologySignal && !hasForm('F-06', unit.id)) {
      pushRec({
        key: `REGLA-06:${unit.id}:F-06`,
        ruleId: 'REGLA 06',
        level: 'recomendado',
        targetFormId: 'F-06',
        whatIsMissing: `Se recomienda ficha F-06 (Patologías constructivas) para ${unit.code}.`,
        whyRecommended: 'Se detectaron referencias a humedad, fisuración, corrosión, desprendimientos o deterioro de materiales.',
        triggerRecordCode: unit.code,
        triggerRecordId: unit.id,
        unitId: unit.id,
        needId: null,
      });
    }

    // REGLA 07: Instalaciones hidrosanitarias
    const hasHydroSignal =
      types.includes('instalacion_hidrosanitaria') ||
      unitFindings.some((f) => f.category === 'hidrosanitario') ||
      containsKeyword(unitBlobText, HYDRO_KEYWORDS);
    if (hasHydroSignal && !hasForm('F-07', unit.id)) {
      pushRec({
        key: `REGLA-07:${unit.id}:F-07`,
        ruleId: 'REGLA 07',
        level: 'recomendado',
        targetFormId: 'F-07',
        whatIsMissing: `Se recomienda ficha F-07 (Instalaciones hidrosanitarias) en ${unit.code}.`,
        whyRecommended: 'Se registraron componentes hidrosanitarios, fugas, problemas sanitarios o fallas de evacuación.',
        triggerRecordCode: unit.code,
        triggerRecordId: unit.id,
        unitId: unit.id,
        needId: null,
      });
    }

    // REGLA 08: Instalaciones eléctricas
    const hasElecSignal =
      types.includes('instalacion_electrica') ||
      unitFindings.some((f) => f.category === 'electrico') ||
      containsKeyword(unitBlobText, ELEC_KEYWORDS);
    if (hasElecSignal && !hasForm('F-08', unit.id)) {
      pushRec({
        key: `REGLA-08:${unit.id}:F-08`,
        ruleId: 'REGLA 08',
        level: 'recomendado',
        targetFormId: 'F-08',
        whatIsMissing: `Se recomienda ficha F-08 (Instalaciones eléctricas) en ${unit.code}.`,
        whyRecommended: 'Se registraron luminarias, interruptores, tomacorrientes o anomalías eléctricas visibles.',
        triggerRecordCode: unit.code,
        triggerRecordId: unit.id,
        unitId: unit.id,
        needId: null,
      });
    }

    // REGLA 09: Instalaciones de gas
    const hasGasSignal =
      types.includes('instalacion_gas') ||
      unitFindings.some((f) => f.category === 'gas') ||
      containsKeyword(unitBlobText, GAS_KEYWORDS);
    if (hasGasSignal && !hasForm('F-09', unit.id)) {
      pushRec({
        key: `REGLA-09:${unit.id}:F-09`,
        ruleId: 'REGLA 09',
        level: 'recomendado',
        targetFormId: 'F-09',
        whatIsMissing: `Se recomienda ficha F-09 (Instalaciones de gas) en ${unit.code}.`,
        whyRecommended: 'Existe instalación de gas dentro del alcance autorizado o mención de suministro.',
        triggerRecordCode: unit.code,
        triggerRecordId: unit.id,
        unitId: unit.id,
        needId: null,
      });
    }

    // REGLA 10: Obras exteriores
    const hasExteriorSignal =
      types.includes('obra_exterior') || unitFindings.some((f) => f.category === 'obra_exterior');
    if (hasExteriorSignal && !hasForm('F-10', unit.id)) {
      pushRec({
        key: `REGLA-10:${unit.id}:F-10`,
        ruleId: 'REGLA 10',
        level: 'recomendado',
        targetFormId: 'F-10',
        whatIsMissing: `Se recomienda ficha F-10 (Obras exteriores) para ${unit.code}.`,
        whyRecommended: 'Se inspeccionan componentes civiles exteriores (aceras, patios, drenajes, desniveles).',
        triggerRecordCode: unit.code,
        triggerRecordId: unit.id,
        unitId: unit.id,
        needId: null,
      });
    }

    // REGLA 11 por unidad si se marcó necesidad de ampliación u obra nueva
    if (
      (types.includes('necesidad_ampliacion') || types.includes('necesidad_construccion_nueva')) &&
      !hasForm('F-11', unit.id)
    ) {
      pushRec({
        key: `REGLA-11-U:${unit.id}:F-11`,
        ruleId: 'REGLA 11',
        level: 'recomendado',
        targetFormId: 'F-11',
        whatIsMissing: `Se recomienda ficha F-11 (Necesidades de obras nuevas) en ${unit.code}.`,
        whyRecommended: 'La unidad contempla requerimientos de ampliación o construcción nueva.',
        triggerRecordCode: unit.code,
        triggerRecordId: unit.id,
        unitId: unit.id,
        needId: null,
      });
    }
  }

  // REGLA 11 por ficha F-03 que indique ampliación/obra nueva
  for (const f03 of snapshot.formResponses.filter((f) => !f.archived && f.formId === 'F-03')) {
    if (f03.values['f03_requiere_obra_nueva_o_ampliacion'] === true && !hasForm('F-11', undefined, f03.needId)) {
      pushRec({
        key: `REGLA-11-F03:${f03.id}:F-11`,
        ruleId: 'REGLA 11',
        level: 'recomendado',
        targetFormId: 'F-11',
        whatIsMissing: `Falta ficha F-11 vinculada a ${f03.code}.`,
        whyRecommended: 'La necesidad evaluada en F-03 indica que podría requerir ampliación u obra nueva.',
        triggerRecordCode: f03.code,
        triggerRecordId: f03.id,
        unitId: f03.unitId,
        needId: f03.needId,
      });
    }
  }

  // REGLA 12: Si se incorpora fotografía autorizada, generar su registro F-12
  const f12Codes = new Set(
    snapshot.formResponses
      .filter((f) => !f.archived && f.formId === 'F-12')
      .map((f) => String(f.values['f12_codigo_archivo'] || '').trim())
  );
  for (const photo of snapshot.photographs.filter((p) => !p.archived)) {
    if (!f12Codes.has(photo.code)) {
      pushRec({
        key: `REGLA-12:${photo.id}:F-12`,
        ruleId: 'REGLA 12',
        level: 'obligatorio',
        targetFormId: 'F-12',
        whatIsMissing: `Falta ficha F-12 vinculada a la fotografía ${photo.code}.`,
        whyRecommended: 'Toda fotografía autorizada debe contar con su registro F-12 de trazabilidad y privacidad.',
        triggerRecordCode: photo.code,
        triggerRecordId: photo.id,
        unitId: photo.unitId,
        needId: photo.needId,
      });
    }
  }

  // REGLA 13: Si se realiza medición, generar o vincular registro F-13
  const f13Magnitudes = new Set(
    snapshot.formResponses
      .filter((f) => !f.archived && f.formId === 'F-13')
      .map((f) => String(f.values['f13_magnitud'] || '').trim().toLowerCase())
  );
  for (const meas of snapshot.measurements.filter((m) => !m.archived)) {
    if (!f13Magnitudes.has(meas.magnitude.trim().toLowerCase())) {
      pushRec({
        key: `REGLA-13:${meas.id}:F-13`,
        ruleId: 'REGLA 13',
        level: 'recomendado',
        targetFormId: 'F-13',
        whatIsMissing: `Falta ficha F-13 formal para la medición ${meas.code}.`,
        whyRecommended: 'Las mediciones registradas deben vincularse con un registro F-13 que detalle instrumento e incertidumbre.',
        triggerRecordCode: meas.code,
        triggerRecordId: meas.id,
        unitId: meas.unitId,
        needId: meas.needId,
      });
    }
  }

  // REGLA 14: Peligro para personas o ambiente -> F-14
  const riskFindings = snapshot.findings.filter((f) => !f.archived && f.category === 'seguridad_riesgo');
  const gasDangerForms = snapshot.formResponses.filter(
    (f) => !f.archived && f.formId === 'F-09' && f.values['f09_indicios_peligro'] === true
  );
  if ((riskFindings.length > 0 || gasDangerForms.length > 0) && snapshot.risks.filter((r) => !r.archived).length === 0) {
    const trigger = riskFindings[0] || gasDangerForms[0];
    pushRec({
      key: `REGLA-14:${trigger.id}:F-14`,
      ruleId: 'REGLA 14',
      level: 'obligatorio',
      targetFormId: 'F-14',
      whatIsMissing: 'Se identificó un peligro y aún no existe evaluación en Matriz de Riesgos (F-14).',
      whyRecommended: 'Todo peligro para las personas o el ambiente debe valorarse mediante P × S y medida preventiva.',
      triggerRecordCode: trigger.code,
      triggerRecordId: trigger.id,
      unitId: trigger.unitId,
      needId: null,
    });
  }

  // REGLA 15: En fase 2, solicitar F-15 para necesidades registradas
  if (snapshot.visit.phase === 'fase_2') {
    for (const need of snapshot.needs.filter((n) => !n.archived)) {
      const hasPrio = snapshot.prioritizations.some((p) => !p.archived && p.needId === need.id);
      if (!hasPrio) {
        pushRec({
          key: `REGLA-15:${need.id}:F-15`,
          ruleId: 'REGLA 15',
          level: 'obligatorio',
          targetFormId: 'F-15',
          whatIsMissing: `Falta matriz de priorización F-15 para la necesidad ${need.code} en Fase 2.`,
          whyRecommended: 'La visita ingresó a Fase 2 de procesamiento y priorización de necesidades.',
          triggerRecordCode: need.code,
          triggerRecordId: need.id,
          unitId: need.unitId,
          needId: need.id,
        });
      }
    }
  }

  // REGLA 16: Cierre de visita requiere F-16
  if (!hasForm('F-16')) {
    pushRec({
      key: `REGLA-16:${snapshot.visit.id}:F-16`,
      ruleId: 'REGLA 16',
      level: snapshot.visit.status === 'abierta' ? 'pendiente_confirmacion' : 'obligatorio',
      targetFormId: 'F-16',
      whatIsMissing: 'Falta ficha F-16 (Verificación de cierre del relevamiento).',
      whyRecommended: 'Antes de finalizar la visita debe ejecutarse la auditoría y generar F-16.',
      triggerRecordCode: snapshot.visit.code,
      triggerRecordId: snapshot.visit.id,
      unitId: null,
      needId: null,
    });
  }

  return recommendations;
}
