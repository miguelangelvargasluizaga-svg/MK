import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Clock,
  Download,
  Eraser,
  FileText,
  FileUp,
  Grid,
  Minus,
  MousePointer,
  Pencil,
  Redo2,
  Ruler,
  SlidersHorizontal,
  Square,
  Type,
  Undo2,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { saveSketch } from '../../database/repositories/surveyRepository';
import { formatBytes } from '../../database/storageHealth';
import type { SketchCaptureMode, SketchEntity, SketchObject } from '../../domain/models/types';
import { useActiveSurvey } from '../../hooks/useActiveSurvey';
import { triggerBlobDownload } from '../../services/exportDataLoader';
import { sanitizeFileName } from '../../services/security/cryptoBackup';

type SketchTool = 'select' | 'freehand' | 'line' | 'rect' | 'circle' | 'arrow' | 'text' | 'dimension' | 'eraser';

const CANVAS_W = 860;
const CANVAS_H = 540;

const ACCEPTED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'application/pdf']);
const ACCEPTED_EXT_REGEX = /\.(jpg|jpeg|png|pdf)$/i;

const QUICK_DEFER_REASONS = [
  'Dibujado en cuaderno de papel (subir luego)',
  'Falta tomar medidas en el lugar',
  'Plano en PDF pendiente de entrega',
];

function renderObjectsToSvgString(
  objects: SketchObject[],
  title: string,
  hasVerifiableScale: boolean,
  scaleNote: string,
  showGrid: boolean
): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const gridLines: string[] = [];
  if (showGrid) {
    for (let x = 20; x < CANVAS_W; x += 20) {
      gridLines.push(`<line x1="${x}" y1="0" x2="${x}" y2="${CANVAS_H}" stroke="#e2e8f0" stroke-width="0.6" />`);
    }
    for (let y = 20; y < CANVAS_H; y += 20) {
      gridLines.push(`<line x1="0" y1="${y}" x2="${CANVAS_W}" y2="${y}" stroke="#e2e8f0" stroke-width="0.6" />`);
    }
  }

  const shapes = objects
    .map((obj) => {
      if (obj.type === 'freehand' && obj.points && obj.points.length > 1) {
        const d = obj.points.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
        return `<path d="${d}" fill="none" stroke="${obj.color}" stroke-width="${obj.strokeWidth}" stroke-linecap="round" stroke-linejoin="round" />`;
      }
      if (obj.type === 'line') {
        return `<line x1="${obj.x1}" y1="${obj.y1}" x2="${obj.x2 ?? obj.x1}" y2="${obj.y2 ?? obj.y1}" stroke="${obj.color}" stroke-width="${obj.strokeWidth}" />`;
      }
      if (obj.type === 'rect') {
        const x = Math.min(obj.x1, obj.x2 ?? obj.x1);
        const y = Math.min(obj.y1, obj.y2 ?? obj.y1);
        const w = Math.abs((obj.x2 ?? obj.x1) - obj.x1);
        const h = Math.abs((obj.y2 ?? obj.y1) - obj.y1);
        return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${obj.color}" stroke-width="${obj.strokeWidth}" />`;
      }
      if (obj.type === 'circle') {
        const r = Math.hypot((obj.x2 ?? obj.x1) - obj.x1, (obj.y2 ?? obj.y1) - obj.y1);
        return `<circle cx="${obj.x1}" cy="${obj.y1}" r="${r.toFixed(1)}" fill="none" stroke="${obj.color}" stroke-width="${obj.strokeWidth}" />`;
      }
      if (obj.type === 'arrow') {
        const x2 = obj.x2 ?? obj.x1;
        const y2 = obj.y2 ?? obj.y1;
        const ang = Math.atan2(y2 - obj.y1, x2 - obj.x1);
        const h = 12;
        const p1x = x2 - h * Math.cos(ang - Math.PI / 6);
        const p1y = y2 - h * Math.sin(ang - Math.PI / 6);
        const p2x = x2 - h * Math.cos(ang + Math.PI / 6);
        const p2y = y2 - h * Math.sin(ang + Math.PI / 6);
        return `<g><line x1="${obj.x1}" y1="${obj.y1}" x2="${x2}" y2="${y2}" stroke="${obj.color}" stroke-width="${obj.strokeWidth}" /><polygon points="${x2},${y2} ${p1x.toFixed(1)},${p1y.toFixed(1)} ${p2x.toFixed(1)},${p2y.toFixed(1)}" fill="${obj.color}" /></g>`;
      }
      if (obj.type === 'dimension') {
        const x2 = obj.x2 ?? obj.x1;
        const y2 = obj.y2 ?? obj.y1;
        const mx = (obj.x1 + x2) / 2;
        const my = (obj.y1 + y2) / 2 - 6;
        return `<g><line x1="${obj.x1}" y1="${obj.y1}" x2="${x2}" y2="${y2}" stroke="${obj.color}" stroke-width="1.5" stroke-dasharray="4 3" /><circle cx="${obj.x1}" cy="${obj.y1}" r="3" fill="${obj.color}" /><circle cx="${x2}" cy="${y2}" r="3" fill="${obj.color}" /><text x="${mx}" y="${my}" text-anchor="middle" font-size="13" font-family="monospace" font-weight="bold" fill="${obj.color}">${esc(obj.dimensionLabel || 'cota')}</text></g>`;
      }
      if (obj.type === 'text') {
        return `<text x="${obj.x1}" y="${obj.y1}" font-size="15" font-family="sans-serif" font-weight="600" fill="${obj.color}">${esc(obj.text || '')}</text>`;
      }
      return '';
    })
    .join('\n');

  const disclaimer = hasVerifiableScale
    ? `Escala declarada: ${esc(scaleNote || 'Verificada en sitio')}`
    : 'CROQUIS SIN ESCALA MÉTRICA VERIFICABLE — Solo referencia preliminar de campo.';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CANVAS_W} ${CANVAS_H}" width="${CANVAS_W}" height="${CANVAS_H}">
  <rect width="${CANVAS_W}" height="${CANVAS_H}" fill="#ffffff" />
  ${gridLines.join('\n')}
  ${shapes}
  <rect x="0" y="${CANVAS_H - 30}" width="${CANVAS_W}" height="30" fill="#142D43" />
  <text x="12" y="${CANVAS_H - 11}" font-size="11" font-family="sans-serif" fill="#ffffff">${esc(title || 'Croquis de campo')} · ${disclaimer}</text>
</svg>`;
}

async function svgToPngBlob(svgText: string): Promise<Blob | undefined> {
  return new Promise((resolve) => {
    const img = new Image();
    const svgBlob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = CANVAS_W;
      canvas.height = CANVAS_H;
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      canvas.toBlob((b) => resolve(b || undefined), 'image/png');
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(undefined);
    };
    img.src = url;
  });
}

function inferMimeFromFile(file: File): string {
  if (file.type && ACCEPTED_MIME_TYPES.has(file.type)) return file.type;
  const name = file.name.toLowerCase();
  if (name.endsWith('.pdf')) return 'application/pdf';
  if (name.endsWith('.png')) return 'image/png';
  if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg';
  return '';
}

export const SketchEditorPage: React.FC = () => {
  const survey = useActiveSurvey();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeProject = survey?.activeProject;
  const activeVisit = survey?.activeVisit;
  const units = (survey?.units || []).filter((u) => !u.archived);
  const needs = (survey?.needs || []).filter((n) => !n.archived);
  const sketches = (survey?.sketches || []).filter((s) => !s.archived);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [captureMode, setCaptureMode] = useState<SketchCaptureMode>('dibujo');
  const [title, setTitle] = useState('Croquis de campo');
  const [unitId, setUnitId] = useState('');
  const [needId, setNeedId] = useState('');
  const [hasVerifiableScale, setHasVerifiableScale] = useState(false);
  const [scaleNote, setScaleNote] = useState('');

  // Mode 1: Drawing state
  const [tool, setTool] = useState<SketchTool>('freehand');
  const [color, setColor] = useState('#142D43');
  const [strokeWidth, setStrokeWidth] = useState(3);
  const [showGrid, setShowGrid] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [showMoreDrawingTools, setShowMoreDrawingTools] = useState(false);
  const [textInput, setTextInput] = useState('Ambiente / Eje A');
  const [dimensionInput, setDimensionInput] = useState('4,20 m');

  const [objects, setObjects] = useState<SketchObject[]>([]);
  const [redoStack, setRedoStack] = useState<SketchObject[][]>([]);
  const [historyStack, setHistoryStack] = useState<SketchObject[][]>([]);
  const [draftObj, setDraftObj] = useState<SketchObject | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState<{ dx: number; dy: number } | null>(null);

  // Mode 2: Uploaded file state (JPG, PNG, PDF)
  const [uploadedBlob, setUploadedBlob] = useState<Blob | undefined>(undefined);
  const [uploadedName, setUploadedName] = useState<string>('');
  const [uploadedMime, setUploadedMime] = useState<string>('');
  const [uploadedSize, setUploadedSize] = useState<number>(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [showPdfPreview, setShowPdfPreview] = useState(false);

  // Mode 3: Attach later state
  const [pendingNote, setPendingNote] = useState('');

  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'error' | 'warn'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  // Clean up object URLs on blob/mode change
  useEffect(() => {
    if (!uploadedBlob) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(uploadedBlob);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [uploadedBlob]);

  const loadSketchIntoEditor = (sk: SketchEntity, overrideMode?: SketchCaptureMode) => {
    setEditingId(sk.id);
    setCaptureMode(overrideMode || sk.captureMode || 'dibujo');
    setTitle(sk.title);
    setUnitId(sk.unitId || '');
    setNeedId(sk.needId || '');
    setHasVerifiableScale(sk.hasVerifiableScale);
    setScaleNote(sk.scaleNote);
    setObjects(sk.objects || []);
    setHistoryStack([]);
    setRedoStack([]);
    setUploadedBlob(sk.uploadedFileBlob);
    setUploadedName(sk.uploadedFileName || '');
    setUploadedMime(sk.uploadedMimeType || '');
    setUploadedSize(sk.uploadedFileSize || sk.uploadedFileBlob?.size || 0);
    setPendingNote(sk.pendingAttachmentNote || '');
    setShowPdfPreview(false);
    setStatusMessage({
      type: 'ok',
      text:
        sk.attachmentStatus === 'pendiente_adjuntar'
          ? `Editando croquis pendiente ${sk.code}. Ahora puedes subir el archivo o dibujarlo.`
          : `Croquis ${sk.code} cargado para editar.`,
    });
  };

  // Load sketch automatically when linked from Audit or PendingTasks (?sketchId=...)
  const sketchIdParam = searchParams.get('sketchId');
  useEffect(() => {
    if (!sketchIdParam || sketches.length === 0) return;
    const match = sketches.find((s) => s.id === sketchIdParam);
    if (match && match.id !== editingId) {
      loadSketchIntoEditor(
        match,
        match.attachmentStatus === 'pendiente_adjuntar' ? 'archivo' : match.captureMode || 'dibujo'
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sketchIdParam, sketches.length]);

  const resetForNewSketch = (nextMode: SketchCaptureMode = 'dibujo') => {
    setEditingId(undefined);
    setCaptureMode(nextMode);
    setTitle('Croquis de campo');
    setObjects([]);
    setHistoryStack([]);
    setRedoStack([]);
    setUploadedBlob(undefined);
    setUploadedName('');
    setUploadedMime('');
    setUploadedSize(0);
    setPendingNote('');
    setShowPdfPreview(false);
    setStatusMessage(null);
    if (sketchIdParam) setSearchParams({}, { replace: true });
  };

  const commitObjects = (next: SketchObject[]) => {
    setHistoryStack((prev) => [...prev, objects]);
    setRedoStack([]);
    setObjects(next);
  };

  const handleUndo = () => {
    if (historyStack.length === 0) return;
    const previous = historyStack[historyStack.length - 1];
    setRedoStack((r) => [...r, objects]);
    setHistoryStack((h) => h.slice(0, -1));
    setObjects(previous);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setHistoryStack((h) => [...h, objects]);
    setRedoStack((r) => r.slice(0, -1));
    setObjects(next);
  };

  const getSvgCoords = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current!;
    const rect = svg.getBoundingClientRect();
    return {
      x: Math.round(((e.clientX - rect.left) / rect.width) * CANVAS_W),
      y: Math.round(((e.clientY - rect.top) / rect.height) * CANVAS_H),
    };
  };

  const hitTestObject = (pt: { x: number; y: number }): SketchObject | undefined => {
    for (let i = objects.length - 1; i >= 0; i--) {
      const o = objects[i];
      if (o.type === 'freehand' && o.points) {
        if (o.points.some((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < 18)) return o;
      } else {
        const minX = Math.min(o.x1, o.x2 ?? o.x1) - 16;
        const maxX = Math.max(o.x1, o.x2 ?? o.x1) + 16;
        const minY = Math.min(o.y1, o.y2 ?? o.y1) - 16;
        const maxY = Math.max(o.y1, o.y2 ?? o.y1) + 16;
        if (pt.x >= minX && pt.x <= maxX && pt.y >= minY && pt.y <= maxY) return o;
      }
    }
    return undefined;
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const pt = getSvgCoords(e);

    if (tool === 'eraser') {
      const hit = hitTestObject(pt);
      if (hit) commitObjects(objects.filter((o) => o.id !== hit.id));
      return;
    }

    if (tool === 'select') {
      const hit = hitTestObject(pt);
      setSelectedId(hit ? hit.id : null);
      if (hit) setDragOffset({ dx: pt.x - hit.x1, dy: pt.y - hit.y1 });
      return;
    }

    if (tool === 'text') {
      const newText: SketchObject = {
        id: crypto.randomUUID(),
        type: 'text',
        x1: pt.x,
        y1: pt.y,
        color,
        strokeWidth,
        text: textInput || 'Etiqueta',
      };
      commitObjects([...objects, newText]);
      return;
    }

    if (tool === 'freehand') {
      setDraftObj({
        id: crypto.randomUUID(),
        type: 'freehand',
        x1: pt.x,
        y1: pt.y,
        points: [pt],
        color,
        strokeWidth,
      });
      return;
    }

    setDraftObj({
      id: crypto.randomUUID(),
      type: tool,
      x1: pt.x,
      y1: pt.y,
      x2: pt.x,
      y2: pt.y,
      color,
      strokeWidth,
      dimensionLabel: tool === 'dimension' ? dimensionInput || 'cota' : undefined,
    });
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const pt = getSvgCoords(e);

    if (tool === 'select' && selectedId && dragOffset) {
      setObjects((prev) =>
        prev.map((o) => {
          if (o.id !== selectedId) return o;
          const newX1 = pt.x - dragOffset.dx;
          const newY1 = pt.y - dragOffset.dy;
          const deltaX = newX1 - o.x1;
          const deltaY = newY1 - o.y1;
          return {
            ...o,
            x1: newX1,
            y1: newY1,
            x2: o.x2 !== undefined ? o.x2 + deltaX : undefined,
            y2: o.y2 !== undefined ? o.y2 + deltaY : undefined,
            points: o.points?.map((p) => ({ x: p.x + deltaX, y: p.y + deltaY })),
          };
        })
      );
      return;
    }

    if (!draftObj) return;
    if (draftObj.type === 'freehand') {
      setDraftObj({
        ...draftObj,
        points: [...(draftObj.points || []), pt],
      });
    } else {
      setDraftObj({ ...draftObj, x2: pt.x, y2: pt.y });
    }
  };

  const onPointerUp = () => {
    if (tool === 'select') {
      setDragOffset(null);
      return;
    }
    if (!draftObj) return;
    commitObjects([...objects, draftObj]);
    setDraftObj(null);
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const inferredMime = inferMimeFromFile(file);
    if (!inferredMime || (!ACCEPTED_MIME_TYPES.has(inferredMime) && !ACCEPTED_EXT_REGEX.test(file.name))) {
      setStatusMessage({
        type: 'error',
        text: 'Formato no permitido. Solo puedes cargar fotos JPG, PNG o archivos PDF.',
      });
      return;
    }

    if (file.size > 20 * 1024 * 1024) {
      setStatusMessage({
        type: 'error',
        text: 'El archivo pesa más de 20 MB. Usa una foto más liviana o un PDF comprimido.',
      });
      return;
    }

    setUploadedBlob(file);
    setUploadedName(file.name);
    setUploadedMime(inferredMime);
    setUploadedSize(file.size);
    setShowPdfPreview(false);
    if (!title.trim() || title === 'Croquis de campo' || title === 'Nuevo croquis de campo') {
      setTitle(file.name.replace(/\.[^.]+$/, ''));
    }
    setStatusMessage({
      type: 'ok',
      text: `Archivo "${file.name}" listo. Toca "Guardar archivo de croquis" para guardarlo.`,
    });
  };

  const svgText = useMemo(
    () => renderObjectsToSvgString(objects, title, hasVerifiableScale, scaleNote, showGrid),
    [objects, title, hasVerifiableScale, scaleNote, showGrid]
  );

  const handleSaveSketch = async () => {
    if (!activeProject || !activeVisit) return;

    if (captureMode === 'archivo' && !uploadedBlob) {
      setStatusMessage({
        type: 'error',
        text: 'Primero elige una foto (JPG o PNG) o un documento PDF del celular.',
      });
      return;
    }

    setSaving(true);
    try {
      const pngBlob = captureMode === 'dibujo' ? await svgToPngBlob(svgText) : undefined;
      const saved = await saveSketch({
        id: editingId,
        projectId: activeProject.id,
        visitId: activeVisit.id,
        unitId: unitId || null,
        needId: needId || null,
        findingId: null,
        title,
        captureMode,
        objects: captureMode === 'dibujo' ? objects : [],
        svgText: captureMode === 'dibujo' ? svgText : '',
        pngBlob,
        uploadedFileBlob: captureMode === 'archivo' ? uploadedBlob : undefined,
        uploadedFileName: captureMode === 'archivo' ? uploadedName : undefined,
        uploadedMimeType: captureMode === 'archivo' ? uploadedMime : undefined,
        uploadedFileSize: captureMode === 'archivo' ? uploadedSize : undefined,
        pendingAttachmentNote: captureMode === 'pendiente_adjuntar' ? pendingNote : undefined,
        hasVerifiableScale,
        scaleNote,
      });

      setEditingId(saved.id);
      if (captureMode === 'pendiente_adjuntar') {
        setStatusMessage({
          type: 'warn',
          text: `Croquis ${saved.code} guardado como pendiente. Se creó un recordatorio automático en Pendientes y verás el aviso en Revisión.`,
        });
      } else if (captureMode === 'archivo') {
        setStatusMessage({
          type: 'ok',
          text: `Archivo guardado en el croquis ${saved.code} dentro de tu celular.`,
        });
      } else {
        setStatusMessage({
          type: 'ok',
          text: `Croquis ${saved.code} guardado en pantalla.`,
        });
      }
    } finally {
      setSaving(false);
    }
  };

  if (!activeProject || !activeVisit) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#112233]">
        <h1 className="text-xl font-bold text-[#142D43] dark:text-white">Croquis de Campo</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Primero elige o crea un lugar de trabajo y una visita en el Paso 1.
        </p>
        <button
          type="button"
          onClick={() => navigate('/proyectos')}
          className="mt-4 min-h-[48px] rounded-xl bg-[#27826B] px-5 text-sm font-semibold text-white"
        >
          Ir al Paso 1: Elegir lugar
        </button>
      </div>
    );
  }

  const allPreviewObjects = draftObj ? [...objects, draftObj] : objects;
  const pendingSketchesCount = sketches.filter((s) => s.attachmentStatus === 'pendiente_adjuntar').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#142D43] dark:text-white sm:text-2xl">
            Croquis del Lugar
          </h1>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
            Elige si prefieres dibujarlo aquí, subir una foto o PDF, o dejarlo pendiente para luego.
          </p>
        </div>
        <button
          type="button"
          onClick={() => resetForNewSketch(captureMode)}
          className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#142D43] hover:bg-slate-50 dark:border-slate-700 dark:bg-[#112233] dark:text-slate-100"
        >
          + Nuevo croquis
        </button>
      </div>

      {/* 3 Clear Mode Cards */}
      <section aria-label="Elegir modalidad de croquis" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => setCaptureMode('dibujo')}
          className={`flex min-h-[88px] flex-col items-start justify-between rounded-2xl border p-4 text-left transition-all ${
            captureMode === 'dibujo'
              ? 'border-[#142D43] bg-[#142D43] text-white shadow-sm dark:border-[#367395] dark:bg-[#367395]'
              : 'border-slate-200 bg-white text-[#142D43] hover:border-[#367395] dark:border-slate-800 dark:bg-[#112233] dark:text-slate-100'
          }`}
        >
          <div className="flex items-center gap-2 font-bold text-sm">
            <Pencil className="h-4 w-4 shrink-0" />
            <span>1. Dibujar en pantalla</span>
          </div>
          <p className={`mt-1 text-xs ${captureMode === 'dibujo' ? 'text-slate-100' : 'text-slate-500 dark:text-slate-400'}`}>
            Traza paredes, medidas y textos con tu dedo.
          </p>
        </button>

        <button
          type="button"
          onClick={() => setCaptureMode('archivo')}
          className={`flex min-h-[88px] flex-col items-start justify-between rounded-2xl border p-4 text-left transition-all ${
            captureMode === 'archivo'
              ? 'border-[#142D43] bg-[#142D43] text-white shadow-sm dark:border-[#367395] dark:bg-[#367395]'
              : 'border-slate-200 bg-white text-[#142D43] hover:border-[#367395] dark:border-slate-800 dark:bg-[#112233] dark:text-slate-100'
          }`}
        >
          <div className="flex items-center gap-2 font-bold text-sm">
            <Upload className="h-4 w-4 shrink-0" />
            <span>2. Cargar desde archivo</span>
          </div>
          <p className={`mt-1 text-xs ${captureMode === 'archivo' ? 'text-slate-100' : 'text-slate-500 dark:text-slate-400'}`}>
            Sube una foto de tu papel (JPG, PNG) o un PDF.
          </p>
        </button>

        <button
          type="button"
          onClick={() => setCaptureMode('pendiente_adjuntar')}
          className={`flex min-h-[88px] flex-col items-start justify-between rounded-2xl border p-4 text-left transition-all ${
            captureMode === 'pendiente_adjuntar'
              ? 'border-amber-600 bg-amber-600 text-white shadow-sm'
              : 'border-slate-200 bg-white text-[#142D43] hover:border-amber-500 dark:border-slate-800 dark:bg-[#112233] dark:text-slate-100'
          }`}
        >
          <div className="flex items-center gap-2 font-bold text-sm">
            <Clock className="h-4 w-4 shrink-0" />
            <span>3. Se adjuntará luego</span>
          </div>
          <p className={`mt-1 text-xs ${captureMode === 'pendiente_adjuntar' ? 'text-amber-50' : 'text-slate-500 dark:text-slate-400'}`}>
            Guarda el espacio ahora y crea un recordatorio automático.
          </p>
        </button>
      </section>

      {/* Workbench Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4 dark:border-slate-800 dark:bg-[#112233]">
        {/* Basic Metadata */}
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <label htmlFor="sketch-title" className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Nombre del croquis
            </label>
            <input
              id="sketch-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej.: Cocina planta baja / Patio norte"
              className="mt-1 min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-medium dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div>
            <label htmlFor="sketch-unit" className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Área o unidad (opcional)
            </label>
            <select
              id="sketch-unit"
              value={unitId}
              onChange={(e) => setUnitId(e.target.value)}
              className="mt-1 min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="">General</option>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.code} — {u.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="sketch-need" className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Problema vinculado (opcional)
            </label>
            <select
              id="sketch-need"
              value={needId}
              onChange={(e) => setNeedId(e.target.value)}
              className="mt-1 min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="">Ninguno</option>
              {needs.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.code} — {n.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* MODE 1: DRAW ON SCREEN */}
        {captureMode === 'dibujo' && (
          <div className="space-y-3">
            {/* Simple Essential Touch Toolbar */}
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-900">
              {(
                [
                  ['freehand', 'Dibujar', Pencil],
                  ['rect', 'Cuadro', Square],
                  ['line', 'Línea', Minus],
                  ['arrow', 'Flecha', ArrowUpRight],
                  ['dimension', 'Medida', Ruler],
                  ['text', 'Texto', Type],
                  ['eraser', 'Borrar', Eraser],
                ] as Array<[SketchTool, string, React.ComponentType<{ className?: string }>]>
              ).map(([id, lbl, Icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTool(id)}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                    tool === id
                      ? 'bg-[#142D43] text-white dark:bg-[#367395]'
                      : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {lbl}
                </button>
              ))}

              <button
                type="button"
                onClick={handleUndo}
                disabled={historyStack.length === 0}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Undo2 className="h-4 w-4" />
                Deshacer
              </button>

              <button
                type="button"
                onClick={() => setShowMoreDrawingTools((v) => !v)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-[#367395] dark:border-slate-700 dark:bg-slate-800"
              >
                <SlidersHorizontal className="h-4 w-4" />
                Más herramientas
                {showMoreDrawingTools ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>
            </div>

            {/* Expandable Extra Drawing Tools */}
            {showMoreDrawingTools && (
              <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-3 text-xs dark:border-slate-700 dark:bg-slate-900/70">
                <button
                  type="button"
                  onClick={() => setTool('select')}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 font-medium ${
                    tool === 'select' ? 'bg-[#142D43] text-white border-[#142D43]' : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <MousePointer className="h-3.5 w-3.5" /> Mover
                </button>
                <button
                  type="button"
                  onClick={() => setTool('circle')}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 font-medium ${
                    tool === 'circle' ? 'bg-[#142D43] text-white border-[#142D43]' : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <Circle className="h-3.5 w-3.5" /> Círculo
                </button>
                <button
                  type="button"
                  onClick={handleRedo}
                  disabled={redoStack.length === 0}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-slate-200 px-3 disabled:opacity-40 dark:border-slate-700"
                >
                  <Redo2 className="h-3.5 w-3.5" /> Rehacer
                </button>

                <span className="h-6 w-px bg-slate-200 dark:bg-slate-700" />

                {['#142D43', '#367395', '#27826B', '#dc2626', '#d97706'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Color ${c}`}
                    onClick={() => setColor(c)}
                    style={{ backgroundColor: c }}
                    className={`h-8 w-8 rounded-full border-2 ${color === c ? 'border-black dark:border-white scale-110' : 'border-transparent'}`}
                  />
                ))}

                <select
                  aria-label="Grosor"
                  value={strokeWidth}
                  onChange={(e) => setStrokeWidth(Number(e.target.value))}
                  className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value={2}>Fino</option>
                  <option value={3}>Normal</option>
                  <option value={5}>Grueso</option>
                </select>

                <button
                  type="button"
                  onClick={() => setShowGrid((g) => !g)}
                  className={`min-h-[40px] rounded-lg border px-3 flex items-center gap-1 ${
                    showGrid ? 'border-[#367395] bg-[#367395]/10 text-[#367395]' : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  <Grid className="h-3.5 w-3.5" /> Cuadrícula
                </button>

                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.15).toFixed(2))))}
                  aria-label="Alejar"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))}
                  aria-label="Acercar"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {(tool === 'text' || tool === 'dimension') && (
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#367395]/30 bg-[#367395]/5 p-3">
                {tool === 'text' ? (
                  <input
                    type="text"
                    value={textInput}
                    onChange={(e) => setTextInput(e.target.value)}
                    placeholder="Escribe aquí y luego toca la pantalla para poner el texto"
                    className="min-h-[44px] w-full sm:w-80 rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                ) : (
                  <input
                    type="text"
                    value={dimensionInput}
                    onChange={(e) => setDimensionInput(e.target.value)}
                    placeholder="Medida a mostrar (ej.: 4,20 m)"
                    className="min-h-[44px] w-full sm:w-80 rounded-xl border border-slate-300 bg-white px-3 font-mono text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                )}
              </div>
            )}

            {/* SVG Touch Surface */}
            <div className="overflow-auto rounded-xl border border-slate-300 bg-slate-100 p-2 dark:border-slate-700 dark:bg-slate-950">
              <svg
                ref={svgRef}
                viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
                style={{ width: `${Math.round(zoom * 100)}%`, touchAction: 'none' }}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                className="mx-auto block bg-white shadow-sm cursor-crosshair"
              >
                {showGrid && (
                  <g stroke="#e2e8f0" strokeWidth="0.6">
                    {Array.from({ length: Math.floor(CANVAS_W / 20) }).map((_, i) => (
                      <line key={`vx-${i}`} x1={(i + 1) * 20} y1={0} x2={(i + 1) * 20} y2={CANVAS_H} />
                    ))}
                    {Array.from({ length: Math.floor(CANVAS_H / 20) }).map((_, i) => (
                      <line key={`hy-${i}`} x1={0} y1={(i + 1) * 20} x2={CANVAS_W} y2={(i + 1) * 20} />
                    ))}
                  </g>
                )}

                {allPreviewObjects.map((obj) => {
                  const isSel = obj.id === selectedId;
                  if (obj.type === 'freehand' && obj.points && obj.points.length > 1) {
                    const d = obj.points.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');
                    return (
                      <path
                        key={obj.id}
                        d={d}
                        fill="none"
                        stroke={obj.color}
                        strokeWidth={obj.strokeWidth}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        opacity={isSel ? 0.65 : 1}
                      />
                    );
                  }
                  if (obj.type === 'line') {
                    return (
                      <line
                        key={obj.id}
                        x1={obj.x1}
                        y1={obj.y1}
                        x2={obj.x2 ?? obj.x1}
                        y2={obj.y2 ?? obj.y1}
                        stroke={obj.color}
                        strokeWidth={obj.strokeWidth}
                      />
                    );
                  }
                  if (obj.type === 'rect') {
                    return (
                      <rect
                        key={obj.id}
                        x={Math.min(obj.x1, obj.x2 ?? obj.x1)}
                        y={Math.min(obj.y1, obj.y2 ?? obj.y1)}
                        width={Math.abs((obj.x2 ?? obj.x1) - obj.x1)}
                        height={Math.abs((obj.y2 ?? obj.y1) - obj.y1)}
                        fill="none"
                        stroke={obj.color}
                        strokeWidth={obj.strokeWidth}
                        strokeDasharray={isSel ? '5 3' : undefined}
                      />
                    );
                  }
                  if (obj.type === 'circle') {
                    const r = Math.hypot((obj.x2 ?? obj.x1) - obj.x1, (obj.y2 ?? obj.y1) - obj.y1);
                    return (
                      <circle
                        key={obj.id}
                        cx={obj.x1}
                        cy={obj.y1}
                        r={r}
                        fill="none"
                        stroke={obj.color}
                        strokeWidth={obj.strokeWidth}
                      />
                    );
                  }
                  if (obj.type === 'arrow') {
                    const x2 = obj.x2 ?? obj.x1;
                    const y2 = obj.y2 ?? obj.y1;
                    const ang = Math.atan2(y2 - obj.y1, x2 - obj.x1);
                    const h = 12;
                    const p1x = x2 - h * Math.cos(ang - Math.PI / 6);
                    const p1y = y2 - h * Math.sin(ang - Math.PI / 6);
                    const p2x = x2 - h * Math.cos(ang + Math.PI / 6);
                    const p2y = y2 - h * Math.sin(ang + Math.PI / 6);
                    return (
                      <g key={obj.id}>
                        <line x1={obj.x1} y1={obj.y1} x2={x2} y2={y2} stroke={obj.color} strokeWidth={obj.strokeWidth} />
                        <polygon points={`${x2},${y2} ${p1x},${p1y} ${p2x},${p2y}`} fill={obj.color} />
                      </g>
                    );
                  }
                  if (obj.type === 'dimension') {
                    const x2 = obj.x2 ?? obj.x1;
                    const y2 = obj.y2 ?? obj.y1;
                    return (
                      <g key={obj.id}>
                        <line
                          x1={obj.x1}
                          y1={obj.y1}
                          x2={x2}
                          y2={y2}
                          stroke={obj.color}
                          strokeWidth={1.6}
                          strokeDasharray="4 3"
                        />
                        <circle cx={obj.x1} cy={obj.y1} r={3} fill={obj.color} />
                        <circle cx={x2} cy={y2} r={3} fill={obj.color} />
                        <text
                          x={(obj.x1 + x2) / 2}
                          y={(obj.y1 + y2) / 2 - 6}
                          textAnchor="middle"
                          fontSize="13"
                          fontFamily="monospace"
                          fontWeight="bold"
                          fill={obj.color}
                        >
                          {obj.dimensionLabel || 'cota'}
                        </text>
                      </g>
                    );
                  }
                  if (obj.type === 'text') {
                    return (
                      <text key={obj.id} x={obj.x1} y={obj.y1} fontSize="15" fontWeight="600" fill={obj.color}>
                        {obj.text}
                      </text>
                    );
                  }
                  return null;
                })}
              </svg>
            </div>
          </div>
        )}

        {/* MODE 2: UPLOAD FILE (JPG, PNG, PDF) */}
        {captureMode === 'archivo' && (
          <div className="space-y-4">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,application/pdf,.jpg,.jpeg,.png,.pdf"
              onChange={handleFileSelected}
              className="hidden"
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/jpeg,image/png,.jpg,.jpeg"
              capture="environment"
              onChange={handleFileSelected}
              className="hidden"
            />

            <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center dark:border-slate-700 dark:bg-slate-900/50">
              <FileUp className="mx-auto h-9 w-9 text-[#367395]" />
              <h2 className="mt-2 text-base font-bold text-[#142D43] dark:text-white">
                Sube una foto de tu croquis en papel o un archivo PDF
              </h2>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Formatos permitidos: JPG, PNG y PDF (máximo 20 MB). Funciona sin internet.
              </p>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#142D43] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1f4261] dark:bg-[#367395]"
                >
                  <Upload className="h-4 w-4" />
                  Elegir archivo (JPG, PNG o PDF)
                </button>
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-[#142D43] hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <Camera className="h-4 w-4 text-[#27826B]" />
                  Tomar foto ahora
                </button>
              </div>
            </div>

            {uploadedBlob && previewUrl && (
              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-700 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-[#142D43] dark:text-white">
                      {uploadedName || 'Archivo seleccionado'}
                    </p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {uploadedMime === 'application/pdf' ? 'Documento PDF' : 'Imagen'} · {formatBytes(uploadedSize)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {uploadedMime === 'application/pdf' && (
                      <button
                        type="button"
                        onClick={() => setShowPdfPreview((v) => !v)}
                        className="min-h-[40px] rounded-xl border border-[#367395] px-3 text-xs font-semibold text-[#367395]"
                      >
                        {showPdfPreview ? 'Ocultar vista PDF' : 'Ver PDF aquí'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setUploadedBlob(undefined);
                        setUploadedName('');
                        setUploadedMime('');
                        setUploadedSize(0);
                      }}
                      className="min-h-[40px] rounded-xl border border-slate-300 px-3 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                    >
                      Quitar
                    </button>
                  </div>
                </div>

                {uploadedMime.startsWith('image/') && (
                  <img
                    src={previewUrl}
                    alt={uploadedName || 'Vista previa del croquis'}
                    className="mx-auto max-h-96 w-auto rounded-xl border border-slate-200 object-contain dark:border-slate-700"
                  />
                )}

                {uploadedMime === 'application/pdf' && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <div className="flex items-center gap-2 font-medium">
                      <FileText className="h-5 w-5 text-red-600 shrink-0" />
                      <span>Archivo PDF listo para guardar en tu expediente local.</span>
                    </div>
                    {showPdfPreview && (
                      <iframe
                        title="Vista previa del croquis PDF"
                        src={previewUrl}
                        className="mt-3 h-96 w-full rounded-lg border border-slate-300 bg-white dark:border-slate-700"
                      />
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* MODE 3: ATTACH LATER */}
        {captureMode === 'pendiente_adjuntar' && (
          <div className="space-y-4 rounded-2xl border border-amber-300 bg-amber-50/70 p-5 dark:border-amber-800 dark:bg-amber-950/30">
            <div className="flex items-start gap-3">
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-400" />
              <div>
                <h2 className="text-base font-bold text-amber-950 dark:text-amber-100">
                  Guardar espacio para adjuntar el croquis después
                </h2>
                <p className="mt-1 text-xs text-amber-900 dark:text-amber-200">
                  No te preocupes si ahora no tienes el dibujo o plano. Se guardará este registro con su código CR-###, crearemos un recordatorio automático en Pendientes y verás un aviso en Revisar antes de salir.
                </p>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-amber-950 dark:text-amber-100 mb-2">
                Motivos rápidos (toca uno o escribe abajo):
              </p>
              <div className="flex flex-wrap gap-2">
                {QUICK_DEFER_REASONS.map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => setPendingNote(reason)}
                    className={`min-h-[40px] rounded-xl border px-3 py-1.5 text-xs font-medium text-left transition-colors ${
                      pendingNote === reason
                        ? 'border-amber-700 bg-amber-700 text-white'
                        : 'border-amber-300 bg-white text-amber-950 hover:bg-amber-100 dark:border-amber-700 dark:bg-slate-900 dark:text-amber-100'
                    }`}
                  >
                    {reason}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="pending-note" className="block text-xs font-semibold text-amber-950 dark:text-amber-100">
                Nota o recordatorio (opcional)
              </label>
              <input
                id="pending-note"
                type="text"
                value={pendingNote}
                onChange={(e) => setPendingNote(e.target.value)}
                placeholder="Ej.: Sacar foto al croquis del cuaderno al volver a oficina"
                className="mt-1 min-h-[46px] w-full rounded-xl border border-amber-300 bg-white px-3.5 text-sm dark:border-amber-700 dark:bg-slate-900"
              />
            </div>
          </div>
        )}

        {/* Scale & Save Controls */}
        <div className="flex flex-col gap-4 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
          {captureMode !== 'pendiente_adjuntar' ? (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="flex min-h-[44px] items-center gap-2 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasVerifiableScale}
                  onChange={(e) => setHasVerifiableScale(e.target.checked)}
                  className="h-4 w-4"
                />
                Tiene medidas reales verificadas con cinta
              </label>
              {hasVerifiableScale && (
                <input
                  type="text"
                  value={scaleNote}
                  onChange={(e) => setScaleNote(e.target.value)}
                  placeholder="Ej.: Medido con cinta 1:100"
                  className="min-h-[40px] w-full sm:w-64 rounded-xl border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              )}
            </div>
          ) : (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Luego podrás completarlo con un toque desde la lista inferior.
            </span>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveSketch()}
              className={`inline-flex min-h-[48px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white transition-colors ${
                captureMode === 'pendiente_adjuntar'
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-[#27826B] hover:bg-[#1f6a58]'
              }`}
            >
              {captureMode === 'pendiente_adjuntar' ? (
                <>
                  <Clock className="h-4 w-4" />
                  {saving ? 'Guardando...' : 'Guardar para adjuntar luego'}
                </>
              ) : captureMode === 'archivo' ? (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  {saving ? 'Guardando...' : 'Guardar archivo de croquis'}
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  {saving ? 'Guardando...' : 'Guardar croquis en pantalla'}
                </>
              )}
            </button>

            {captureMode === 'dibujo' && showMoreDrawingTools && (
              <>
                <button
                  type="button"
                  onClick={async () => {
                    const png = await svgToPngBlob(svgText);
                    if (png) triggerBlobDownload(png, `${sanitizeFileName(title)}.png`);
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 px-3 text-xs font-medium dark:border-slate-700"
                >
                  <Download className="h-3.5 w-3.5" /> PNG
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerBlobDownload(
                      new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' }),
                      `${sanitizeFileName(title)}.svg`
                    )
                  }
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 px-3 text-xs font-medium dark:border-slate-700"
                >
                  <Download className="h-3.5 w-3.5" /> SVG
                </button>
              </>
            )}
          </div>
        </div>

        {statusMessage && (
          <div
            role="status"
            className={`rounded-xl border px-4 py-3 text-xs font-medium flex flex-wrap items-center justify-between gap-2 ${
              statusMessage.type === 'error'
                ? 'border-red-300 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200'
                : statusMessage.type === 'warn'
                  ? 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
            }`}
          >
            <span>{statusMessage.text}</span>
            {statusMessage.type === 'warn' && (
              <button
                type="button"
                onClick={() => navigate('/pendientes')}
                className="font-semibold underline"
              >
                Ver recordatorio en Pendientes →
              </button>
            )}
          </div>
        )}
      </section>

      {/* Non-CAD brief note */}
      <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 flex items-center gap-2.5 dark:border-slate-800 dark:bg-[#112233] dark:text-slate-300">
        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
        <span>
          Nota: Los croquis guardados son esquemas de referencia de campo y no reemplazan planos técnicos de obra.
        </span>
      </div>

      {/* Saved Sketches List */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#112233]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#142D43] dark:text-white">
            Croquis guardados en esta visita ({sketches.length})
          </h2>
          {pendingSketchesCount > 0 && (
            <span className="text-xs font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
              {pendingSketchesCount} pendiente(s) por adjuntar
            </span>
          )}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {sketches.map((sk) => {
            const mode = sk.captureMode || 'dibujo';
            const isDeferred = sk.attachmentStatus === 'pendiente_adjuntar' || mode === 'pendiente_adjuntar';
            return (
              <div
                key={sk.id}
                className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 ${
                  isDeferred
                    ? 'border-amber-300 bg-amber-50/40 dark:border-amber-800 dark:bg-amber-950/20'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-[#367395]">{sk.code}</span>
                    <span
                      className={`text-[11px] font-semibold ${
                        isDeferred
                          ? 'text-amber-700 dark:text-amber-300'
                          : 'text-[#27826B]'
                      }`}
                    >
                      {isDeferred
                        ? 'Pendiente de adjuntar'
                        : mode === 'archivo'
                          ? `Archivo (${sk.uploadedMimeType?.includes('pdf') ? 'PDF' : 'Imagen'})`
                          : `Dibujado (${sk.objects.length} trazos)`}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-bold text-[#142D43] dark:text-white">{sk.title}</p>
                  {isDeferred ? (
                    <p className="mt-1 text-xs text-amber-900 dark:text-amber-200">
                      {sk.pendingAttachmentNote || 'Sin nota adicional. Falta subir archivo o dibujar.'}
                    </p>
                  ) : mode === 'archivo' ? (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
                      {sk.uploadedFileName || 'Archivo adjunto'}
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {sk.hasVerifiableScale ? `Medida: ${sk.scaleNote}` : 'Esquema referencial'}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {isDeferred ? (
                    <button
                      type="button"
                      onClick={() => loadSketchIntoEditor(sk, 'archivo')}
                      className="min-h-[44px] flex-1 rounded-xl bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-700"
                    >
                      Adjuntar archivo o dibujar ahora
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => loadSketchIntoEditor(sk)}
                        className="min-h-[42px] flex-1 rounded-xl bg-[#142D43] px-3 py-1.5 text-xs font-semibold text-white dark:bg-[#367395]"
                      >
                        Abrir / editar
                      </button>
                      {mode === 'archivo' && sk.uploadedFileBlob && (
                        <button
                          type="button"
                          onClick={() =>
                            triggerBlobDownload(
                              sk.uploadedFileBlob!,
                              sk.uploadedFileName || `${sk.code}_${sanitizeFileName(sk.title)}`
                            )
                          }
                          className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-xs font-medium dark:border-slate-700"
                        >
                          Descargar
                        </button>
                      )}
                      {mode === 'dibujo' && sk.svgText && (
                        <button
                          type="button"
                          onClick={() =>
                            triggerBlobDownload(
                              new Blob([sk.svgText], { type: 'image/svg+xml;charset=utf-8' }),
                              `${sk.code}_${sanitizeFileName(sk.title)}.svg`
                            )
                          }
                          className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-xs font-medium dark:border-slate-700"
                        >
                          SVG
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
          {sketches.length === 0 && (
            <p className="text-sm text-slate-500 sm:col-span-2 lg:col-span-3">
              Todavía no guardaste ningún croquis en esta visita.
            </p>
          )}
        </div>
      </section>
    </div>
  );
};
