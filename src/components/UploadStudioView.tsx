import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Film,
  Globe,
  HardDrive,
  Link2,
  Lock,
  Scissors,
  ShieldCheck,
  Trash2,
  Type,
  UploadCloud,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type {
  AccountStorageInsights,
  ExternalVideoMetadata,
  PrivateAccountDetails,
  RightsBasis,
  VideoRecord,
  VideoVisibility,
} from '../shared/types';
import { HopPicLogo } from './HopPicLogo';
import { CustomSelect } from './ui/CustomSelect';
import { ToggleSwitch } from './ui/ToggleSwitch';

interface UploadStudioViewProps {
  currentUser: PrivateAccountDetails | null;
  myVideos: VideoRecord[];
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

  const [sourceMode, setSourceMode] = useState<'file' | 'external'>('file');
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
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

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

  async function handleUploadSubmit(e: React.FormEvent) {
    e.preventDefault();
    setUploadError(null);
    setUploadSuccess(null);
    setDuplicateNotice(null);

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
            caption,
            hashtags,
            soundTitle,
            textOverlay,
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
        setUploadSuccess(
          `Published "${res.video.title}" (External · ${res.video.externalPlatform || 'External'}).`,
        );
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
      setUploadError('Select a real .mp4 or .webm video file first.');
      return;
    }
    setUploading(true);
    try {
      const form = new FormData();
      form.append('videoFile', selectedFile);
      form.append('title', title);
      form.append('caption', caption);
      form.append('hashtags', hashtags);
      form.append('soundTitle', soundTitle);
      form.append('textOverlay', textOverlay);
      form.append('visibility', visibility);
      form.append('allowComments', allowComments);
      form.append('rightsBasis', rightsBasis);
      form.append('externalSourceUrl', rightsBasis === 'authorised_embed' ? externalSourceUrl.trim() : '');
      form.append('allowDownloads', String(rightsBasis !== 'authorised_embed' && allowDownloads));
      form.append('watermarkIncludeCreator', String(watermarkIncludeCreator));
      form.append('trimStartSec', String(trimStartSec));
      form.append('trimEndSec', String(trimEndSec));
      form.append('durationSec', String(durationSec));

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

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleUploadSubmit}
          className="space-y-4 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 lg:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">New Video</h2>
            <div className="inline-flex rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-1">
              <button
                type="button"
                onClick={() => {
                  setSourceMode('file');
                  setUploadError(null);
                }}
                className={`min-h-[34px] rounded-md px-3 text-xs font-semibold transition-colors ${
                  sourceMode === 'file'
                    ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                    : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                }`}
              >
                Upload Video File
              </button>
              <button
                type="button"
                onClick={() => {
                  setSourceMode('external');
                  setUploadError(null);
                }}
                className={`min-h-[34px] rounded-md px-3 text-xs font-semibold transition-colors ${
                  sourceMode === 'external'
                    ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                    : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                }`}
              >
                External Video Source
              </button>
            </div>
          </div>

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

          {sourceMode === 'external' ? (
            <div className="space-y-3 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--hp-text)]">
                <Globe className="h-4 w-4 text-[var(--hp-brand)]" />
                <span>External Social Media Video URL</span>
              </div>
              <p className="text-xs text-[var(--hp-muted)]">
                Paste a link from YouTube, YouTube Shorts, TikTok, Vimeo, Instagram, Dailymotion, or direct MP4/WebM. HopPic upgrades playback into the native feed player, keeps the app&apos;s exact title, and marks it as External.
              </p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                  <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--hp-muted)]" />
                  <input
                    id="external-video-url"
                    type="url"
                    required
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
                  <div className="relative mx-auto aspect-[9/16] w-36 overflow-hidden rounded-lg bg-black sm:col-span-4">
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
                      External · {inspectedExternal.platformName}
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
                      <div>
                        Playback:{' '}
                        <strong className="text-[var(--hp-text)]">
                          {inspectedExternal.playbackMode === 'native_video'
                            ? 'Direct Native Stream'
                            : inspectedExternal.playbackMode === 'upgraded_embed'
                            ? 'Upgraded Native Player'
                            : 'External Poster Card'}
                        </strong>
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
          ) : (
            <>
              <div>
                <label
                  htmlFor="video-file-input"
                  className="flex min-h-[84px] cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-4 py-4 text-center hover:bg-[var(--hp-surface-2)]/40"
                >
                  <UploadCloud className="h-6 w-6" />
                  <span className="mt-1.5 text-sm font-medium">
                    {selectedFile ? selectedFile.name : 'Choose MP4 or WebM Video (Max 50 MB)'}
                  </span>
                  <span className="mt-0.5 text-xs text-[var(--hp-muted)]">
                    MP4 and WebM supported · Up to 50 MB per video
                  </span>
                  <input
                    id="video-file-input"
                    type="file"
                    accept="video/mp4,video/webm,.mp4,.webm"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>
              </div>

              {previewUrl && (
                <div className="grid grid-cols-1 gap-4 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 sm:grid-cols-2">
                  <div className="relative mx-auto aspect-[9/16] w-44 overflow-hidden rounded-lg bg-black">
                    <video
                      src={previewUrl}
                      controls
                      playsInline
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
            </>
          )}

          <div>
            <label htmlFor="vid-title" className="block text-xs font-medium text-[var(--hp-muted)]">
              {sourceMode === 'external' ? 'Title (Synced from External Social Media App)' : 'Title'}
            </label>
            <input
              id="vid-title"
              type="text"
              required={sourceMode === 'file'}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                sourceMode === 'external'
                  ? 'Auto-filled from external app (or enter custom title)'
                  : 'Video title'
              }
              className="mt-1 w-full min-h-[44px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm"
            />
          </div>

          <div>
            <label htmlFor="vid-caption" className="block text-xs font-medium text-[var(--hp-muted)]">
              Caption
            </label>
            <textarea
              id="vid-caption"
              rows={2}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Write a caption..."
              className="mt-1 w-full rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3 text-sm"
            />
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
                Audio Attribution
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
                  <p className="text-[var(--hp-muted)]">
                    External-platform videos are never downloadable or branded with a HopPic watermark.
                  </p>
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

                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3.5 py-2.5">
                    <div className="text-xs">
                      <div className="font-medium text-[var(--hp-text)]">Watermark Preview</div>
                      <div className="text-[11px] text-[var(--hp-muted)]">
                        {allowDownloads
                          ? 'Shown subtly on downloaded HopPic videos'
                          : 'Downloads are currently off for viewers'}
                      </div>
                    </div>
                    <div className="inline-flex items-center gap-1.5 rounded-md bg-black/75 px-2.5 py-1.5 text-white shadow-sm">
                      <HopPicLogo size="xs" variant="badge" />
                      <span className="text-[11px] font-semibold tracking-tight">
                        HopPic{watermarkIncludeCreator ? ` · @${currentUser.username}` : ''}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          <button
            type="submit"
            disabled={uploading}
            className="w-full min-h-[46px] rounded-lg bg-[var(--hp-accent)] px-4 text-sm font-semibold text-[var(--hp-accent-text)] disabled:opacity-60"
          >
            {uploading
              ? sourceMode === 'external'
                ? 'Publishing External Video...'
                : 'Uploading...'
              : sourceMode === 'external'
              ? 'Publish External Video'
              : 'Publish Video'}
          </button>
        </form>

        <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 lg:col-span-5">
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
                          ? `External · ${v.externalPlatform || 'External'} (downloads disabled)`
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
