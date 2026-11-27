import ExcelJS from 'exceljs';
import { MASTER_CATALOG_VERSION, MASTER_FORM_CATALOG } from '../../schemas/forms/catalog';
import type { ProjectExportBundle } from '../exportDataLoader';
import { sanitizeCsvCell, sanitizeFileName } from '../security/cryptoBackup';

function styleHeaderRow(row: ExcelJS.Row, fillHex = '142D43'): void {
  row.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
  row.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: `FF${fillHex}` },
  };
  row.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
  row.height = 24;
}

function autoSizeColumns(sheet: ExcelJS.Worksheet, minWidth = 14, maxWidth = 42): void {
  sheet.columns.forEach((col) => {
    let maxLen = minWidth;
    col.eachCell?.({ includeEmpty: false }, (cell) => {
      const val = cell.value ? String(cell.value) : '';
      maxLen = Math.max(maxLen, Math.min(maxWidth, val.length + 4));
    });
    col.width = maxLen;
  });
}

export async function generateExcelWorkbook(
  bundle: ProjectExportBundle,
  mode: 'modalidad_a' | 'modalidad_b'
): Promise<{ blob: Blob; fileName: string }> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'INFRACHECK Offline';
  wb.created = new Date();

  const { project } = bundle;

  if (mode === 'modalidad_a') {
    // Modalidad A: Libro de fichas — one sheet per F-01..F-16 reproducing catalog fields and unlimited record columns
    const idxSheet = wb.addWorksheet('Indice_Libro_Fichas');
    idxSheet.views = [{ state: 'frozen', ySplit: 1 }];
    idxSheet.addRow(['Formulario', 'Nombre oficial', 'Revisión', 'Registros actuales', 'Regla de repetición']);
    styleHeaderRow(idxSheet.getRow(1));

    for (const formDef of MASTER_FORM_CATALOG) {
      const records = bundle.formResponses.filter((r) => r.formId === formDef.formId);
      idxSheet.addRow([
        formDef.formId,
        formDef.officialName,
        formDef.documentRevision,
        records.length,
        formDef.repeatDescription,
      ]);

      const sheet = wb.addWorksheet(formDef.formId);
      sheet.views = [{ state: 'frozen', xSplit: 2, ySplit: 2 }];

      const headers = [
        'ID Campo',
        'Nombre del Campo (Catálogo)',
        'Unidad',
        ...records.map((r) => `${r.code} (${r.status})`),
      ];
      if (records.length === 0) {
        headers.push('Sin registros aún (editable)');
      }

      sheet.addRow([`${formDef.officialName} — Proyecto ${project.code}`, '', '', ...records.map((r) => r.updatedAt.slice(0, 10))]);
      sheet.addRow(headers);
      styleHeaderRow(sheet.getRow(2), '367395');

      for (const field of formDef.fields) {
        const rowValues: (string | number | null)[] = [
          field.fieldId,
          field.label,
          field.unit || '',
        ];
        if (records.length === 0) {
          rowValues.push(null);
        } else {
          for (const rec of records) {
            const val = rec.values[field.fieldId];
            const st = rec.fieldStates[field.fieldId];
            if (field.dataType === 'number') {
              rowValues.push(typeof val === 'number' && Number.isFinite(val) ? val : null);
            } else if (st && st !== 'completado' && st !== 'pendiente' && (val === undefined || val === null || val === '')) {
              rowValues.push(`[${st}] ${rec.fieldJustifications[field.fieldId] || ''}`.trim());
            } else if (Array.isArray(val)) {
              rowValues.push(val.join(', '));
            } else if (typeof val === 'boolean') {
              rowValues.push(val ? 'Sí' : 'No');
            } else {
              rowValues.push(val !== undefined && val !== null ? String(val) : '');
            }
          }
        }
        const added = sheet.addRow(rowValues);
        added.alignment = { wrapText: true, vertical: 'top' };
      }

      sheet.autoFilter = {
        from: { row: 2, column: 1 },
        to: { row: 2, column: headers.length },
      };
      autoSizeColumns(sheet, 16, 44);
    }
    autoSizeColumns(idxSheet, 16, 48);
  } else {
    // Modalidad B: Base de datos consolidada normalizada
    const instr = wb.addWorksheet('Instrucciones');
    instr.addRow(['INFRACHECK — Base de Datos Consolidada Offline']);
    instr.addRow(['Proyecto', `${project.code} — ${project.name}`]);
    instr.addRow(['Revisión Catálogo', MASTER_CATALOG_VERSION]);
    instr.addRow(['Nota sobre valores numéricos', 'Los campos numéricos sin dato permanecen VACÍOS (nunca convertidos a 0).']);
    styleHeaderRow(instr.getRow(1));
    autoSizeColumns(instr);

    const general = wb.addWorksheet('Datos_Generales');
    general.views = [{ state: 'frozen', ySplit: 1 }];
    general.addRow(['UUID', 'Código', 'Nombre', 'Institución/Sector', 'Ubicación', 'Modo Restringido', 'Demo', 'Descripción']);
    styleHeaderRow(general.getRow(1));
    general.addRow([
      project.id,
      project.code,
      project.name,
      project.institutionOrSector,
      project.departmentOrLocation,
      project.restrictedFacilityMode ? 'Sí' : 'No',
      project.isDemo ? 'Sí' : 'No',
      project.description,
    ]);
    autoSizeColumns(general);

    // Visitas
    const sVis = wb.addWorksheet('Visitas');
    sVis.views = [{ state: 'frozen', ySplit: 1 }];
    sVis.addRow(['UUID', 'Código', 'Título', 'Fecha', 'Tipo', 'Fase', 'Estado', 'Notas']);
    styleHeaderRow(sVis.getRow(1));
    for (const v of bundle.visits) {
      sVis.addRow([v.id, v.code, v.title, v.visitDate, v.visitType, v.phase, v.status, v.notes]);
    }
    sVis.autoFilter = 'A1:H1';
    autoSizeColumns(sVis);

    // Unidades
    const sUni = wb.addWorksheet('Unidades_Inspeccion');
    sUni.views = [{ state: 'frozen', ySplit: 1 }];
    sUni.addRow(['UUID', 'Código', 'Nombre', 'Tipos de componente', 'Ubicación', 'Alcance Autorizado']);
    styleHeaderRow(sUni.getRow(1));
    for (const u of bundle.units) {
      sUni.addRow([u.id, u.code, u.name, u.componentTypes.join(', '), u.locationSummary, u.authorizedScopeConfirmed ? 'Sí' : 'No']);
    }
    sUni.autoFilter = 'A1:F1';
    autoSizeColumns(sUni);

    // Necesidades
    const sNec = wb.addWorksheet('Necesidades');
    sNec.views = [{ state: 'frozen', ySplit: 1 }];
    sNec.addRow(['UUID', 'Código', 'Título', 'Problema', 'Fuente', 'Resultado deseado', 'Verificación']);
    styleHeaderRow(sNec.getRow(1));
    for (const n of bundle.needs) {
      sNec.addRow([n.id, n.code, n.title, n.problemSummary, n.source, n.desiredOutcome, n.verificationStatus]);
    }
    sNec.autoFilter = 'A1:G1';
    autoSizeColumns(sNec);

    // F-01 a F-16 normalized per form
    for (const formDef of MASTER_FORM_CATALOG) {
      const sheet = wb.addWorksheet(formDef.formId);
      sheet.views = [{ state: 'frozen', ySplit: 1 }];
      const headers = ['UUID', 'Código', 'Estado', ...formDef.fields.map((f) => `${f.label}${f.unit ? ` (${f.unit})` : ''}`)];
      sheet.addRow(headers);
      styleHeaderRow(sheet.getRow(1), '367395');

      const rows = bundle.formResponses.filter((r) => r.formId === formDef.formId);
      for (const rec of rows) {
        const rowVals: (string | number | null)[] = [rec.id, rec.code, rec.status];
        for (const f of formDef.fields) {
          const val = rec.values[f.fieldId];
          if (f.dataType === 'number') {
            rowVals.push(typeof val === 'number' && Number.isFinite(val) ? val : null);
          } else if (Array.isArray(val)) {
            rowVals.push(val.join(', '));
          } else if (typeof val === 'boolean') {
            rowVals.push(val ? 'Sí' : 'No');
          } else {
            rowVals.push(val !== undefined && val !== null ? String(val) : '');
          }
        }
        const added = sheet.addRow(rowVals);
        added.alignment = { wrapText: true };
      }
      sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headers.length } };
      autoSizeColumns(sheet, 14, 38);
    }

    // Hallazgos
    const sHal = wb.addWorksheet('Hallazgos');
    sHal.views = [{ state: 'frozen', ySplit: 1 }];
    sHal.addRow(['UUID', 'Código', 'Título', 'Categoría', 'Causa Confirmada', 'Tiene Evidencia', 'Descripción']);
    styleHeaderRow(sHal.getRow(1));
    for (const h of bundle.findings) {
      sHal.addRow([h.id, h.code, h.title, h.category, h.confirmedCause ? 'Sí' : 'No', h.hasEvidence ? 'Sí' : 'No', h.description]);
    }
    sHal.autoFilter = 'A1:G1';
    autoSizeColumns(sHal);

    // Fotografias
    const sFot = wb.addWorksheet('Fotografias');
    sFot.views = [{ state: 'frozen', ySplit: 1 }];
    sFot.addRow(['UUID', 'Código', 'Archivo', 'Descripción técnica', 'Fecha', 'Autorización', 'Privacidad', 'Metadatos Eliminados']);
    styleHeaderRow(sFot.getRow(1));
    for (const p of bundle.photographs) {
      sFot.addRow([
        p.id,
        p.code,
        p.fileCode,
        p.technicalDescription,
        p.capturedAt.slice(0, 10),
        p.authorizationConfirmed ? 'Sí' : 'No',
        p.privacyReviewed ? 'Sí' : 'No',
        p.metadataStripped ? 'Sí' : 'No',
      ]);
    }
    sFot.autoFilter = 'A1:H1';
    autoSizeColumns(sFot);

    // Mediciones
    const sMed = wb.addWorksheet('Mediciones');
    sMed.views = [{ state: 'frozen', ySplit: 1 }];
    sMed.addRow(['UUID', 'Código', 'Magnitud', 'Valor', 'Unidad', 'Instrumento', 'Método', 'Incertidumbre', 'Fórmula']);
    styleHeaderRow(sMed.getRow(1));
    for (const m of bundle.measurements) {
      sMed.addRow([m.id, m.code, m.magnitude, m.value, m.unit, m.instrument, m.method, m.uncertainty, m.formulaUsed]);
    }
    sMed.autoFilter = 'A1:I1';
    autoSizeColumns(sMed);

    // Croquis
    const sCro = wb.addWorksheet('Croquis');
    sCro.views = [{ state: 'frozen', ySplit: 1 }];
    sCro.addRow(['UUID', 'Código', 'Título', 'Modalidad', 'Estado adjunto', 'Archivo / Nota', 'Escala Verificable', 'Nota de Escala', 'Objetos']);
    styleHeaderRow(sCro.getRow(1));
    for (const c of bundle.sketches) {
      sCro.addRow([
        c.id,
        c.code,
        c.title,
        c.captureMode || 'dibujo',
        c.attachmentStatus || 'completo',
        c.uploadedFileName || c.pendingAttachmentNote || '—',
        c.hasVerifiableScale ? 'Sí' : 'No',
        c.scaleNote,
        c.objects.length,
      ]);
    }
    sCro.autoFilter = 'A1:I1';
    autoSizeColumns(sCro);

    // Riesgos (con fórmulas reales P*S y clasificación!)
    const sRie = wb.addWorksheet('Riesgos');
    sRie.views = [{ state: 'frozen', ySplit: 1 }];
    sRie.addRow([
      'UUID',
      'Código',
      'Actividad',
      'Peligro',
      'Probabilidad (P)',
      'Severidad (S)',
      'Valor Riesgo (P×S)',
      'Clasificación',
      'Peligro Inmediato',
      'Medida Preventiva',
      'Responsable',
      'Estado Control',
    ]);
    styleHeaderRow(sRie.getRow(1));
    bundle.risks.forEach((r, idx) => {
      const rowNum = idx + 2;
      const row = sRie.addRow([
        r.id,
        r.code,
        r.activity,
        r.hazard,
        r.probability,
        r.severity,
        { formula: `IF(OR(ISBLANK(E${rowNum}),ISBLANK(F${rowNum})),"",E${rowNum}*F${rowNum})`, result: r.riskValue ?? undefined },
        {
          formula: `IF(G${rowNum}="","Pendiente",IF(G${rowNum}<=4,"Bajo",IF(G${rowNum}<=9,"Moderado",IF(G${rowNum}<=16,"Alto","Crítico"))))`,
          result: r.classification ?? 'Pendiente',
        },
        r.immediateDanger ? 'Sí' : 'No',
        r.preventiveMeasure,
        r.responsibleRole,
        r.controlStatus,
      ]);
      row.alignment = { wrapText: true };
    });
    if (bundle.risks.length > 0) {
      sRie.addConditionalFormatting({
        ref: `H2:H${bundle.risks.length + 1}`,
        rules: [
          {
            type: 'cellIs',
            operator: 'equal',
            formulae: ['"Crítico"'],
            priority: 1,
            style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFEE2E2' } }, font: { color: { argb: 'FF991B1B' }, bold: true } },
          },
          {
            type: 'cellIs',
            operator: 'equal',
            formulae: ['"Alto"'],
            priority: 2,
            style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFEF3C7' } }, font: { color: { argb: 'FF92400E' }, bold: true } },
          },
        ],
      });
    }
    sRie.autoFilter = 'A1:L1';
    autoSizeColumns(sRie);

    // Priorizacion (con fórmulas reales que coinciden con la aplicación!)
    const sPri = wb.addWorksheet('Priorizacion');
    sPri.views = [{ state: 'frozen', ySplit: 1 }];
    sPri.addRow([
      'Código',
      'Necesidad',
      'Seguridad (25%)',
      'Urgencia (20%)',
      'Impacto (20%)',
      'Salubridad (15%)',
      'Viabilidad (10%)',
      'Financiador (10%)',
      'Puntaje Parcial (/100)',
      'Ponderación Pendiente (%)',
      'Puntaje Final',
      'Evidencia',
    ]);
    styleHeaderRow(sPri.getRow(1), '27826B');
    const needMap = new Map(bundle.needs.map((n) => [n.id, n]));
    bundle.prioritizations.forEach((p, idx) => {
      const rowNum = idx + 2;
      const w = p.weightsSnapshot;
      const partialFormula =
        `IF(ISNUMBER(C${rowNum}),C${rowNum}/5*${w.seguridadPersonas},0)+` +
        `IF(ISNUMBER(D${rowNum}),D${rowNum}/5*${w.urgenciaIntervencion},0)+` +
        `IF(ISNUMBER(E${rowNum}),E${rowNum}/5*${w.impactoInstitucional},0)+` +
        `IF(ISNUMBER(F${rowNum}),F${rowNum}/5*${w.salubridadHabitabilidad},0)+` +
        `IF(ISNUMBER(G${rowNum}),G${rowNum}/5*${w.viabilidadTecnicaEconomica},0)+` +
        `IF(ISNUMBER(H${rowNum}),H${rowNum}/5*${w.compatibilidadFinanciador},0)`;
      const pendingFormula =
        `IF(ISNUMBER(C${rowNum}),0,${w.seguridadPersonas})+` +
        `IF(ISNUMBER(D${rowNum}),0,${w.urgenciaIntervencion})+` +
        `IF(ISNUMBER(E${rowNum}),0,${w.impactoInstitucional})+` +
        `IF(ISNUMBER(F${rowNum}),0,${w.salubridadHabitabilidad})+` +
        `IF(ISNUMBER(G${rowNum}),0,${w.viabilidadTecnicaEconomica})+` +
        `IF(ISNUMBER(H${rowNum}),0,${w.compatibilidadFinanciador})`;
      const finalFormula = `IF(J${rowNum}=0,I${rowNum},"Pendiente")`;

      const need = needMap.get(p.needId);
      sPri.addRow([
        p.code,
        need ? `${need.code} — ${need.title}` : p.needId,
        p.ratings.seguridadPersonas,
        p.ratings.urgenciaIntervencion,
        p.ratings.impactoInstitucional,
        p.ratings.salubridadHabitabilidad,
        p.ratings.viabilidadTecnicaEconomica,
        p.ratings.compatibilidadFinanciador,
        { formula: partialFormula, result: p.partialScore },
        { formula: pendingFormula, result: p.pendingWeight },
        { formula: finalFormula, result: p.finalScore ?? 'Pendiente' },
        p.evidenceSummary,
      ]);
    });
    sPri.autoFilter = 'A1:L1';
    autoSizeColumns(sPri);

    // Pendientes con validación desplegable de estado
    const sPen = wb.addWorksheet('Pendientes');
    sPen.views = [{ state: 'frozen', ySplit: 1 }];
    sPen.addRow(['Código', 'Descripción', 'Categoría', 'Prioridad', 'Estado', 'Responsable', 'Fecha objetivo', 'Evidencia resolución']);
    styleHeaderRow(sPen.getRow(1));
    bundle.pendingTasks.forEach((t, idx) => {
      const r = sPen.addRow([t.code, t.description, t.category, t.priority, t.status, t.responsibleRole, t.targetDate, t.resolutionEvidence]);
      r.getCell(5).dataValidation = {
        type: 'list',
        allowBlank: false,
        formulae: ['"abierto,resuelto,aplazado,no_aplica"'],
      };
      void idx;
    });
    sPen.autoFilter = 'A1:H1';
    autoSizeColumns(sPen);

    // Consolidado resumen
    const sCon = wb.addWorksheet('Consolidado');
    sCon.addRow(['Concepto', 'Cantidad']);
    styleHeaderRow(sCon.getRow(1));
    sCon.addRow(['Visitas', bundle.visits.length]);
    sCon.addRow(['Unidades', bundle.units.length]);
    sCon.addRow(['Necesidades', bundle.needs.length]);
    sCon.addRow(['Fichas', bundle.formResponses.length]);
    sCon.addRow(['Hallazgos', bundle.findings.length]);
    sCon.addRow(['Fotografías', bundle.photographs.length]);
    sCon.addRow(['Mediciones', bundle.measurements.length]);
    sCon.addRow(['Croquis', bundle.sketches.length]);
    sCon.addRow(['Riesgos', bundle.risks.length]);
    sCon.addRow(['Priorizaciones', bundle.prioritizations.length]);
    sCon.addRow(['Pendientes', bundle.pendingTasks.length]);
    autoSizeColumns(sCon);
  }

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const suffix = mode === 'modalidad_a' ? 'Libro_Fichas' : 'Base_Consolidada';
  const fileName = `${sanitizeFileName(project.code)}_${suffix}_${new Date().toISOString().slice(0, 10)}.xlsx`;
  return { blob, fileName };
}

export function generateSafeCsv(
  bundle: ProjectExportBundle,
  delimiter: ',' | ';' = ';'
): { blob: Blob; fileName: string } {
  const escape = (val: unknown) => {
    const safe = sanitizeCsvCell(val);
    const needsQuotes = safe.includes(delimiter) || safe.includes('"') || safe.includes('\n');
    return needsQuotes ? `"${safe.replace(/"/g, '""')}"` : safe;
  };

  const lines: string[] = [];
  lines.push(['Entidad', 'Código', 'UUID', 'Resumen / Nombre', 'Estado / Valor', 'Fecha'].map(escape).join(delimiter));

  for (const v of bundle.visits) {
    lines.push(['Visita', v.code, v.id, v.title, v.status, v.visitDate].map(escape).join(delimiter));
  }
  for (const u of bundle.units) {
    lines.push(['Unidad', u.code, u.id, u.name, u.locationSummary, u.updatedAt.slice(0, 10)].map(escape).join(delimiter));
  }
  for (const n of bundle.needs) {
    lines.push(['Necesidad', n.code, n.id, n.title, n.verificationStatus, n.updatedAt.slice(0, 10)].map(escape).join(delimiter));
  }
  for (const f of bundle.formResponses) {
    lines.push(['Ficha', f.code, f.id, f.title, f.status, f.updatedAt.slice(0, 10)].map(escape).join(delimiter));
  }
  for (const m of bundle.measurements) {
    lines.push(['Medición', m.code, m.id, m.magnitude, m.value !== null ? `${m.value} ${m.unit}` : 'Pendiente', m.updatedAt.slice(0, 10)].map(escape).join(delimiter));
  }
  for (const r of bundle.risks) {
    lines.push(['Riesgo', r.code, r.id, r.hazard, `${r.riskValue ?? 'Pend.'} (${r.classification ?? 'Pendiente'})`, r.updatedAt.slice(0, 10)].map(escape).join(delimiter));
  }
  for (const t of bundle.pendingTasks) {
    lines.push(['Pendiente', t.code, t.id, t.description, t.status, t.targetDate].map(escape).join(delimiter));
  }

  const bom = '\uFEFF';
  const blob = new Blob([bom + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const fileName = `${sanitizeFileName(bundle.project.code)}_Consolidado_${new Date().toISOString().slice(0, 10)}.csv`;
  return { blob, fileName };
}
