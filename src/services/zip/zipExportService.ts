import JSZip from 'jszip';
import { createPortableBackup } from '../backups/backupService';
import { generateExcelWorkbook, generateSafeCsv } from '../excel/excelExportService';
import type { ProjectExportBundle } from '../exportDataLoader';
import { generatePdfBlob } from '../pdf/pdfExportService';
import { sanitizeFileName } from '../security/cryptoBackup';
import { generateWordDocx } from '../word/wordExportService';

export interface ZipExportOptions {
  paperSize: 'letter' | 'a4';
  includePdf: boolean;
  includeExcel: boolean;
  includeWord: boolean;
  includePhotos: boolean;
  includeSketches: boolean;
  includePending: boolean;
  includeBackup: boolean;
  organizeByConfirmedModules: boolean;
  backupPassword?: string;
}

export function estimateZipSizeBytes(bundle: ProjectExportBundle, opts: ZipExportOptions): number {
  let bytes = 350 * 1024; // base docs overhead
  if (opts.includePdf) bytes += bundle.formResponses.length * 45 * 1024 + 120 * 1024;
  if (opts.includeExcel) bytes += 180 * 1024;
  if (opts.includeWord) bytes += 220 * 1024;
  if (opts.includePhotos) {
    for (const p of bundle.photographs) {
      bytes += p.imageBlob.size;
    }
  }
  if (opts.includeSketches) {
    for (const s of bundle.sketches) {
      bytes += (s.pngBlob?.size || 20 * 1024) + (s.uploadedFileBlob?.size || 0) + s.svgText.length;
    }
  }
  if (opts.includeBackup) {
    bytes += bundle.photographs.reduce((acc, p) => acc + Math.round(p.imageBlob.size * 1.35), 80 * 1024);
  }
  return bytes;
}

export async function generateExpedienteZip(
  bundle: ProjectExportBundle,
  opts: ZipExportOptions,
  signal?: AbortSignal
): Promise<{ blob: Blob; fileName: string }> {
  const checkAbort = () => {
    if (signal?.aborted) {
      throw new Error('Exportación cancelada por el usuario (los registros en base de datos permanecen intactos).');
    }
  };

  const zip = new JSZip();
  const rootName = `PROYECTO_${sanitizeFileName(bundle.project.code)}`;
  const root = zip.folder(rootName)!;

  const f00 = root.folder('00_Informacion_general')!;
  const f01 = root.folder('01_Formularios_PDF')!;
  const f02 = root.folder('02_Formularios_editables')!;
  const f03 = root.folder('03_Registro_fotografico')!;
  const f04 = root.folder('04_Mediciones')!;
  const f05 = root.folder('05_Croquis')!;
  const f06 = root.folder('06_Matriz_de_riesgos')!;
  const f07 = root.folder('07_Matriz_de_priorizacion')!;
  const f08 = root.folder('08_Informe_de_pendientes')!;
  const f09 = root.folder('09_Auditoria_del_relevamiento')!;
  const f10 = root.folder('10_Consolidado_general')!;
  const f11 = root.folder('11_Respaldo_restaurable')!;

  f00.file(
    'LEAME_EXPEDIENTE.txt',
    `INFRACHECK — Expediente de Relevamiento Técnico\r\nProyecto: ${bundle.project.code} — ${bundle.project.name}\r\nFecha generación: ${new Date().toISOString()}\r\nNota: Documento preliminar de relevamiento civil.\r\n`
  );

  checkAbort();

  if (opts.includePdf) {
    for (const form of bundle.formResponses) {
      checkAbort();
      const { blob, fileName } = await generatePdfBlob(bundle, {
        paperSize: opts.paperSize,
        kind: 'ficha_individual',
        singleForm: form,
      });
      if (form.formId === 'F-01') {
        f00.file(fileName, blob);
      } else {
        f01.file(fileName, blob);
      }
    }
    const risksPdf = await generatePdfBlob(bundle, { paperSize: opts.paperSize, kind: 'matriz_riesgos' });
    f06.file(risksPdf.fileName, risksPdf.blob);

    const prioPdf = await generatePdfBlob(bundle, { paperSize: opts.paperSize, kind: 'matriz_priorizacion' });
    f07.file(prioPdf.fileName, prioPdf.blob);

    if (opts.includePending) {
      const pendPdf = await generatePdfBlob(bundle, { paperSize: opts.paperSize, kind: 'informe_pendientes' });
      f08.file(pendPdf.fileName, pendPdf.blob);
    }

    if (bundle.auditReport) {
      const audPdf = await generatePdfBlob(bundle, { paperSize: opts.paperSize, kind: 'informe_auditoria' });
      f09.file(audPdf.fileName, audPdf.blob);
    }

    const consPdf = await generatePdfBlob(bundle, { paperSize: opts.paperSize, kind: 'consolidado_general' });
    f10.file(consPdf.fileName, consPdf.blob);
  }

  checkAbort();

  if (opts.includeExcel) {
    const modA = await generateExcelWorkbook(bundle, 'modalidad_a');
    f02.file(modA.fileName, modA.blob);
    const modB = await generateExcelWorkbook(bundle, 'modalidad_b');
    f10.file(modB.fileName, modB.blob);
    const csv = generateSafeCsv(bundle, ';');
    f04.file(csv.fileName, csv.blob);
  }

  checkAbort();

  if (opts.includeWord) {
    const wordCons = await generateWordDocx(bundle, 'consolidado_general');
    f10.file(wordCons.fileName, wordCons.blob);
    const wordDiag = await generateWordDocx(bundle, 'diagnostico_preliminar');
    f02.file(wordDiag.fileName, wordDiag.blob);
  }

  if (opts.includePhotos && bundle.photographs.length > 0) {
    checkAbort();
    if (opts.includePdf) {
      const photoPdf = await generatePdfBlob(bundle, { paperSize: opts.paperSize, kind: 'registro_fotografico' });
      f03.file(photoPdf.fileName, photoPdf.blob);
    }
    for (const p of bundle.photographs) {
      const ext = p.mimeType.includes('png') ? 'png' : p.mimeType.includes('svg') ? 'svg' : 'jpg';
      f03.file(`${sanitizeFileName(p.fileCode)}.${ext}`, p.imageBlob);
    }
  }

  if (opts.includeSketches && bundle.sketches.length > 0) {
    checkAbort();
    if (opts.includePdf) {
      const skPdf = await generatePdfBlob(bundle, { paperSize: opts.paperSize, kind: 'croquis' });
      f05.file(skPdf.fileName, skPdf.blob);
    }
    for (const sk of bundle.sketches) {
      const base = `${sanitizeFileName(sk.code)}_${sanitizeFileName(sk.title)}`;
      const mode = sk.captureMode || 'dibujo';
      if (mode === 'archivo' && sk.uploadedFileBlob) {
        const mime = sk.uploadedMimeType || '';
        const ext = mime.includes('pdf') ? 'pdf' : mime.includes('png') ? 'png' : 'jpg';
        f05.file(`${base}.${ext}`, sk.uploadedFileBlob);
        f05.file(
          `${base}_meta.json`,
          JSON.stringify(
            {
              code: sk.code,
              title: sk.title,
              captureMode: mode,
              uploadedFileName: sk.uploadedFileName,
              uploadedMimeType: sk.uploadedMimeType,
              hasVerifiableScale: sk.hasVerifiableScale,
              scaleNote: sk.scaleNote,
            },
            null,
            2
          )
        );
      } else if (mode === 'pendiente_adjuntar') {
        f05.file(
          `${base}_PENDIENTE.txt`,
          `Croquis: ${sk.code} — ${sk.title}\r\nEstado: Pendiente de adjuntar luego\r\nNota: ${sk.pendingAttachmentNote || 'Sin nota adicional'}\r\n`
        );
      } else {
        f05.file(`${base}.svg`, sk.svgText);
        f05.file(`${base}.json`, JSON.stringify(sk.objects, null, 2));
        if (sk.pngBlob) {
          f05.file(`${base}.png`, sk.pngBlob);
        }
      }
    }
  }

  if (opts.includeBackup) {
    checkAbort();
    const backup = await createPortableBackup({
      scope: 'proyecto',
      projectId: bundle.project.id,
      password: opts.backupPassword,
    });
    f11.file(backup.fileName, backup.content);
  }

  // Optional copies organized by confirmed modules
  if (opts.organizeByConfirmedModules && bundle.confirmedModules.length > 0) {
    const modRoot = root.folder('12_Por_Modulo_Confirmado')!;
    for (const mod of bundle.confirmedModules) {
      const modFolder = modRoot.folder(`${mod.code}_${sanitizeFileName(mod.name)}`)!;
      const modForms = bundle.formResponses.filter((f) => f.confirmedModuleId === mod.id);
      if (opts.includePdf) {
        for (const form of modForms) {
          const { blob, fileName } = await generatePdfBlob(bundle, {
            paperSize: opts.paperSize,
            kind: 'ficha_individual',
            singleForm: form,
          });
          modFolder.file(fileName, blob);
        }
      }
    }
  }

  checkAbort();
  const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  const fileName = `Expediente_${sanitizeFileName(bundle.project.code)}_${new Date().toISOString().slice(0, 10)}.zip`;
  return { blob: zipBlob, fileName };
}
