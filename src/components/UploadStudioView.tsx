import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Film,
  Globe,
  HardDrive,
  Link2,
  Lock,
  Music2,
  Pause,
  Play,
  Scissors,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Type,
  UploadCloud,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { FACE_FILTERS, type FaceFilterCategory, getFaceFiltersByCategory } from '../shared/faceFilters';
import { EDIT_CATEGORIES } from '../shared/platformEngines';
import { CURATED_SOUNDS, getVideoFilterCss } from '../shared/videoRules';
import type {
  AccountStorageInsights,
  EditCategory,
  ExternalVideoMetadata,
  HopChallengeRecord,
  PrivateAccountDetails,
  RightsBasis,
  SoundSummary,
  StorageProvidersDiagnostics,
  VideoRecord,
  VideoVisibility,
} from '../shared/types';
import { FilterThumbnail } from './FilterThumbnail';
import { HopPicLogo } from './HopPicLogo';
import { CustomSelect } from './ui/CustomSelect';
import { ToggleSwitch } from './ui/ToggleSwitch';

interface UploadStudioViewProps {
  currentUser: PrivateAccountDetails | null;
  myVideos: VideoRecord[];
  preselectedSound?: { slug: string; title: string } | null;
  incomingMedia?: { file: File | null; filterId: string; soundTitle: string } | null;
  onConsumeIncomingMedia?: () => void;
  replyToVideo?: VideoRecord | null;
  onClearReplyToVideo?: () => void;
  onConsumePreselectedSound?: () => void;
  onRequireAuth: () => void;
  onUserUpdated: (user: PrivateAccountDetails) => void;
  onVideoCreated: (video: VideoRecord) => void;
  onVideoUpdated: (video: VideoRecord) => void;
  onVideoDeleted: (videoId: string) => void;
}

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const UploadStudioView: React.FC<UploadStudioViewProps> = ({
  currentUser,
  myVideos,
  preselectedSound = null,
  incomingMedia = null,
  onConsumeIncomingMedia,
  replyToVideo = null,
  onClearReplyToVideo,
  onConsumePreselectedSound,
  onRequireAuth,
  onUserUpdated,
  onVideoCreated,
  onVideoUpdated,
  onVideoDeleted,
}) => {
  const [contentFocus, setContentFocus] = useState('');
  const [portfolioNote, setPortfolioNote] = useState('');
  const [appMessage, setAppMessage] = useState<string | null>(null);
  const [appError, setAppError] = useState<string | null>(null);

  const [insights, setInsights] = useState<AccountStorageInsights | null>(null);

  const [studioStep, setStudioStep] = useState<1 | 2>(1);
  const [sourceMode, setSourceMode] = useState<'file' | 'camera' | 'external'>('file');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [durationSec, setDurationSec] = useState<number>(15);
  const [trimStartSec, setTrimStartSec] = useState<number>(0);
  const [trimEndSec, setTrimEndSec] = useState<number>(15);
  const [textOverlay, setTextOverlay] = useState('');
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [hashtags, setHashtags] = useState('');
  const [soundTitle, setSoundTitle] = useState('Original Audio');
  const [visibility, setVisibility] = useState<VideoVisibility>('public');
  const [allowComments, setAllowComments] = useState<'everyone' | 'followers' | 'off'>('everyone');
  const [rightsBasis, setRightsBasis] = useState<RightsBasis>('original_creator');
  const [externalSourceUrl, setExternalSourceUrl] = useState('');
  const [inspectingExternal, setInspectingExternal] = useState(false);
  const [inspectedExternal, setInspectedExternal] = useState<ExternalVideoMetadata | null>(null);
  const [allowDownloads, setAllowDownloads] = useState(true);
  const [watermarkIncludeCreator, setWatermarkIncludeCreator] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [duplicateNotice, setDuplicateNotice] = useState<string | null>(null);

  const [videoFilter, setVideoFilter] = useState<string>('none');
  const [filterCategory, setFilterCategory] = useState<FaceFilterCategory>('all');
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [madeForKidsChoice, setMadeForKidsChoice] = useState<'yes' | 'no' | null>(null);
  const [editCategory, setEditCategory] = useState<'' | EditCategory>('');
  const [interactiveExtrasOpen, setInteractiveExtrasOpen] = useState(false);
  const [pollMode, setPollMode] = useState<'none' | 'poll' | 'quiz' | 'prompt'>('none');
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptionA, setPollOptionA] = useState('');
  const [pollOptionB, setPollOptionB] = useState('');
  const [pollOptionC, setPollOptionC] = useState('');
  const [pollAllowVoteChange, setPollAllowVoteChange] = useState(true);
  const [promptText, setPromptText] = useState('');
  const [collaboratorUsername, setCollaboratorUsername] = useState('');
  const [selectedChallengeId, setSelectedChallengeId] = useState('');
  const [activeChallenges, setActiveChallenges] = useState<HopChallengeRecord[]>([]);
  const [uploadLimits, setUploadLimits] = useState<{
    maxDirectUploadBytes: number;
    maxDirectUploadMb: number;
    storageMode: string;
    storageProviders?: StorageProvidersDiagnostics;
  }>({
    maxDirectUploadBytes: 50 * 1024 * 1024,
    maxDirectUploadMb: 50,
    storageMode: 'local_beta',
  });

  // Camera Recorder state
  const [cameraReady, setCameraReady] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Sound Library picker state
  const [soundDrawerOpen, setSoundDrawerOpen] = useState(false);
  const [soundCatalog, setSoundCatalog] = useState<SoundSummary[]>([]);
  const [playingSoundSlug, setPlayingSoundSlug] = useState<string | null>(null);
  const soundAudioRef = useRef<HTMLAudioElement | null>(null);

  async function loadStorageInsights() {
    if (!currentUser) return;
    try {
      const res = await apiRequest<{ insights: AccountStorageInsights }>('/api/storage/summary');
      setInsights(res.insights);
    } catch {
      // handled cleanly
    }
  }

  useEffect(() => {
    loadStorageInsights();
  }, [currentUser?.id, myVideos.length]);

  useEffect(() => {
    let active = true;
    apiRequest<{
      maxDirectUploadBytes: number;
      maxDirectUploadMb: number;
      storageMode: string;
      storageProviders?: StorageProvidersDiagnostics;
    }>('/api/videos/limits')
      .then((res) => {
        if (active && res.maxDirectUploadBytes > 0) {
          setUploadLimits(res);
        }
      })
      .catch(() => {});
    apiRequest<{ challenges: HopChallengeRecord[] }>('/api/challenges?status=active')
      .then((res) => {
        if (active && Array.isArray(res.challenges)) {
          setActiveChallenges(res.challenges);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (preselectedSound?.title) {
      setSoundTitle(preselectedSound.title);
      setStudioStep(1);
      onConsumePreselectedSound?.();
    }
  }, [preselectedSound, onConsumePreselectedSound]);

  useEffect(() => {
    if (!incomingMedia) return;
    if (incomingMedia.filterId) setVideoFilter(incomingMedia.filterId);
    if (incomingMedia.soundTitle) setSoundTitle(incomingMedia.soundTitle);
    if (incomingMedia.file) {
      const f = incomingMedia.file;
      setSourceMode('file');
      setSelectedFile(f);
      const nextUrl = URL.createObjectURL(f);
      setPreviewUrl(nextUrl);
      if (!title.trim()) {
        setTitle(f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 60));
      }
      setStudioStep(2);
    }
    onConsumeIncomingMedia?.();
  }, [incomingMedia, onConsumeIncomingMedia]);

  useEffect(() => {
    if (!soundDrawerOpen) return;
    apiRequest<{ sounds: SoundSummary[] }>('/api/sounds')
      .then((res) => {
        if (Array.isArray(res.sounds)) setSoundCatalog(res.sounds);
      })
      .catch(() => {});
  }, [soundDrawerOpen]);

  function stopCameraTracks() {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current = null;
    }
    setCameraReady(false);
    setIsRecording(false);
  }

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    return () => {
      stopCameraTracks();
      if (soundAudioRef.current) {
        soundAudioRef.current.pause();
        soundAudioRef.current = null;
      }
    };
  }, []);

  const isApprovedCreator =
    currentUser &&
    (currentUser.creatorStatus === 'approved' ||
      currentUser.role === 'approved_creator' ||
      currentUser.role === 'moderator' ||
      currentUser.role === 'administrator' ||
      currentUser.role === 'executive' ||
      currentUser.role === 'founder');

  async function handleApplyCreator(e: React.FormEvent) {
    e.preventDefault();
    setAppError(null);
    setAppMessage(null);
    try {
      const res = await apiRequest<{ user: PrivateAccountDetails }>('/api/creator/apply', {
        method: 'POST',
        body: JSON.stringify({ contentFocus, portfolioNote }),
      });
      onUserUpdated(res.user);
      setAppMessage('Creator Beta application submitted.');
    } catch (err) {
      setAppError(err instanceof Error ? err.message : 'Unable to submit application.');
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] || null;
    setUploadError(null);
    setUploadSuccess(null);
    setDuplicateNotice(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (file && file.size > uploadLimits.maxDirectUploadBytes) {
      setSelectedFile(null);
      setPreviewUrl(null);
      setUploadError(
        `This clip is ${formatMb(file.size)}, which exceeds the current ${uploadLimits.maxDirectUploadMb} MB direct upload limit (${uploadLimits.storageMode}). Trim/compress the file or link an external video URL.`,
      );
      return;
    }
    setSelectedFile(file);
    if (file) {
      setPreviewUrl(URL.createObjectURL(file));
      if (!title) {
        setTitle(file.name.replace(/\.[^.]+$/, '').slice(0, 80));
      }
    } else {
      setPreviewUrl(null);
    }
  }

  async function handleInspectExternalUrl() {
    const trimmed = externalSourceUrl.trim();
    if (!trimmed) {
      setUploadError('Paste a public HTTPS link from YouTube, TikTok, Vimeo, Instagram, or an MP4/WebM URL.');
      return;
    }
    setInspectingExternal(true);
    setUploadError(null);
    setUploadSuccess(null);
    try {
      const res = await apiRequest<{ metadata: ExternalVideoMetadata }>('/api/videos/external-inspect', {
        method: 'POST',
        body: JSON.stringify({ url: trimmed }),
      });
      setInspectedExternal(res.metadata);
      // Always preserve the exact title from the external social media app
      setTitle(res.metadata.originalTitle);
      if (res.metadata.creatorHandle) {
        setSoundTitle(`${res.metadata.platformName} · ${res.metadata.creatorHandle}`);
      } else {
        setSoundTitle(`${res.metadata.platformName} Audio`);
      }
      if (res.metadata.durationSec > 0) {
        setDurationSec(res.metadata.durationSec);
      }
    } catch (err) {
      setInspectedExternal(null);
      setUploadError(err instanceof Error ? err.message : 'Unable to inspect external video URL.');
    } finally {
      setInspectingExternal(false);
    }
  }

  // Dedicated effect attaches live stream to camera <video> after React mounts it (fixes black camera preview!)
  useEffect(() => {
    const el = cameraVideoRef.current;
    if (!el) return;
    if (cameraStream && cameraStream.getVideoTracks().length > 0) {
      el.srcObject = cameraStream;
      el.muted = true;
      el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [cameraStream, cameraReady, sourceMode]);

  async function startCameraPreview() {
    setCameraError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera recording is unavailable in this browser. Use Upload Video File instead.');
      return;
    }
    try {
      stopCameraTracks();
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'user' }, width: { ideal: 1080 }, height: { ideal: 1920 } },
          audio: true,
        });
      } catch {
        const videoOnly = await navigator.mediaDevices
          .getUserMedia({ video: { facingMode: { ideal: 'user' } }, audio: false })
          .catch(() => navigator.mediaDevices.getUserMedia({ video: true, audio: false }));
        const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: true, video: false }).catch(() => null);
        if (audioOnly) audioOnly.getAudioTracks().forEach((t) => videoOnly.addTrack(t));
        stream = videoOnly;
      }
      cameraStreamRef.current = stream;
      setCameraStream(new MediaStream(stream.getTracks()));
      setCameraReady(true);
    } catch {
      setCameraError('Camera or microphone permission was denied. Allow access or switch to Upload Video File.');
    }
  }

  function startCameraRecording() {
    const stream = cameraStreamRef.current;
    if (!stream || typeof MediaRecorder === 'undefined') {
      setCameraError('Live MediaRecorder is not supported on this device.');
      return;
    }
    setUploadError(null);
    setCameraError(null);
    recordedChunksRef.current = [];
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
      ? 'video/webm;codecs=vp8,opus'
      : 'video/webm';
    const recorder = new MediaRecorder(stream, { mimeType: mime });
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) recordedChunksRef.current.push(ev.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
      const recordedFile = new File([blob], `hoppic-recording-${Date.now()}.webm`, {
        type: 'video/webm',
      });
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setSelectedFile(recordedFile);
      setPreviewUrl(URL.createObjectURL(recordedFile));
      setDurationSec(Math.max(1, recordingSec || 5));
      setTrimStartSec(0);
      setTrimEndSec(Math.max(1, recordingSec || 5));
      stopCameraTracks();
    };
    mediaRecorderRef.current = recorder;
    recorder.start(250);
    setRecordingSec(0);
    setIsRecording(true);
    recordingTimerRef.current = setInterval(() => {
      setRecordingSec((s) => s + 1);
    }, 1000);
  }

  function stopCameraRecording() {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  }

  function toggleSoundPreview(slug: string, audioUrl: string) {
    if (!audioUrl) return;
    if (playingSoundSlug === slug) {
      soundAudioRef.current?.pause();
      setPlayingSoundSlug(null);
      return;
    }
    if (soundAudioRef.current) {
      soundAudioRef.current.pause();
    }
    const audio = new Audio(audioUrl);
    audio.onended = () => setPlayingSoundSlug(null);
    soundAudioRef.current = audio;
    audio.play().catch(() => {});
    setPlayingSoundSlug(slug);
  }

  function handleAutoPickSound() {
    const pick = CURATED_SOUNDS[Math.floor(Math.random() * CURATED_SOUNDS.length)];
    if (pick) setSoundTitle(pick.title);
  }

  function handleProceedToDetails() {
    setUploadError(null);
    if (sourceMode === 'external') {
      if (!externalSourceUrl.trim()) {
        setUploadError('Enter and fetch an external video URL before continuing.');
        return;
      }
    } else if (!selectedFile) {
      setUploadError('Upload a video file or record a clip with the camera before continuing.');
      return;
    }
    setStudioStep(2);
  }

  async function handleUploadSubmit(e: React.FormEvent) {
    e.preventDefault();
    setUploadError(null);
    setUploadSuccess(null);
    setDuplicateNotice(null);

    if (!title.trim()) {
      setUploadError('Enter a video title before publishing.');
      return;
    }
    if (!caption.trim()) {
      setUploadError('Enter a description before publishing.');
      return;
    }
    if (!madeForKidsChoice) {
      setUploadError('Select whether this video is Made for Kids (Yes or No) before publishing.');
      return;
    }

    const isForKids = madeForKidsChoice === 'yes';

    if (sourceMode === 'external') {
      const trimmedUrl = externalSourceUrl.trim();
      if (!trimmedUrl) {
        setUploadError('Enter a valid external social media video URL first.');
        return;
      }
      setUploading(true);
      try {
        const res = await apiRequest<{ video: VideoRecord }>('/api/videos/external', {
          method: 'POST',
          body: JSON.stringify({
            externalSourceUrl: trimmedUrl,
            title: title.trim(),
            caption: caption.trim(),
            hashtags,
            editCategory: editCategory || null,
            soundTitle,
            textOverlay,
            videoFilter,
            isForKids,
            visibility,
            allowComments,
            posterUrl: inspectedExternal?.posterUrl || '',
            directVideoUrl: inspectedExternal?.directVideoUrl || '',
            platformName: inspectedExternal?.platformName || '',
            creatorHandle: inspectedExternal?.creatorHandle || '',
            durationSec: inspectedExternal?.durationSec || durationSec,
          }),
        });
        onVideoCreated(res.video);
        setUploadSuccess(`Published "${res.video.title}".`);
        setStudioStep(1);
        setVideoFilter('none');
        setMadeForKidsChoice(null);
        setEditCategory('');
        setExternalSourceUrl('');
        setInspectedExternal(null);
        setTitle('');
        setCaption('');
        setTextOverlay('');
        setHashtags('');
        setSoundTitle('Original Audio');
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : 'Could not publish external video.');
      } finally {
        setUploading(false);
      }
      return;
    }

    if (!selectedFile) {
      setUploadError('Select or record a real .mp4 or .webm video clip first.');
      return;
    }
    if (selectedFile.size > uploadLimits.maxDirectUploadBytes) {
      setUploadError(
        `Clip size (${formatMb(selectedFile.size)}) exceeds the ${uploadLimits.maxDirectUploadMb} MB direct upload limit.`,
      );
      return;
    }
    setUploading(true);
    try {
      const form = new FormData();
      form.append('videoFile', selectedFile);
      form.append('title', title.trim());
      form.append('caption', caption.trim());
      form.append('hashtags', hashtags);
      if (editCategory) {
        form.append('editCategory', editCategory);
      }
      form.append('soundTitle', soundTitle);
      form.append('textOverlay', textOverlay);
      form.append('videoFilter', videoFilter);
      form.append('isForKids', String(isForKids));
      form.append('visibility', visibility);
      form.append('allowComments', allowComments);
      form.append('rightsBasis', rightsBasis);
      form.append('externalSourceUrl', rightsBasis === 'authorised_embed' ? externalSourceUrl.trim() : '');
      form.append('allowDownloads', String(rightsBasis !== 'authorised_embed' && allowDownloads));
      form.append('watermarkIncludeCreator', String(watermarkIncludeCreator));
      form.append('trimStartSec', String(trimStartSec));
      form.append('trimEndSec', String(trimEndSec));
      form.append('durationSec', String(durationSec));
      if (replyToVideo?.id) {
        form.append('replyToVideoId', replyToVideo.id);
      }
      if ((pollMode === 'poll' || pollMode === 'quiz') && pollQuestion.trim().length >= 4) {
        const opts = [pollOptionA, pollOptionB, pollOptionC].map((s) => s.trim()).filter(Boolean);
        if (opts.length >= 2) {
          form.append(
            'pollJson',
            JSON.stringify({
              postType: pollMode,
              question: pollQuestion.trim(),
              options: opts,
              allowVoteChange: pollAllowVoteChange,
            }),
          );
        }
      }
      if (pollMode === 'prompt' && promptText.trim().length >= 4) {
        form.append('promptText', promptText.trim());
        form.append('promptType', 'prompt');
      }
      if (collaboratorUsername.trim()) {
        form.append('collaboratorUsername', collaboratorUsername.trim());
      }
      if (selectedChallengeId) {
        form.append('challengeId', selectedChallengeId);
      }

      const res = await apiRequest<{ video: VideoRecord; duplicateHashDetected?: boolean }>(
        '/api/videos/upload',
        {
          method: 'POST',
          body: form,
        },
      );
      onVideoCreated(res.video);
      setUploadSuccess(`Uploaded "${res.video.title}".`);
      if (res.duplicateHashDetected) {
        setDuplicateNotice(
          'Duplicate video detected: you already uploaded an identical clip.',
        );
      }
      setStudioStep(1);
      setVideoFilter('none');
      setMadeForKidsChoice(null);
      setEditCategory('');
      setPollMode('none');
      setPollQuestion('');
      setPollOptionA('');
      setPollOptionB('');
      setPollOptionC('');
      setPromptText('');
      setCollaboratorUsername('');
      setSelectedChallengeId('');
      onClearReplyToVideo?.();
      setSelectedFile(null);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
      setTitle('');
      setCaption('');
      setTextOverlay('');
      setHashtags('');
      setExternalSourceUrl('');
      await loadStorageInsights();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  }

  async function togglePublish(video: VideoRecord) {
    const nextVis: VideoVisibility = video.visibility === 'draft' ? 'public' : 'draft';
    const res = await apiRequest<{ video: VideoRecord }>(`/api/videos/${video.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ visibility: nextVis }),
    });
    onVideoUpdated(res.video);
  }

  async function toggleDownloads(video: VideoRecord) {
    if (video.rightsBasis === 'authorised_embed') return;
    const res = await apiRequest<{ video: VideoRecord }>(`/api/videos/${video.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ allowDownloads: !video.allowDownloads }),
    });
    onVideoUpdated(res.video);
  }

  async function toggleArchive(videoId: string) {
    const res = await apiRequest<{ video: VideoRecord }>(`/api/videos/${videoId}/archive`, {
      method: 'POST',
    });
    onVideoUpdated(res.video);
    await loadStorageInsights();
  }

  async function handleDeleteVideo(videoId: string) {
    await apiRequest(`/api/videos/${videoId}`, { method: 'DELETE' });
    onVideoDeleted(videoId);
    await loadStorageInsights();
  }

  async function toggleAutoArchive() {
    if (!currentUser) return;
    const res = await apiRequest<{ user: PrivateAccountDetails }>('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify({ autoArchiveEnabled: !currentUser.autoArchiveEnabled }),
    });
    onUserUpdated(res.user);
  }

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 pb-24 text-center">
        <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-8">
          <Lock className="mx-auto h-10 w-10 text-[var(--hp-muted)]" />
          <h1 className="mt-4 text-xl font-bold">Creator Access Required</h1>
          <p className="mt-2 text-sm text-[var(--hp-muted)]">
            Sign in with Google or email to apply for Creator access or upload videos.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="mt-6 min-h-[44px] rounded-lg bg-[var(--hp-accent)] px-6 text-sm font-semibold text-[var(--hp-accent-text)]"
          >
            Sign In or Create Account
          </button>
        </div>
      </div>
    );
  }

  if (!isApprovedCreator) {
    return (
      <div className="mx-auto max-w-xl px-4 pt-8 pb-24">
        <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <Lock className="h-6 w-6" />
            <div>
              <h1 className="text-xl font-bold">Creator Access Gate</h1>
              <p className="text-xs text-[var(--hp-muted)]">
                Status: <strong className="text-[var(--hp-text)] uppercase">{currentUser.creatorStatus}</strong>
              </p>
            </div>
          </div>

          <p className="mt-4 text-sm text-[var(--hp-muted)]">
            Uploads are limited to approved creators while the platform scales.
          </p>

          {appMessage && (
            <div className="mt-4 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-surface-2)] p-3.5 text-sm">
              {appMessage}
            </div>
          )}
          {appError && (
            <div
              style={{
                backgroundColor: 'var(--hp-danger-bg)',
                borderColor: 'var(--hp-danger-border)',
                color: 'var(--hp-danger-text)',
              }}
              className="mt-4 rounded-lg border p-3.5 text-sm"
            >
              {appError}
            </div>
          )}

          {currentUser.creatorStatus === 'pending' ? (
            <div className="mt-6 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 text-sm text-[var(--hp-muted)]">
              Your creator application is <strong className="text-[var(--hp-text)]">pending review</strong>.
            </div>
          ) : (
            <form onSubmit={handleApplyCreator} className="mt-6 space-y-4">
              <div>
                <label htmlFor="creator-focus" className="block text-xs font-medium text-[var(--hp-muted)]">
                  Content Focus
                </label>
                <input
                  id="creator-focus"
                  type="text"
                  required
                  value={contentFocus}
                  onChange={(e) => setContentFocus(e.target.value)}
                  placeholder="e.g. Short films, music, tutorials"
                  className="mt-1.5 w-full min-h-[44px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="creator-portfolio" className="block text-xs font-medium text-[var(--hp-muted)]">
                  What will you upload?
                </label>
                <textarea
                  id="creator-portfolio"
                  required
                  rows={3}
                  value={portfolioNote}
                  onChange={(e) => setPortfolioNote(e.target.value)}
                  placeholder="Describe your videos..."
                  className="mt-1.5 w-full rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3.5 text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-lg bg-[var(--hp-accent)] px-4 text-sm font-semibold text-[var(--hp-accent-text)]"
              >
                Apply for Creator Access
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const totalViews = myVideos.reduce((acc, v) => acc + v.viewsCount, 0);
  const totalLikes = myVideos.reduce((acc, v) => acc + v.likesCount, 0);
  const totalSaves = myVideos.reduce((acc, v) => acc + v.savesCount, 0);
  const totalDownloads = myVideos.reduce((acc, v) => acc + (v.downloadsCount || 0), 0);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-5 pb-24 lg:px-8 lg:py-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--hp-border)] pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Upload Video</h1>
          <p className="mt-1 text-sm text-[var(--hp-muted)]">
            Trim, configure download &amp; watermark preferences, and publish MP4 or WebM videos
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-[var(--hp-text)]">
          <ShieldCheck className="h-4 w-4" />
          <span>Approved Creator</span>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
          <div className="text-xs text-[var(--hp-muted)]">Videos</div>
          <div className="mt-1 font-mono-nums text-2xl font-bold">{myVideos.length}</div>
        </div>
        <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
          <div className="text-xs text-[var(--hp-muted)]">Views</div>
          <div className="mt-1 font-mono-nums text-2xl font-bold">{totalViews}</div>
        </div>
        <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
          <div className="text-xs text-[var(--hp-muted)]">Likes</div>
          <div className="mt-1 font-mono-nums text-2xl font-bold">{totalLikes}</div>
        </div>
        <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
          <div className="text-xs text-[var(--hp-muted)]">Saves</div>
          <div className="mt-1 font-mono-nums text-2xl font-bold">{totalSaves}</div>
        </div>
        <div className="col-span-2 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4 sm:col-span-1">
          <div className="text-xs text-[var(--hp-muted)]">Downloads</div>
          <div className="mt-1 font-mono-nums text-2xl font-bold">{totalDownloads}</div>
        </div>
      </div>

      {/* Storage Quota & Insights Panel */}
      {insights && (
        <section className="mt-5 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <HardDrive className="h-4 w-4 text-[var(--hp-muted)]" />
              <h2 className="text-sm font-semibold">Storage Quota &amp; Media Insights</h2>
              {insights.isCustomQuota && (
                <span className="text-[11px] font-medium text-[var(--hp-muted)]">· Custom Quota</span>
              )}
            </div>
            <div className="w-full sm:w-auto sm:min-w-[290px]">
              <ToggleSwitch
                checked={currentUser.autoArchiveEnabled}
                onChange={() => void toggleAutoArchive()}
                label="Inactive video archive helper"
                description="Hides old inactive clips from feeds without deleting them"
              />
            </div>
          </div>

          <div className="mt-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono-nums font-medium">
                {formatMb(insights.usedBytes)} used of {formatMb(insights.accountQuotaBytes)} ({insights.usagePercent}%)
              </span>
              <span className="font-mono-nums text-[var(--hp-muted)]">
                {formatMb(insights.remainingBytes)} remaining
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[var(--hp-bg)]">
              <div
                className="h-full bg-[var(--hp-accent)] transition-all"
                style={{ width: `${Math.max(2, insights.usagePercent)}%` }}
              />
            </div>
          </div>

          {insights.warningLevel !== 'ok' && (
            <div
              style={{
                backgroundColor: 'var(--hp-warn-bg)',
                borderColor: 'var(--hp-warn-border)',
                color: 'var(--hp-warn-text)',
              }}
              className="mt-3 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                {insights.warningLevel === 'critical'
                  ? 'Storage quota critical (95%+). Archive or delete unused media before large uploads.'
                  : 'Approaching storage quota (80%+). Review largest uploads below.'}
              </span>
            </div>
          )}

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3 text-xs">
              <div className="text-[var(--hp-muted)]">Videos</div>
              <div className="mt-1 font-mono-nums text-sm font-semibold">
                {formatMb(insights.breakdown.videos.bytes)} ({insights.breakdown.videos.count})
              </div>
            </div>
            <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3 text-xs">
              <div className="text-[var(--hp-muted)]">Images &amp; Banners</div>
              <div className="mt-1 font-mono-nums text-sm font-semibold">
                {formatMb(insights.breakdown.images.bytes)} ({insights.breakdown.images.count})
              </div>
            </div>
            <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3 text-xs">
              <div className="text-[var(--hp-muted)]">Attachments &amp; Duplicates</div>
              <div className="mt-1 font-mono-nums text-sm font-semibold">
                {formatMb(insights.breakdown.attachments.bytes)} · {insights.duplicateHintsCount} duplicate sets
              </div>
            </div>
          </div>

          {uploadLimits.storageProviders && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 py-2.5 text-xs">
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-[var(--hp-text)]">
                  Active Upload Target:{' '}
                  <span className="text-[var(--hp-brand)]">
                    {uploadLimits.storageProviders.activeProvider === 'bunny_cdn'
                      ? 'Bunny.net Storage + CDN (No-Card Tier Ready)'
                      : uploadLimits.storageProviders.activeProvider === 'cloudinary'
                      ? 'Cloudinary CDN'
                      : uploadLimits.storageProviders.activeProvider === 'supabase_storage'
                      ? `Supabase Storage (${uploadLimits.storageProviders.supabase.bucket})`
                      : uploadLimits.storageProviders.activeProvider === 'local_beta'
                      ? 'Local Server Pool'
                      : 'External Provider Required'}
                  </span>
                </div>
                {!uploadLimits.storageProviders.bunny?.configured &&
                  !uploadLimits.storageProviders.cloudinary.configured &&
                  !uploadLimits.storageProviders.supabase.configured && (
                    <div className="mt-0.5 text-[11px] text-[var(--hp-muted)]">
                      {uploadLimits.storageProviders.supabase.hasUrl &&
                      !uploadLimits.storageProviders.supabase.hasServiceRoleKey
                        ? 'Supabase URL detected, but SUPABASE_SERVICE_ROLE_KEY is missing in runtime secrets.'
                        : 'No external object storage secrets detected (add BUNNY_STORAGE_ZONE + BUNNY_STORAGE_API_KEY + BUNNY_PULL_ZONE_URL for no-card storage, or CLOUDINARY_URL / Supabase).'}
                    </div>
                  )}
              </div>
            </div>
          )}

          {insights.inactiveRecommendations.length > 0 && (
            <div className="mt-4 space-y-2 border-t border-[var(--hp-border)] pt-3">
              <div className="text-xs font-semibold">
                Inactive Media Advisories (30/60/90/120d+ · Low views never auto-delete)
              </div>
              {insights.inactiveRecommendations.map((rec) => (
                <div
                  key={rec.videoId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 py-2 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <span className="font-semibold">{rec.title}</span>{' '}
                    <span className="text-[var(--hp-muted)]">
                      ({rec.tier}, {rec.viewsCount} views) — {rec.suggestion}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleArchive(rec.videoId)}
                    className="rounded-md border border-[var(--hp-border-strong)] px-2.5 py-1 text-xs font-medium"
                  >
                    {rec.isArchived ? 'Restore' : 'Archive'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleUploadSubmit}
          className="space-y-5 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 shadow-xl lg:col-span-8"
        >
          <div className="flex flex-col gap-3 border-b border-[var(--hp-border)] pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--hp-cyan)]">
                Step {studioStep} of 2 · {studioStep === 1 ? 'Clip, Filters & Sound' : 'Caption, Privacy & Publish'}
              </div>
              <h2 className="mt-0.5 text-xl font-black tracking-tight text-[var(--hp-text)]">Publish Post</h2>
            </div>
            <div className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-1">
              <button
                type="button"
                onClick={() => {
                  stopCameraTracks();
                  setCameraStream(null);
                  setSourceMode('file');
                  setStudioStep(1);
                  setUploadError(null);
                }}
                className={`min-h-[36px] rounded-lg px-3 text-xs font-bold transition ${
                  sourceMode === 'file'
                    ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                    : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                }`}
              >
                File
              </button>
              <button
                type="button"
                onClick={() => {
                  setSourceMode('camera');
                  setStudioStep(1);
                  setUploadError(null);
                }}
                className={`inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg px-3 text-xs font-bold transition ${
                  sourceMode === 'camera'
                    ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                    : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                }`}
              >
                <Camera className="h-3.5 w-3.5" />
                <span>Camera</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  stopCameraTracks();
                  setCameraStream(null);
                  setSourceMode('external');
                  setStudioStep(1);
                  setUploadError(null);
                }}
                className={`min-h-[36px] rounded-lg px-3 text-xs font-bold transition ${
                  sourceMode === 'external'
                    ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                    : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                }`}
              >
                Link
              </button>
            </div>
          </div>

          {replyToVideo && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-[#00CFFF]/40 bg-[#123B68]/40 px-3.5 py-2.5 text-xs">
              <div className="min-w-0">
                <span className="font-semibold text-[#00CFFF]">Replying to Video: </span>
                <span className="truncate text-[var(--hp-text)]">
                  {replyToVideo.title} (@{replyToVideo.creatorUsername})
                </span>
              </div>
              {onClearReplyToVideo && (
                <button
                  type="button"
                  onClick={onClearReplyToVideo}
                  className="shrink-0 rounded border border-[var(--hp-border)] px-2 py-1 text-[11px] font-medium hover:bg-[var(--hp-surface-2)]"
                >
                  Clear
                </button>
              )}
            </div>
          )}

          {uploadError && (
            <div
              style={{
                backgroundColor: 'var(--hp-danger-bg)',
                borderColor: 'var(--hp-danger-border)',
                color: 'var(--hp-danger-text)',
              }}
              className="rounded-lg border px-4 py-3 text-sm"
            >
              {uploadError}
            </div>
          )}
          {uploadSuccess && (
            <div className="flex items-center gap-2 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-surface-2)] px-4 py-3 text-sm">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{uploadSuccess}</span>
            </div>
          )}
          {duplicateNotice && (
            <div
              style={{
                backgroundColor: 'var(--hp-warn-bg)',
                borderColor: 'var(--hp-warn-border)',
                color: 'var(--hp-warn-text)',
              }}
              className="rounded-lg border px-4 py-3 text-xs"
            >
              {duplicateNotice}
            </div>
          )}

          {studioStep === 1 ? (
            <>
              {sourceMode === 'external' ? (
                <div className="space-y-3 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--hp-text)]">
                    <Globe className="h-4 w-4 text-[var(--hp-brand)]" />
                    <span>External Social Media Video URL</span>
                  </div>
                  <p className="text-xs text-[var(--hp-muted)]">
                    Paste a public link from YouTube, Shorts, TikTok, Vimeo, Instagram, or MP4/WebM. HopPic upgrades playback into the native feed player and keeps the app&apos;s exact title.
                  </p>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <div className="relative flex-1">
                      <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--hp-muted)]" />
                      <input
                        id="external-video-url"
                        type="url"
                        value={externalSourceUrl}
                        onChange={(e) => {
                          setExternalSourceUrl(e.target.value);
                          if (inspectedExternal && inspectedExternal.sourceUrl !== e.target.value.trim()) {
                            setInspectedExternal(null);
                          }
                        }}
                        placeholder="https://www.youtube.com/shorts/... or https://vimeo.com/..."
                        className="w-full min-h-[44px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] pl-9 pr-3 text-sm"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleInspectExternalUrl()}
                      disabled={inspectingExternal}
                      className="min-h-[44px] shrink-0 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-surface-2)] px-4 text-xs font-semibold hover:opacity-90 disabled:opacity-60"
                    >
                      {inspectingExternal ? 'Fetching...' : 'Fetch App Title & Preview'}
                    </button>
                  </div>

                  {inspectedExternal && (
                    <div className="grid grid-cols-1 gap-4 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3.5 sm:grid-cols-12">
                      <div
                        className="relative mx-auto aspect-[9/16] w-36 overflow-hidden rounded-lg bg-black sm:col-span-4"
                        style={videoFilter !== 'none' ? { filter: getVideoFilterCss(videoFilter) } : undefined}
                      >
                        {inspectedExternal.playbackMode === 'native_video' && inspectedExternal.directVideoUrl ? (
                          <video
                            src={inspectedExternal.directVideoUrl}
                            poster={inspectedExternal.posterUrl || undefined}
                            muted
                            playsInline
                            controls
                            className="h-full w-full object-cover"
                          />
                        ) : inspectedExternal.posterUrl ? (
                          <img
                            src={inspectedExternal.posterUrl}
                            alt={inspectedExternal.originalTitle}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-xs text-white/70">
                            External Preview
                          </div>
                        )}
                        <div className="pointer-events-none absolute top-2 left-2 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                          {inspectedExternal.platformName}
                        </div>
                      </div>
                      <div className="space-y-2 text-xs sm:col-span-8">
                        <div className="font-semibold text-[var(--hp-text)]">
                          Exact App Title Retrieved
                        </div>
                        <div className="rounded-md border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 py-2 text-sm font-medium text-[var(--hp-text)]">
                          {inspectedExternal.originalTitle}
                        </div>
                        <div className="space-y-1 text-[11px] text-[var(--hp-muted)]">
                          <div>
                            Platform: <strong className="text-[var(--hp-text)]">{inspectedExternal.platformName}</strong>
                          </div>
                          {inspectedExternal.creatorHandle && (
                            <div>
                              Original Creator:{' '}
                              <strong className="text-[var(--hp-text)]">{inspectedExternal.creatorHandle}</strong>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ) : sourceMode === 'camera' && !previewUrl ? (
                <div className="space-y-3 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold">
                      <Camera className="h-4 w-4 text-[var(--hp-brand)]" />
                      <span>Live Camera Recorder</span>
                    </div>
                    {isRecording && (
                      <span className="font-mono-nums text-xs font-semibold text-rose-500">
                        ● REC {recordingSec}s
                      </span>
                    )}
                  </div>
                  {cameraError && (
                    <div
                      style={{
                        backgroundColor: 'var(--hp-danger-bg)',
                        borderColor: 'var(--hp-danger-border)',
                        color: 'var(--hp-danger-text)',
                      }}
                      className="rounded-lg border px-3 py-2 text-xs"
                    >
                      {cameraError}
                    </div>
                  )}
                  <div className="relative mx-auto aspect-[9/16] max-h-80 w-48 overflow-hidden rounded-xl border border-[var(--hp-border)] bg-black">
                    {cameraReady ? (
                      <video
                        ref={cameraVideoRef}
                        autoPlay
                        muted
                        playsInline
                        style={videoFilter !== 'none' ? { filter: getVideoFilterCss(videoFilter) } : undefined}
                        className="h-full w-full -scale-x-100 object-cover"
                      />
                    ) : (
                      <div className="flex h-full flex-col items-center justify-center p-4 text-center text-xs text-white/70">
                        <Camera className="mb-2 h-8 w-8 opacity-75" />
                        <span>Enable camera to record a vertical clip with live filters</span>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap justify-center gap-2">
                    {!cameraReady ? (
                      <button
                        type="button"
                        onClick={() => void startCameraPreview()}
                        className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[var(--hp-accent)] px-4 text-xs font-semibold text-[var(--hp-accent-text)]"
                      >
                        <Camera className="h-4 w-4" />
                        <span>Enable Camera &amp; Mic</span>
                      </button>
                    ) : !isRecording ? (
                      <>
                        <button
                          type="button"
                          onClick={startCameraRecording}
                          className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-rose-600 px-5 text-xs font-semibold text-white"
                        >
                          <span className="h-2.5 w-2.5 rounded-full bg-white" />
                          <span>Record Video</span>
                        </button>
                        <button
                          type="button"
                          onClick={stopCameraTracks}
                          className="min-h-[42px] rounded-lg border border-[var(--hp-border)] px-3 text-xs font-medium text-[var(--hp-muted)]"
                        >
                          Stop Camera
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={stopCameraRecording}
                        className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-white px-5 text-xs font-semibold text-[#202124]"
                      >
                        <Square className="h-3.5 w-3.5 fill-current" />
                        <span>Finish Recording ({recordingSec}s)</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="video-file-input"
                    className="flex min-h-[84px] cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-4 py-4 text-center hover:bg-[var(--hp-surface-2)]/40"
                  >
                    <UploadCloud className="h-6 w-6" />
                    <span className="mt-1.5 text-sm font-medium">
                      {selectedFile
                        ? `${selectedFile.name} (${formatMb(selectedFile.size)})`
                        : `Choose MP4 or WebM Video (Max ${uploadLimits.maxDirectUploadMb} MB)`}
                    </span>
                    <span className="mt-0.5 text-xs text-[var(--hp-muted)]">
                      MP4, MOV, and WebM supported · Cap: {uploadLimits.maxDirectUploadMb} MB ({uploadLimits.storageMode.replace('_', ' ')})
                    </span>
                    <input
                      id="video-file-input"
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v"
                      onChange={handleFileChange}
                      className="sr-only"
                    />
                  </label>
                </div>
              )}

              {previewUrl && (
                <div className="grid grid-cols-1 gap-4 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 sm:grid-cols-2">
                  <div className="relative mx-auto aspect-[9/16] w-44 overflow-hidden rounded-lg bg-black">
                    <video
                      src={previewUrl}
                      controls
                      playsInline
                      style={videoFilter !== 'none' ? { filter: getVideoFilterCss(videoFilter) } : undefined}
                      onLoadedMetadata={(e) => {
                        const dur = Math.max(1, Math.round(e.currentTarget.duration || 15));
                        setDurationSec(dur);
                        setTrimStartSec(0);
                        setTrimEndSec(dur);
                      }}
                      className="h-full w-full object-cover"
                    />
                    {textOverlay && (
                      <div className="pointer-events-none absolute bottom-10 left-2 right-2 rounded bg-black/65 px-2 py-1 text-center text-xs font-medium text-white">
                        {textOverlay}
                      </div>
                    )}
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label htmlFor="trim-start" className="flex items-center gap-1.5 text-xs font-medium text-[var(--hp-muted)]">
                        <Scissors className="h-3.5 w-3.5" />
                        Trim Start: <span className="font-mono-nums text-[var(--hp-text)]">{trimStartSec}s</span>
                      </label>
                      <input
                        id="trim-start"
                        type="range"
                        min={0}
                        max={Math.max(0, trimEndSec - 1)}
                        value={trimStartSec}
                        onChange={(e) => setTrimStartSec(Number(e.target.value))}
                        className="mt-1 w-full accent-[var(--hp-accent)]"
                      />
                    </div>
                    <div>
                      <label htmlFor="trim-end" className="flex items-center gap-1.5 text-xs font-medium text-[var(--hp-muted)]">
                        <Scissors className="h-3.5 w-3.5" />
                        Trim End: <span className="font-mono-nums text-[var(--hp-text)]">{trimEndSec}s</span>
                      </label>
                      <input
                        id="trim-end"
                        type="range"
                        min={Math.min(durationSec, trimStartSec + 1)}
                        max={durationSec}
                        value={trimEndSec}
                        onChange={(e) => setTrimEndSec(Number(e.target.value))}
                        className="mt-1 w-full accent-[var(--hp-accent)]"
                      />
                    </div>
                    <div>
                      <label htmlFor="text-overlay" className="flex items-center gap-1.5 text-xs font-medium text-[var(--hp-muted)]">
                        <Type className="h-3.5 w-3.5" />
                        Text Overlay
                      </label>
                      <input
                        id="text-overlay"
                        type="text"
                        maxLength={90}
                        value={textOverlay}
                        onChange={(e) => setTextOverlay(e.target.value)}
                        placeholder="Optional caption overlay"
                        className="mt-1 w-full min-h-[40px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Snapchat-style Illustrated Filters Grid (zero flat color boxes, zero horizontal scroll) */}
              <div className="space-y-3 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                  <span className="flex items-center gap-1.5 text-[var(--hp-text)]">
                    <Sparkles className="h-3.5 w-3.5 text-[var(--hp-cyan)]" />
                    <span>Face Filters &amp; Looks</span>
                  </span>
                  <span className="text-[11px] font-medium text-[var(--hp-muted)]">
                    Active: {FACE_FILTERS.find((f) => f.id === videoFilter)?.label || 'Original'}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {([
                    { id: 'all', label: 'All' },
                    { id: 'funny', label: 'Funny' },
                    { id: 'ar', label: 'AR' },
                    { id: 'fx', label: 'FX' },
                    { id: 'color', label: 'Color' },
                  ] as const).map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setFilterCategory(cat.id)}
                      className={`min-h-[32px] rounded-lg text-[11px] font-bold transition ${
                        filterCategory === cat.id
                          ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                          : 'bg-[var(--hp-surface)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                  {getFaceFiltersByCategory(filterCategory).map((preset) => {
                    const selected = videoFilter === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setVideoFilter(preset.id)}
                        className={`flex flex-col items-center gap-1 rounded-xl border p-1.5 text-[10px] font-semibold transition ${
                          selected
                            ? 'border-[var(--hp-cyan)] bg-[var(--hp-surface-2)] text-[var(--hp-text)]'
                            : 'border-[var(--hp-border)] bg-[var(--hp-surface)] text-[var(--hp-muted)] hover:border-[var(--hp-border-strong)]'
                        }`}
                      >
                        <FilterThumbnail filter={preset} size="sm" />
                        <span className="w-full truncate text-center">{preset.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sound Picker Bar & Drawer */}
              <div className="space-y-2.5 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <Music2 className="h-3.5 w-3.5 text-[var(--hp-brand)]" />
                      <span>Sound Selection</span>
                    </div>
                    <div className="mt-0.5 truncate text-xs text-[var(--hp-muted)]">
                      Selected: <strong className="text-[var(--hp-text)]">{soundTitle || 'Original Audio'}</strong>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleAutoPickSound}
                      className="min-h-[34px] rounded-md border border-[var(--hp-border)] bg-[var(--hp-surface)] px-2.5 text-xs font-medium text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                    >
                      Auto-Pick Sound
                    </button>
                    <button
                      type="button"
                      onClick={() => setSoundDrawerOpen((v) => !v)}
                      className="min-h-[34px] rounded-md border border-[var(--hp-border-strong)] bg-[var(--hp-surface-2)] px-3 text-xs font-semibold text-[var(--hp-text)]"
                    >
                      {soundDrawerOpen ? 'Hide Sound Library' : 'Add Sound'}
                    </button>
                  </div>
                </div>

                {soundDrawerOpen && (
                  <div className="max-h-56 space-y-2 overflow-y-auto border-t border-[var(--hp-border)] pt-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSoundTitle('Original Audio');
                        setSoundDrawerOpen(false);
                      }}
                      className="flex min-h-[36px] w-full items-center justify-between rounded-md border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-xs font-medium hover:bg-[var(--hp-surface-2)]"
                    >
                      <span>Original Audio (Camera / Video Sound)</span>
                      {soundTitle === 'Original Audio' && <span className="text-[var(--hp-brand)]">Selected</span>}
                    </button>
                    {(soundCatalog.length > 0 ? soundCatalog : CURATED_SOUNDS.map((c) => ({
                      slug: c.slug,
                      title: c.title,
                      artistLabel: c.artistLabel,
                      audioUrl: c.audioUrl,
                      usesCount: 0,
                      totalViews: 0,
                      isTrending: true,
                      samplePosterUrl: '',
                    }))).map((snd) => (
                      <div
                        key={snd.slug}
                        className="flex items-center justify-between gap-2 rounded-md border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 py-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-semibold">{snd.title}</div>
                          <div className="truncate text-[11px] text-[var(--hp-muted)]">{snd.artistLabel}</div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {snd.audioUrl && (
                            <button
                              type="button"
                              onClick={() => toggleSoundPreview(snd.slug, snd.audioUrl)}
                              aria-label={playingSoundSlug === snd.slug ? `Pause ${snd.title}` : `Preview ${snd.title}`}
                              className="flex h-8 w-8 items-center justify-center rounded-md border border-[var(--hp-border)] bg-[var(--hp-bg)]"
                            >
                              {playingSoundSlug === snd.slug ? (
                                <Pause className="h-3.5 w-3.5" />
                              ) : (
                                <Play className="h-3.5 w-3.5" />
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setSoundTitle(snd.title);
                              soundAudioRef.current?.pause();
                              setPlayingSoundSlug(null);
                              setSoundDrawerOpen(false);
                            }}
                            className="min-h-[32px] rounded-md bg-[var(--hp-accent)] px-2.5 text-xs font-semibold text-[var(--hp-accent-text)]"
                          >
                            Use Sound
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleProceedToDetails}
                className="inline-flex w-full min-h-[46px] items-center justify-center gap-2 rounded-lg bg-[var(--hp-accent)] px-4 text-sm font-semibold text-[var(--hp-accent-text)]"
              >
                <span>Next: Title, Description &amp; Audience</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </>
          ) : (
            <>
              <div>
                <label htmlFor="vid-title" className="block text-xs font-medium text-[var(--hp-muted)]">
                  {sourceMode === 'external' ? 'Title (Synced from External App · Required)' : 'Video Title (Required)'}
                </label>
                <input
                  id="vid-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Enter a clear video title..."
                  className="mt-1 w-full min-h-[44px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm"
                />
              </div>

              <div>
                <label htmlFor="vid-caption" className="block text-xs font-medium text-[var(--hp-muted)]">
                  Description (Required)
                </label>
                <textarea
                  id="vid-caption"
                  rows={3}
                  required
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Describe what viewers will watch in this video..."
                  className="mt-1 w-full rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3 text-sm"
                />
              </div>

              <div className="space-y-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3.5">
                <div className="text-xs font-semibold text-[var(--hp-text)]">
                  Audience: Is this video Made for Kids? (Required)
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setMadeForKidsChoice('no')}
                    className={`min-h-[44px] rounded-lg border px-3 text-left text-xs font-semibold transition-colors ${
                      madeForKidsChoice === 'no'
                        ? 'border-[var(--hp-brand)] bg-[var(--hp-surface-2)] text-[var(--hp-text)]'
                        : 'border-[var(--hp-border)] bg-[var(--hp-surface)] text-[var(--hp-muted)]'
                    }`}
                  >
                    No, general / teen &amp; adult audience
                  </button>
                  <button
                    type="button"
                    onClick={() => setMadeForKidsChoice('yes')}
                    className={`min-h-[44px] rounded-lg border px-3 text-left text-xs font-semibold transition-colors ${
                      madeForKidsChoice === 'yes'
                        ? 'border-[var(--hp-brand)] bg-[var(--hp-surface-2)] text-[var(--hp-text)]'
                        : 'border-[var(--hp-border)] bg-[var(--hp-surface)] text-[var(--hp-muted)]'
                    }`}
                  >
                    Yes, Made for Kids
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="vid-hashtags" className="block text-xs font-medium text-[var(--hp-muted)]">
                    Hashtags
                  </label>
                  <input
                    id="vid-hashtags"
                    type="text"
                    value={hashtags}
                    onChange={(e) => setHashtags(e.target.value)}
                    placeholder="music, skate, vlog"
                    className="mt-1 w-full min-h-[44px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="vid-sound" className="block text-xs font-medium text-[var(--hp-muted)]">
                    Sound Attribution
                  </label>
                  <input
                    id="vid-sound"
                    type="text"
                    value={soundTitle}
                    onChange={(e) => setSoundTitle(e.target.value)}
                    className="mt-1 w-full min-h-[44px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="vid-edit-category" className="block text-xs font-medium text-[var(--hp-muted)]">
                  Edit Category (Optional · Edit Discover)
                </label>
                <div className="mt-1">
                  <CustomSelect
                    id="vid-edit-category"
                    ariaLabel="Edit category"
                    value={editCategory}
                    onChange={(val) => setEditCategory(val as '' | EditCategory)}
                    options={[
                      { value: '', label: 'Not a specific edit (auto-detect or general video)' },
                      ...EDIT_CATEGORIES.map((cat) => ({ value: cat, label: cat })),
                    ]}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="vid-visibility" className="block text-xs font-medium text-[var(--hp-muted)]">
                    Visibility
                  </label>
                  <div className="mt-1">
                    <CustomSelect
                      id="vid-visibility"
                      ariaLabel="Video visibility"
                      value={visibility}
                      onChange={(val) => setVisibility(val as VideoVisibility)}
                      options={[
                        { value: 'public', label: 'Public Feed' },
                        { value: 'creator_beta', label: 'Signed-In Users Only' },
                        { value: 'unlisted', label: 'Unlisted' },
                        { value: 'draft', label: 'Draft' },
                      ]}
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="vid-comments" className="block text-xs font-medium text-[var(--hp-muted)]">
                    Comments
                  </label>
                  <div className="mt-1">
                    <CustomSelect
                      id="vid-comments"
                      ariaLabel="Comment permissions"
                      value={allowComments}
                      onChange={(val) => setAllowComments(val as 'everyone' | 'followers' | 'off')}
                      options={[
                        { value: 'everyone', label: 'Everyone' },
                        { value: 'followers', label: 'Followers Only' },
                        { value: 'off', label: 'Comments Off' },
                      ]}
                    />
                  </div>
                </div>
              </div>

              {sourceMode === 'external' ? (
                <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 py-3 text-xs text-[var(--hp-muted)]">
                  External videos are labelled <strong className="text-[var(--hp-text)]">External</strong>, play inside HopPic&apos;s native feed interface, and are never downloadable or branded with a HopPic watermark.
                </div>
              ) : (
                <>
                  <div>
                    <label htmlFor="vid-rights" className="block text-xs font-medium text-[var(--hp-muted)]">
                      Content Source
                    </label>
                    <div className="mt-1">
                      <CustomSelect
                        id="vid-rights"
                        ariaLabel="Video content source"
                        value={rightsBasis}
                        onChange={(val) => setRightsBasis(val as RightsBasis)}
                        options={[
                          { value: 'original_creator', label: 'HopPic Original Upload' },
                          { value: 'creator_licensed', label: 'Creator Licensed Clip' },
                          { value: 'authorised_embed', label: 'Authorised External Platform Clip' },
                        ]}
                      />
                    </div>
                  </div>

                  {rightsBasis === 'authorised_embed' ? (
                    <div className="space-y-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3.5 text-xs">
                      <label htmlFor="vid-external-url" className="block font-medium text-[var(--hp-muted)]">
                        Original Platform URL (HTTPS only)
                      </label>
                      <input
                        id="vid-external-url"
                        type="url"
                        value={externalSourceUrl}
                        onChange={(e) => setExternalSourceUrl(e.target.value)}
                        placeholder="https://example.com/original-post"
                        className="w-full min-h-[40px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-xs"
                      />
                    </div>
                  ) : (
                    <div className="space-y-3 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4">
                      <div className="text-xs font-semibold text-[var(--hp-text)]">
                        Download &amp; HopPic Watermark Settings
                      </div>
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <ToggleSwitch
                          checked={allowDownloads}
                          onChange={setAllowDownloads}
                          label="Allow video downloads"
                          description="Viewers can download this clip with a HopPic watermark"
                        />
                        <ToggleSwitch
                          checked={watermarkIncludeCreator}
                          onChange={setWatermarkIncludeCreator}
                          label="Show @username in watermark"
                          description="Displays creator attribution next to the HopPic logo"
                        />
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* Segments 4, 5 & 6: Optional Poll, Prompt, Collaborator & Challenge */}
              <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3.5 space-y-3">
                <button
                  type="button"
                  onClick={() => setInteractiveExtrasOpen((v) => !v)}
                  className="flex w-full items-center justify-between text-left text-xs font-semibold text-[var(--hp-text)]"
                >
                  <span>Poll, Prompt, Collaborator &amp; Challenge (Optional)</span>
                  <span className="text-[var(--hp-cyan)]">{interactiveExtrasOpen ? 'Hide' : 'Expand'}</span>
                </button>

                {interactiveExtrasOpen && (
                  <div className="space-y-3 border-t border-[var(--hp-border)] pt-3">
                    <div>
                      <label className="block text-xs font-medium text-[var(--hp-muted)] mb-1">
                        Interactive Attachment
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            { id: 'none', label: 'None' },
                            { id: 'poll', label: 'Live Poll' },
                            { id: 'quiz', label: 'Quiz' },
                            { id: 'prompt', label: 'Creator Prompt' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setPollMode(opt.id)}
                            className={`min-h-[32px] rounded-md px-2.5 text-xs font-semibold ${
                              pollMode === opt.id
                                ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                                : 'border border-[var(--hp-border)] bg-[var(--hp-surface)] text-[var(--hp-muted)]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {(pollMode === 'poll' || pollMode === 'quiz') && (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={pollQuestion}
                          onChange={(e) => setPollQuestion(e.target.value)}
                          placeholder="Ask viewers a poll or quiz question..."
                          className="w-full min-h-[38px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-xs"
                        />
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          <input
                            type="text"
                            value={pollOptionA}
                            onChange={(e) => setPollOptionA(e.target.value)}
                            placeholder="Option 1"
                            className="min-h-[36px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-xs"
                          />
                          <input
                            type="text"
                            value={pollOptionB}
                            onChange={(e) => setPollOptionB(e.target.value)}
                            placeholder="Option 2"
                            className="min-h-[36px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-xs"
                          />
                          <input
                            type="text"
                            value={pollOptionC}
                            onChange={(e) => setPollOptionC(e.target.value)}
                            placeholder="Option 3 (optional)"
                            className="min-h-[36px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-xs"
                          />
                        </div>
                        <ToggleSwitch
                          checked={pollAllowVoteChange}
                          onChange={setPollAllowVoteChange}
                          label="Allow viewers to change vote"
                        />
                      </div>
                    )}

                    {pollMode === 'prompt' && (
                      <input
                        type="text"
                        value={promptText}
                        onChange={(e) => setPromptText(e.target.value)}
                        placeholder="Prompt question shown above comments..."
                        className="w-full min-h-[38px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-xs"
                      />
                    )}

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="vid-collab" className="block text-xs font-medium text-[var(--hp-muted)]">
                          Invite Co-Creator (@username)
                        </label>
                        <input
                          id="vid-collab"
                          type="text"
                          value={collaboratorUsername}
                          onChange={(e) => setCollaboratorUsername(e.target.value)}
                          placeholder="@collaborator"
                          className="mt-1 w-full min-h-[38px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-xs"
                        />
                      </div>
                      <div>
                        <label htmlFor="vid-challenge" className="block text-xs font-medium text-[var(--hp-muted)]">
                          Enter Active HopChallenge
                        </label>
                        <select
                          id="vid-challenge"
                          value={selectedChallengeId}
                          onChange={(e) => setSelectedChallengeId(e.target.value)}
                          className="mt-1 w-full min-h-[38px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-xs"
                        >
                          <option value="">None (Regular upload)</option>
                          {activeChallenges.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.title} (+{c.rewardXp} HopXP)
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setStudioStep(1)}
                  className="inline-flex min-h-[46px] items-center gap-1.5 rounded-lg border border-[var(--hp-border-strong)] px-4 text-xs font-semibold text-[var(--hp-text)]"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Back to Editor</span>
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="flex-1 min-h-[46px] rounded-lg bg-[var(--hp-accent)] px-4 text-sm font-semibold text-[var(--hp-accent-text)] disabled:opacity-60"
                >
                  {uploading
                    ? sourceMode === 'external'
                      ? 'Publishing External Video...'
                      : 'Uploading...'
                    : sourceMode === 'external'
                    ? 'Publish External Video'
                    : 'Publish Video'}
                </button>
              </div>
            </>
          )}
        </form>

        <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 lg:col-span-4">
          <h2 className="text-lg font-semibold">Your Videos</h2>
          <p className="mt-1 text-xs text-[var(--hp-muted)]">
            Manage visibility, downloads, archive from discovery, or delete your uploads.
          </p>

          <div className="mt-4 space-y-3">
            {myVideos.length === 0 ? (
              <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-6 text-center">
                <Film className="mx-auto h-7 w-7 text-[var(--hp-muted)]" />
                <p className="mt-2 text-sm text-[var(--hp-muted)]">
                  No uploaded videos yet.
                </p>
              </div>
            ) : (
              myVideos.map((v) => (
                <div key={v.id} className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold">{v.title}</span>
                        {v.isArchived && (
                          <span className="text-[11px] font-semibold text-[var(--hp-muted)]">Archived</span>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs text-[var(--hp-muted)] tabular-nums">
                        {v.visibility.replace('_', ' ')} · {v.viewsCount} views · {v.likesCount} likes ·{' '}
                        {v.downloadsCount || 0} downloads
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--hp-muted)]">
                        {v.rightsBasis === 'authorised_embed'
                          ? `${v.externalPlatform || 'Embedded'} (downloads disabled)`
                          : v.allowDownloads
                          ? `Downloads enabled (${v.watermarkIncludeCreator !== false ? 'with @handle watermark' : 'HopPic watermark'})`
                          : 'Downloads disabled'}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {v.rightsBasis !== 'authorised_embed' && (
                        <button
                          type="button"
                          onClick={() => toggleDownloads(v)}
                          title={v.allowDownloads ? 'Disable downloads' : 'Allow downloads'}
                          aria-label={v.allowDownloads ? `Disable downloads for ${v.title}` : `Allow downloads for ${v.title}`}
                          className={`flex h-9 w-9 items-center justify-center rounded-md border ${
                            v.allowDownloads
                              ? 'border-[var(--hp-brand)] text-[var(--hp-text)]'
                              : 'border-[var(--hp-border)] text-[var(--hp-muted)]'
                          }`}
                        >
                          <Download className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => togglePublish(v)}
                        title={v.visibility === 'draft' ? 'Publish' : 'Move to draft'}
                        aria-label={v.visibility === 'draft' ? `Publish ${v.title}` : `Unpublish ${v.title}`}
                        className="flex h-9 w-9 items-center justify-center rounded-md border border-[var(--hp-border)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
                      >
                        {v.visibility === 'draft' ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleArchive(v.id)}
                        title={v.isArchived ? 'Restore to feed' : 'Archive from feed'}
                        aria-label={v.isArchived ? `Restore ${v.title}` : `Archive ${v.title}`}
                        className="flex h-9 w-9 items-center justify-center rounded-md border border-[var(--hp-border)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
                      >
                        {v.isArchived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteVideo(v.id)}
                        title="Delete video"
                        aria-label={`Delete ${v.title}`}
                        className="flex h-9 w-9 items-center justify-center rounded-md border border-[var(--hp-border)] text-[var(--hp-muted)] hover:text-[var(--hp-danger-text)]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
