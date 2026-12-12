import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Film,
  Lock,
  Scissors,
  ShieldCheck,
  Trash2,
  Type,
  UploadCloud,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { PrivateAccountDetails, VideoRecord, VideoVisibility } from '../shared/types';

interface UploadStudioViewProps {
  currentUser: PrivateAccountDetails | null;
  myVideos: VideoRecord[];
  onRequireAuth: () => void;
  onUserUpdated: (user: PrivateAccountDetails) => void;
  onVideoCreated: (video: VideoRecord) => void;
  onVideoUpdated: (video: VideoRecord) => void;
  onVideoDeleted: (videoId: string) => void;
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
  // Creator Beta Application State
  const [contentFocus, setContentFocus] = useState('');
  const [portfolioNote, setPortfolioNote] = useState('');
  const [appMessage, setAppMessage] = useState<string | null>(null);
  const [appError, setAppError] = useState<string | null>(null);

  // Simple Mobile Upload & Editor State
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
  const [visibility, setVisibility] = useState<VideoVisibility>('creator_beta');
  const [allowComments, setAllowComments] = useState<'everyone' | 'followers' | 'off'>('everyone');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);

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
      setAppMessage('Creator Beta application submitted! An admin or Founder can review it in the Console.');
    } catch (err) {
      setAppError(err instanceof Error ? err.message : 'Unable to submit application.');
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] || null;
    setUploadError(null);
    setUploadSuccess(null);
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

  async function handleUploadSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFile) {
      setUploadError('Select a real .mp4 or .webm video file first.');
      return;
    }
    setUploading(true);
    setUploadError(null);
    setUploadSuccess(null);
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
      form.append('trimStartSec', String(trimStartSec));
      form.append('trimEndSec', String(trimEndSec));
      form.append('durationSec', String(durationSec));

      const res = await apiRequest<{ video: VideoRecord }>('/api/videos/upload', {
        method: 'POST',
        body: form,
      });
      onVideoCreated(res.video);
      setUploadSuccess(`Uploaded "${res.video.title}" safely after Upload Guard inspection.`);
      setSelectedFile(null);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
      setTitle('');
      setCaption('');
      setTextOverlay('');
      setHashtags('');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  }

  async function togglePublish(video: VideoRecord) {
    const nextVis: VideoVisibility = video.visibility === 'draft' ? 'creator_beta' : 'draft';
    const res = await apiRequest<{ video: VideoRecord }>(`/api/videos/${video.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ visibility: nextVis }),
    });
    onVideoUpdated(res.video);
  }

  async function handleDeleteVideo(videoId: string) {
    await apiRequest(`/api/videos/${videoId}`, { method: 'DELETE' });
    onVideoDeleted(videoId);
  }

  // GATE 1: Unauthenticated Visitor
  if (!currentUser) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-2xl border border-white/10 bg-[var(--hp-surface)] p-8">
          <Lock className="mx-auto h-10 w-10 text-[var(--hp-accent)]" />
          <h1 className="mt-4 font-display text-2xl font-bold">Creator-Only Beta Access Gate</h1>
          <p className="mt-2 text-sm text-[var(--hp-muted)] leading-relaxed">
            HopPic uploads are restricted to verified, approved Creator Beta accounts. Sign in to apply or access your studio.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="mt-6 min-h-[44px] rounded-xl bg-[var(--hp-accent)] px-6 text-sm font-semibold text-[var(--hp-accent-text)]"
          >
            Sign In or Create Account
          </button>
        </div>
      </div>
    );
  }

  // GATE 2: Authenticated Standard/Unapproved Account
  if (!isApprovedCreator) {
    return (
      <div className="mx-auto max-w-xl px-4 pt-8 pb-24">
        <div className="rounded-2xl border border-white/10 bg-[var(--hp-surface)] p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <Lock className="h-6 w-6 text-[var(--hp-accent)]" />
            <div>
              <h1 className="font-display text-xl font-bold">Creator-Only Beta Gate</h1>
              <p className="text-xs text-[var(--hp-muted)]">
                Current Status:{' '}
                <strong className="text-[var(--hp-text)] uppercase">{currentUser.creatorStatus}</strong>
              </p>
            </div>
          </div>

          <p className="mt-4 text-sm text-[var(--hp-muted)] leading-relaxed">
            Phase 2 Creator Beta allows approved creators to upload, trim, and test native vertical playback before opening a full public viewer feed.
          </p>

          {appMessage && (
            <div className="mt-4 rounded-xl border border-[var(--hp-accent)]/30 bg-[var(--hp-surface-2)] p-3.5 text-sm text-[var(--hp-text)]">
              {appMessage}
            </div>
          )}
          {appError && (
            <div className="mt-4 rounded-xl border border-red-400/30 bg-red-950/40 p-3.5 text-sm text-red-200">
              {appError}
            </div>
          )}

          {currentUser.creatorStatus === 'pending' ? (
            <div className="mt-6 rounded-xl border border-white/10 bg-[var(--hp-bg)] p-4 text-sm text-[var(--hp-muted)]">
              Your Creator Beta application is <strong className="text-[var(--hp-accent)]">pending review</strong> by HopPic moderators or the Founder.
            </div>
          ) : (
            <form onSubmit={handleApplyCreator} className="mt-6 space-y-4">
              <div>
                <label htmlFor="creator-focus" className="block text-xs font-medium text-[var(--hp-muted)]">
                  Primary Content Focus
                </label>
                <input
                  id="creator-focus"
                  type="text"
                  required
                  value={contentFocus}
                  onChange={(e) => setContentFocus(e.target.value)}
                  placeholder="e.g. Nature filmmaking, music production, skate edits"
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-white/10 bg-[var(--hp-bg)] px-3.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="creator-portfolio" className="block text-xs font-medium text-[var(--hp-muted)]">
                  What will you upload and test during Creator Beta?
                </label>
                <textarea
                  id="creator-portfolio"
                  required
                  rows={3}
                  value={portfolioNote}
                  onChange={(e) => setPortfolioNote(e.target.value)}
                  placeholder="Describe your original work and Android/mobile setup..."
                  className="mt-1.5 w-full rounded-xl border border-white/10 bg-[var(--hp-bg)] p-3.5 text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-[var(--hp-accent)] px-4 text-sm font-semibold text-[var(--hp-accent-text)]"
              >
                Apply for Creator Beta Access
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  // APPROVED CREATOR STUDIO & SIMPLE MOBILE EDITOR
  const totalViews = myVideos.reduce((acc, v) => acc + v.viewsCount, 0);
  const totalLikes = myVideos.reduce((acc, v) => acc + v.likesCount, 0);
  const totalSaves = myVideos.reduce((acc, v) => acc + v.savesCount, 0);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-5 pb-24 lg:px-8 lg:py-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Creator Studio &amp; Upload</h1>
          <p className="mt-1 text-sm text-[var(--hp-muted)]">
            Simple mobile trim &amp; overlay editor · Protected by Upload Guard magic-byte verification
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-[var(--hp-accent)]">
          <ShieldCheck className="h-4 w-4" />
          <span>Approved Creator Access</span>
        </div>
      </div>

      {/* Real Creator Analytics Summary (Zero fabricated metrics) */}
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-white/10 bg-[var(--hp-surface)] p-4">
          <div className="text-xs text-[var(--hp-muted)]">Your Videos</div>
          <div className="mt-1 font-mono-nums text-2xl font-bold">{myVideos.length}</div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[var(--hp-surface)] p-4">
          <div className="text-xs text-[var(--hp-muted)]">Recorded Views</div>
          <div className="mt-1 font-mono-nums text-2xl font-bold">{totalViews}</div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[var(--hp-surface)] p-4">
          <div className="text-xs text-[var(--hp-muted)]">Likes Received</div>
          <div className="mt-1 font-mono-nums text-2xl font-bold text-[var(--hp-accent)]">{totalLikes}</div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[var(--hp-surface)] p-4">
          <div className="text-xs text-[var(--hp-muted)]">Private Saves</div>
          <div className="mt-1 font-mono-nums text-2xl font-bold">{totalSaves}</div>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Upload & Simple Mobile Editor */}
        <form
          onSubmit={handleUploadSubmit}
          className="space-y-4 rounded-2xl border border-white/10 bg-[var(--hp-surface)] p-5 lg:col-span-7"
        >
          <h2 className="font-display text-lg font-semibold">Upload &amp; Trim Clip</h2>

          {uploadError && (
            <div className="rounded-xl border border-red-400/30 bg-red-950/40 px-4 py-3 text-sm text-red-200">
              {uploadError}
            </div>
          )}
          {uploadSuccess && (
            <div className="flex items-center gap-2 rounded-xl border border-[var(--hp-accent)]/40 bg-[var(--hp-surface-2)] px-4 py-3 text-sm text-[var(--hp-text)]">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--hp-accent)]" />
              <span>{uploadSuccess}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="video-file-input"
              className="flex min-h-[84px] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-white/20 bg-[var(--hp-bg)] px-4 py-4 text-center hover:border-[var(--hp-accent)]/60"
            >
              <UploadCloud className="h-6 w-6 text-[var(--hp-accent)]" />
              <span className="mt-1.5 text-sm font-medium">
                {selectedFile ? selectedFile.name : 'Choose MP4 or WebM Video (Max 50 MB)'}
              </span>
              <span className="mt-0.5 text-xs text-[var(--hp-muted)]">
                Upload Guard inspects real binary signatures (spoofed extensions are blocked)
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
            <div className="grid grid-cols-1 gap-4 rounded-xl border border-white/10 bg-[var(--hp-bg)] p-4 sm:grid-cols-2">
              <div className="relative mx-auto aspect-[9/16] w-44 overflow-hidden rounded-xl bg-black">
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
                  <div className="pointer-events-none absolute bottom-10 left-2 right-2 rounded-md bg-black/60 px-2 py-1 text-center text-xs font-medium text-white">
                    {textOverlay}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <div>
                  <label htmlFor="trim-start" className="flex items-center gap-1.5 text-xs font-medium text-[var(--hp-muted)]">
                    <Scissors className="h-3.5 w-3.5 text-[var(--hp-accent)]" />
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
                    <Scissors className="h-3.5 w-3.5 text-[var(--hp-accent)]" />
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
                    <Type className="h-3.5 w-3.5 text-[var(--hp-accent)]" />
                    Text Overlay (non-destructive)
                  </label>
                  <input
                    id="text-overlay"
                    type="text"
                    maxLength={90}
                    value={textOverlay}
                    onChange={(e) => setTextOverlay(e.target.value)}
                    placeholder="Optional short caption overlay"
                    className="mt-1 w-full min-h-[40px] rounded-xl border border-white/10 bg-[var(--hp-surface)] px-3 text-xs"
                  />
                </div>
              </div>
            </div>
          )}

          <div>
            <label htmlFor="vid-title" className="block text-xs font-medium text-[var(--hp-muted)]">
              Title
            </label>
            <input
              id="vid-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Give your video a clear title"
              className="mt-1 w-full min-h-[44px] rounded-xl border border-white/10 bg-[var(--hp-bg)] px-3.5 text-sm"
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
              placeholder="Write a concise caption..."
              className="mt-1 w-full rounded-xl border border-white/10 bg-[var(--hp-bg)] p-3 text-sm"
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
                placeholder="forest, nature, beta"
                className="mt-1 w-full min-h-[44px] rounded-xl border border-white/10 bg-[var(--hp-bg)] px-3.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="vid-sound" className="block text-xs font-medium text-[var(--hp-muted)]">
                Permitted Audio / Sound Attribution
              </label>
              <input
                id="vid-sound"
                type="text"
                value={soundTitle}
                onChange={(e) => setSoundTitle(e.target.value)}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-white/10 bg-[var(--hp-bg)] px-3.5 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="vid-visibility" className="block text-xs font-medium text-[var(--hp-muted)]">
                Visibility
              </label>
              <select
                id="vid-visibility"
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as VideoVisibility)}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-white/10 bg-[var(--hp-bg)] px-3.5 text-sm"
              >
                <option value="creator_beta">Creator Beta Feed</option>
                <option value="public">Public Feed</option>
                <option value="unlisted">Unlisted</option>
                <option value="draft">Save as Draft</option>
              </select>
            </div>
            <div>
              <label htmlFor="vid-comments" className="block text-xs font-medium text-[var(--hp-muted)]">
                Who Can Comment
              </label>
              <select
                id="vid-comments"
                value={allowComments}
                onChange={(e) => setAllowComments(e.target.value as 'everyone' | 'followers' | 'off')}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-white/10 bg-[var(--hp-bg)] px-3.5 text-sm"
              >
                <option value="everyone">Everyone</option>
                <option value="followers">Followers Only</option>
                <option value="off">Comments Off</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={uploading}
            className="w-full min-h-[46px] rounded-xl bg-[var(--hp-accent)] px-4 text-sm font-semibold text-[var(--hp-accent-text)] disabled:opacity-60"
          >
            {uploading ? 'Scanning & Uploading...' : 'Publish to HopPic'}
          </button>
        </form>

        {/* Video Management List */}
        <div className="rounded-2xl border border-white/10 bg-[var(--hp-surface)] p-5 lg:col-span-5">
          <h2 className="font-display text-lg font-semibold">Your Uploads &amp; Drafts</h2>
          <p className="mt-1 text-xs text-[var(--hp-muted)]">
            Manage visibility, unpublish to draft, or permanently delete files.
          </p>

          <div className="mt-4 space-y-3">
            {myVideos.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-[var(--hp-bg)] p-6 text-center">
                <Film className="mx-auto h-7 w-7 text-[var(--hp-muted)]" />
                <p className="mt-2 text-sm text-[var(--hp-muted)]">
                  You haven&apos;t uploaded any videos yet.
                </p>
              </div>
            ) : (
              myVideos.map((v) => (
                <div key={v.id} className="rounded-xl border border-white/10 bg-[var(--hp-bg)] p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold">{v.title}</div>
                      <div className="mt-0.5 text-xs text-[var(--hp-muted)] tabular-nums">
                        {v.visibility.replace('_', ' ')} · {v.viewsCount} views · {v.likesCount} likes
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => togglePublish(v)}
                        aria-label={v.visibility === 'draft' ? `Publish ${v.title}` : `Unpublish ${v.title}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
                        title={v.visibility === 'draft' ? 'Publish' : 'Move to Draft'}
                      >
                        {v.visibility === 'draft' ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteVideo(v.id)}
                        aria-label={`Delete ${v.title}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-[var(--hp-muted)] hover:text-red-300"
                        title="Delete video"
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
