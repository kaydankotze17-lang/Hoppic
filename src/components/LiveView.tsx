/**
 * @file src/components/LiveView.tsx
 * @description HopPic LIVE (Private Beta) — peer-to-peer WebRTC + adaptive frame relay
 * livestreaming with camera/mic controls, live chat, viewer counts, reactions, share links,
 * and host/moderator moderation controls.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Ban,
  Camera,
  CameraOff,
  Check,
  Eye,
  Flag,
  Heart,
  Loader2,
  Mic,
  MicOff,
  Radio,
  RefreshCw,
  Send,
  Share2,
  ShieldAlert,
  SwitchCamera,
  Trash2,
  Users,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { playLivePopSound } from '../lib/soundFx';
import { copyTextToClipboard, getSavedPublicShareOrigin } from '../lib/share';
import { canPerformModerationEnforcement } from '../shared/security';
import { buildHopPicShareUrl } from '../shared/shareUrl';
import type {
  LiveCommentRecord,
  LiveStreamRecord,
  PrivateAccountDetails,
} from '../shared/types';
import { formatCommentDateTime } from '../shared/videoPlayback';
import { CustomSelect } from './ui/CustomSelect';
import { ToggleSwitch } from './ui/ToggleSwitch';

interface LiveViewProps {
  currentUser: PrivateAccountDetails | null;
  initialStreamId: string | null;
  publicShareOrigin: string | null;
  onClearInitialStreamId: () => void;
  onRequireAuth: () => void;
  onOpenCreatorProfile: (creatorId: string) => void;
  onReportStream: (target: { targetType: 'livestream'; targetId: string; targetLabel: string }) => void;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

const LIVE_CATEGORIES = [
  'Creative Edits',
  'Anime & AMV',
  'Gaming',
  'Music & Beats',
  'Tutorial / Breakdown',
  'Just Chatting',
];

export const LiveView: React.FC<LiveViewProps> = ({
  currentUser,
  initialStreamId,
  publicShareOrigin,
  onClearInitialStreamId,
  onRequireAuth,
  onOpenCreatorProfile,
  onReportStream,
}) => {
  const [streams, setStreams] = useState<LiveStreamRecord[]>([]);
  const [loadingStreams, setLoadingStreams] = useState(true);
  const [eligibility, setEligibility] = useState<{
    betaMode: boolean;
    eligible: boolean;
    reason: string;
    notice?: string;
    followersCount?: number;
    requiredFollowers?: number;
    uploadsCount?: number;
    requiredUploads?: number;
  } | null>(null);
  const [floatingHearts, setFloatingHearts] = useState<Array<{ id: number; left: number }>>([]);
  const [purgingAll, setPurgingAll] = useState(false);

  const [mode, setMode] = useState<'discover' | 'broadcast' | 'watch'>('discover');
  const [activeStream, setActiveStream] = useState<LiveStreamRecord | null>(null);
  const [comments, setComments] = useState<LiveCommentRecord[]>([]);
  const [commentDraft, setCommentDraft] = useState('');
  const [sendingComment, setSendingComment] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Broadcaster Setup & Devices
  const [streamTitle, setStreamTitle] = useState('');
  const [streamCategory, setStreamCategory] = useState('Creative Edits');
  const [streamVisibility, setStreamVisibility] = useState<'public' | 'followers' | 'beta_private'>('public');
  const [allowComments, setAllowComments] = useState(true);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedVideoId, setSelectedVideoId] = useState('');
  const [selectedAudioId, setSelectedAudioId] = useState('');
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [startingLive, setStartingLive] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);

  // Viewer Playback State
  const [viewerMuted, setViewerMuted] = useState(true);
  const [remoteWebRtcActive, setRemoteWebRtcActive] = useState(false);
  const [relayFrameUrl, setRelayFrameUrl] = useState<string | null>(null);
  const [viewerKey, setViewerKey] = useState<string | null>(null);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const hostPeersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const viewerPeerRef = useRef<RTCPeerConnection | null>(null);
  const lastSeqRef = useRef<number>(0);

  const stopBroadcastMedia = useCallback(() => {
    for (const pc of hostPeersRef.current.values()) {
      try {
        pc.close();
      } catch {
        // ignore
      }
    }
    hostPeersRef.current.clear();
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
    setLocalStream(null);
    setCameraReady(false);
  }, []);

  // Dedicated effect attaches live camera stream after React mounts the <video> element
  useEffect(() => {
    const el = localVideoRef.current;
    if (!el) return;
    if (localStream && localStream.getVideoTracks().length > 0) {
      el.srcObject = localStream;
      el.muted = true;
      el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [localStream, cameraReady, mode]);

  const closeViewerConnection = useCallback(() => {
    if (viewerPeerRef.current) {
      try {
        viewerPeerRef.current.close();
      } catch {
        // ignore
      }
      viewerPeerRef.current = null;
    }
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }
    setRemoteWebRtcActive(false);
    setRelayFrameUrl(null);
  }, []);

  const refreshStreams = useCallback(async () => {
    try {
      const [streamsRes, eligRes] = await Promise.all([
        apiRequest<{ streams: LiveStreamRecord[] }>('/api/live/streams'),
        apiRequest<{
          betaMode: boolean;
          eligible: boolean;
          reason: string;
          notice?: string;
          followersCount?: number;
          requiredFollowers?: number;
          uploadsCount?: number;
          requiredUploads?: number;
        }>('/api/live/eligibility'),
      ]);
      setStreams(Array.isArray(streamsRes.streams) ? streamsRes.streams : []);
      setEligibility(eligRes);
    } catch {
      // handled cleanly
    } finally {
      setLoadingStreams(false);
    }
  }, []);

  useEffect(() => {
    void refreshStreams();
  }, [refreshStreams, currentUser?.id]);

  // Cleanup everything cleanly on unmount
  useEffect(() => {
    return () => {
      stopBroadcastMedia();
      closeViewerConnection();
    };
  }, [stopBroadcastMedia, closeViewerConnection]);

  async function refreshMediaDevicesList() {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      setVideoDevices(devices.filter((d) => d.kind === 'videoinput'));
      setAudioDevices(devices.filter((d) => d.kind === 'audioinput'));
    } catch {
      // ignore
    }
  }

  async function initCameraPreview(overrideFacing?: 'user' | 'environment') {
    setError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError('Camera & microphone capture is unavailable in this browser.');
      return null;
    }
    try {
      stopBroadcastMedia();
      const targetFacing = overrideFacing || facingMode;
      const constraints: MediaStreamConstraints = {
        video: selectedVideoId
          ? { deviceId: { exact: selectedVideoId }, width: { ideal: 720 }, height: { ideal: 1280 } }
          : { facingMode: targetFacing, width: { ideal: 720 }, height: { ideal: 1280 } },
        audio: selectedAudioId ? { deviceId: { exact: selectedAudioId } } : true,
      };
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
      } catch {
        const videoOnly = await navigator.mediaDevices
          .getUserMedia({ video: { facingMode: { ideal: targetFacing } }, audio: false })
          .catch(() => navigator.mediaDevices.getUserMedia({ video: true, audio: false }));
        const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: true, video: false }).catch(() => null);
        if (audioOnly) audioOnly.getAudioTracks().forEach((t) => videoOnly.addTrack(t));
        stream = videoOnly;
      }
      localStreamRef.current = stream;
      setLocalStream(new MediaStream(stream.getTracks()));
      setCameraReady(true);
      await refreshMediaDevicesList();
      return stream;
    } catch {
      setError('Camera or microphone permission denied. Enable permissions to broadcast LIVE.');
      return null;
    }
  }

  function toggleMic() {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextMuted = !micMuted;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setMicMuted(nextMuted);
  }

  function toggleCam() {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextOff = !camOff;
    stream.getVideoTracks().forEach((t) => {
      t.enabled = !nextOff;
    });
    setCamOff(nextOff);
  }

  async function handleGoLive(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!streamTitle.trim()) {
      setError('Enter a LIVE stream title first.');
      return;
    }
    setStartingLive(true);
    setError(null);
    try {
      let media = localStreamRef.current;
      if (!media) {
        media = await initCameraPreview();
      }

      // Grab quick snapshot thumbnail from camera if available
      let thumbnailUrl = '';
      if (localVideoRef.current && localVideoRef.current.videoWidth > 0) {
        try {
          const c = document.createElement('canvas');
          c.width = 360;
          c.height = 640;
          const ctx = c.getContext('2d');
          if (ctx) {
            ctx.drawImage(localVideoRef.current, 0, 0, c.width, c.height);
            thumbnailUrl = c.toDataURL('image/jpeg', 0.65);
          }
        } catch {
          // ignore snapshot error
        }
      }

      const res = await apiRequest<{ stream: LiveStreamRecord }>('/api/live/streams', {
        method: 'POST',
        body: JSON.stringify({
          title: streamTitle.trim(),
          category: streamCategory,
          visibility: streamVisibility,
          allowComments,
          thumbnailUrl,
        }),
      });
      lastSeqRef.current = 0;
      setActiveStream(res.stream);
      setComments([]);
      setMode('broadcast');
      await refreshStreams();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start HopPic LIVE beta.');
    } finally {
      setStartingLive(false);
    }
  }

  const joinStreamAsViewer = useCallback(
    async (stream: LiveStreamRecord) => {
      setError(null);
      closeViewerConnection();
      try {
        const res = await apiRequest<{ stream: LiveStreamRecord; viewerKey: string }>(
          `/api/live/streams/${stream.id}/join`,
          { method: 'POST' },
        );
        lastSeqRef.current = 0;
        setActiveStream(res.stream);
        setViewerKey(res.viewerKey);
        setMode('watch');

        const cRes = await apiRequest<{ comments: LiveCommentRecord[] }>(
          `/api/live/streams/${stream.id}/comments`,
        );
        setComments(Array.isArray(cRes.comments) ? cRes.comments : []);

        // Announce presence to broadcaster for optional WebRTC peer upgrade
        apiRequest(`/api/live/streams/${stream.id}/signal`, {
          method: 'POST',
          body: JSON.stringify({
            kind: 'viewer_hello',
            viewerKey: res.viewerKey,
            targetUserId: stream.hostUserId,
          }),
        }).catch(() => {});
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to join livestream.');
      }
    },
    [closeViewerConnection],
  );

  // Auto-open deep-linked ?live= stream
  useEffect(() => {
    if (!initialStreamId || loadingStreams) return;
    const match = streams.find((s) => s.id === initialStreamId);
    if (match) {
      void joinStreamAsViewer(match);
    } else {
      setError('That HopPic LIVE stream has ended or is private.');
    }
    onClearInitialStreamId();
  }, [initialStreamId, loadingStreams, streams, joinStreamAsViewer, onClearInitialStreamId]);

  // Host broadcast loop: heartbeat + compressed frame relay + WebRTC offer handshake
  useEffect(() => {
    if (mode !== 'broadcast' || !activeStream || activeStream.status !== 'live') return;
    const streamId = activeStream.id;

    const heartbeatTimer = window.setInterval(() => {
      apiRequest<{ viewerCount: number; likesCount: number }>(`/api/live/streams/${streamId}/heartbeat`, {
        method: 'POST',
      })
        .then((res) => {
          setActiveStream((prev) =>
            prev ? { ...prev, viewerCount: res.viewerCount, likesCount: res.likesCount } : prev,
          );
        })
        .catch(() => {});
    }, 15_000);

    // Low-bandwidth canvas relay (so Workers/strict NAT viewers always see live video)
    const frameTimer = window.setInterval(() => {
      const vid = localVideoRef.current;
      if (!vid || vid.readyState < 2 || camOff) return;
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 540;
        canvas.height = 960;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
        const frameDataUrl = canvas.toDataURL('image/jpeg', 0.78);
        apiRequest(`/api/live/streams/${streamId}/signal`, {
          method: 'POST',
          body: JSON.stringify({ frameDataUrl }),
        }).catch(() => {});
      } catch {
        // ignore frame encode error
      }
    }, 1400);

    // Poll viewer signals & comments smoothly
    const syncTimer = window.setInterval(async () => {
      try {
        const [sigRes, cRes] = await Promise.all([
          apiRequest<{
            latestSeq: number;
            signals: Array<{
              seq: number;
              fromUserId: string;
              kind: string;
              data: unknown;
            }>;
          }>(`/api/live/streams/${streamId}/signal?afterSeq=${lastSeqRef.current}`),
          apiRequest<{ comments: LiveCommentRecord[]; stream: LiveStreamRecord }>(
            `/api/live/streams/${streamId}/comments`,
          ),
        ]);
        lastSeqRef.current = Math.max(lastSeqRef.current, sigRes.latestSeq || 0);
        setComments(Array.isArray(cRes.comments) ? cRes.comments : []);
        if (cRes.stream) setActiveStream(cRes.stream);

        for (const sig of sigRes.signals || []) {
          if (sig.kind === 'viewer_hello' && localStreamRef.current && typeof RTCPeerConnection !== 'undefined') {
            if (hostPeersRef.current.has(sig.fromUserId)) continue;
            const pc = new RTCPeerConnection(RTC_CONFIG);
            hostPeersRef.current.set(sig.fromUserId, pc);
            localStreamRef.current.getTracks().forEach((track) => {
              pc.addTrack(track, localStreamRef.current!);
            });
            pc.onicecandidate = (ev) => {
              if (ev.candidate) {
                apiRequest(`/api/live/streams/${streamId}/signal`, {
                  method: 'POST',
                  body: JSON.stringify({
                    kind: 'ice',
                    targetUserId: sig.fromUserId,
                    data: ev.candidate.toJSON(),
                  }),
                }).catch(() => {});
              }
            };
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            await apiRequest(`/api/live/streams/${streamId}/signal`, {
              method: 'POST',
              body: JSON.stringify({
                kind: 'offer',
                targetUserId: sig.fromUserId,
                data: offer,
              }),
            });
          } else if (sig.kind === 'answer' && sig.data) {
            const pc = hostPeersRef.current.get(sig.fromUserId);
            if (pc && !pc.currentRemoteDescription) {
              await pc.setRemoteDescription(new RTCSessionDescription(sig.data as RTCSessionDescriptionInit));
            }
          } else if (sig.kind === 'ice' && sig.data) {
            const pc = hostPeersRef.current.get(sig.fromUserId);
            if (pc) {
              await pc.addIceCandidate(new RTCIceCandidate(sig.data as RTCIceCandidateInit)).catch(() => {});
            }
          }
        }
      } catch {
        // ignore transient poll error
      }
    }, 1800);

    return () => {
      window.clearInterval(heartbeatTimer);
      window.clearInterval(frameTimer);
      window.clearInterval(syncTimer);
    };
  }, [mode, activeStream?.id, activeStream?.status, camOff]);

  // Viewer playback loop: WebRTC offer/ICE negotiation + frame-relay & comments updates
  useEffect(() => {
    if (mode !== 'watch' || !activeStream) return;
    const streamId = activeStream.id;
    const vKey = viewerKey || currentUser?.id || '';

    const syncTimer = window.setInterval(async () => {
      try {
        const [sigRes, cRes] = await Promise.all([
          apiRequest<{
            latestSeq: number;
            latestFrame: { dataUrl: string; seq: number } | null;
            signals: Array<{
              seq: number;
              fromUserId: string;
              kind: string;
              data: unknown;
            }>;
          }>(
            `/api/live/streams/${streamId}/signal?afterSeq=${lastSeqRef.current}&viewerKey=${encodeURIComponent(vKey)}`,
          ),
          apiRequest<{ comments: LiveCommentRecord[]; stream: LiveStreamRecord }>(
            `/api/live/streams/${streamId}/comments`,
          ),
        ]);
        lastSeqRef.current = Math.max(lastSeqRef.current, sigRes.latestSeq || 0);
        if (sigRes.latestFrame?.dataUrl) {
          setRelayFrameUrl(sigRes.latestFrame.dataUrl);
        }
        setComments(Array.isArray(cRes.comments) ? cRes.comments : []);
        if (cRes.stream) {
          setActiveStream(cRes.stream);
        }

        for (const sig of sigRes.signals || []) {
          if (sig.kind === 'offer' && sig.data && typeof RTCPeerConnection !== 'undefined') {
            if (viewerPeerRef.current) viewerPeerRef.current.close();
            const pc = new RTCPeerConnection(RTC_CONFIG);
            viewerPeerRef.current = pc;
            pc.ontrack = (ev) => {
              const stream = ev.streams?.[0];
              if (stream && remoteVideoRef.current) {
                remoteVideoRef.current.srcObject = stream;
                remoteVideoRef.current.play().catch(() => {});
                setRemoteWebRtcActive(true);
              }
            };
            pc.onicecandidate = (ev) => {
              if (ev.candidate) {
                apiRequest(`/api/live/streams/${streamId}/signal`, {
                  method: 'POST',
                  body: JSON.stringify({
                    kind: 'ice',
                    viewerKey: vKey,
                    targetUserId: sig.fromUserId,
                    data: ev.candidate.toJSON(),
                  }),
                }).catch(() => {});
              }
            };
            await pc.setRemoteDescription(new RTCSessionDescription(sig.data as RTCSessionDescriptionInit));
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await apiRequest(`/api/live/streams/${streamId}/signal`, {
              method: 'POST',
              body: JSON.stringify({
                kind: 'answer',
                viewerKey: vKey,
                targetUserId: sig.fromUserId,
                data: answer,
              }),
            });
          } else if (sig.kind === 'ice' && sig.data && viewerPeerRef.current) {
            await viewerPeerRef.current
              .addIceCandidate(new RTCIceCandidate(sig.data as RTCIceCandidateInit))
              .catch(() => {});
          }
        }
      } catch {
        // stream ended or unreachable
      }
    }, 1500);

    return () => {
      window.clearInterval(syncTimer);
    };
  }, [mode, activeStream?.id, viewerKey, currentUser?.id]);

  async function handleEndBroadcast() {
    if (!activeStream) return;
    try {
      await apiRequest(`/api/live/streams/${activeStream.id}/end`, { method: 'POST' });
    } catch {
      // ignore
    }
    stopBroadcastMedia();
    setActiveStream(null);
    setMode('discover');
    await refreshStreams();
  }

  async function handleLeaveStream() {
    if (activeStream) {
      apiRequest(`/api/live/streams/${activeStream.id}/leave`, { method: 'POST' }).catch(() => {});
    }
    closeViewerConnection();
    setActiveStream(null);
    setMode('discover');
    await refreshStreams();
  }

  async function handleSendLiveComment(e: React.FormEvent) {
    e.preventDefault();
    if (!activeStream || !commentDraft.trim() || sendingComment) return;
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setSendingComment(true);
    setError(null);
    try {
      const res = await apiRequest<{ comment: LiveCommentRecord }>(
        `/api/live/streams/${activeStream.id}/comments`,
        {
          method: 'POST',
          body: JSON.stringify({ body: commentDraft.trim() }),
        },
      );
      setComments((prev) => [...prev, res.comment]);
      setCommentDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send live chat message.');
    } finally {
      setSendingComment(false);
    }
  }

  async function handleSendReaction() {
    if (!activeStream) return;
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const id = Date.now() + Math.random();
    setFloatingHearts((prev) => [...prev.slice(-10), { id, left: 68 + Math.random() * 20 }]);
    playLivePopSound();
    window.setTimeout(() => {
      setFloatingHearts((prev) => prev.filter((h) => h.id !== id));
    }, 1500);
    try {
      const res = await apiRequest<{ likesCount: number }>(
        `/api/live/streams/${activeStream.id}/react`,
        { method: 'POST' },
      );
      setActiveStream((prev) => (prev ? { ...prev, likesCount: res.likesCount } : prev));
    } catch {
      // ignore
    }
  }

  async function handlePurgeAllStreams() {
    setPurgingAll(true);
    try {
      await apiRequest('/api/live/streams/purge-all', { method: 'DELETE' });
      await refreshStreams();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not clear streams.');
    } finally {
      setPurgingAll(false);
    }
  }

  async function handleDeleteComment(commentId: string) {
    try {
      await apiRequest(`/api/live/comments/${commentId}`, { method: 'DELETE' });
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    } catch {
      // ignore
    }
  }

  async function handleBanUser(targetUserId: string) {
    if (!activeStream) return;
    try {
      await apiRequest(`/api/live/streams/${activeStream.id}/ban`, {
        method: 'POST',
        body: JSON.stringify({ userId: targetUserId }),
      });
      setComments((prev) => prev.filter((c) => c.authorId !== targetUserId));
    } catch {
      // ignore
    }
  }

  async function handleBlockCreator(creatorId: string) {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    try {
      await apiRequest(`/api/users/${creatorId}/block`, { method: 'POST' });
      await handleLeaveStream();
    } catch {
      // ignore
    }
  }

  async function handleShareStream(stream: LiveStreamRecord) {
    const shareUrl = buildHopPicShareUrl(
      { liveId: stream.id },
      {
        currentOrigin: typeof window !== 'undefined' ? window.location.origin : null,
        configuredPublicUrl: publicShareOrigin,
        savedShareOrigin: getSavedPublicShareOrigin(),
      },
    );
    await copyTextToClipboard(shareUrl);
    setCopiedId(stream.id);
    setTimeout(() => setCopiedId((cur) => (cur === stream.id ? null : cur)), 2500);
  }

  const isHostOrMod =
    Boolean(currentUser && activeStream) &&
    (activeStream!.hostUserId === currentUser!.id ||
      activeStream!.moderatorIds.includes(currentUser!.id) ||
      canPerformModerationEnforcement(currentUser!.role));

  // LIVE ROOM VIEW (HOST BROADCAST OR VIEWER STREAM)
  if ((mode === 'broadcast' || mode === 'watch') && activeStream) {
    const isHost = mode === 'broadcast';
    return (
      <div className="mx-auto max-w-6xl px-4 pt-4 pb-24 lg:px-8 lg:py-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--hp-brand)]/40 bg-[var(--hp-brand-soft)] px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-[var(--hp-text)]">
            <Radio className="h-4 w-4 animate-pulse text-rose-500" />
            <span className="font-bold">HopPic LIVE · Private Beta</span>
            <span className="hidden text-[var(--hp-muted)] sm:inline">
              · WebRTC peer-to-peer + adaptive frame relay testing
            </span>
          </div>
          {isHost ? (
            <button
              type="button"
              onClick={() => void handleEndBroadcast()}
              className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
            >
              End LIVE Stream
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleLeaveStream()}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 py-1.5 text-xs font-semibold"
            >
              <X className="h-3.5 w-3.5" />
              Leave Stream
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Video Stage */}
          <div className="space-y-3 lg:col-span-7">
            <div className="relative aspect-[9/16] max-h-[72dvh] w-full overflow-hidden rounded-2xl border border-[var(--hp-border)] bg-black">
              {isHost ? (
                <video
                  ref={localVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className={`h-full w-full object-cover ${facingMode === 'user' ? '-scale-x-100' : ''}`}
                />
              ) : (
                <>
                  <video
                    ref={remoteVideoRef}
                    autoPlay
                    muted={viewerMuted}
                    playsInline
                    className={`h-full w-full object-cover ${remoteWebRtcActive ? 'block' : 'hidden'}`}
                  />
                  {!remoteWebRtcActive &&
                    (relayFrameUrl ? (
                      <img
                        src={relayFrameUrl}
                        alt={activeStream.title}
                        className="h-full w-full object-cover"
                      />
                    ) : activeStream.thumbnailUrl ? (
                      <img
                        src={activeStream.thumbnailUrl}
                        alt={activeStream.title}
                        className="h-full w-full object-cover opacity-80"
                      />
                    ) : (
                      <div className="flex h-full flex-col items-center justify-center p-6 text-center text-white/75">
                        <Loader2 className="mb-2 h-8 w-8 animate-spin" />
                        <p className="text-sm font-medium">Connecting to @{activeStream.hostUsername}...</p>
                      </div>
                    ))}
                </>
              )}

              {/* Top Overlay HUD */}
              <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onOpenCreatorProfile(activeStream.hostUserId)}
                  className="pointer-events-auto flex items-center gap-2 rounded-full bg-black/65 px-3 py-1.5 text-left text-xs text-white backdrop-blur-sm"
                >
                  <span className="h-2 w-2 rounded-full bg-rose-500" />
                  <span className="font-semibold">@{activeStream.hostUsername}</span>
                  <span className="text-white/70">· {activeStream.category}</span>
                </button>

                <div className="flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-1 font-mono-nums text-xs font-semibold text-white backdrop-blur-sm">
                    <Eye className="h-3.5 w-3.5" />
                    {activeStream.viewerCount}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-600/85 px-2.5 py-1 font-mono-nums text-xs font-semibold text-white">
                    <Heart className="h-3.5 w-3.5 fill-current" />
                    {activeStream.likesCount}
                  </span>
                </div>
              </div>

              {/* Floating Heart Bursts */}
              <div className="pointer-events-none absolute inset-0 overflow-hidden">
                {floatingHearts.map((h) => (
                  <div
                    key={h.id}
                    className="hp-heart-float absolute bottom-20 text-rose-500 drop-shadow-[0_2px_8px_rgba(244,63,94,0.8)]"
                    style={{ left: `${h.left}%` }}
                  >
                    <Heart className="h-7 w-7 fill-current" />
                  </div>
                ))}
              </div>

              {/* Bottom Controls Overlay */}
              <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
                <div className="rounded-lg bg-black/65 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm">
                  {activeStream.title}
                </div>

                {isHost ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={toggleMic}
                      aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-black/75 text-white hover:bg-black"
                    >
                      {micMuted ? <MicOff className="h-4 w-4 text-rose-400" /> : <Mic className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={toggleCam}
                      aria-label={camOff ? 'Turn camera on' : 'Turn camera off'}
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-black/75 text-white hover:bg-black"
                    >
                      {camOff ? <CameraOff className="h-4 w-4 text-rose-400" /> : <Camera className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const nextFacing = facingMode === 'user' ? 'environment' : 'user';
                        setFacingMode(nextFacing);
                        void initCameraPreview(nextFacing);
                      }}
                      aria-label="Switch camera"
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-black/75 text-white hover:bg-black"
                    >
                      <SwitchCamera className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setViewerMuted((m) => !m)}
                      aria-label={viewerMuted ? 'Unmute stream' : 'Mute stream'}
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-black/75 text-white"
                    >
                      {viewerMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSendReaction()}
                      aria-label="Send heart reaction"
                      className="flex h-10 items-center gap-1 rounded-full bg-rose-600 px-3.5 text-xs font-semibold text-white"
                    >
                      <Heart className="h-4 w-4 fill-current" />
                      <span>Like</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Stream Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] px-4 py-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleShareStream(activeStream)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 font-medium"
                >
                  {copiedId === activeStream.id ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Share2 className="h-3.5 w-3.5" />}
                  <span>{copiedId === activeStream.id ? 'Link Copied' : 'Share LIVE'}</span>
                </button>
                {!isHost && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        onReportStream({
                          targetType: 'livestream',
                          targetId: activeStream.id,
                          targetLabel: `LIVE "${activeStream.title}" by @${activeStream.hostUsername}`,
                        })
                      }
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 font-medium text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
                    >
                      <Flag className="h-3.5 w-3.5" />
                      <span>Report</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleBlockCreator(activeStream.hostUserId)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 font-medium text-[var(--hp-danger-text)]"
                    >
                      <Ban className="h-3.5 w-3.5" />
                      <span>Block Creator</span>
                    </button>
                  </>
                )}
              </div>
              <span className="text-[var(--hp-muted)]">
                Started {formatCommentDateTime(activeStream.startedAt)}
              </span>
            </div>
          </div>

          {/* Live Chat & Moderation Panel */}
          <div className="flex h-[540px] flex-col rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] lg:col-span-5 lg:h-[72dvh]">
            <div className="flex items-center justify-between border-b border-[var(--hp-border)] px-4 py-3">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Users className="h-4 w-4 text-[var(--hp-brand)]" />
                <span>LIVE Chat</span>
              </div>
              <span className="text-[11px] text-[var(--hp-muted)]">
                {activeStream.allowComments ? `${comments.length} messages` : 'Comments muted by host'}
              </span>
            </div>

            <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-4">
              {activeStream.status === 'ended' && (
                <div className="rounded-lg border border-[var(--hp-warn-border)] bg-[var(--hp-warn-bg)] px-3 py-2 text-xs text-[var(--hp-warn-text)]">
                  The host has ended this HopPic LIVE session.
                </div>
              )}
              {comments.length === 0 ? (
                <p className="py-8 text-center text-xs text-[var(--hp-muted)]">
                  No live chat messages yet. Say hello!
                </p>
              ) : (
                comments.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-start justify-between gap-2 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[var(--hp-brand)]">@{c.authorUsername}</span>
                        <span className="text-[10px] text-[var(--hp-muted)]">
                          {formatCommentDateTime(c.createdAt)}
                        </span>
                      </div>
                      <p className="mt-0.5 break-words text-[var(--hp-text)]">{c.body}</p>
                    </div>
                    {isHostOrMod && c.authorId !== currentUser?.id && (
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleDeleteComment(c.id)}
                          title="Delete live comment"
                          className="rounded p-1 text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleBanUser(c.authorId)}
                          title="Ban viewer from stream"
                          className="rounded p-1 text-[var(--hp-danger-text)] hover:opacity-80"
                        >
                          <Ban className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {error && (
              <div className="mx-3 mb-2 rounded-lg border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-3 py-1.5 text-xs text-[var(--hp-danger-text)]">
                {error}
              </div>
            )}

            {activeStream.allowComments && activeStream.status === 'live' && (
              <form
                onSubmit={(e) => void handleSendLiveComment(e)}
                className="flex items-center gap-2 border-t border-[var(--hp-border)] p-3"
              >
                <input
                  type="text"
                  maxLength={280}
                  value={commentDraft}
                  onChange={(e) => setCommentDraft(e.target.value)}
                  placeholder={currentUser ? 'Comment live...' : 'Sign in to comment live'}
                  className="min-h-[40px] flex-1 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs"
                />
                <button
                  type="submit"
                  disabled={sendingComment || !commentDraft.trim()}
                  className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--hp-accent)] text-[var(--hp-accent-text)] disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  // DISCOVERY + BROADCAST SETUP HUB
  return (
    <div className="mx-auto max-w-6xl px-4 pt-5 pb-24 lg:px-8 lg:py-8">
      {/* Private Testing Beta Banner */}
      <div className="mb-6 rounded-2xl border border-[var(--hp-brand)]/40 bg-[var(--hp-brand-soft)] p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-rose-400">
              <Radio className="h-4 w-4 animate-pulse" />
              <span>HopPic LIVE</span>
            </div>
            <h1 className="mt-1 text-xl font-bold text-[var(--hp-text)]">
              Live Streams &amp; Creator Broadcast Studio
            </h1>
            <p className="mt-1 max-w-2xl text-xs text-[var(--hp-muted)]">
              {eligibility?.notice ||
                'HopPic LIVE uses crisp real-time WebRTC video. Ended streams and their chat are permanently deleted automatically.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {currentUser && canPerformModerationEnforcement(currentUser.role) && streams.length > 0 && (
              <button
                type="button"
                disabled={purgingAll}
                onClick={() => void handlePurgeAllStreams()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 text-xs font-semibold text-rose-300 hover:bg-rose-500/25"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{purgingAll ? 'Clearing…' : 'Purge All Streams'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setLoadingStreams(true);
                void refreshStreams();
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-xs font-semibold"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh Live</span>
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-4 py-3 text-xs text-[var(--hp-danger-text)]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Active Streams List */}
        <section className="space-y-4 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Active Livestreams</h2>
            <span className="font-mono-nums text-xs text-[var(--hp-muted)]">
              {streams.length} live now
            </span>
          </div>

          {loadingStreams ? (
            <div className="flex items-center justify-center rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-10 text-xs text-[var(--hp-muted)]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              <span>Checking active HopPic LIVE streams...</span>
            </div>
          ) : streams.length === 0 ? (
            <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-8 text-center">
              <Video className="mx-auto h-9 w-9 text-[var(--hp-muted)]" />
              <div className="mt-3 text-sm font-semibold text-[var(--hp-text)]">
                No Creators Live Right Now
              </div>
              <p className="mt-1 text-xs text-[var(--hp-muted)]">
                Creators with 100+ followers or 5+ uploads can start a live broadcast on the right.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {streams.map((stream) => (
                <div
                  key={stream.id}
                  className="overflow-hidden rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)]"
                >
                  <div className="relative aspect-video bg-black">
                    {stream.thumbnailUrl ? (
                      <img
                        src={stream.thumbnailUrl}
                        alt={stream.title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-white/60">
                        <Radio className="h-8 w-8" />
                      </div>
                    )}
                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      <span className="rounded bg-rose-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                        LIVE
                      </span>
                      <span className="rounded bg-black/70 px-2 py-0.5 font-mono-nums text-[10px] text-white">
                        {stream.viewerCount} watching
                      </span>
                    </div>
                  </div>
                  <div className="p-4">
                    <div className="text-sm font-semibold text-[var(--hp-text)] truncate">
                      {stream.title}
                    </div>
                    <div className="mt-1 flex items-center justify-between text-xs text-[var(--hp-muted)]">
                      <span>@{stream.hostUsername}</span>
                      <span>{stream.category}</span>
                    </div>
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        onClick={() => void joinStreamAsViewer(stream)}
                        className="flex-1 min-h-[38px] rounded-xl bg-[var(--hp-accent)] text-xs font-semibold text-[var(--hp-accent-text)]"
                      >
                        Watch Stream
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleShareStream(stream)}
                        aria-label="Share stream link"
                        className="flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)]"
                      >
                        {copiedId === stream.id ? (
                          <Check className="h-4 w-4 text-emerald-400" />
                        ) : (
                          <Share2 className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Go LIVE Setup Card */}
        <section className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 lg:col-span-5">
          <h2 className="text-base font-semibold text-[var(--hp-text)]">Go LIVE Studio</h2>
          {!currentUser ? (
            <div className="mt-4 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-5 text-center">
              <p className="text-xs text-[var(--hp-muted)]">
                Sign in to go live. Broadcasting requires 100 followers or 5 uploaded videos.
              </p>
              <button
                type="button"
                onClick={onRequireAuth}
                className="mt-4 min-h-[42px] rounded-xl bg-[var(--hp-accent)] px-5 text-xs font-semibold text-[var(--hp-accent-text)]"
              >
                Sign In
              </button>
            </div>
          ) : eligibility && !eligibility.eligible ? (
            <div className="mt-4 space-y-3 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 text-xs">
              <div className="flex items-start gap-2 text-[var(--hp-text)]">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <div>
                  <div className="font-bold">Go-LIVE Requirements</div>
                  <p className="mt-1 text-[var(--hp-muted)]">{eligibility.reason}</p>
                </div>
              </div>
              <div className="space-y-2.5 pt-1">
                <div>
                  <div className="mb-1 flex justify-between text-[11px] font-semibold">
                    <span className="text-[var(--hp-muted)]">Followers</span>
                    <span className="text-[var(--hp-text)]">
                      {eligibility.followersCount ?? 0} / {eligibility.requiredFollowers ?? 100}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[var(--hp-surface)]">
                    <div
                      className="h-full rounded-full bg-[var(--hp-accent)] transition-all"
                      style={{
                        width: `${Math.min(100, ((eligibility.followersCount ?? 0) / (eligibility.requiredFollowers ?? 100)) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-[11px] font-semibold">
                    <span className="text-[var(--hp-muted)]">OR Uploaded Videos</span>
                    <span className="text-[var(--hp-text)]">
                      {eligibility.uploadsCount ?? 0} / {eligibility.requiredUploads ?? 5}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[var(--hp-surface)]">
                    <div
                      className="h-full rounded-full bg-emerald-400 transition-all"
                      style={{
                        width: `${Math.min(100, ((eligibility.uploadsCount ?? 0) / (eligibility.requiredUploads ?? 5)) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleGoLive(e)} className="mt-4 space-y-3.5">
              {/* Camera Preview */}
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-[var(--hp-border)] bg-black">
                {cameraReady ? (
                  <video
                    ref={localVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className={`h-full w-full object-cover ${facingMode === 'user' ? '-scale-x-100' : ''}`}
                  />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center p-4 text-center text-xs text-white/70">
                    <Camera className="mb-2 h-7 w-7 opacity-75" />
                    <span>Preview your camera &amp; mic before going LIVE</span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void initCameraPreview()}
                  className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs font-medium"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>{cameraReady ? 'Restart Camera' : 'Test Camera & Mic'}</span>
                </button>
                {cameraReady && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = facingMode === 'user' ? 'environment' : 'user';
                      setFacingMode(next);
                      void initCameraPreview(next);
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs font-medium"
                  >
                    <SwitchCamera className="h-3.5 w-3.5" />
                    <span>Flip</span>
                  </button>
                )}
              </div>

              {videoDevices.length > 1 && (
                <div>
                  <label className="block text-[11px] font-medium text-[var(--hp-muted)]">
                    Camera Device
                  </label>
                  <div className="mt-1">
                    <CustomSelect
                      id="live-camera-select"
                      ariaLabel="Select camera"
                      value={selectedVideoId}
                      onChange={(val) => setSelectedVideoId(val)}
                      options={[
                        { value: '', label: 'Default Camera' },
                        ...videoDevices.map((d, i) => ({
                          value: d.deviceId,
                          label: d.label || `Camera ${i + 1}`,
                        })),
                      ]}
                    />
                  </div>
                </div>
              )}

              {audioDevices.length > 1 && (
                <div>
                  <label className="block text-[11px] font-medium text-[var(--hp-muted)]">
                    Microphone Device
                  </label>
                  <div className="mt-1">
                    <CustomSelect
                      id="live-mic-select"
                      ariaLabel="Select microphone"
                      value={selectedAudioId}
                      onChange={(val) => setSelectedAudioId(val)}
                      options={[
                        { value: '', label: 'Default Microphone' },
                        ...audioDevices.map((d, i) => ({
                          value: d.deviceId,
                          label: d.label || `Microphone ${i + 1}`,
                        })),
                      ]}
                    />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="live-title" className="block text-xs font-medium text-[var(--hp-muted)]">
                  Stream Title
                </label>
                <input
                  id="live-title"
                  type="text"
                  required
                  maxLength={90}
                  value={streamTitle}
                  onChange={(e) => setStreamTitle(e.target.value)}
                  placeholder="e.g. Live AE Edit Breakdown & Q&A"
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[var(--hp-muted)]">Category</label>
                  <div className="mt-1">
                    <CustomSelect
                      id="live-category"
                      ariaLabel="Stream category"
                      value={streamCategory}
                      onChange={setStreamCategory}
                      options={LIVE_CATEGORIES.map((c) => ({ value: c, label: c }))}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--hp-muted)]">Visibility</label>
                  <div className="mt-1">
                    <CustomSelect
                      id="live-visibility"
                      ariaLabel="Stream visibility"
                      value={streamVisibility}
                      onChange={(v) => setStreamVisibility(v as 'public' | 'followers' | 'beta_private')}
                      options={[
                        { value: 'public', label: 'Public Beta' },
                        { value: 'followers', label: 'Followers Only' },
                        { value: 'beta_private', label: 'Beta Testers Only' },
                      ]}
                    />
                  </div>
                </div>
              </div>

              <ToggleSwitch
                checked={allowComments}
                onChange={setAllowComments}
                label="Allow live chat comments"
                description="Viewers can message during the stream"
              />

              <button
                type="submit"
                disabled={startingLive}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
              >
                <Radio className="h-4 w-4" />
                <span>{startingLive ? 'Starting LIVE...' : 'Go LIVE Now'}</span>
              </button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
};
