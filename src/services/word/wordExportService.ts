import {
  AlignmentType,
  Document,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  Packer,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { formatSpanishNumber } from '../../domain/calculations/spanishNumber';
import type { FormResponseEntity } from '../../domain/models/types';
import { MASTER_CATALOG_VERSION, getCatalogForm, isFieldVisible } from '../../schemas/forms/catalog';
import type { ProjectExportBundle } from '../exportDataLoader';
import { sanitizeFileName } from '../security/cryptoBackup';

export type WordExportKind =
  | 'informe_relevamiento'
  | 'diagnostico_preliminar'
  | 'registro_fotografico'
  | 'inventario_hallazgos'
  | 'informe_pendientes'
  | 'ficha_individual'
  | 'consolidado_general';

function makeCell(text: string, bold = false, shaded = false): TableCell {
  return new TableCell({
    shading: shaded ? { fill: '142D43' } : undefined,
    children: [
      new Paragraph({
        children: [
          new TextRun({
            text,
            bold,
            color: shaded ? 'FFFFFF' : '1E293B',
            size: 19,
          }),
        ],
      }),
    ],
  });
}

function buildFormWordTable(form: FormResponseEntity): Table {
  const catalog = getCatalogForm(form.formId);
  const rows: TableRow[] = [
    new TableRow({
      tableHeader: true,
      children: [
        makeCell('Campo oficial', true, true),
        makeCell('Dato / Estado registrado', true, true),
        makeCell('Unidad', true, true),
      ],
    }),
  ];

  if (form.status === 'no_aplica') {
    rows.push(
      new TableRow({
        children: [
          makeCell('Estado de la ficha', true),
          makeCell(`No aplica — ${form.naReason || 'Sin justificación'}`),
          makeCell('—'),
        ],
      })
    );
  } else {
    for (const field of catalog.fields) {
      if (!isFieldVisible(field, form.values)) continue;
      const st = form.fieldStates[field.fieldId];
      const just = form.fieldJustifications[field.fieldId];
      const val = form.values[field.fieldId];

      let display = 'Pendiente';
      if (st && st !== 'completado' && st !== 'pendiente' && (val === undefined || val === null || val === '')) {
        display = `${st.replace(/_/g, ' ').toUpperCase()}${just ? ` — ${just}` : ''}`;
      } else if (typeof val === 'boolean') {
        display = val ? 'Sí' : 'No';
      } else if (Array.isArray(val)) {
        display = val.length ? val.join(', ') : 'Pendiente';
      } else if (typeof val === 'number') {
        display = formatSpanishNumber(val);
      } else if (val !== undefined && val !== null && String(val).trim() !== '') {
        display = String(val);
      }

      rows.push(
        new TableRow({
          children: [makeCell(field.label, true), makeCell(display), makeCell(field.unit || '—')],
        })
      );
    }
  }

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows,
  });
}

export async function generateWordDocx(
  bundle: ProjectExportBundle,
  kind: WordExportKind,
  singleForm?: FormResponseEntity
): Promise<{ blob: Blob; fileName: string }> {
  const { project } = bundle;
  const children: (Paragraph | Table)[] = [];

  children.push(
    new Paragraph({
      text: `INFRACHECK — ${project.code}: ${project.name}`,
      heading: HeadingLevel.TITLE,
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: `Institución/Sector: ${project.institutionOrSector} · Ubicación: ${project.departmentOrLocation}`,
          size: 20,
          color: '475569',
        }),
      ],
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: `Documento editable generado offline (${MASTER_CATALOG_VERSION}). No inventa diagnósticos ni cantidades definitivas no respaldadas por registros.`,
          italics: true,
          size: 18,
          color: '64748B',
        }),
      ],
      spacing: { after: 240 },
    })
  );

  if (kind === 'ficha_individual' && singleForm) {
    children.push(
      new Paragraph({
        text: `${singleForm.code} · ${singleForm.title}`,
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 120, after: 120 },
      }),
      buildFormWordTable(singleForm)
    );
  } else {
    if (kind === 'informe_relevamiento' || kind === 'consolidado_general' || kind === 'diagnostico_preliminar') {
      children.push(
        new Paragraph({
          text: '1. Resumen General y Alcance Autorizado',
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 160, after: 100 },
        }),
        new Paragraph({
          text: project.description || 'Sin descripción adicional registrada.',
          spacing: { after: 160 },
        }),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({
              tableHeader: true,
              children: [makeCell('Componente registrado', true, true), makeCell('Cantidad', true, true)],
            }),
            new TableRow({ children: [makeCell('Visitas técnicas'), makeCell(String(bundle.visits.length))] }),
            new TableRow({ children: [makeCell('Unidades de inspección'), makeCell(String(bundle.units.length))] }),
            new TableRow({ children: [makeCell('Necesidades identificadas'), makeCell(String(bundle.needs.length))] }),
            new TableRow({ children: [makeCell('Hallazgos documentados'), makeCell(String(bundle.findings.length))] }),
            new TableRow({ children: [makeCell('Fichas técnicas F-01..F-16'), makeCell(String(bundle.formResponses.length))] }),
            new TableRow({ children: [makeCell('Fotografías autorizadas'), makeCell(String(bundle.photographs.length))] }),
            new TableRow({ children: [makeCell('Mediciones (MED-###)'), makeCell(String(bundle.measurements.length))] }),
            new TableRow({ children: [makeCell('Riesgos (F-14)'), makeCell(String(bundle.risks.length))] }),
          ],
        })
      );
    }

    if (kind === 'inventario_hallazgos' || kind === 'diagnostico_preliminar' || kind === 'consolidado_general') {
      children.push(
        new Paragraph({
          text: 'Inventario de Hallazgos y Necesidades',
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 240, after: 100 },
        })
      );
      if (bundle.findings.length > 0) {
        children.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                tableHeader: true,
                children: [
                  makeCell('Código', true, true),
                  makeCell('Hallazgo', true, true),
                  makeCell('Categoría', true, true),
                  makeCell('Descripción', true, true),
                ],
              }),
              ...bundle.findings.map(
                (h) =>
                  new TableRow({
                    children: [
                      makeCell(h.code, true),
                      makeCell(h.title),
                      makeCell(h.category.replace(/_/g, ' ')),
                      makeCell(h.description),
                    ],
                  })
              ),
            ],
          })
        );
      } else {
        children.push(new Paragraph({ text: 'No existen hallazgos registrados en esta selección.' }));
      }
    }

    if (kind === 'informe_pendientes' || kind === 'consolidado_general') {
      children.push(
        new Paragraph({
          text: 'Informe de Tareas Pendientes',
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 240, after: 100 },
        })
      );
      if (bundle.pendingTasks.length > 0) {
        children.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                tableHeader: true,
                children: [
                  makeCell('Código', true, true),
                  makeCell('Descripción', true, true),
                  makeCell('Clasificación', true, true),
                  makeCell('Estado', true, true),
                ],
              }),
              ...bundle.pendingTasks.map(
                (t) =>
                  new TableRow({
                    children: [
                      makeCell(t.code, true),
                      makeCell(t.description),
                      makeCell(t.category.replace(/_/g, ' ')),
                      makeCell(t.status.toUpperCase()),
                    ],
                  })
              ),
            ],
          })
        );
      } else {
        children.push(new Paragraph({ text: 'No existen tareas pendientes registradas.' }));
      }
    }

    if (kind === 'registro_fotografico' || kind === 'consolidado_general') {
      children.push(
        new Paragraph({
          text: 'Registro Fotográfico Autorizado (F-12)',
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 240, after: 100 },
        })
      );
      for (const photo of bundle.photographs) {
        children.push(
          new Paragraph({
            text: `${photo.code} · ${photo.fileCode}`,
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 140, after: 60 },
          }),
          new Paragraph({
            text: `Descripción técnica: ${photo.technicalDescription || 'Pendiente'} | Fecha: ${photo.capturedAt.slice(0, 10)} | Autorizada: ${photo.authorizationConfirmed ? 'Sí' : 'No'}`,
            spacing: { after: 80 },
          })
        );
        if (photo.mimeType === 'image/png' || photo.mimeType === 'image/jpeg') {
          try {
            const arr = await photo.imageBlob.arrayBuffer();
            const type = photo.mimeType === 'image/png' ? 'png' : 'jpg';
            const aspect = photo.height > 0 && photo.width > 0 ? photo.width / photo.height : 1.5;
            const w = 360;
            const h = Math.round(w / aspect);
            children.push(
              new Paragraph({
                children: [
                  new ImageRun({
                    data: new Uint8Array(arr),
                    transformation: { width: w, height: h },
                    type,
                  }),
                ],
                spacing: { after: 140 },
              })
            );
          } catch {
            children.push(new Paragraph({ text: '[Imagen almacenada en IndexedDB no insertable en este formato]' }));
          }
        }
      }
    }

    if (kind === 'informe_relevamiento' || kind === 'consolidado_general') {
      children.push(
        new Paragraph({
          text: 'Fichas Técnicas Registradas',
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 240, after: 100 },
        })
      );
      for (const form of bundle.formResponses) {
        children.push(
          new Paragraph({
            text: `${form.code} — ${form.title}`,
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 180, after: 80 },
          }),
          buildFormWordTable(form)
        );
      }
    }
  }

  const doc = new Document({
    sections: [
      {
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: `INFRACHECK · ${project.code} (${MASTER_CATALOG_VERSION})`,
                    size: 16,
                    color: '64748B',
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({ text: 'Documento preliminar de campo · Página ', size: 16, color: '64748B' }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 16, color: '64748B' }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const label = singleForm ? singleForm.code : kind;
  const fileName = `${sanitizeFileName(project.code)}_${sanitizeFileName(label)}_${new Date().toISOString().slice(0, 10)}.docx`;
  return { blob, fileName };
}
