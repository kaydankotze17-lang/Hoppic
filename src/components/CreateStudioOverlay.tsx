/**
 * @file src/components/CreateStudioOverlay.tsx
 * @description TikTok-style Create flow matching the Media Picker and Full-Screen Live Camera
 * screens. Pressing '+' opens the Media Picker first with Camera card, Effects strip,
 * All/Videos/Photos tabs, File size toggle, 3-column grid, and Select multiple.
 * Tapping Camera opens the full-screen recorder with Sounds pill, Flip/Flash/Timer/Speed rail,
 * 3m/60s/15s/Photo mode selector, Effects button, concentric shutter, and Upload gallery button.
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
  Sparkles,
  Timer,
  Upload,
  X,
  Zap,
  ZapOff,
} from 'lucide-react';
import { CURATED_SOUNDS, getVideoFilterCss, VIDEO_FILTERS } from '../shared/videoRules';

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

const SPEED_OPTIONS = [0.5, 1, 2] as const;
const TIMER_OPTIONS = [0, 3, 10] as const;

const EFFECT_GRADIENTS: string[] = [
  'from-sky-400 via-indigo-500 to-purple-600',
  'from-pink-400 via-rose-500 to-orange-400',
  'from-emerald-400 via-teal-500 to-cyan-600',
  'from-amber-400 via-orange-500 to-red-600',
  'from-violet-400 via-fuchsia-500 to-pink-500',
  'from-slate-300 via-slate-500 to-slate-800',
  'from-cyan-300 via-blue-500 to-indigo-700',
  'from-lime-300 via-emerald-500 to-teal-700',
];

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
  const [selectedSoundTitle, setSelectedSoundTitle] = useState<string>('Original Audio');
  const [soundDrawerOpen, setSoundDrawerOpen] = useState(false);
  const [effectsDrawerOpen, setEffectsDrawerOpen] = useState(false);

  // Camera state
  const [durationMode, setDurationMode] = useState<'3m' | '60s' | '15s' | 'photo'>('photo');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [flashOn, setFlashOn] = useState(false);
  const [timerSec, setTimerSec] = useState<(typeof TIMER_OPTIONS)[number]>(0);
  const [speed, setSpeed] = useState<(typeof SPEED_OPTIONS)[number]>(1);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [flashPulse, setFlashPulse] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const countdownTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pickedUrlsRef = useRef<string[]>([]);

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
    setCameraReady(false);
  }

  async function startCamera(nextFacing: 'user' | 'environment' = facingMode) {
    stopCameraStream();
    setCameraError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera preview unavailable on this device — tap Upload to pick media.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextFacing },
        audio: durationMode !== 'photo',
      });
      streamRef.current = stream;
      setCameraReady(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 30);
    } catch {
      setCameraError('Camera permission not granted — previewing studio canvas.');
    }
  }

  useEffect(() => {
    if (screen === 'camera') {
      void startCamera(facingMode);
    } else {
      stopCameraStream();
    }
  }, [screen, facingMode]);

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

  const filterCss = useMemo(() => getVideoFilterCss(activeFilterId), [activeFilterId]);

  function handleNextFromPicker() {
    const chosen = pickedItems.filter((item) => selectedIds.includes(item.id));
    if (chosen.length === 0) {
      // Fall back straight into studio upload form
      onContinueToPublish({ files: [], filterId: activeFilterId, soundTitle: selectedSoundTitle });
      return;
    }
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
    const canvas = document.createElement('canvas');
    const videoEl = videoRef.current;
    canvas.width = videoEl?.videoWidth || 720;
    canvas.height = videoEl?.videoHeight || 1280;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      if (videoEl && cameraReady) {
        ctx.filter = filterCss || 'none';
        ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
      } else {
        const g = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
        g.addColorStop(0, '#5B193D');
        g.addColorStop(0.5, '#2E1848');
        g.addColorStop(1, '#1A3B7A');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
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
      0.9,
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
    if (!streamRef.current || typeof MediaRecorder === 'undefined') {
      triggerCapturePhoto();
      return;
    }
    try {
      chunksRef.current = [];
      const mr = new MediaRecorder(streamRef.current);
      recorderRef.current = mr;
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'video/webm' });
        const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
        const file = new File([blob], `hoppic-clip-${Date.now()}.${ext}`, {
          type: blob.type || 'video/webm',
        });
        onContinueToPublish({
          files: [file],
          filterId: activeFilterId,
          soundTitle: selectedSoundTitle,
        });
      };
      mr.start();
      setIsRecording(true);
      setRecordSeconds(0);
      const maxSec = DURATION_MODES.find((d) => d.id === durationMode)?.maxSec || 60;
      recordTimerRef.current = setInterval(() => {
        setRecordSeconds((s) => {
          const next = s + 1;
          if (maxSec > 0 && next >= maxSec) {
            mr.stop();
            setIsRecording(false);
            if (recordTimerRef.current) {
              clearInterval(recordTimerRef.current);
              recordTimerRef.current = null;
            }
          }
          return next;
        });
      }, 1000);
    } catch {
      triggerCapturePhoto();
    }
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

  // Hidden real device file picker input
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
  // SCREEN 1: MEDIA PICKER (matches Screenshot_20261219-151449_bbed2e00.png)
  // ============================================================================
  if (screen === 'picker') {
    return (
      <div
        role="dialog"
        aria-label="Create and upload media"
        className="fixed inset-0 z-[70] flex flex-col bg-black text-white"
      >
        {hiddenFileInput}

        {/* Top Bar with Close X */}
        <div className="flex items-center justify-between px-4 pt-3 pb-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close create screen"
            className="flex h-10 w-10 items-center justify-center rounded-full text-white hover:bg-white/10"
          >
            <X className="h-6 w-6" />
          </button>
          <span className="text-sm font-semibold tracking-tight text-white/90">New Post</span>
          <button
            type="button"
            onClick={() => onContinueToPublish({ files: [], filterId: activeFilterId, soundTitle: selectedSoundTitle })}
            className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#00CFFF] hover:bg-white/10"
          >
            Studio Form
          </button>
        </div>

        {/* Full-Width Rounded Camera Card Button */}
        <div className="px-4 pt-1">
          <button
            type="button"
            onClick={() => setScreen('camera')}
            className="flex h-24 w-full flex-col items-center justify-center gap-1.5 rounded-2xl bg-[#1C1C22] text-white transition-colors hover:bg-[#26262E] active:scale-[0.99]"
          >
            <Camera className="h-7 w-7 fill-white text-[#1C1C22]" />
            <span className="text-sm font-semibold">Camera</span>
          </button>
        </div>

        {/* Horizontal Effects Strip */}
        <div className="mt-3 flex gap-2.5 overflow-x-auto no-scrollbar px-4 pb-1">
          <button
            type="button"
            onClick={() => setActiveFilterId('none')}
            className={`flex h-20 w-[70px] shrink-0 flex-col items-center justify-center gap-1.5 rounded-xl border transition-colors ${
              activeFilterId === 'none'
                ? 'border-white bg-[#23232A]'
                : 'border-white/10 bg-[#18181E] hover:bg-[#22222A]'
            }`}
          >
            <Sparkles className="h-6 w-6 text-white" />
            <span className="text-[11px] font-semibold">Effects</span>
          </button>
          {VIDEO_FILTERS.filter((f) => f.id !== 'none').map((filter, idx) => {
            const active = activeFilterId === filter.id;
            return (
              <button
                key={filter.id}
                type="button"
                onClick={() => setActiveFilterId(filter.id)}
                className={`relative h-20 w-[70px] shrink-0 overflow-hidden rounded-xl border-2 transition-transform active:scale-95 ${
                  active ? 'border-[#00CFFF]' : 'border-transparent'
                }`}
              >
                <div
                  className={`h-full w-full bg-gradient-to-br ${EFFECT_GRADIENTS[idx % EFFECT_GRADIENTS.length]}`}
                  style={{ filter: getVideoFilterCss(filter.id) }}
                />
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-1 py-1 text-[10px] font-semibold truncate">
                  {filter.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* All ▾ + File size toggle row */}
        <div className="mt-3 flex items-center justify-between px-4">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 text-base font-bold text-white"
          >
            <span>All</span>
            <ChevronDown className="h-4 w-4 text-white/80" />
          </button>
          <button
            type="button"
            onClick={() => setShowFileSize((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
              showFileSize ? 'bg-white text-black' : 'bg-[#222228] text-white/90 hover:bg-[#2C2C34]'
            }`}
          >
            <span>File size</span>
            <EyeOff className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* All | Videos | Photos tabs */}
        <div className="mt-2 grid grid-cols-3 border-b border-white/10">
          {([
            { id: 'all', label: 'All' },
            { id: 'videos', label: 'Videos' },
            { id: 'photos', label: 'Photos' },
          ] as const).map((t) => {
            const active = mediaTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setMediaTab(t.id)}
                className={`relative py-2.5 text-sm font-semibold transition-colors ${
                  active ? 'text-white' : 'text-white/55 hover:text-white/85'
                }`}
              >
                {t.label}
                {active && (
                  <span className="absolute inset-x-4 bottom-0 h-[2.5px] rounded-full bg-white" />
                )}
              </button>
            );
          })}
        </div>

        {/* 3-Column Media Grid */}
        <div className="min-h-0 flex-1 overflow-y-auto bg-black">
          <div className="grid grid-cols-3 gap-[2px] p-[2px]">
            {/* Add from Device tile */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex aspect-square flex-col items-center justify-center gap-1.5 bg-[#16161C] text-white/85 hover:bg-[#202028]"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10">
                <Plus className="h-5 w-5" />
              </div>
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
                  className="relative aspect-square overflow-hidden bg-[#121216] text-left"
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
                        ? 'border-white bg-[#00CFFF] text-[#071426]'
                        : 'border-white/90 bg-black/30 text-transparent'
                    }`}
                  >
                    {selected ? (selectMultiple ? selIdx + 1 : <Check className="h-3.5 w-3.5" />) : ''}
                  </span>
                  {item.kind === 'video' && (
                    <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-0.5 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold text-white">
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
                  className="flex aspect-square flex-col items-center justify-center gap-1.5 bg-[#121218] text-white/60 hover:bg-[#1A1A22]"
                >
                  <Camera className="h-6 w-6" />
                  <span className="text-[11px]">Record Video</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex aspect-square flex-col items-center justify-center gap-1.5 bg-[#121218] text-white/60 hover:bg-[#1A1A22]"
                >
                  <ImageIcon className="h-6 w-6" />
                  <span className="text-[11px]">Pick Photos</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Bottom Bar: Select multiple + Next */}
        <div className="flex items-center justify-between border-t border-white/10 bg-black px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={() => {
              const next = !selectMultiple;
              setSelectMultiple(next);
              if (!next && selectedIds.length > 1) {
                setSelectedIds([selectedIds[0]]);
              }
            }}
            className="inline-flex items-center gap-2.5 text-sm font-semibold text-white"
          >
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full border-2 transition-colors ${
                selectMultiple ? 'border-[#00CFFF] bg-[#00CFFF] text-[#071426]' : 'border-white/80 bg-transparent'
              }`}
            >
              {selectMultiple && <Check className="h-3.5 w-3.5" />}
            </span>
            <span>Select multiple</span>
          </button>

          <button
            type="button"
            onClick={handleNextFromPicker}
            className={`min-h-[40px] rounded-full px-6 text-sm font-bold transition-colors ${
              selectedIds.length > 0
                ? 'bg-[#FF2D55] text-white hover:bg-[#ff4266]'
                : 'bg-white/15 text-white/90 hover:bg-white/25'
            }`}
          >
            {selectedIds.length > 0 ? `Next (${selectedIds.length})` : 'Next'}
          </button>
        </div>
      </div>
    );
  }

  // ============================================================================
  // SCREEN 2: FULL-SCREEN LIVE CAMERA (matches Screenshot_20261219-151440_8aa18bcc.png)
  // ============================================================================
  return (
    <div
      role="dialog"
      aria-label="Live Camera Recorder"
      className="fixed inset-0 z-[70] flex flex-col overflow-hidden bg-[#140A1E] text-white"
    >
      {hiddenFileInput}

      {/* Full-Bleed Camera Feed or Stylish Ambient Gradient */}
      <div className="absolute inset-0">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          style={{
            filter: filterCss,
            transform: facingMode === 'user' ? 'scaleX(-1)' : undefined,
          }}
          className={`h-full w-full object-cover transition-opacity duration-300 ${
            cameraReady ? 'opacity-100' : 'opacity-0'
          }`}
        />
        {!cameraReady && (
          <div
            className="absolute inset-0 bg-gradient-to-b from-[#5B163C] via-[#662354] to-[#2343A8]"
            style={{ filter: filterCss }}
          />
        )}
        {flashPulse && <div className="absolute inset-0 bg-white/85 pointer-events-none" />}
      </div>

      {/* Top Overlay: Close X + Sounds Pill */}
      <div className="relative z-10 flex items-center justify-between px-4 pt-4">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close camera"
          className="flex h-10 w-10 items-center justify-center rounded-full text-white drop-shadow hover:bg-black/25"
        >
          <X className="h-6 w-6" />
        </button>

        <button
          type="button"
          onClick={() => {
            setEffectsDrawerOpen(false);
            setSoundDrawerOpen((v) => !v);
          }}
          className="inline-flex min-h-[38px] max-w-[200px] items-center gap-2 rounded-full bg-black/45 px-4 text-sm font-semibold text-white backdrop-blur-md hover:bg-black/60"
        >
          <Music2 className="h-4 w-4 shrink-0" />
          <span className="truncate">{selectedSoundTitle === 'Original Audio' ? 'Sounds' : selectedSoundTitle}</span>
        </button>

        <div className="w-10" aria-hidden="true" />
      </div>

      {/* Recording Time Indicator */}
      {isRecording && (
        <div className="relative z-10 mx-auto mt-3 inline-flex items-center gap-2 rounded-full bg-rose-600/90 px-3 py-1 font-mono-nums text-xs font-bold shadow">
          <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
          <span>
            {Math.floor(recordSeconds / 60)}:{String(recordSeconds % 60).padStart(2, '0')}
          </span>
        </div>
      )}

      {/* Countdown Overlay */}
      {countdown !== null && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
          <span className="text-8xl font-extrabold text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.65)] animate-pulse">
            {countdown}
          </span>
        </div>
      )}

      {/* Right Vertical Tool Rail: Flip, Flash, Timer, Speed */}
      <div className="absolute right-3 top-16 z-10 flex flex-col items-center gap-5">
        <button
          type="button"
          onClick={() => setFacingMode((m) => (m === 'user' ? 'environment' : 'user'))}
          className="flex flex-col items-center gap-1 text-white drop-shadow"
        >
          <RefreshCw className="h-6 w-6" />
          <span className="text-[11px] font-semibold">Flip</span>
        </button>

        <button
          type="button"
          onClick={() => setFlashOn((f) => !f)}
          className="flex flex-col items-center gap-1 text-white drop-shadow"
        >
          {flashOn ? <Zap className="h-6 w-6 text-amber-300" /> : <ZapOff className="h-6 w-6" />}
          <span className="text-[11px] font-semibold">{flashOn ? 'On' : 'Off'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            const idx = TIMER_OPTIONS.indexOf(timerSec);
            setTimerSec(TIMER_OPTIONS[(idx + 1) % TIMER_OPTIONS.length]);
          }}
          className="flex flex-col items-center gap-1 text-white drop-shadow"
        >
          <Timer className={`h-6 w-6 ${timerSec > 0 ? 'text-[#00CFFF]' : ''}`} />
          <span className="text-[11px] font-semibold">{timerSec > 0 ? `${timerSec}s` : 'Timer'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            const idx = SPEED_OPTIONS.indexOf(speed);
            setSpeed(SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length]);
          }}
          className="flex flex-col items-center gap-1 text-white drop-shadow"
        >
          <Gauge className={`h-6 w-6 ${speed !== 1 ? 'text-[#00CFFF]' : ''}`} />
          <span className="text-[11px] font-semibold">{speed}x</span>
        </button>
      </div>

      {/* Camera error hint */}
      {cameraError && (
        <div className="relative z-10 mx-auto mt-auto mb-2 max-w-xs rounded-full bg-black/45 px-3.5 py-1 text-center text-[11px] text-white/85 backdrop-blur-md">
          {cameraError}
        </div>
      )}

      {/* Optional Sound Picker Drawer */}
      {soundDrawerOpen && (
        <div className="absolute inset-x-3 bottom-44 z-20 max-h-56 overflow-y-auto rounded-2xl border border-white/15 bg-[#0D1322]/95 p-3 backdrop-blur-md">
          <div className="mb-2 flex items-center justify-between text-xs font-bold">
            <span>Select Sound</span>
            <button type="button" onClick={() => setSoundDrawerOpen(false)} className="text-white/70">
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
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs ${
                  selectedSoundTitle === s.title ? 'bg-[#00CFFF]/20 text-[#00CFFF] font-bold' : 'hover:bg-white/10'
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

      {/* Optional Effects Drawer */}
      {effectsDrawerOpen && (
        <div className="absolute inset-x-3 bottom-44 z-20 rounded-2xl border border-white/15 bg-[#0D1322]/95 p-3 backdrop-blur-md">
          <div className="mb-2 flex items-center justify-between text-xs font-bold">
            <span>Effects</span>
            <button type="button" onClick={() => setEffectsDrawerOpen(false)} className="text-white/70">
              Done
            </button>
          </div>
          <div className="flex gap-2 overflow-x-auto no-scrollbar">
            {VIDEO_FILTERS.map((f, idx) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setActiveFilterId(f.id)}
                className={`flex h-14 w-14 shrink-0 flex-col items-center justify-end overflow-hidden rounded-xl border-2 bg-gradient-to-br ${
                  EFFECT_GRADIENTS[idx % EFFECT_GRADIENTS.length]
                } ${activeFilterId === f.id ? 'border-[#00CFFF]' : 'border-transparent'}`}
              >
                <span className="w-full bg-black/60 py-0.5 text-center text-[9px] font-bold truncate">
                  {f.label}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Bottom Controls: Mode Switcher + Shutter Row */}
      <div className="relative z-10 mt-auto pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4">
        {/* 3m | 60s | 15s | Photo */}
        <div className="mb-5 flex items-center justify-center gap-2">
          {DURATION_MODES.map((m) => {
            const active = durationMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setDurationMode(m.id)}
                className={`min-h-[32px] rounded-full px-3.5 text-sm font-bold transition-all ${
                  active ? 'bg-white text-black shadow' : 'text-white/90 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        {/* Effects | Concentric Shutter | Upload */}
        <div className="flex items-center justify-around px-6">
          <button
            type="button"
            onClick={() => {
              setSoundDrawerOpen(false);
              setEffectsDrawerOpen((v) => !v);
            }}
            className="flex flex-col items-center gap-1.5"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border-2 border-white/70 bg-gradient-to-br from-pink-400 via-purple-500 to-cyan-500 shadow">
              <Sparkles className="h-5 w-5 text-white" />
            </div>
            <span className="text-xs font-semibold text-white drop-shadow">Effects</span>
          </button>

          <button
            type="button"
            onClick={handleShutterPress}
            aria-label={
              durationMode === 'photo' ? 'Take photo' : isRecording ? 'Stop recording' : 'Start recording'
            }
            className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-white p-1 shadow-xl active:scale-95 transition-transform"
          >
            <div
              className={`h-full w-full transition-all ${
                isRecording
                  ? 'scale-50 rounded-xl bg-rose-500'
                  : durationMode === 'photo'
                  ? 'rounded-full bg-white'
                  : 'rounded-full bg-rose-500'
              }`}
            />
          </button>

          <button
            type="button"
            onClick={() => setScreen('picker')}
            className="flex flex-col items-center gap-1.5"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border-2 border-white/80 bg-gradient-to-br from-sky-400 via-indigo-400 to-amber-300 shadow">
              <Upload className="h-5 w-5 text-[#071426]" />
            </div>
            <span className="text-xs font-semibold text-white drop-shadow">Upload</span>
          </button>
        </div>
      </div>
    </div>
  );
};
