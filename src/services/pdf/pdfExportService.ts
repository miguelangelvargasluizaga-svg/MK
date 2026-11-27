import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatSpanishNumber } from '../../domain/calculations/spanishNumber';
import type { FormResponseEntity } from '../../domain/models/types';
import { MASTER_CATALOG_VERSION, getCatalogForm, isFieldVisible } from '../../schemas/forms/catalog';
import type { ProjectExportBundle } from '../exportDataLoader';
import { sanitizeFileName } from '../security/cryptoBackup';

export type PdfExportKind =
  | 'ficha_individual'
  | 'consolidado_general'
  | 'registro_fotografico'
  | 'matriz_riesgos'
  | 'matriz_priorizacion'
  | 'informe_pendientes'
  | 'informe_auditoria'
  | 'croquis';

export interface PdfExportOptions {
  paperSize: 'letter' | 'a4';
  kind: PdfExportKind;
  singleForm?: FormResponseEntity;
  includePhotosInConsolidado?: boolean;
}

async function blobToDataUrl(blob: Blob): Promise<string | null> {
  if (typeof FileReader === 'undefined') return null;
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}

function addDocumentChrome(doc: jsPDF, title: string, projectCode: string, projectName: string, revision: string): void {
  const pageCount = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    // Header bar
    doc.setFillColor(20, 45, 67); // #142D43
    doc.rect(14, 10, pageWidth - 28, 12, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text(`INFRACHECK · ${projectCode} — ${projectName.slice(0, 52)}`, 18, 17.5);
    doc.setFont('helvetica', 'normal');
    doc.text(`${title} (${revision})`, pageWidth - 18, 17.5, { align: 'right' });

    // Footer
    doc.setDrawColor(203, 213, 225);
    doc.line(14, pageHeight - 14, pageWidth - 14, pageHeight - 14);
    doc.setTextColor(100, 116, 139);
    doc.setFontSize(8);
    doc.text(
      `Documento preliminar de relevamiento civil · Generado offline el ${new Date().toISOString().slice(0, 10)}`,
      14,
      pageHeight - 9
    );
    doc.text(`Página ${i} de ${pageCount}`, pageWidth - 14, pageHeight - 9, { align: 'right' });
  }
}

function formatFieldDisplayValue(form: FormResponseEntity, fieldId: string, unit?: string): string {
  const state = form.fieldStates[fieldId];
  const just = form.fieldJustifications[fieldId];
  const raw = form.values[fieldId];

  if (state === 'no_aplica' || state === 'no_verificado' || state === 'no_disponible' || state === 'requiere_estudio') {
    const labelMap: Record<string, string> = {
      no_aplica: 'No aplica',
      no_verificado: 'No verificado',
      no_disponible: 'No disponible',
      requiere_estudio: 'Requiere estudio especializado',
    };
    return `${labelMap[state]}${just ? ` — ${just}` : ''}`;
  }

  if (raw === null || raw === undefined || raw === '') {
    return 'Pendiente';
  }
  if (typeof raw === 'boolean') return raw ? 'Sí' : 'No';
  if (Array.isArray(raw)) return raw.length > 0 ? raw.join(', ') : 'Pendiente';
  if (typeof raw === 'number') return `${formatSpanishNumber(raw)}${unit ? ` ${unit}` : ''}`;
  return `${String(raw)}${unit ? ` ${unit}` : ''}`;
}

function appendFormTable(doc: jsPDF, form: FormResponseEntity, startY: number): number {
  const catalog = getCatalogForm(form.formId);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(20, 45, 67);
  doc.text(`${form.code} · ${catalog.officialName}`, 14, startY);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Estado: ${form.status.toUpperCase()} | Revisión: ${form.schemaRevision} | Actualizado: ${form.updatedAt.slice(0, 10)}`,
    14,
    startY + 5
  );

  const rows: string[][] = [];
  if (form.status === 'no_aplica') {
    rows.push(['Estado de la ficha', 'No aplica', form.naReason || 'Sin justificación', '—']);
  } else {
    for (const field of catalog.fields) {
      if (!isFieldVisible(field, form.values)) continue;
      rows.push([
        field.label,
        formatFieldDisplayValue(form, field.fieldId, field.unit),
        field.unit || '—',
        form.fieldStates[field.fieldId] || 'pendiente',
      ]);
    }
  }

  autoTable(doc, {
    startY: startY + 8,
    head: [['Campo oficial', 'Valor / Estado registrado', 'Unidad', 'Estado']],
    body: rows,
    margin: { top: 26, bottom: 20, left: 14, right: 14 },
    styles: { fontSize: 8.2, cellPadding: 2.5, overflow: 'linebreak' },
    headStyles: { fillColor: [54, 115, 149], textColor: 255, fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 58, fontStyle: 'bold' },
      1: { cellWidth: 74 },
      2: { cellWidth: 20 },
      3: { cellWidth: 30 },
    },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? startY + 20;
  return finalY + 8;
}

export async function generatePdfBlob(
  bundle: ProjectExportBundle,
  options: PdfExportOptions
): Promise<{ blob: Blob; fileName: string }> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: options.paperSize || 'letter',
  });

  const { project } = bundle;
  let y = 30;
  let docTitle = 'Informe PDF';

  const ensureSpace = (needed: number) => {
    const pageHeight = doc.internal.pageSize.getHeight();
    if (y + needed > pageHeight - 22) {
      doc.addPage();
      y = 30;
    }
  };

  if (options.kind === 'ficha_individual' && options.singleForm) {
    docTitle = options.singleForm.code;
    y = appendFormTable(doc, options.singleForm, y);
  } else if (options.kind === 'matriz_riesgos') {
    docTitle = 'Matriz de Riesgos F-14';
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('Matriz de Riesgos Preliminar (F-14)', 14, y);
    y += 6;
    autoTable(doc, {
      startY: y,
      head: [['Código', 'Peligro / Actividad', 'P', 'S', 'P×S', 'Clasificación', 'Inmediato', 'Medida preventiva']],
      body: bundle.risks.map((r) => [
        r.code,
        `${r.hazard} (${r.activity})`,
        r.probability !== null ? String(r.probability) : 'Pend.',
        r.severity !== null ? String(r.severity) : 'Pend.',
        r.riskValue !== null ? String(r.riskValue) : 'Pend.',
        r.classification || 'Pendiente',
        r.immediateDanger ? 'SÍ — DETENER' : 'No',
        r.preventiveMeasure || 'Pendiente',
      ]),
      margin: { top: 26, bottom: 20, left: 14, right: 14 },
      styles: { fontSize: 8, overflow: 'linebreak' },
      headStyles: { fillColor: [20, 45, 67] },
    });
  } else if (options.kind === 'matriz_priorizacion') {
    docTitle = 'Matriz de Priorización F-15';
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('Matriz de Priorización de Necesidades (F-15)', 14, y);
    y += 6;
    const needMap = new Map(bundle.needs.map((n) => [n.id, n]));
    autoTable(doc, {
      startY: y,
      head: [['Código', 'Necesidad', 'Parcial', 'Pendiente %', 'Final', 'Justificación / Evidencia']],
      body: bundle.prioritizations.map((p) => {
        const need = needMap.get(p.needId);
        return [
          p.code,
          need ? `${need.code} — ${need.title}` : p.needId,
          `${p.partialScore}/100`,
          `${p.pendingWeight} %`,
          p.finalScore !== null ? `${p.finalScore}/100` : 'Pendiente',
          p.evidenceSummary || 'Sin resumen',
        ];
      }),
      margin: { top: 26, bottom: 20, left: 14, right: 14 },
      styles: { fontSize: 8, overflow: 'linebreak' },
      headStyles: { fillColor: [39, 130, 107] },
    });
  } else if (options.kind === 'informe_pendientes') {
    docTitle = 'Informe de Pendientes';
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('Bandeja de Tareas Pendientes del Relevamiento', 14, y);
    y += 6;
    autoTable(doc, {
      startY: y,
      head: [['Código', 'Descripción', 'Categoría', 'Prioridad', 'Estado', 'Responsable']],
      body: bundle.pendingTasks.map((t) => [
        t.code,
        t.description,
        t.category.replace(/_/g, ' '),
        t.priority.toUpperCase(),
        t.status.toUpperCase(),
        t.responsibleRole || 'Por definir',
      ]),
      margin: { top: 26, bottom: 20, left: 14, right: 14 },
      styles: { fontSize: 8, overflow: 'linebreak' },
      headStyles: { fillColor: [54, 115, 149] },
    });
  } else if (options.kind === 'informe_auditoria' && bundle.auditReport) {
    docTitle = 'Auditoría del Relevamiento';
    const rep = bundle.auditReport;
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('Informe de Auditoría Documental del Relevamiento', 14, y);
    y += 6;
    autoTable(doc, {
      startY: y,
      head: [['Indicador de Auditoría', 'Valor']],
      body: [
        ['Fichas completas', String(rep.completeFormsCount)],
        ['Fichas incompletas', String(rep.incompleteFormsCount)],
        ['Formularios recomendados pendientes', String(rep.recommendedMissingFormsCount)],
        ['Campos faltantes / sin justificación', String(rep.missingFieldsCount)],
        ['Mediciones pendientes', String(rep.missingMeasurementsCount)],
        ['Evidencias pendientes', String(rep.pendingEvidenceCount)],
        ['Inconsistencias detectadas', String(rep.inconsistenciesCount)],
        ['Avance documental (llenado)', `${rep.documentaryProgressPct} %`],
        ['Suficiencia de evidencia técnica', `${rep.evidenceSufficiencyPct} %`],
      ],
      margin: { top: 26, bottom: 20, left: 14, right: 14 },
      styles: { fontSize: 8.5 },
      headStyles: { fillColor: [20, 45, 67] },
    });
    const nextY = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y) + 8;
    autoTable(doc, {
      startY: nextY,
      head: [['Severidad', 'Categoría', 'Observación', 'Ref.']],
      body: rep.observations.map((o) => [
        o.severity.replace(/_/g, ' '),
        o.category,
        o.message,
        o.targetCode || '—',
      ]),
      margin: { top: 26, bottom: 20, left: 14, right: 14 },
      styles: { fontSize: 8, overflow: 'linebreak' },
      headStyles: { fillColor: [54, 115, 149] },
    });
  } else if (options.kind === 'registro_fotografico') {
    docTitle = 'Registro Fotográfico';
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('Registro Fotográfico Autorizado (F-12)', 14, y);
    y += 8;
    for (const photo of bundle.photographs) {
      ensureSpace(78);
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.text(`${photo.code} · ${photo.fileCode}`, 14, y);
      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'normal');
      const descLines = doc.splitTextToSize(
        `Descripción: ${photo.technicalDescription || 'Pendiente'} | Autorizado: ${photo.authorizationConfirmed ? 'Sí' : 'No'} | Privacidad revisada: ${photo.privacyReviewed ? 'Sí' : 'No'} | Fecha: ${photo.capturedAt.slice(0, 10)}`,
        180
      );
      doc.text(descLines, 14, y + 5);
      const dataUrl = await blobToDataUrl(photo.imageBlob);
      if (dataUrl && photo.mimeType !== 'image/svg+xml') {
        const aspect = photo.height > 0 && photo.width > 0 ? photo.width / photo.height : 1.5;
        const imgW = Math.min(95, 55 * aspect);
        const imgH = imgW / aspect;
        try {
          doc.addImage(dataUrl, photo.mimeType.includes('png') ? 'PNG' : 'JPEG', 14, y + 12, imgW, imgH);
          y += imgH + 18;
        } catch {
          y += 18;
        }
      } else {
        y += 18;
      }
    }
  } else if (options.kind === 'croquis') {
    docTitle = 'Croquis de Campo';
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('Croquis Esquemáticos y Adjuntos (CR-###)', 14, y);
    y += 8;
    for (const sk of bundle.sketches) {
      ensureSpace(78);
      const mode = sk.captureMode || 'dibujo';
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.text(`${sk.code} — ${sk.title}`, 14, y);
      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'normal');
      if (mode === 'pendiente_adjuntar') {
        doc.setTextColor(180, 83, 9);
        doc.text(
          `PENDIENTE DE ADJUNTAR LUEGO · Nota: ${sk.pendingAttachmentNote || 'Sin detalle'}`,
          14,
          y + 5
        );
        doc.setTextColor(20, 45, 67);
        y += 16;
        continue;
      }
      if (mode === 'archivo') {
        doc.text(
          `Archivo adjunto: ${sk.uploadedFileName || 'Archivo'} (${sk.uploadedMimeType || 'desconocido'})`,
          14,
          y + 5
        );
        if (sk.uploadedFileBlob && sk.uploadedMimeType?.startsWith('image/')) {
          const dataUrl = await blobToDataUrl(sk.uploadedFileBlob);
          if (dataUrl) {
            try {
              const fmt = sk.uploadedMimeType.includes('png') ? 'PNG' : 'JPEG';
              doc.addImage(dataUrl, fmt, 14, y + 8, 110, 68);
              y += 82;
              continue;
            } catch {
              // fallback
            }
          }
        }
        y += 16;
        continue;
      }

      doc.text(
        sk.hasVerifiableScale
          ? `Escala verificable: ${sk.scaleNote}`
          : 'Nota: Croquis esquemático referencial (no constituye plano CAD ni dibujo a escala).',
        14,
        y + 5
      );
      if (sk.pngBlob) {
        const dataUrl = await blobToDataUrl(sk.pngBlob);
        if (dataUrl) {
          try {
            doc.addImage(dataUrl, 'PNG', 14, y + 8, 110, 68);
            y += 82;
            continue;
          } catch {
            // fallback
          }
        }
      }
      y += 16;
    }
  } else {
    // Consolidado general
    docTitle = 'Expediente Consolidado';
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text(`${project.code} — ${project.name}`, 14, y);
    y += 6;
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    const summaryLines = doc.splitTextToSize(
      `Institución/Sector: ${project.institutionOrSector} · Ubicación: ${project.departmentOrLocation}\nDescripción: ${project.description}`,
      180
    );
    doc.text(summaryLines, 14, y);
    y += summaryLines.length * 4.5 + 4;

    autoTable(doc, {
      startY: y,
      head: [['Entidad', 'Total activos']],
      body: [
        ['Visitas técnicas', String(bundle.visits.length)],
        ['Unidades de inspección', String(bundle.units.length)],
        ['Necesidades identificadas', String(bundle.needs.length)],
        ['Fichas F-01 a F-16', String(bundle.formResponses.length)],
        ['Hallazgos', String(bundle.findings.length)],
        ['Fotografías autorizadas', String(bundle.photographs.length)],
        ['Mediciones (MED-###)', String(bundle.measurements.length)],
        ['Croquis (CR-###)', String(bundle.sketches.length)],
        ['Riesgos (F-14)', String(bundle.risks.length)],
        ['Priorizaciones (F-15)', String(bundle.prioritizations.length)],
        ['Tareas pendientes', String(bundle.pendingTasks.length)],
      ],
      margin: { top: 26, bottom: 20, left: 14, right: 14 },
      styles: { fontSize: 8.5 },
      headStyles: { fillColor: [20, 45, 67] },
    });

    y = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y) + 10;

    for (const form of bundle.formResponses) {
      ensureSpace(40);
      y = appendFormTable(doc, form, y);
    }

    if (bundle.measurements.length > 0) {
      ensureSpace(35);
      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.text('Resumen de Mediciones Preliminares (MED-###)', 14, y);
      autoTable(doc, {
        startY: y + 4,
        head: [['Código', 'Magnitud', 'Valor', 'Unidad', 'Método', 'Instrumento']],
        body: bundle.measurements.map((m) => [
          m.code,
          m.magnitude,
          m.value !== null ? formatSpanishNumber(m.value) : 'Pendiente',
          m.unit || '—',
          m.method.replace(/_/g, ' '),
          m.instrument,
        ]),
        margin: { top: 26, bottom: 20, left: 14, right: 14 },
        styles: { fontSize: 8 },
        headStyles: { fillColor: [54, 115, 149] },
      });
    }
  }

  addDocumentChrome(doc, docTitle, project.code, project.name, MASTER_CATALOG_VERSION);
  const blob = doc.output('blob');
  const fileName = `${sanitizeFileName(project.code)}_${sanitizeFileName(docTitle)}_${new Date().toISOString().slice(0, 10)}.pdf`;
  return { blob, fileName };
}
