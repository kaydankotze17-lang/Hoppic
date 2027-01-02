/**
 * @file src/components/CreateStudioOverlay.tsx
 * @description Professional TikTok-style Create & Live Camera Studio for HopPic.
 * Features a live filtered HTML5 Canvas renderer (baking 25+ Snapchat-style funny face,
 * AR prop, pixel/glitch/VHS FX, and color filters straight into photos/videos via captureStream),
 * real illustrated FilterThumbnail grid (no flat gradient boxes, no horizontal scroll strips),
 * dedicated camera stream attachment fixing black previews, multi-segment progress bar,
 * speed/timer/flip/ring-light controls, and clean device media picker.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  EyeOff,
  Film,
  Gauge,
  Image as ImageIcon,
  Music2,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Timer,
  Upload,
  X,
  Zap,
  ZapOff,
} from 'lucide-react';
import { renderFilterFrame } from '../lib/faceFilterRenderer';
import {
  FACE_FILTERS,
  type FaceFilterCategory,
  getFaceFiltersByCategory,
} from '../shared/faceFilters';
import { CURATED_SOUNDS, getVideoFilterCss } from '../shared/videoRules';
import { FilterThumbnail } from './FilterThumbnail';

export interface PickedMediaItem {
  id: string;
  file: File;
  url: string;
  kind: 'video' | 'photo';
  sizeBytes: number;
  name: string;
}

export interface CreateStudioResult {
  files: File[];
  filterId: string;
  soundTitle: string;
}

interface CreateStudioOverlayProps {
  initialScreen?: 'picker' | 'camera';
  onClose: () => void;
  onContinueToPublish: (result: CreateStudioResult) => void;
}

const DURATION_MODES: Array<{ id: '3m' | '60s' | '15s' | 'photo'; label: string; maxSec: number }> = [
  { id: '3m', label: '3m', maxSec: 180 },
  { id: '60s', label: '60s', maxSec: 60 },
  { id: '15s', label: '15s', maxSec: 15 },
  { id: 'photo', label: 'Photo', maxSec: 0 },
];

const FILTER_CATEGORIES: Array<{ id: FaceFilterCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'funny', label: 'Funny' },
  { id: 'ar', label: 'AR' },
  { id: 'fx', label: 'FX' },
  { id: 'color', label: 'Color' },
];

const SPEED_OPTIONS = [0.3, 0.5, 1, 2, 3] as const;
const TIMER_OPTIONS = [0, 3, 10] as const;

function formatBytesShort(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

export const CreateStudioOverlay: React.FC<CreateStudioOverlayProps> = ({
  initialScreen = 'picker',
  onClose,
  onContinueToPublish,
}) => {
  const [screen, setScreen] = useState<'picker' | 'camera'>(initialScreen);

  // Picker state
  const [mediaTab, setMediaTab] = useState<'all' | 'videos' | 'photos'>('all');
  const [showFileSize, setShowFileSize] = useState(false);
  const [selectMultiple, setSelectMultiple] = useState(false);
  const [pickedItems, setPickedItems] = useState<PickedMediaItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeFilterId, setActiveFilterId] = useState<string>('none');
  const [filterCat, setFilterCat] = useState<FaceFilterCategory>('all');
  const [selectedSoundTitle, setSelectedSoundTitle] = useState<string>('Original Audio');
  const [soundDrawerOpen, setSoundDrawerOpen] = useState(false);
  const [effectsDrawerOpen, setEffectsDrawerOpen] = useState(false);

  // Camera state
  const [durationMode, setDurationMode] = useState<'3m' | '60s' | '15s' | 'photo'>('15s');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [flashOn, setFlashOn] = useState(false);
  const [timerSec, setTimerSec] = useState<(typeof TIMER_OPTIONS)[number]>(0);
  const [speed, setSpeed] = useState<(typeof SPEED_OPTIONS)[number]>(1);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [segments, setSegments] = useState<Array<{ blob: Blob; durationSec: number }>>([]);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [flashPulse, setFlashPulse] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const hiddenVideoRef = useRef<HTMLVideoElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const segStartRef = useRef<number>(0);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const countdownTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pickedUrlsRef = useRef<string[]>([]);
  const activeFilterRef = useRef<string>(activeFilterId);
  activeFilterRef.current = activeFilterId;
  const facingModeRef = useRef<'user' | 'environment'>(facingMode);
  facingModeRef.current = facingMode;

  const visibleFilters = useMemo(() => getFaceFiltersByCategory(filterCat), [filterCat]);
  const filterCss = useMemo(() => getVideoFilterCss(activeFilterId), [activeFilterId]);
  const maxDurationSec = DURATION_MODES.find((d) => d.id === durationMode)?.maxSec || 15;
  const totalRecordedSec = segments.reduce((acc, s) => acc + s.durationSec, 0) + (isRecording ? recordSeconds : 0);

  useEffect(() => {
    return () => {
      stopCameraStream();
      if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      pickedUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  function stopCameraStream() {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraStream(null);
    setCameraReady(false);
  }

  async function startCamera(nextFacing: 'user' | 'environment' = facingMode) {
    stopCameraStream();
    setCameraError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera unavailable on this device. Tap Upload to select a clip.');
      return;
    }
    try {
      let stream: MediaStream | null = null;
      // Separate video first with ideal facingMode, then fallback to generic video
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: nextFacing }, width: { ideal: 1080 }, height: { ideal: 1920 } },
          audio: durationMode !== 'photo',
        });
      } catch {
        const videoOnly = await navigator.mediaDevices
          .getUserMedia({ video: { facingMode: { ideal: nextFacing } }, audio: false })
          .catch(() => navigator.mediaDevices.getUserMedia({ video: true, audio: false }));
        const audioOnly =
          durationMode !== 'photo'
            ? await navigator.mediaDevices.getUserMedia({ audio: true, video: false }).catch(() => null)
            : null;
        if (audioOnly) {
          audioOnly.getAudioTracks().forEach((t) => videoOnly.addTrack(t));
        }
        stream = videoOnly;
      }
      streamRef.current = stream;
      setCameraStream(new MediaStream(stream.getTracks()));
      setCameraReady(true);
    } catch {
      setCameraError('Camera permission denied. Allow camera access or tap Retry.');
    }
  }

  useEffect(() => {
    if (screen === 'camera') {
      void startCamera(facingMode);
    } else {
      stopCameraStream();
    }
  }, [screen, facingMode]);

  // Dedicated effect attaches live stream to the hidden <video> element once mounted (fixes black camera!)
  useEffect(() => {
    const vid = hiddenVideoRef.current;
    if (!vid) return;
    if (cameraStream && cameraStream.getVideoTracks().length > 0) {
      vid.srcObject = cameraStream;
      vid.muted = true;
      vid.play().catch(() => {});
    } else {
      vid.srcObject = null;
    }
  }, [cameraStream, screen]);

  // Real-time filtered canvas loop (supports live preview + captureStream baking)
  useEffect(() => {
    if (screen !== 'camera') return;
    let rafId = 0;
    const draw = () => {
      const canvas = previewCanvasRef.current;
      const vid = hiddenVideoRef.current;
      if (canvas) {
        const w = 720;
        const h = 1280;
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          renderFilterFrame(ctx, vid, w, h, activeFilterRef.current, {
            mirror: facingModeRef.current === 'user',
            timeSec: performance.now() / 1000,
          });
        }
      }
      rafId = window.requestAnimationFrame(draw);
    };
    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [screen]);

  function handleAddFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const added: PickedMediaItem[] = [];
    Array.from(fileList).forEach((file) => {
      const url = URL.createObjectURL(file);
      pickedUrlsRef.current.push(url);
      const kind: 'video' | 'photo' = file.type.startsWith('image/') ? 'photo' : 'video';
      added.push({
        id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        file,
        url,
        kind,
        sizeBytes: file.size,
        name: file.name,
      });
    });
    setPickedItems((prev) => [...added, ...prev]);
    if (added.length > 0) {
      setSelectedIds((prev) =>
        selectMultiple ? [...added.map((a) => a.id), ...prev] : [added[0].id],
      );
    }
  }

  function toggleSelectItem(id: string) {
    setSelectedIds((prev) => {
      if (selectMultiple) {
        return prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      }
      return prev.includes(id) && prev.length === 1 ? [] : [id];
    });
  }

  const visibleItems = useMemo(() => {
    return pickedItems.filter((item) => {
      if (mediaTab === 'videos') return item.kind === 'video';
      if (mediaTab === 'photos') return item.kind === 'photo';
      return true;
    });
  }, [pickedItems, mediaTab]);

  function handleNextFromPicker() {
    const chosen = pickedItems.filter((item) => selectedIds.includes(item.id));
    onContinueToPublish({
      files: chosen.map((c) => c.file),
      filterId: activeFilterId,
      soundTitle: selectedSoundTitle,
    });
  }

  function triggerCapturePhoto() {
    if (flashOn) {
      setFlashPulse(true);
      window.setTimeout(() => setFlashPulse(false), 180);
    }
    const canvas = previewCanvasRef.current || document.createElement('canvas');
    if (canvas.width === 0 || canvas.height === 0) {
      canvas.width = 720;
      canvas.height = 1280;
    }
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `hoppic-photo-${Date.now()}.jpg`, { type: 'image/jpeg' });
        onContinueToPublish({
          files: [file],
          filterId: activeFilterId,
          soundTitle: selectedSoundTitle,
        });
      },
      'image/jpeg',
      0.92,
    );
  }

  function startOrStopRecording() {
    if (isRecording) {
      recorderRef.current?.stop();
      setIsRecording(false);
      if (recordTimerRef.current) {
        clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      return;
    }
    const canvas = previewCanvasRef.current;
    if (!canvas || typeof MediaRecorder === 'undefined') {
      triggerCapturePhoto();
      return;
    }
    try {
      let recordStream: MediaStream;
      if (typeof canvas.captureStream === 'function') {
        const videoStream = canvas.captureStream(30);
        const audioTracks = streamRef.current?.getAudioTracks() || [];
        recordStream = new MediaStream([...videoStream.getVideoTracks(), ...audioTracks]);
      } else if (streamRef.current) {
        recordStream = streamRef.current;
      } else {
        triggerCapturePhoto();
        return;
      }
      chunksRef.current = [];
      segStartRef.current = Date.now();
      const mr = new MediaRecorder(recordStream);
      recorderRef.current = mr;
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        const segDur = Math.max(0.5, (Date.now() - segStartRef.current) / 1000);
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'video/webm' });
        if (blob.size > 0) {
          setSegments((prev) => [...prev, { blob, durationSec: segDur }]);
        }
        setRecordSeconds(0);
      };
      mr.start();
      setIsRecording(true);
      setRecordSeconds(0);
      recordTimerRef.current = setInterval(() => {
        setRecordSeconds((s) => {
          const next = s + 0.1;
          const already = segments.reduce((acc, seg) => acc + seg.durationSec, 0);
          if (maxDurationSec > 0 && already + next >= maxDurationSec) {
            mr.stop();
            setIsRecording(false);
            if (recordTimerRef.current) {
              clearInterval(recordTimerRef.current);
              recordTimerRef.current = null;
            }
          }
          return next;
        });
      }, 100);
    } catch {
      triggerCapturePhoto();
    }
  }

  function handleFinishSegments() {
    if (segments.length === 0) return;
    const type = segments[0].blob.type || 'video/webm';
    const ext = type.includes('mp4') ? 'mp4' : 'webm';
    const merged = new Blob(
      segments.map((s) => s.blob),
      { type },
    );
    const file = new File([merged], `hoppic-clip-${Date.now()}.${ext}`, { type });
    onContinueToPublish({
      files: [file],
      filterId: activeFilterId,
      soundTitle: selectedSoundTitle,
    });
  }

  function handleShutterPress() {
    if (isRecording) {
      startOrStopRecording();
      return;
    }
    if (timerSec > 0 && countdown === null) {
      setCountdown(timerSec);
      countdownTimerRef.current = setInterval(() => {
        setCountdown((c) => {
          if (c === null || c <= 1) {
            if (countdownTimerRef.current) {
              clearInterval(countdownTimerRef.current);
              countdownTimerRef.current = null;
            }
            if (durationMode === 'photo') triggerCapturePhoto();
            else startOrStopRecording();
            return null;
          }
          return c - 1;
        });
      }, 1000);
      return;
    }
    if (durationMode === 'photo') triggerCapturePhoto();
    else startOrStopRecording();
  }

  const hiddenFileInput = (
    <input
      ref={fileInputRef}
      type="file"
      accept="video/*,image/*"
      multiple={selectMultiple}
      className="sr-only"
      onChange={(e) => {
        handleAddFiles(e.target.files);
        e.target.value = '';
      }}
    />
  );

  // ============================================================================
  // SCREEN 1: TIKTOK-STYLE MEDIA PICKER (zero horizontal scrolling strips)
  // ============================================================================
  if (screen === 'picker') {
    return (
      <div
        role="dialog"
        aria-label="Create and upload media"
        className="hp-page-enter fixed inset-0 z-[70] flex h-[100dvh] flex-col bg-[#06090f] text-white"
      >
        {hiddenFileInput}

        <div className="flex items-center justify-between px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close create screen"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-white hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
          <span className="text-sm font-bold tracking-tight">Create Post</span>
          <button
            type="button"
            onClick={() => onContinueToPublish({ files: [], filterId: activeFilterId, soundTitle: selectedSoundTitle })}
            className="rounded-xl bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/15"
          >
            Details Form
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 px-4 pt-1">
          <button
            type="button"
            onClick={() => {
              setEffectsDrawerOpen(false);
              setScreen('camera');
            }}
            className="flex h-20 flex-col items-center justify-center gap-1 rounded-2xl border border-white/10 bg-[#18191C] text-white transition hover:bg-[#23262B] active:scale-[0.98]"
          >
            <Camera className="h-6 w-6 text-white" />
            <span className="text-xs font-bold">Open Camera</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex h-20 flex-col items-center justify-center gap-1 rounded-2xl border border-white/10 bg-[#18191C] text-white transition hover:bg-[#23262B] active:scale-[0.98]"
          >
            <Upload className="h-6 w-6 text-white/85" />
            <span className="text-xs font-bold">Choose from Device</span>
          </button>
        </div>

        {/* Filter preview grid (shows real illustrated faces, zero flat color boxes, zero horizontal scroll) */}
        <div className="mt-3 px-4">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Quick Filter ({FACE_FILTERS.find((f) => f.id === activeFilterId)?.label || 'Original'})
            </span>
            <button
              type="button"
              onClick={() => setEffectsDrawerOpen((v) => !v)}
              className="text-[11px] font-semibold text-white/85 hover:text-white"
            >
              {effectsDrawerOpen ? 'Hide all' : `All ${FACE_FILTERS.length} filters`}
            </button>
          </div>
          <div className="grid grid-cols-5 gap-2">
            {(effectsDrawerOpen ? FACE_FILTERS : FACE_FILTERS.slice(0, 5)).map((f) => {
              const active = activeFilterId === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setActiveFilterId(f.id)}
                  className={`flex flex-col items-center gap-1 rounded-xl border p-1 transition ${
                    active ? 'border-white bg-white/12' : 'border-white/5 bg-[#18191C] hover:border-white/20'
                  }`}
                >
                  <FilterThumbnail filter={f} size="sm" />
                  <span className="w-full truncate text-center text-[10px] font-semibold">{f.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* All | Videos | Photos + File size toggle */}
        <div className="mt-3 flex items-center justify-between border-b border-white/10 px-4 pb-2">
          <div className="flex items-center gap-4">
            {(['all', 'videos', 'photos'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setMediaTab(t)}
                className={`relative pb-1 text-xs font-bold capitalize transition ${
                  mediaTab === t ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t}
                {mediaTab === t && (
                  <span className="absolute inset-x-0 -bottom-[9px] h-[2px] rounded-full bg-white" />
                )}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setShowFileSize((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-300"
          >
            <EyeOff className="h-3.5 w-3.5" />
            <span>{showFileSize ? 'Hide sizes' : 'File sizes'}</span>
          </button>
        </div>

        {/* 3-Column Media Grid */}
        <div className="min-h-0 flex-1 overflow-y-auto p-1">
          <div className="grid grid-cols-3 gap-1">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-xl bg-[#101622] text-slate-300 hover:bg-[#161f30]"
            >
              <Plus className="h-6 w-6" />
              <span className="text-[11px] font-semibold">Add Media</span>
            </button>

            {visibleItems.map((item) => {
              const selIdx = selectedIds.indexOf(item.id);
              const selected = selIdx >= 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleSelectItem(item.id)}
                  className="relative aspect-square overflow-hidden rounded-xl bg-[#101622] text-left"
                >
                  {item.kind === 'video' ? (
                    <video
                      src={item.url}
                      muted
                      playsInline
                      className="h-full w-full object-cover"
                      style={{ filter: filterCss }}
                    />
                  ) : (
                    <img
                      src={item.url}
                      alt={item.name}
                      className="h-full w-full object-cover"
                      style={{ filter: filterCss }}
                    />
                  )}
                  <span
                    className={`absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full border-2 text-[11px] font-bold ${
                      selected
                        ? 'border-white bg-white text-[#121315]'
                        : 'border-white/90 bg-black/40 text-transparent'
                    }`}
                  >
                    {selected ? (selectMultiple ? selIdx + 1 : <Check className="h-3.5 w-3.5" />) : ''}
                  </span>
                  {item.kind === 'video' && (
                    <span className="absolute bottom-1.5 right-1.5 rounded bg-black/70 p-1 text-white">
                      <Film className="h-3 w-3" />
                    </span>
                  )}
                  {showFileSize && (
                    <span className="absolute bottom-1.5 left-1.5 rounded bg-black/75 px-1.5 py-0.5 font-mono-nums text-[10px] font-semibold text-white">
                      {formatBytesShort(item.sizeBytes)}
                    </span>
                  )}
                </button>
              );
            })}

            {visibleItems.length === 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setScreen('camera')}
                  className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-xl bg-[#0c121d] text-slate-400 hover:bg-[#141d2e]"
                >
                  <Camera className="h-5 w-5" />
                  <span className="text-[11px]">Record</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-xl bg-[#0c121d] text-slate-400 hover:bg-[#141d2e]"
                >
                  <ImageIcon className="h-5 w-5" />
                  <span className="text-[11px]">Photos</span>
                </button>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-white/10 bg-[#121315] px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
          <button
            type="button"
            onClick={() => {
              const next = !selectMultiple;
              setSelectMultiple(next);
              if (!next && selectedIds.length > 1) setSelectedIds([selectedIds[0]]);
            }}
            className="inline-flex items-center gap-2 text-xs font-semibold text-white"
          >
            <span
              className={`flex h-5 w-5 items-center justify-center rounded-full border-2 ${
                selectMultiple ? 'border-white bg-white text-[#121315]' : 'border-white/75'
              }`}
            >
              {selectMultiple && <Check className="h-3 w-3" />}
            </span>
            <span>Select multiple</span>
          </button>

          <button
            type="button"
            onClick={handleNextFromPicker}
            className="min-h-[42px] rounded-xl bg-white px-6 text-xs font-semibold text-[#121315] hover:opacity-90"
          >
            {selectedIds.length > 0 ? `Next (${selectedIds.length})` : 'Next'}
          </button>
        </div>
      </div>
    );
  }

  // ============================================================================
  // SCREEN 2: FULL-SCREEN LIVE CAMERA (Real-time Canvas Face Filters + Segments)
  // ============================================================================
  return (
    <div
      role="dialog"
      aria-label="Live Camera Recorder"
      className="hp-page-enter fixed inset-0 z-[70] flex h-[100dvh] flex-col overflow-hidden bg-[#0C0D0F] text-white"
    >
      {hiddenFileInput}

      {/* Hidden source video element that feeds the real-time filtered canvas */}
      <video
        ref={hiddenVideoRef}
        autoPlay
        playsInline
        muted
        className="pointer-events-none fixed left-[-9999px] top-[-9999px] h-1 w-1 opacity-0"
      />

      {/* Full-Bleed Real-Time Filtered Canvas */}
      <div className="absolute inset-0">
        <canvas ref={previewCanvasRef} className="h-full w-full object-cover" />
        {flashPulse && <div className="pointer-events-none absolute inset-0 bg-white/90" />}
        {flashOn && !flashPulse && facingMode === 'user' && (
          <div className="pointer-events-none absolute inset-0 ring-[16px] ring-inset ring-white/30" />
        )}
      </div>

      {/* Multi-segment progress bar at very top */}
      <div className="relative z-10 px-3 pt-[max(0.6rem,env(safe-area-inset-top))]">
        <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-white/20">
          {segments.map((seg, i) => (
            <div
              key={`seg_${i}`}
              className="h-full border-r border-black/60 bg-white"
              style={{ width: `${Math.min(100, (seg.durationSec / Math.max(1, maxDurationSec)) * 100)}%` }}
            />
          ))}
          {isRecording && (
            <div
              className="h-full bg-rose-500"
              style={{ width: `${Math.min(100, (recordSeconds / Math.max(1, maxDurationSec)) * 100)}%` }}
            />
          )}
        </div>

        <div className="mt-2.5 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close camera"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-black/40 text-white hover:bg-black/60"
          >
            <X className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => {
              setEffectsDrawerOpen(false);
              setSoundDrawerOpen((v) => !v);
            }}
            className="inline-flex min-h-[38px] max-w-[190px] items-center gap-2 rounded-xl bg-black/45 px-3.5 text-xs font-semibold text-white hover:bg-black/60"
          >
            <Music2 className="h-4 w-4 shrink-0 text-white" />
            <span className="truncate">{selectedSoundTitle === 'Original Audio' ? 'Add Sound' : selectedSoundTitle}</span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-75" />
          </button>

          <span className="w-10 text-right font-mono-nums text-[11px] font-bold text-white/90">
            {totalRecordedSec > 0 ? `${totalRecordedSec.toFixed(0)}s` : ''}
          </span>
        </div>
      </div>

      {/* Countdown Overlay */}
      {countdown !== null && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
          <span className="text-8xl font-black text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.7)] animate-pulse">
            {countdown}
          </span>
        </div>
      )}

      {/* Right Vertical Tool Rail */}
      <div className="absolute right-3 top-24 z-10 flex flex-col items-center gap-4">
        <button
          type="button"
          onClick={() => setFacingMode((m) => (m === 'user' ? 'environment' : 'user'))}
          className="flex flex-col items-center gap-0.5 text-white"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-black/40">
            <RefreshCw className="h-5 w-5" />
          </span>
          <span className="text-[10px] font-semibold">Flip</span>
        </button>

        <button type="button" onClick={() => setFlashOn((f) => !f)} className="flex flex-col items-center gap-0.5 text-white">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-black/40">
            {flashOn ? <Zap className="h-5 w-5 text-amber-300" /> : <ZapOff className="h-5 w-5" />}
          </span>
          <span className="text-[10px] font-semibold">{flashOn ? 'Light' : 'Flash'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            const idx = TIMER_OPTIONS.indexOf(timerSec);
            setTimerSec(TIMER_OPTIONS[(idx + 1) % TIMER_OPTIONS.length]);
          }}
          className="flex flex-col items-center gap-0.5 text-white"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-black/40">
            <Timer className={`h-5 w-5 ${timerSec > 0 ? 'text-white' : 'text-white/75'}`} />
          </span>
          <span className="text-[10px] font-semibold">{timerSec > 0 ? `${timerSec}s` : 'Timer'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            const idx = SPEED_OPTIONS.indexOf(speed);
            setSpeed(SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length]);
          }}
          className="flex flex-col items-center gap-0.5 text-white"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-black/40">
            <Gauge className={`h-5 w-5 ${speed !== 1 ? 'text-white' : 'text-white/75'}`} />
          </span>
          <span className="text-[10px] font-semibold">{speed}x</span>
        </button>
      </div>

      {/* Camera error hint + retry */}
      {cameraError && !cameraReady && (
        <div className="relative z-10 mx-auto mt-auto mb-3 flex max-w-xs flex-col items-center gap-2 rounded-2xl border border-white/15 bg-black/65 px-4 py-3 text-center">
          <p className="text-xs text-slate-200">{cameraError}</p>
          <button
            type="button"
            onClick={() => void startCamera(facingMode)}
            className="rounded-lg bg-white px-3.5 py-1.5 text-xs font-semibold text-[#121315]"
          >
            Retry Camera
          </button>
        </div>
      )}

      {/* Sound Picker Drawer */}
      {soundDrawerOpen && (
        <div className="absolute inset-x-3 bottom-44 z-20 max-h-56 overflow-y-auto rounded-2xl border border-white/20 bg-[#14161A]/62 p-3 backdrop-blur-2xl backdrop-saturate-150 shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_20px_48px_rgba(0,0,0,0.58)]">
          <div className="mb-2 flex items-center justify-between text-xs font-bold">
            <span>Select Sound</span>
            <button type="button" onClick={() => setSoundDrawerOpen(false)} className="text-white/90 hover:text-white">
              Done
            </button>
          </div>
          <div className="space-y-1">
            {CURATED_SOUNDS.map((s) => (
              <button
                key={s.slug}
                type="button"
                onClick={() => {
                  setSelectedSoundTitle(s.title);
                  setSoundDrawerOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs ${
                  selectedSoundTitle === s.title ? 'bg-white text-[#121315] font-semibold' : 'hover:bg-white/10'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <Music2 className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{s.title}</span>
                </span>
                {selectedSoundTitle === s.title && <Check className="h-3.5 w-3.5 shrink-0" />}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Real Illustrated Face Filters Grid Drawer (NO horizontal scroll, NO flat gradients!) */}
      {effectsDrawerOpen && (
        <div className="absolute inset-x-3 bottom-44 z-20 max-h-[42dvh] overflow-y-auto rounded-2xl border border-white/20 bg-[#14161A]/64 p-3 backdrop-blur-2xl backdrop-saturate-150 shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_20px_48px_rgba(0,0,0,0.58)]">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-xs font-bold">Face Filters & Effects</span>
            <button type="button" onClick={() => setEffectsDrawerOpen(false)} className="text-xs font-semibold text-white/90 hover:text-white">
              Done
            </button>
          </div>
          <div className="mb-3 grid grid-cols-5 gap-1">
            {FILTER_CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setFilterCat(c.id)}
                className={`min-h-[32px] rounded-lg text-[11px] font-semibold transition ${
                  filterCat === c.id ? 'bg-white text-[#121315]' : 'bg-white/10 text-white/75 hover:bg-white/15'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
            {visibleFilters.map((f) => {
              const active = activeFilterId === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setActiveFilterId(f.id)}
                  className={`flex flex-col items-center gap-1 rounded-xl border p-1 transition ${
                    active ? 'border-white bg-white/15' : 'border-white/5 bg-white/[0.04] hover:border-white/20'
                  }`}
                >
                  <FilterThumbnail filter={f} size="sm" />
                  <span className="w-full truncate text-center text-[10px] font-semibold">{f.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Bottom Controls: Mode Switcher + Shutter Row + Segment Actions */}
      <div className="relative z-10 mt-auto pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3">
        <div className="mb-4 flex items-center justify-center gap-1.5">
          {DURATION_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setDurationMode(m.id)}
              className={`min-h-[32px] rounded-xl px-3.5 text-xs font-bold transition ${
                durationMode === m.id ? 'bg-white text-[#121315]' : 'bg-black/35 text-white/90 hover:bg-black/50'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-around px-6">
          <button
            type="button"
            onClick={() => {
              setSoundDrawerOpen(false);
              setEffectsDrawerOpen((v) => !v);
            }}
            className="flex flex-col items-center gap-1"
          >
            <span className={`flex h-12 w-12 items-center justify-center rounded-2xl border ${effectsDrawerOpen ? 'border-white bg-white/20' : 'border-white/30 bg-black/40'}`}>
              <Sparkles className="h-5 w-5 text-white" />
            </span>
            <span className="text-[11px] font-semibold">Filters</span>
          </button>

          <button
            type="button"
            onClick={handleShutterPress}
            aria-label={durationMode === 'photo' ? 'Take photo' : isRecording ? 'Stop recording' : 'Start recording'}
            className="flex h-[76px] w-[76px] items-center justify-center rounded-full border-4 border-white p-1.5 shadow-xl transition active:scale-95"
          >
            <span
              className={`h-full w-full transition-all ${
                isRecording
                  ? 'scale-50 rounded-xl bg-rose-500'
                  : durationMode === 'photo'
                  ? 'rounded-full bg-white'
                  : 'rounded-full bg-rose-500'
              }`}
            />
          </button>

          {segments.length > 0 && !isRecording ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSegments((prev) => prev.slice(0, -1))}
                aria-label="Undo last clip"
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-black/55 text-white hover:bg-black/75"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleFinishSegments}
                className="flex h-11 items-center gap-1 rounded-xl bg-white px-3.5 text-xs font-semibold text-[#121315]"
              >
                <Check className="h-4 w-4" />
                <span>Next</span>
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => setScreen('picker')} className="flex flex-col items-center gap-1">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/30 bg-black/40">
                <Upload className="h-5 w-5 text-white" />
              </span>
              <span className="text-[11px] font-semibold">Upload</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
