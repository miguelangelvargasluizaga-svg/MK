import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Circle,
  Eraser,
  MoveUpRight,
  RotateCw,
  ShieldCheck,
  Trash2,
  Type,
  Upload,
  VideoOff,
} from 'lucide-react';
import { db } from '../../database/db';
import { savePhotograph } from '../../database/repositories/surveyRepository';
import { useActiveSurvey } from '../../hooks/useActiveSurvey';
import type { PhotographEntity } from '../../domain/models/types';

type AnnotationShape =
  | { id: string; kind: 'arrow'; x1: number; y1: number; x2: number; y2: number; color: string }
  | { id: string; kind: 'circle'; cx: number; cy: number; r: number; color: string }
  | { id: string; kind: 'text'; x: number; y: number; text: string; color: string };

type CropPreset = 'original' | '4:3' | '16:9' | '1:1';

function PhotoThumbnail({ photo, onTogglePrivacy, onArchive }: {
  photo: PhotographEntity;
  onTogglePrivacy: (p: PhotographEntity) => void;
  onArchive: (p: PhotographEntity) => void;
}) {
  const [url, setUrl] = useState<string>('');

  useEffect(() => {
    const objectUrl = URL.createObjectURL(photo.thumbnailBlob || photo.imageBlob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [photo.id, photo.imageBlob, photo.thumbnailBlob]);

  return (
    <article className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#112233]">
      <div className="relative aspect-[4/3] bg-slate-100 dark:bg-slate-900">
        {url && (
          <img
            src={url}
            alt={photo.technicalDescription || photo.code}
            className="h-full w-full object-cover"
          />
        )}
        <div className="absolute left-2 top-2 rounded bg-[#142D43]/90 px-2 py-0.5 font-mono text-xs font-semibold text-white">
          {photo.code}
        </div>
        <div className="absolute right-2 top-2 rounded bg-black/70 px-2 py-0.5 text-[11px] font-medium text-white tabular-nums">
          {photo.width}×{photo.height} · {(photo.imageBlob.size / 1024).toFixed(0)} KB
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between gap-3 p-4">
        <div className="space-y-1.5">
          <p className="text-sm font-semibold text-[#142D43] dark:text-white">
            {photo.technicalDescription || 'Sin descripción técnica'}
          </p>
          <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
            Archivo: {photo.fileCode} · {photo.capturedAt.slice(0, 16).replace('T', ' ')}
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            {photo.metadataStripped ? 'EXIF/GPS eliminados al guardar' : 'Metadatos pendientes'}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
          <button
            type="button"
            onClick={() => onTogglePrivacy(photo)}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
              photo.privacyReviewed && photo.authorizationConfirmed
                ? 'border-[#27826B]/40 bg-[#27826B]/10 text-[#27826B] dark:text-emerald-300'
                : 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            {photo.privacyReviewed ? 'Privacidad revisada' : 'Marcar revisada'}
          </button>

          <button
            type="button"
            onClick={() => onArchive(photo)}
            aria-label={`Archivar ${photo.code}`}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-red-50 hover:text-red-700 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-red-950/40 dark:hover:text-red-300"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Archivar
          </button>
        </div>
      </div>
    </article>
  );
}

export const PhotographsPage: React.FC = () => {
  const survey = useActiveSurvey();
  const activeProject = survey?.activeProject;
  const activeVisit = survey?.activeVisit;
  const units = (survey?.units || []).filter((u) => !u.archived);
  const needs = (survey?.needs || []).filter((n) => !n.archived);
  const findings = (survey?.findings || []).filter((f) => !f.archived);
  const photos = (survey?.photographs || []).filter((p) => !p.archived);

  // Camera & source image state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cameraConsent, setCameraConsent] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [sourceImage, setSourceImage] = useState<HTMLImageElement | null>(null);

  // Editing controls
  const [rotationDeg, setRotationDeg] = useState(0);
  const [cropPreset, setCropPreset] = useState<CropPreset>('original');
  const [quality, setQuality] = useState(0.82);
  const [tool, setTool] = useState<'none' | 'arrow' | 'circle' | 'text'>('none');
  const [annotationColor, setAnnotationColor] = useState('#dc2626');
  const [textLabel, setTextLabel] = useState('Fisura / Punto');
  const [annotations, setAnnotations] = useState<AnnotationShape[]>([]);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);

  // Metadata fields
  const [technicalDescription, setTechnicalDescription] = useState('');
  const [unitId, setUnitId] = useState('');
  const [needId, setNeedId] = useState('');
  const [findingId, setFindingId] = useState('');
  const [authorizationConfirmed, setAuthorizationConfirmed] = useState(false);
  const [privacyReviewed, setPrivacyReviewed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  // Gallery filters
  const [filterUnitId, setFilterUnitId] = useState('');
  const [filterNeedId, setFilterNeedId] = useState('');

  useEffect(() => {
    return () => {
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [stream]);

  const stopCamera = () => {
    stream?.getTracks().forEach((t) => t.stop());
    setStream(null);
  };

  const startCamera = async () => {
    setCameraError(null);
    if (!cameraConsent) {
      setCameraError('Confirme primero el consentimiento institucional y de privacidad antes de activar la cámara.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('El navegador no soporta captura directa con getUserMedia. Use la carga de imagen local.');
      return;
    }
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      setStream(media);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = media;
        }
      }, 50);
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? `No se pudo acceder a la cámara: ${err.message}. Puede adjuntar una imagen desde archivo local.`
          : 'No se pudo acceder a la cámara.'
      );
    }
  };

  const loadImageFromSrc = (src: string) => {
    const img = new Image();
    img.onload = () => {
      setSourceImage(img);
      setRotationDeg(0);
      setCropPreset('original');
      setAnnotations([]);
      setSaveMessage(null);
    };
    img.src = src;
  };

  const captureFromVideo = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const temp = document.createElement('canvas');
    temp.width = video.videoWidth;
    temp.height = video.videoHeight;
    const ctx = temp.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    const dataUrl = temp.toDataURL('image/jpeg', 0.95);
    stopCamera();
    loadImageFromSrc(dataUrl);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        loadImageFromSrc(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Render preview canvas whenever image, rotation, crop, or annotations change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !sourceImage) return;

    const rotated90 = rotationDeg % 180 !== 0;
    const baseW = rotated90 ? sourceImage.height : sourceImage.width;
    const baseH = rotated90 ? sourceImage.width : sourceImage.height;

    let cropW = baseW;
    let cropH = baseH;
    if (cropPreset === '4:3') {
      if (baseW / baseH > 4 / 3) cropW = Math.round((baseH * 4) / 3);
      else cropH = Math.round((baseW * 3) / 4);
    } else if (cropPreset === '16:9') {
      if (baseW / baseH > 16 / 9) cropW = Math.round((baseH * 16) / 9);
      else cropH = Math.round((baseW * 9) / 16);
    } else if (cropPreset === '1:1') {
      const side = Math.min(baseW, baseH);
      cropW = side;
      cropH = side;
    }

    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(cropW, cropH));
    canvas.width = Math.max(1, Math.round(cropW * scale));
    canvas.height = Math.max(1, Math.round(cropH * scale));

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((rotationDeg * Math.PI) / 180);
    ctx.scale(scale, scale);
    ctx.drawImage(sourceImage, -sourceImage.width / 2, -sourceImage.height / 2);
    ctx.restore();

    // Draw annotations in canvas coordinates
    for (const ann of annotations) {
      ctx.strokeStyle = ann.color;
      ctx.fillStyle = ann.color;
      ctx.lineWidth = Math.max(3, Math.round(canvas.width / 240));
      if (ann.kind === 'arrow') {
        ctx.beginPath();
        ctx.moveTo(ann.x1, ann.y1);
        ctx.lineTo(ann.x2, ann.y2);
        ctx.stroke();
        const angle = Math.atan2(ann.y2 - ann.y1, ann.x2 - ann.x1);
        const headLen = 18;
        ctx.beginPath();
        ctx.moveTo(ann.x2, ann.y2);
        ctx.lineTo(ann.x2 - headLen * Math.cos(angle - Math.PI / 6), ann.y2 - headLen * Math.sin(angle - Math.PI / 6));
        ctx.lineTo(ann.x2 - headLen * Math.cos(angle + Math.PI / 6), ann.y2 - headLen * Math.sin(angle + Math.PI / 6));
        ctx.closePath();
        ctx.fill();
      } else if (ann.kind === 'circle') {
        ctx.beginPath();
        ctx.arc(ann.cx, ann.cy, Math.max(12, ann.r), 0, Math.PI * 2);
        ctx.stroke();
      } else if (ann.kind === 'text') {
        ctx.font = 'bold 20px sans-serif';
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        const w = ctx.measureText(ann.text).width + 12;
        ctx.fillRect(ann.x - 4, ann.y - 20, w, 26);
        ctx.fillStyle = ann.color;
        ctx.fillText(ann.text, ann.x + 2, ann.y);
      }
    }
  }, [sourceImage, rotationDeg, cropPreset, annotations]);

  const toCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (tool === 'none' || !canvasRef.current) return;
    const pt = toCanvasCoords(e);
    if (tool === 'text') {
      setAnnotations((prev) => [
        ...prev,
        { id: crypto.randomUUID(), kind: 'text', x: pt.x, y: pt.y, text: textLabel || 'Referencia', color: annotationColor },
      ]);
      return;
    }
    setDragStart(pt);
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStart || !canvasRef.current) return;
    const end = toCanvasCoords(e);
    if (tool === 'arrow') {
      setAnnotations((prev) => [
        ...prev,
        { id: crypto.randomUUID(), kind: 'arrow', x1: dragStart.x, y1: dragStart.y, x2: end.x, y2: end.y, color: annotationColor },
      ]);
    } else if (tool === 'circle') {
      const r = Math.hypot(end.x - dragStart.x, end.y - dragStart.y);
      setAnnotations((prev) => [
        ...prev,
        { id: crypto.randomUUID(), kind: 'circle', cx: dragStart.x, cy: dragStart.y, r: Math.max(18, r), color: annotationColor },
      ]);
    }
    setDragStart(null);
  };

  const handleSavePhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !activeVisit || !canvasRef.current) return;
    if (!technicalDescription.trim()) {
      setSaveMessage('Ingrese una descripción técnica obligatoria para la fotografía.');
      return;
    }
    if (!authorizationConfirmed || !privacyReviewed) {
      setSaveMessage('Debe confirmar la autorización de captura y la revisión de privacidad (sin rostros ni datos sensibles).');
      return;
    }

    setSaving(true);
    setSaveMessage(null);
    try {
      const canvas = canvasRef.current;
      // Re-encoding via Canvas automatically strips EXIF & GPS metadata
      const imageBlob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error('No se pudo codificar la imagen en canvas.'))),
          'image/jpeg',
          quality
        );
      });

      const thumbCanvas = document.createElement('canvas');
      const thumbScale = Math.min(1, 360 / Math.max(canvas.width, canvas.height));
      thumbCanvas.width = Math.max(1, Math.round(canvas.width * thumbScale));
      thumbCanvas.height = Math.max(1, Math.round(canvas.height * thumbScale));
      thumbCanvas.getContext('2d')?.drawImage(canvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
      const thumbnailBlob = await new Promise<Blob | undefined>((resolve) => {
        thumbCanvas.toBlob((blob) => resolve(blob || undefined), 'image/jpeg', 0.72);
      });

      const saved = await savePhotograph({
        projectId: activeProject.id,
        visitId: activeVisit.id,
        unitId: unitId || null,
        needId: needId || null,
        findingId: findingId || null,
        technicalDescription: technicalDescription.trim(),
        authorizationConfirmed,
        privacyReviewed,
        metadataStripped: true,
        mimeType: 'image/jpeg',
        width: canvas.width,
        height: canvas.height,
        imageBlob,
        thumbnailBlob,
        annotationsJson: annotations.length > 0 ? JSON.stringify(annotations) : undefined,
      });

      setSaveMessage(`Fotografía ${saved.code} guardada localmente en IndexedDB (metadatos EXIF/GPS eliminados).`);
      setSourceImage(null);
      setAnnotations([]);
      setTechnicalDescription('');
      setAuthorizationConfirmed(false);
      setPrivacyReviewed(false);
    } finally {
      setSaving(false);
    }
  };

  const filteredPhotos = useMemo(() => {
    return photos.filter((p) => {
      if (filterUnitId && p.unitId !== filterUnitId) return false;
      if (filterNeedId && p.needId !== filterNeedId) return false;
      return true;
    });
  }, [photos, filterUnitId, filterNeedId]);

  if (!activeProject || !activeVisit) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#112233]">
        <h1 className="text-xl font-bold">Registro Fotográfico Técnico</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Seleccione o cree un proyecto y una visita activa antes de registrar evidencia fotográfica.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#142D43] dark:text-white">
            Registro Fotográfico Técnico ({photos.length})
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Captura local sin GPS ni datos biométricos. Todas las imágenes se re-codifican en Canvas para eliminar metadatos EXIF.
          </p>
        </div>
      </div>

      {/* Privacy & Restricted Facility Banner */}
      <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-400" />
          <div className="space-y-1 text-xs leading-relaxed">
            <p className="font-semibold">Regla estricta de privacidad y autorización en campo</p>
            <p>
              No capture rostros de personas, documentos confidenciales, placas vehiculares ni zonas restringidas no autorizadas.
              {activeProject.restrictedFacilityMode &&
                ' Proyecto marcado como recinto con restricciones: verifique permiso expreso en F-01 antes de tomar cada foto.'}
            </p>
          </div>
        </div>
      </div>

      {/* Capture / Editor Panel */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#112233]">
        <h2 className="text-base font-semibold text-[#142D43] dark:text-white">
          Capturar o importar fotografía autorizada
        </h2>

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={cameraConsent}
              onChange={(e) => setCameraConsent(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#27826B]"
            />
            Confirmo autorización para captura fotográfica en el recinto
          </label>
        </div>

        <div className="mt-4 flex flex-wrap gap-3">
          {!stream ? (
            <button
              type="button"
              onClick={() => void startCamera()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#142D43] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1f4261] dark:bg-[#367395]"
            >
              <Camera className="h-4 w-4" />
              Activar cámara del dispositivo
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={captureFromVideo}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#27826B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1f6b58]"
              >
                <Camera className="h-4 w-4" />
                Tomar fotografía
              </button>
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                <VideoOff className="h-4 w-4" />
                Detener cámara
              </button>
            </>
          )}

          <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
            <Upload className="h-4 w-4" />
            Adjuntar imagen local
            <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
          </label>
        </div>

        {cameraError && (
          <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
            {cameraError}
          </p>
        )}

        {stream && (
          <div className="mt-4 overflow-hidden rounded-lg border border-slate-300 bg-black">
            <video ref={videoRef} autoPlay playsInline muted className="max-h-[420px] w-full object-contain" />
          </div>
        )}

        {sourceImage && (
          <form onSubmit={handleSavePhoto} className="mt-5 grid gap-5 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-7">
              {/* Image editing toolbar */}
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => setRotationDeg((d) => (d + 90) % 360)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium dark:border-slate-700 dark:bg-slate-800"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  Rotar 90°
                </button>

                <select
                  aria-label="Recorte"
                  value={cropPreset}
                  onChange={(e) => setCropPreset(e.target.value as CropPreset)}
                  className="min-h-[36px] rounded border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="original">Proporción original</option>
                  <option value="4:3">Recorte 4:3</option>
                  <option value="16:9">Recorte 16:9</option>
                  <option value="1:1">Recorte 1:1</option>
                </select>

                <button
                  type="button"
                  onClick={() => setTool(tool === 'arrow' ? 'none' : 'arrow')}
                  className={`inline-flex min-h-[36px] items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium ${
                    tool === 'arrow'
                      ? 'border-[#367395] bg-[#367395] text-white'
                      : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-800'
                  }`}
                >
                  <MoveUpRight className="h-3.5 w-3.5" />
                  Flecha
                </button>
                <button
                  type="button"
                  onClick={() => setTool(tool === 'circle' ? 'none' : 'circle')}
                  className={`inline-flex min-h-[36px] items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium ${
                    tool === 'circle'
                      ? 'border-[#367395] bg-[#367395] text-white'
                      : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-800'
                  }`}
                >
                  <Circle className="h-3.5 w-3.5" />
                  Círculo
                </button>
                <button
                  type="button"
                  onClick={() => setTool(tool === 'text' ? 'none' : 'text')}
                  className={`inline-flex min-h-[36px] items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium ${
                    tool === 'text'
                      ? 'border-[#367395] bg-[#367395] text-white'
                      : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-800'
                  }`}
                >
                  <Type className="h-3.5 w-3.5" />
                  Texto
                </button>

                <input
                  type="color"
                  aria-label="Color de anotación"
                  value={annotationColor}
                  onChange={(e) => setAnnotationColor(e.target.value)}
                  className="h-8 w-8 cursor-pointer rounded border border-slate-300"
                />

                {annotations.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setAnnotations((prev) => prev.slice(0, -1))}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    <Eraser className="h-3.5 w-3.5" />
                    Deshacer marca
                  </button>
                )}
              </div>

              {tool === 'text' && (
                <input
                  type="text"
                  value={textLabel}
                  onChange={(e) => setTextLabel(e.target.value)}
                  placeholder="Texto de la marca antes de hacer clic en la imagen"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              )}

              <div className="overflow-hidden rounded-lg border border-slate-300 bg-slate-900">
                <canvas
                  ref={canvasRef}
                  onPointerDown={handleCanvasPointerDown}
                  onPointerUp={handleCanvasPointerUp}
                  className={`max-h-[440px] w-full object-contain ${tool !== 'none' ? 'cursor-crosshair' : ''}`}
                />
              </div>

              <div className="flex items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
                <label className="flex items-center gap-2">
                  Compresión JPEG:
                  <input
                    type="range"
                    min="0.5"
                    max="0.95"
                    step="0.05"
                    value={quality}
                    onChange={(e) => setQuality(Number(e.target.value))}
                  />
                  <span className="font-mono">{Math.round(quality * 100)}%</span>
                </label>
                <span>EXIF/GPS se eliminan al guardar</span>
              </div>
            </div>

            <div className="space-y-4 lg:col-span-5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Descripción técnica obligatoria *
                </label>
                <textarea
                  rows={3}
                  required
                  value={technicalDescription}
                  onChange={(e) => setTechnicalDescription(e.target.value)}
                  placeholder="Ej.: Vista general de fisura diagonal en muro norte de albañilería, Bloque A."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-1">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Unidad de inspección vinculada
                  </label>
                  <select
                    value={unitId}
                    onChange={(e) => setUnitId(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="">Sin unidad específica</option>
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.code} — {u.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Necesidad vinculada
                  </label>
                  <select
                    value={needId}
                    onChange={(e) => setNeedId(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="">Sin necesidad específica</option>
                    {needs.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.code} — {n.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Hallazgo vinculado
                  </label>
                  <select
                    value={findingId}
                    onChange={(e) => setFindingId(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="">Sin hallazgo específico</option>
                    {findings.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.code} — {f.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-900">
                <label className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    checked={authorizationConfirmed}
                    onChange={(e) => setAuthorizationConfirmed(e.target.checked)}
                    className="mt-0.5 h-4 w-4"
                  />
                  <span>Confirmo que el área retratada cuenta con autorización expresa de registro.</span>
                </label>
                <label className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    checked={privacyReviewed}
                    onChange={(e) => setPrivacyReviewed(e.target.checked)}
                    className="mt-0.5 h-4 w-4"
                  />
                  <span>Verifiqué que no aparecen rostros, menores, datos personales ni documentos sensibles.</span>
                </label>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#27826B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1f6b58] disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {saving ? 'Guardando...' : 'Guardar fotografía FOT-###'}
                </button>
                <button
                  type="button"
                  onClick={() => setSourceImage(null)}
                  className="min-h-[44px] rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium dark:border-slate-700"
                >
                  Descartar
                </button>
              </div>
            </div>
          </form>
        )}

        {saveMessage && (
          <p className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
            {saveMessage}
          </p>
        )}
      </section>

      {/* Gallery */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-[#142D43] dark:text-white">
            Galería técnica de la visita ({filteredPhotos.length})
          </h2>
          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Filtrar por unidad"
              value={filterUnitId}
              onChange={(e) => setFilterUnitId(e.target.value)}
              className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#112233]"
            >
              <option value="">Todas las unidades</option>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.code} — {u.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filtrar por necesidad"
              value={filterNeedId}
              onChange={(e) => setFilterNeedId(e.target.value)}
              className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#112233]"
            >
              <option value="">Todas las necesidades</option>
              {needs.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.code} — {n.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredPhotos.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-[#112233] dark:text-slate-400">
            Aún no hay fotografías registradas con estos filtros.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredPhotos.map((photo) => (
              <PhotoThumbnail
                key={photo.id}
                photo={photo}
                onTogglePrivacy={async (p) => {
                  await db.photographs.update(p.id, {
                    privacyReviewed: !p.privacyReviewed,
                    updatedAt: new Date().toISOString(),
                  });
                }}
                onArchive={async (p) => {
                  await db.photographs.update(p.id, {
                    archived: true,
                    updatedAt: new Date().toISOString(),
                  });
                }}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
