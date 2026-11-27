import { db } from './db';
import {
  addTechnicalObservation,
  createFinding,
  createInspectionUnit,
  createInterview,
  createNeed,
  createProject,
  createProvisionalModule,
  createVisit,
  saveFormResponse,
  saveMeasurement,
  savePendingTask,
  savePhotograph,
  savePrioritization,
  saveRisk,
  saveSketch,
} from './repositories/surveyRepository';
import type { SketchObject } from '../domain/models/types';

async function createLocalPlaceholderPhotoBlob(title: string, subtitle: string): Promise<Blob> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420">
    <rect width="640" height="420" fill="#142D43"/>
    <rect x="20" y="20" width="600" height="380" rx="8" fill="#1E3B54" stroke="#367395" stroke-width="2"/>
    <path d="M80 310 L200 210 L310 280 L430 160 L560 310 Z" fill="#27826B" opacity="0.35"/>
    <line x1="120" y1="140" x2="520" y2="140" stroke="#F59E0B" stroke-width="3" stroke-dasharray="8 6"/>
    <text x="44" y="72" fill="#FFFFFF" font-family="sans-serif" font-size="22" font-weight="bold">MATERIAL DEMOSTRATIVO LOCAL — SIN GPS</text>
    <text x="44" y="106" fill="#93C5FD" font-family="sans-serif" font-size="16">${title}</text>
    <text x="44" y="365" fill="#CBD5E1" font-family="sans-serif" font-size="14">${subtitle}</text>
  </svg>`;

  if (typeof document !== 'undefined') {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 420;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#142D43';
        ctx.fillRect(0, 0, 640, 420);
        ctx.strokeStyle = '#367395';
        ctx.lineWidth = 3;
        ctx.strokeRect(18, 18, 604, 384);
        ctx.fillStyle = '#27826B';
        ctx.fillRect(40, 220, 560, 120);
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(110, 170);
        ctx.lineTo(310, 205);
        ctx.lineTo(500, 175);
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 20px sans-serif';
        ctx.fillText('DEMO LOCAL — INFRACHECK (SIN EXIF/GPS)', 42, 65);
        ctx.font = '16px sans-serif';
        ctx.fillStyle = '#BAE6FD';
        ctx.fillText(title, 42, 102);
        ctx.fillStyle = '#E2E8F0';
        ctx.fillText(subtitle, 42, 375);

        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), 'image/png')
        );
        if (blob) return blob;
      }
    } catch {
      // fallback to SVG blob
    }
  }
  return new Blob([svg], { type: 'image/svg+xml' });
}

export async function hasDemoProject(): Promise<boolean> {
  const demo = await db.projects.filter((p) => p.isDemo).first();
  return Boolean(demo);
}

export async function loadDemoProject(): Promise<string> {
  const existing = await db.projects.filter((p) => p.isDemo).first();
  if (existing) {
    const visit = await db.visits.where('projectId').equals(existing.id).first();
    await db.localConfig.update('singleton', {
      activeProjectId: existing.id,
      activeVisitId: visit?.id || null,
      updatedAt: new Date().toISOString(),
    });
    return existing.id;
  }

  const project = await createProject({
    name: '[DEMO] Unidad Educativa Rural Valle Alto — Relevamiento Civil',
    institutionOrSector: 'Sector Educativo Rural (Proyecto Demostrativo Rev. 02)',
    departmentOrLocation: 'Municipio de Tarata, Cochabamba (Ejemplo ficticio)',
    description:
      'Datos ficticios de aprendizaje completamente separados de proyectos reales. Representa un relevamiento de aulas, batería sanitaria y patio exterior.',
    restrictedFacilityMode: false,
    isDemo: true,
  });

  const visit = await createVisit({
    projectId: project.id,
    title: 'Visita 1 — Reconocimiento técnico integral (Demo)',
    visitDate: '2026-11-20',
    visitType: 'inicial',
    notes: 'Visita demostrativa con datos ficticios de referencia.',
  });

  // F-01
  await saveFormResponse({
    projectId: project.id,
    visitId: visit.id,
    unitId: null,
    needId: null,
    formId: 'F-01',
    values: {
      f01_nombre_establecimiento: 'Unidad Educativa Rural Valle Alto (Ejemplo Ficticio)',
      f01_ubicacion_referencial: 'Municipio de Tarata, Prov. Esteban Arce, Cochabamba',
      f01_fecha_visita: '2026-11-20',
      f01_antecedentes: 'Bloque de 3 aulas construido en 2012 y batería sanitaria de 2015.',
      f01_objeto_visita: 'Identificar necesidades de refacción de cubierta, saneamiento y accesibilidad.',
      f01_responsable_cargo: 'Ingeniero Civil Relevador / Dirección de Unidad Educativa',
      f01_permiso_autorizado: true,
      f01_detalle_permiso: 'Autorización emitida por Dirección Distrital para componentes civiles.',
      f01_documentacion_disponible: ['Croquis municipal', 'Ninguna disponible'],
      f01_servicios_basicos: ['Agua potable por red', 'Cámara séptica / pozo absorbente', 'Energía eléctrica'],
      f01_requisitos_financiador: 'Prioriza refacción de cubierta y baterías sanitarias.',
      f01_observaciones: 'Lluvia ligera durante la madrugada permitió verificar goteras activas.',
    },
    fieldStates: {
      f01_nombre_establecimiento: 'completado',
      f01_ubicacion_referencial: 'completado',
      f01_fecha_visita: 'completado',
      f01_antecedentes: 'completado',
      f01_objeto_visita: 'completado',
      f01_responsable_cargo: 'completado',
      f01_permiso_autorizado: 'completado',
      f01_detalle_permiso: 'completado',
      f01_documentacion_disponible: 'completado',
      f01_servicios_basicos: 'completado',
    },
    fieldJustifications: {},
  });

  // Interview ENT-001 + F-02
  const interview = await createInterview({
    projectId: project.id,
    visitId: visit.id,
    roleTitle: 'Encargado de Mantenimiento y Dirección',
    declaredInfo: 'Reporta filtraciones de cubierta en Aula 2 y obstrucción en cámara séptica.',
    observedInfo: 'Se observa mancha de humedad en cielo falso y calamina suelta en alero norte.',
    verifiedInfo: 'Medida humedad superficial y verificado desprendimiento de fijaciones en alero.',
  });
  await saveFormResponse({
    projectId: project.id,
    visitId: visit.id,
    unitId: null,
    needId: null,
    formId: 'F-02',
    values: {
      f02_cargo_entrevistado: interview.roleTitle,
      f02_fecha_entrevista: '2026-11-20',
      f02_informacion_declarada: interview.declaredInfo,
      f02_informacion_observada: interview.observedInfo,
      f02_informacion_verificada: interview.verifiedInfo,
      f02_necesidades_mencionadas: 'Refacción de cubierta y rehabilitación de batería sanitaria.',
    },
    fieldStates: {
      f02_cargo_entrevistado: 'completado',
      f02_fecha_entrevista: 'completado',
      f02_informacion_declarada: 'completado',
      f02_informacion_observada: 'completado',
      f02_informacion_verificada: 'completado',
    },
    fieldJustifications: {},
  });

  // Units U-001 & U-002
  const unit1 = await createInspectionUnit({
    projectId: project.id,
    visitId: visit.id,
    name: 'Pabellón de Aulas — Aula 2',
    componentTypes: ['edificacion_existente', 'ambiente_interior', 'instalacion_electrica'],
    locationSummary: 'Ala norte planta baja, sector civil autorizado',
    authorizedScopeConfirmed: true,
  });

  const unit2 = await createInspectionUnit({
    projectId: project.id,
    visitId: visit.id,
    name: 'Módulo Sanitario y Patio Cívico',
    componentTypes: ['instalacion_hidrosanitaria', 'obra_exterior'],
    locationSummary: 'Sector este colindante al patio cívico',
    authorizedScopeConfirmed: true,
  });

  // Needs N-001 & N-002
  const need1 = await createNeed({
    projectId: project.id,
    visitId: visit.id,
    unitId: unit1.id,
    title: 'Control de filtraciones y reparación de cubierta en Aula 2',
    problemSummary: 'Ingreso de agua pluvial por calaminas sueltas y canaleta con pendiente deficiente.',
    source: 'Inspección directa en sitio y entrevista ENT-001',
    desiredOutcome: 'Ambiente estanco frente a lluvias y alero asegurado.',
  });

  const need2 = await createNeed({
    projectId: project.id,
    visitId: visit.id,
    unitId: unit2.id,
    title: 'Rehabilitación de artefactos sanitarios y drenaje exterior',
    problemSummary: 'Fuga en sifones, 1 inodoro fuera de servicio y encharcamiento en acceso.',
    source: 'Inspección visual y prueba funcional de válvulas',
    desiredOutcome: 'Batería sanitaria operativa e higiénica sin encharcamientos en ingreso.',
  });

  // F-03 for N-001
  await saveFormResponse({
    projectId: project.id,
    visitId: visit.id,
    unitId: unit1.id,
    needId: need1.id,
    formId: 'F-03',
    values: {
      f03_problema: need1.problemSummary,
      f03_afectacion: 'Humedecimiento de cielo falso y muro norte; interrupción parcial de uso en lluvia.',
      f03_evidencia: 'FOT-001, MED-001 y croquis CR-001.',
      f03_fuente_informacion: need1.source,
      f03_causa_probable: 'Tornillos autoperforantes oxidados y colmatación de canaleta metálica.',
      f03_resultado_funcional: need1.desiredOutcome,
      f03_alternativas_preliminares: 'Alt. 1: Refacción de fijaciones y cambio de canaleta; Alt. 2: Sustitución parcial de cubierta.',
      f03_requiere_obra_nueva_o_ampliacion: false,
      f03_estudios_adicionales: 'Inspección en altura de correas metálicas.',
      f03_estado_verificacion: 'Verificada en sitio',
    },
    fieldStates: {
      f03_problema: 'completado',
      f03_afectacion: 'completado',
      f03_evidencia: 'completado',
      f03_fuente_informacion: 'completado',
      f03_causa_probable: 'completado',
      f03_resultado_funcional: 'completado',
      f03_requiere_obra_nueva_o_ampliacion: 'completado',
      f03_estado_verificacion: 'completado',
    },
    fieldJustifications: {},
  });

  // F-04 for U-001
  await saveFormResponse({
    projectId: project.id,
    visitId: visit.id,
    unitId: unit1.id,
    needId: null,
    formId: 'F-04',
    values: {
      f04_uso_ambiente: 'Aula escolar de nivel primario',
      f04_metodo_superficie: 'Cálculo rectangular (largo × ancho)',
      f04_largo: 7.5,
      f04_ancho: 6.0,
      f04_altura: 2.9,
      f04_superficie_piso: 45.0,
      f04_piso_acabado: 'Cerámica de alto tráfico en estado regular con 10 % de piezas fisuradas.',
      f04_muros: 'Ladrillo hueco 6H con revoque de yeso y mancha de humedad en sector norte.',
      f04_cubierta: 'Calamina trapezoidal Nº 28 sobre correas metálicas; fijaciones flojas en alero.',
      f04_cielo_falso: 'Placa de yeso acartonado con pandeo localizado de 1,80 × 1,20 m.',
      f04_puertas_ventanas: 'Puerta metálica 0,95×2,10 m operativa; 3 ventanas con 2 vidrios trizados.',
      f04_iluminacion_ventilacion: 'Iluminación natural adecuada; 2 de 6 luminarias LED fuera de servicio.',
      f04_accesibilidad_salubridad: 'Grada de 16 cm en ingreso sin rampa; humedad localizada.',
      f04_continuidad_uso: 'En uso con observaciones menores',
      f04_indicios_deterioro_estructural: false,
    },
    fieldStates: {
      f04_uso_ambiente: 'completado',
      f04_metodo_superficie: 'completado',
      f04_superficie_piso: 'completado',
      f04_piso_acabado: 'completado',
      f04_muros: 'completado',
      f04_cubierta: 'completado',
      f04_cielo_falso: 'completado',
      f04_puertas_ventanas: 'completado',
      f04_iluminacion_ventilacion: 'completado',
      f04_accesibilidad_salubridad: 'completado',
      f04_continuidad_uso: 'completado',
      f04_indicios_deterioro_estructural: 'completado',
    },
    fieldJustifications: {},
  });

  // Finding H-001
  const finding1 = await createFinding({
    projectId: project.id,
    visitId: visit.id,
    unitId: unit1.id,
    needId: need1.id,
    title: 'Humedad y pandeo en cielo falso bajo alero norte',
    description: 'Se observa ingreso de agua por solape de calamina y desprendimiento de pintura en muro norte.',
    category: 'humedad_patologia',
    confirmedCause: true,
    hasEvidence: true,
  });

  // Photo FOT-001
  const photoBlob = await createLocalPlaceholderPhotoBlob(
    'FOT-001 · Cubierta y alero norte Aula 2',
    'Ejemplo ilustrativo local sin coordenadas GPS ni datos personales'
  );
  await savePhotograph({
    projectId: project.id,
    visitId: visit.id,
    unitId: unit1.id,
    needId: need1.id,
    findingId: finding1.id,
    technicalDescription: 'Vista referencial de filtración en cielo falso y encuentro con muro norte de Aula 2.',
    authorizationConfirmed: true,
    privacyReviewed: true,
    metadataStripped: true,
    mimeType: 'image/png',
    width: 640,
    height: 420,
    imageBlob: photoBlob,
    thumbnailBlob: photoBlob,
  });

  // Sketch CR-001
  const sketchObjects: SketchObject[] = [
    { id: 'o1', type: 'rect', x1: 80, y1: 70, x2: 460, y2: 310, color: '#142D43', strokeWidth: 3 },
    { id: 'o2', type: 'dimension', x1: 80, y1: 45, x2: 460, y2: 45, color: '#367395', strokeWidth: 2, dimensionLabel: '7,50 m' },
    { id: 'o3', type: 'dimension', x1: 485, y1: 70, x2: 485, y2: 310, color: '#367395', strokeWidth: 2, dimensionLabel: '6,00 m' },
    { id: 'o4', type: 'rect', x1: 95, y1: 85, x2: 230, y2: 165, color: '#DC2626', strokeWidth: 2 },
    { id: 'o5', type: 'text', x1: 105, y1: 128, color: '#DC2626', strokeWidth: 2, text: 'Zona húmeda 1,80×1,20 m' },
  ];
  const sketchSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 380"><rect width="600" height="380" fill="#FFFFFF"/><rect x="80" y="70" width="380" height="240" fill="none" stroke="#142D43" stroke-width="3"/><text x="240" y="40" fill="#367395" font-size="14">7,50 m</text><text x="492" y="195" fill="#367395" font-size="14">6,00 m</text><rect x="95" y="85" width="135" height="80" fill="none" stroke="#DC2626" stroke-width="2"/><text x="105" y="128" fill="#DC2626" font-size="12">Zona húmeda</text></svg>`;

  const sketch = await saveSketch({
    projectId: project.id,
    visitId: visit.id,
    unitId: unit1.id,
    needId: need1.id,
    findingId: finding1.id,
    title: 'Croquis esquemático Aula 2 — Zona de filtración norte',
    objects: sketchObjects,
    svgText: sketchSvg,
    hasVerifiableScale: false,
    scaleNote: 'Croquis esquemático con cotas referenciales (no plano CAD)',
  });

  // Measurement MED-001
  await saveMeasurement({
    projectId: project.id,
    visitId: visit.id,
    unitId: unit1.id,
    needId: need1.id,
    findingId: finding1.id,
    sketchId: sketch.id,
    magnitude: 'Superficie de Aula 2 (U-001)',
    value: 45,
    unit: 'm²',
    instrument: 'Distanciómetro láser',
    method: 'calculado',
    uncertainty: '± 0,05 m en dimensiones lineales',
    formulaUsed: 'Área rectangular = 7,50 m × 6,00 m',
    notes: 'Medición de campo para dimensionamiento referencial de cielo falso.',
  });

  // Risk R-001 (Mandatory test case: P=3, S=4 -> 12 Alto)
  await saveRisk({
    projectId: project.id,
    visitId: visit.id,
    unitId: unit1.id,
    needId: need1.id,
    activity: 'Circulación en galería bajo alero norte',
    hazard: 'Planchas de calamina con fijaciones sueltas por corrosión',
    consequence: 'Desprendimiento de plancha metálica ante viento fuerte con riesgo de lesión',
    probability: 3,
    severity: 4,
    immediateDanger: false,
    preventiveMeasure: 'Señalizar galería norte y programar refijación inmediata con personal técnico.',
    responsibleRole: 'Dirección y Encargado de Mantenimiento',
    controlStatus: 'pendiente',
    verificationNotes: 'Verificar colocación de cinta preventiva antes de retirarse.',
    observations: 'Caso de referencia P=3 (Posible), S=4 (Mayor) -> 12 (Alto).',
  });

  // Prioritization F-15 (Mandatory test case: 4,4,3,5,4,null -> 71/100, pending 10%)
  await savePrioritization({
    projectId: project.id,
    visitId: visit.id,
    needId: need1.id,
    ratings: {
      seguridadPersonas: 4,
      urgenciaIntervencion: 4,
      impactoInstitucional: 3,
      salubridadHabitabilidad: 5,
      viabilidadTecnicaEconomica: 4,
      compatibilidadFinanciador: null,
    },
    evidenceSummary:
      'Evaluación preliminar con compatibilidad del financiador pendiente por falta de guía programática vigente.',
    technicalValidation: 'Ejemplo de cálculo parcial 71/100 con 10% de ponderación pendiente.',
  });

  // Pending task
  await savePendingTask({
    projectId: project.id,
    visitId: visit.id,
    unitId: unit1.id,
    needId: need1.id,
    description: 'Solicitar planos as-built y términos de referencia del financiador.',
    missingInfoType: 'Documentación institucional',
    category: 'solicitar_documentacion',
    responsibleRole: 'Dirección Distrital',
    targetDate: '2026-12-05',
    priority: 'media',
    status: 'abierto',
    observations: 'Puede gestionarse en gabinete sin requerir nueva visita.',
    resolutionEvidence: '',
  });

  await addTechnicalObservation({
    projectId: project.id,
    visitId: visit.id,
    unitId: unit1.id,
    needId: need1.id,
    text: 'Se recomienda verificar pendiente de canaleta tras limpieza general.',
    category: 'tecnica',
  });

  await createProvisionalModule({
    projectId: project.id,
    name: 'Agrupación Provisional A — Cubierta y Aulas',
    description: 'Agrupación preliminar para refacción de envolvente y cielo falso.',
    interventionType: 'refaccion',
    needIds: [need1.id],
    unitIds: [unit1.id],
  });

  return project.id;
}

export async function removeDemoData(): Promise<void> {
  const demoProjects = await db.projects.filter((p) => p.isDemo).toArray();
  if (demoProjects.length === 0) return;

  const demoIds = new Set(demoProjects.map((p) => p.id));

  await db.transaction(
    'rw',
    [
      db.localConfig,
      db.projects,
      db.visits,
      db.inspectionUnits,
      db.provisionalModules,
      db.confirmedModules,
      db.interviews,
      db.needs,
      db.formResponses,
      db.findings,
      db.photographs,
      db.measurements,
      db.sketches,
      db.risks,
      db.prioritizations,
      db.complementaryStudies,
      db.observations,
      db.pendingTasks,
      db.authorizedDocuments,
      db.changeHistory,
      db.recommendationDecisions,
    ],
    async () => {
      for (const pid of demoIds) {
        await db.visits.where('projectId').equals(pid).delete();
        await db.inspectionUnits.where('projectId').equals(pid).delete();
        await db.provisionalModules.where('projectId').equals(pid).delete();
        await db.confirmedModules.where('projectId').equals(pid).delete();
        await db.interviews.where('projectId').equals(pid).delete();
        await db.needs.where('projectId').equals(pid).delete();
        await db.formResponses.where('projectId').equals(pid).delete();
        await db.findings.where('projectId').equals(pid).delete();
        await db.photographs.where('projectId').equals(pid).delete();
        await db.measurements.where('projectId').equals(pid).delete();
        await db.sketches.where('projectId').equals(pid).delete();
        await db.risks.where('projectId').equals(pid).delete();
        await db.prioritizations.where('projectId').equals(pid).delete();
        await db.complementaryStudies.where('projectId').equals(pid).delete();
        await db.observations.where('projectId').equals(pid).delete();
        await db.pendingTasks.where('projectId').equals(pid).delete();
        await db.authorizedDocuments.where('projectId').equals(pid).delete();
        await db.changeHistory.where('projectId').equals(pid).delete();
        await db.recommendationDecisions.where('projectId').equals(pid).delete();
        await db.projects.delete(pid);
      }

      const cfg = await db.localConfig.get('singleton');
      if (cfg && cfg.activeProjectId && demoIds.has(cfg.activeProjectId)) {
        const realProject = await db.projects.filter((p) => !p.isDemo && !p.archived).first();
        const realVisit = realProject
          ? await db.visits.where('projectId').equals(realProject.id).first()
          : undefined;
        await db.localConfig.update('singleton', {
          activeProjectId: realProject?.id || null,
          activeVisitId: realVisit?.id || null,
          updatedAt: new Date().toISOString(),
        });
      }
    }
  );
}
