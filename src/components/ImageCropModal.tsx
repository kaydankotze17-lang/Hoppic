import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, RotateCcw, Sparkles, Upload, X, ZoomIn, ZoomOut } from 'lucide-react';

interface ImageCropModalProps {
  isOpen: boolean;
  slot: 'avatar' | 'banner';
  file: File | null;
  uploading: boolean;
  uploadProgressPct: number;
  error: string | null;
  onClose: () => void;
  onConfirm: (fileToUpload: File) => void;
}

export const ImageCropModal: React.FC<ImageCropModalProps> = ({
  isOpen,
  slot,
  file,
  uploading,
  uploadProgressPct,
  error,
  onClose,
  onConfirm,
}) => {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imgSize, setImgSize] = useState<{ w: number; h: number }>({ w: 1, h: 1 });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [preserveAnimation, setPreserveAnimation] = useState(true);
  const [preserveFullBanner, setPreserveFullBanner] = useState(slot === 'banner');
  const [cropping, setCropping] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });
  const frameRef = useRef<HTMLDivElement | null>(null);

  const isGifOrWebp = useMemo(() => {
    if (!file) return false;
    const t = file.type.toLowerCase();
    const n = file.name.toLowerCase();
    return t === 'image/gif' || t === 'image/webp' || n.endsWith('.gif') || n.endsWith('.webp');
  }, [file]);

  const isGif = useMemo(() => {
    if (!file) return false;
    return file.type.toLowerCase() === 'image/gif' || file.name.toLowerCase().endsWith('.gif');
  }, [file]);

  useEffect(() => {
    if (!isOpen || !file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setPreserveAnimation(true);
    setPreserveFullBanner(slot === 'banner');
    setLocalError(null);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [isOpen, file]);

  if (!isOpen || !file || !previewUrl) return null;

  const frameAspect = slot === 'avatar' ? 1 : 3;
  const maxPan = Math.max(0, (zoom - 1) * 140 + 40);

  function clampOffset(nextX: number, nextY: number): { x: number; y: number } {
    return {
      x: Math.max(-maxPan, Math.min(maxPan, nextX)),
      y: Math.max(-maxPan, Math.min(maxPan, nextY)),
    };
  }

  async function handleConfirm() {
    if (!file || !previewUrl || uploading || cropping) return;
    setLocalError(null);

    if (isGif || (isGifOrWebp && preserveAnimation) || (slot === 'banner' && preserveFullBanner)) {
      onConfirm(file);
      return;
    }

    setCropping(true);
    try {
      const img = new Image();
      img.decoding = 'async';
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Could not decode selected image.'));
        img.src = previewUrl;
      });

      const outW = slot === 'avatar' ? 512 : 1200;
      const outH = slot === 'avatar' ? 512 : 400;
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        onConfirm(file);
        return;
      }

      const frameEl = frameRef.current;
      const frameW = frameEl?.clientWidth || (slot === 'avatar' ? 280 : 420);
      const frameH = frameEl?.clientHeight || frameW / frameAspect;

      const coverScale = Math.max(frameW / Math.max(1, img.naturalWidth), frameH / Math.max(1, img.naturalHeight));
      const drawnW = img.naturalWidth * coverScale * zoom;
      const drawnH = img.naturalHeight * coverScale * zoom;

      const ratioX = outW / frameW;
      const ratioY = outH / frameH;
      const targetW = drawnW * ratioX;
      const targetH = drawnH * ratioY;
      const centerX = outW / 2 + offset.x * ratioX;
      const centerY = outH / 2 + offset.y * ratioY;

      ctx.clearRect(0, 0, outW, outH);
      ctx.drawImage(img, centerX - targetW / 2, centerY - targetH / 2, targetW, targetH);

      const usePng = file.type === 'image/png';
      const outMime = usePng ? 'image/png' : 'image/jpeg';
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), outMime, 0.9),
      );
      if (!blob) {
        throw new Error('Could not process cropped image.');
      }
      const ext = usePng ? 'png' : 'jpg';
      const croppedFile = new File([blob], `hoppic_${slot}_cropped.${ext}`, {
        type: outMime,
        lastModified: Date.now(),
      });
      onConfirm(croppedFile);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to crop image.');
    } finally {
      setCropping(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Adjust ${slot === 'avatar' ? 'profile picture' : 'profile banner'}`}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="hp-glass w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] text-[var(--hp-text)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--hp-border)] px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold">
              {slot === 'avatar' ? 'Preview & Crop Profile Photo' : 'Preview & Crop Banner'}
            </h2>
            <p className="text-xs text-[var(--hp-muted)]">
              {isGif
                ? 'Animated GIF selected — preview frame before uploading.'
                : 'Drag to reposition and adjust zoom before saving.'}
            </p>
          </div>
          <button
            type="button"
            disabled={uploading}
            onClick={onClose}
            aria-label="Cancel upload"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)] hover:text-[var(--hp-text)] disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {/* Interactive Aspect Crop Frame */}
          <div className="flex justify-center">
            <div
              ref={frameRef}
              onPointerDown={(e) => {
                if (isGif || (isGifOrWebp && preserveAnimation)) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                dragRef.current = {
                  active: true,
                  startX: e.clientX,
                  startY: e.clientY,
                  origX: offset.x,
                  origY: offset.y,
                };
              }}
              onPointerMove={(e) => {
                if (!dragRef.current.active) return;
                const next = clampOffset(
                  dragRef.current.origX + (e.clientX - dragRef.current.startX),
                  dragRef.current.origY + (e.clientY - dragRef.current.startY),
                );
                setOffset(next);
              }}
              onPointerUp={() => {
                dragRef.current.active = false;
              }}
              onPointerCancel={() => {
                dragRef.current.active = false;
              }}
              className={`relative overflow-hidden border-2 border-[var(--hp-cyan)] bg-[#050d1a] select-none touch-none ${
                slot === 'avatar' ? 'h-64 w-64 rounded-full' : 'aspect-[3/1] w-full rounded-xl'
              } ${!(isGif || (isGifOrWebp && preserveAnimation)) ? 'cursor-grab active:cursor-grabbing' : ''}`}
            >
              <img
                src={previewUrl}
                alt="Crop preview"
                draggable={false}
                onLoad={(e) => {
                  const t = e.currentTarget;
                  setImgSize({ w: t.naturalWidth || 1, h: t.naturalHeight || 1 });
                }}
                style={{
                  transform:
                    isGif || (isGifOrWebp && preserveAnimation)
                      ? 'none'
                      : `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`,
                  objectFit: 'cover',
                }}
                className="h-full w-full pointer-events-none transition-transform duration-75"
              />
              {slot === 'banner' && (
                <>
                  <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-10 bg-gradient-to-b from-[var(--hp-surface)] via-[var(--hp-surface)]/45 to-transparent" />
                  <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-b from-transparent via-[var(--hp-surface)]/55 to-[var(--hp-surface)]" />
                </>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-[var(--hp-muted)]">
            <span>
              Original: {imgSize.w} x {imgSize.h}px · {(file.size / 1024).toFixed(0)} KB
            </span>
            <span>Output: {slot === 'avatar' ? '1:1 Square' : '3:1 Banner'}</span>
          </div>

          {slot === 'banner' && (
            <label className="flex items-center gap-2 rounded-xl border border-[var(--hp-cyan)]/40 bg-[var(--hp-brand-soft)] px-3 py-2 text-xs">
              <input
                type="checkbox"
                checked={preserveFullBanner}
                onChange={(e) => setPreserveFullBanner(e.target.checked)}
              />
              <Sparkles className="h-3.5 w-3.5 text-[var(--hp-cyan)]" />
              <span>Keep full image uncropped (recommended — drag on your profile to center faces!)</span>
            </label>
          )}

          {isGifOrWebp && !isGif && (
            <label className="flex items-center gap-2 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 py-2 text-xs">
              <input
                type="checkbox"
                checked={preserveAnimation}
                onChange={(e) => setPreserveAnimation(e.target.checked)}
              />
              <Sparkles className="h-3.5 w-3.5 text-[var(--hp-cyan)]" />
              <span>Preserve animated WebP (uncheck to crop static frame)</span>
            </label>
          )}

          {!(isGif || (isGifOrWebp && preserveAnimation)) && (
            <div className="flex items-center gap-3 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 py-2.5">
              <ZoomOut className="h-4 w-4 text-[var(--hp-muted)]" />
              <input
                type="range"
                aria-label="Zoom image"
                min={1}
                max={3}
                step={0.05}
                value={zoom}
                onChange={(e) => {
                  const nextZoom = Number(e.target.value);
                  setZoom(nextZoom);
                }}
                className="flex-1 accent-[var(--hp-accent)]"
              />
              <ZoomIn className="h-4 w-4 text-[var(--hp-muted)]" />
              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setOffset({ x: 0, y: 0 });
                }}
                title="Reset crop position"
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--hp-border)] px-2 py-1 text-[11px] text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            </div>
          )}

          {uploading && (
            <div className="space-y-1.5 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3">
              <div className="flex items-center justify-between text-xs font-medium">
                <span>Uploading to HopPic storage...</span>
                <span className="font-mono-nums">{uploadProgressPct}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--hp-surface-2)]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#1677FF] to-[#00CFFF] transition-all duration-150"
                  style={{ width: `${Math.max(4, uploadProgressPct)}%` }}
                />
              </div>
            </div>
          )}

          {(error || localError) && (
            <div
              role="alert"
              style={{
                backgroundColor: 'var(--hp-danger-bg)',
                borderColor: 'var(--hp-danger-border)',
                color: 'var(--hp-danger-text)',
              }}
              className="rounded-xl border px-3.5 py-2.5 text-xs"
            >
              {error || localError} — your previous {slot === 'avatar' ? 'photo' : 'banner'} has been kept.
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[var(--hp-border)] pt-3">
            <button
              type="button"
              disabled={uploading}
              onClick={onClose}
              className="min-h-[42px] rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-4 text-xs font-semibold text-[var(--hp-muted)] hover:text-[var(--hp-text)] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={uploading || cropping}
              onClick={() => void handleConfirm()}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[var(--hp-accent)] px-5 text-xs font-semibold text-[var(--hp-accent-text)] hover:opacity-95 disabled:opacity-60"
            >
              {uploading || cropping ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              <span>{uploading ? `Uploading ${uploadProgressPct}%` : 'Save & Upload'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
