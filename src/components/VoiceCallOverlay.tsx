/**
 * @file src/components/VoiceCallOverlay.tsx
 * @description Real WebRTC 1:1 audio/video, Incoming Call, and Community Voice Channel
 * overlay coordinated through server-side SSE signaling (/api/calls/*).
 * Styled with HopPic's midnight gradient call & VC room layouts.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  ChevronLeft,
  HeadphoneOff,
  Headphones,
  Maximize2,
  MessageCircle,
  Mic,
  MicOff,
  Monitor,
  MonitorUp,
  Music2,
  Phone,
  PhoneOff,
  Sparkles,
  UserPlus,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { isHopPicNativeApp } from '../lib/nativeApp';
import {
  HOPPIC_RINGTONES,
  getSavedRingtoneId,
  previewRingtone,
  saveRingtoneId,
  startRingtone,
  stopRingtone,
} from '../lib/ringtones';
import { copyTextToClipboard } from '../lib/share';
import type { PrivateAccountDetails } from '../shared/types';
import { DownloadAppModal } from './DownloadAppModal';

export interface ActiveCallSession {
  roomId: string;
  title: string;
  mode: 'audio' | 'video';
  kind: 'dm' | 'group';
  peerUserId?: string;
}

export interface IncomingCallInvite {
  roomId: string;
  mode: 'audio' | 'video';
  fromUserId: string;
  fromUsername: string;
  fromDisplayName: string;
  fromAvatarUrl: string;
}

interface CallParticipant {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  muted: boolean;
  cameraOn: boolean;
}

interface VoiceCallOverlayProps {
  currentUser: PrivateAccountDetails;
  activeCall: ActiveCallSession | null;
  incomingInvite: IncomingCallInvite | null;
  onAcceptInvite: (invite: IncomingCallInvite) => void;
  onDeclineInvite: (invite: IncomingCallInvite) => void;
  onLeaveCall: () => void;
  onSignalRegister?: (handler: (evt: { type: string; payload: Record<string, unknown> }) => void) => () => void;
  onOpenDmFromCall?: () => void;
}

const ICE_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

const AVATAR_RING_GRADIENTS = [
  'from-violet-400 via-fuchsia-500 to-indigo-500',
  'from-rose-400 via-pink-500 to-fuchsia-500',
  'from-indigo-400 via-violet-500 to-sky-400',
  'from-fuchsia-400 via-purple-500 to-pink-500',
  'from-sky-400 via-cyan-400 to-indigo-500',
  'from-purple-400 via-fuchsia-500 to-rose-400',
];

function getInitials(name: string): string {
  const parts = (name || '')
    .trim()
    .split(/[\s._-]+/)
    .filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (parts[0] || 'HP').slice(0, 2).toUpperCase();
}

function formatCallDuration(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const rem = safe % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(rem).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

function pickRingGradient(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash += id.charCodeAt(i);
  return AVATAR_RING_GRADIENTS[hash % AVATAR_RING_GRADIENTS.length];
}

function parseGroupTitle(rawTitle: string): { communityName: string; channelName: string } {
  const parts = rawTitle.split('·').map((s) => s.trim()).filter(Boolean);
  if (parts.length >= 2) {
    return { communityName: parts[0], channelName: parts.slice(1).join(' · ') };
  }
  return { communityName: 'VOICE CHANNEL', channelName: rawTitle || 'general-vc' };
}

export const VoiceCallOverlay: React.FC<VoiceCallOverlayProps> = ({
  currentUser,
  activeCall,
  incomingInvite,
  onAcceptInvite,
  onDeclineInvite,
  onLeaveCall,
  onSignalRegister,
  onOpenDmFromCall,
}) => {
  const [participants, setParticipants] = useState<CallParticipant[]>([]);
  const [muted, setMuted] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [ringtoneMuted, setRingtoneMuted] = useState(false);
  const [vcAlertsOn, setVcAlertsOn] = useState(true);
  const [cameraOn, setCameraOn] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [statusMsg, setStatusMsg] = useState('Connecting...');
  const [micWarning, setMicWarning] = useState<string | null>(null);
  const [studioVoiceOn, setStudioVoiceOn] = useState(true);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [durationSec, setDurationSec] = useState(0);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [ringtoneId, setRingtoneId] = useState<string>(() => getSavedRingtoneId());
  const [screenSharing, setScreenSharing] = useState(false);
  const [downloadAppModalOpen, setDownloadAppModalOpen] = useState(false);

  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const rawAudioStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRefs = useRef<Map<string, HTMLAudioElement>>(new Map());
  const activeCallRef = useRef<ActiveCallSession | null>(activeCall);
  activeCallRef.current = activeCall;

  // Auto-play looping groovy ringtone on incoming 1:1 call
  useEffect(() => {
    if (incomingInvite && !activeCall && !ringtoneMuted) {
      startRingtone(ringtoneId);
    } else {
      stopRingtone();
    }
    return () => {
      stopRingtone();
    };
  }, [incomingInvite?.roomId, Boolean(activeCall), ringtoneMuted, ringtoneId]);

  // Keep remote <audio> elements synchronized with deafened / speaker state
  useEffect(() => {
    const muteOutput = deafened || !speakerOn;
    remoteAudioRefs.current.forEach((el) => {
      el.muted = muteOutput;
    });
  }, [deafened, speakerOn, remoteStreams]);

  // Call duration timer once session is active & joined/connected
  useEffect(() => {
    if (!activeCall) {
      setDurationSec(0);
      setLatencyMs(null);
      return;
    }
    const timer = window.setInterval(() => {
      setDurationSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeCall?.roomId]);

  // Periodically sample WebRTC RTT when connected to a peer
  useEffect(() => {
    if (!activeCall) return;
    const poll = window.setInterval(async () => {
      const firstPc = peersRef.current.values().next().value as RTCPeerConnection | undefined;
      if (!firstPc || firstPc.connectionState !== 'connected') return;
      try {
        const stats = await firstPc.getStats();
        stats.forEach((report) => {
          if (report.type === 'candidate-pair' && report.state === 'succeeded' && typeof report.currentRoundTripTime === 'number') {
            setLatencyMs(Math.max(1, Math.round(report.currentRoundTripTime * 1000)));
          }
        });
      } catch {
        // ignore stats failures on unsupported WebViews
      }
    }, 4000);
    return () => window.clearInterval(poll);
  }, [activeCall?.roomId]);

  const cleanupPeer = useCallback((userId: string) => {
    const pc = peersRef.current.get(userId);
    if (pc) {
      try {
        pc.close();
      } catch {
        // ignore
      }
      peersRef.current.delete(userId);
    }
    setRemoteStreams((prev) => {
      if (!prev[userId]) return prev;
      const next = { ...prev };
      delete next[userId];
      return next;
    });
  }, []);

  const createPeerConnection = useCallback(
    (peerUserId: string, roomId: string) => {
      const existing = peersRef.current.get(peerUserId);
      if (existing) return existing;

      const pc = new RTCPeerConnection(ICE_CONFIG);
      peersRef.current.set(peerUserId, pc);

      const local = localStreamRef.current;
      if (local) {
        local.getTracks().forEach((track) => {
          pc.addTrack(track, local);
        });
      }

      pc.onicecandidate = (e) => {
        if (e.candidate) {
          void apiRequest('/api/calls/signal', {
            method: 'POST',
            body: JSON.stringify({
              roomId,
              targetUserId: peerUserId,
              kind: 'ice',
              data: e.candidate,
            }),
          }).catch(() => {});
        }
      };

      pc.ontrack = (e) => {
        const stream = e.streams[0];
        if (!stream) return;
        setRemoteStreams((prev) => ({ ...prev, [peerUserId]: stream }));
        setStatusMsg('Connected');
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          setStatusMsg('Connected');
        } else if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          cleanupPeer(peerUserId);
        }
      };

      return pc;
    },
    [cleanupPeer],
  );

  // Join room & acquire media when activeCall mounts
  useEffect(() => {
    if (!activeCall) return;
    let cancelled = false;
    const roomId = activeCall.roomId;
    const wantVideo = activeCall.mode === 'video';
    setCameraOn(wantVideo);
    setMuted(false);
    setDeafened(false);
    setSpeakerOn(true);
    setMinimized(false);
    setMicWarning(null);
    setDurationSec(0);
    setStatusMsg(activeCall.kind === 'dm' ? 'Calling...' : 'Connecting...');

    (async () => {
      try {
        if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
          const rawStream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
              channelCount: 1,
            },
            video: wantVideo,
          });
          if (cancelled) {
            rawStream.getTracks().forEach((t) => t.stop());
            return;
          }
          rawAudioStreamRef.current = rawStream;

          // Studio Mic Enhancer chain: high-pass 90Hz -> presence EQ -> compressor
          let finalStream: MediaStream = rawStream;
          try {
            const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
            if (AudioCtx && rawStream.getAudioTracks().length > 0 && studioVoiceOn) {
              const actx = new AudioCtx();
              audioCtxRef.current = actx;
              const src = actx.createMediaStreamSource(rawStream);
              const highpass = actx.createBiquadFilter();
              highpass.type = 'highpass';
              highpass.frequency.value = 90;
              const presence = actx.createBiquadFilter();
              presence.type = 'peaking';
              presence.frequency.value = 3200;
              presence.Q.value = 1.1;
              presence.gain.value = 3.5;
              const comp = actx.createDynamicsCompressor();
              comp.threshold.value = -24;
              comp.knee.value = 18;
              comp.ratio.value = 4;
              comp.attack.value = 0.005;
              comp.release.value = 0.16;
              const dest = actx.createMediaStreamDestination();
              src.connect(highpass);
              highpass.connect(presence);
              presence.connect(comp);
              comp.connect(dest);
              finalStream = new MediaStream([
                ...dest.stream.getAudioTracks(),
                ...rawStream.getVideoTracks(),
              ]);
            }
          } catch {
            finalStream = rawStream;
          }

          localStreamRef.current = finalStream;
          if (localVideoRef.current && wantVideo) {
            localVideoRef.current.srcObject = finalStream;
          }
        } else {
          setMicWarning('Listen-only mode (microphone unavailable in this browser).');
        }
      } catch {
        setMicWarning('Listen-only mode (microphone permission declined or no mic found).');
      }

      if (cancelled) return;
      try {
        const res = await apiRequest<{ participants: CallParticipant[] }>(
          `/api/calls/rooms/${encodeURIComponent(roomId)}/join`,
          {
            method: 'POST',
            body: JSON.stringify({ muted: false, cameraOn: wantVideo }),
          },
        );
        if (cancelled) return;
        setParticipants(res.participants || []);
        setStatusMsg(
          (res.participants?.length || 0) > 1
            ? 'Connected'
            : activeCall.kind === 'dm'
            ? 'Ringing...'
            : 'Connected',
        );
      } catch {
        if (!cancelled) setStatusMsg('Unable to join voice channel');
      }
    })();

    return () => {
      cancelled = true;
      void apiRequest(`/api/calls/rooms/${encodeURIComponent(roomId)}/leave`, {
        method: 'POST',
      }).catch(() => {});
      if (activeCall.kind === 'dm' && activeCall.peerUserId) {
        void apiRequest('/api/calls/end', {
          method: 'POST',
          body: JSON.stringify({ roomId, targetUserId: activeCall.peerUserId, reason: 'left' }),
        }).catch(() => {});
      }
      for (const uid of Array.from(peersRef.current.keys())) {
        cleanupPeer(uid);
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
      if (rawAudioStreamRef.current) {
        rawAudioStreamRef.current.getTracks().forEach((t) => t.stop());
        rawAudioStreamRef.current = null;
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
        screenStreamRef.current = null;
      }
      setScreenSharing(false);
      setParticipants([]);
      setRemoteStreams({});
    };
  }, [activeCall?.roomId, cleanupPeer]);

  // Listen to SSE signaling messages pushed from App.tsx
  useEffect(() => {
    if (!onSignalRegister) return;
    return onSignalRegister(async (evt) => {
      const current = activeCallRef.current;
      if (!current) return;
      const p = evt.payload;
      if (String(p.roomId || '') !== current.roomId) return;

      if (evt.type === 'voice_room_update' && Array.isArray(p.participants)) {
        setParticipants(p.participants as CallParticipant[]);
        if ((p.participants as CallParticipant[]).length > 1) {
          setStatusMsg('Connected');
        }
        return;
      }

      if (evt.type === 'call_end') {
        if (current.kind === 'dm') onLeaveCall();
        return;
      }

      if (evt.type !== 'call_signal') return;
      const kind = String(p.kind || '');
      const fromUserId = String(p.fromUserId || '');
      if (!fromUserId || fromUserId === currentUser.id) return;

      try {
        if (kind === 'peer_joined') {
          const pc = createPeerConnection(fromUserId, current.roomId);
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          await apiRequest('/api/calls/signal', {
            method: 'POST',
            body: JSON.stringify({
              roomId: current.roomId,
              targetUserId: fromUserId,
              kind: 'offer',
              data: offer,
            }),
          });
        } else if (kind === 'peer_left') {
          cleanupPeer(fromUserId);
        } else if (kind === 'offer' && p.data) {
          const pc = createPeerConnection(fromUserId, current.roomId);
          await pc.setRemoteDescription(new RTCSessionDescription(p.data as RTCSessionDescriptionInit));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await apiRequest('/api/calls/signal', {
            method: 'POST',
            body: JSON.stringify({
              roomId: current.roomId,
              targetUserId: fromUserId,
              kind: 'answer',
              data: answer,
            }),
          });
        } else if (kind === 'answer' && p.data) {
          const pc = peersRef.current.get(fromUserId);
          if (pc) {
            await pc.setRemoteDescription(new RTCSessionDescription(p.data as RTCSessionDescriptionInit));
          }
        } else if (kind === 'ice' && p.data) {
          const pc = peersRef.current.get(fromUserId);
          if (pc) {
            await pc.addIceCandidate(new RTCIceCandidate(p.data as RTCIceCandidateInit));
          }
        }
      } catch {
        // ignore transient WebRTC negotiation races
      }
    });
  }, [onSignalRegister, currentUser.id, createPeerConnection, cleanupPeer, onLeaveCall]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    const stream = localStreamRef.current;
    if (stream) {
      stream.getAudioTracks().forEach((t) => {
        t.enabled = !next;
      });
    }
    if (activeCall) {
      void apiRequest(`/api/calls/rooms/${encodeURIComponent(activeCall.roomId)}/mute`, {
        method: 'POST',
        body: JSON.stringify({ muted: next }),
      }).catch(() => {});
    }
  };

  const toggleDeafen = () => {
    const next = !deafened;
    setDeafened(next);
    if (next && !muted) {
      toggleMute();
    }
  };

  const toggleCamera = async () => {
    if (!activeCall) return;
    const next = !cameraOn;
    const stream = localStreamRef.current;
    if (next) {
      try {
        const videoStream = await navigator.mediaDevices.getUserMedia({ video: true });
        const vTrack = videoStream.getVideoTracks()[0];
        if (vTrack) {
          if (stream) stream.addTrack(vTrack);
          else localStreamRef.current = videoStream;
          if (localVideoRef.current) localVideoRef.current.srcObject = localStreamRef.current;
          for (const pc of peersRef.current.values()) {
            pc.addTrack(vTrack, localStreamRef.current!);
          }
        }
        setCameraOn(true);
      } catch {
        setMicWarning('Camera permission denied or unavailable.');
        return;
      }
    } else {
      if (stream) {
        stream.getVideoTracks().forEach((t) => {
          t.stop();
          stream.removeTrack(t);
        });
      }
      setCameraOn(false);
    }
    void apiRequest(`/api/calls/rooms/${encodeURIComponent(activeCall.roomId)}/mute`, {
      method: 'POST',
      body: JSON.stringify({ cameraOn: next }),
    }).catch(() => {});
  };

  const handleOpenMessages = () => {
    setMinimized(true);
    onOpenDmFromCall?.();
  };

  const handleInviteCopy = async () => {
    if (!activeCall) return;
    await copyTextToClipboard(window.location.href);
    setCopiedNotice(true);
    window.setTimeout(() => setCopiedNotice(false), 1800);
  };

  const cycleRingtone = () => {
    const idx = HOPPIC_RINGTONES.findIndex((r) => r.id === ringtoneId);
    const next = HOPPIC_RINGTONES[(idx + 1) % HOPPIC_RINGTONES.length];
    setRingtoneId(next.id);
    saveRingtoneId(next.id);
    if (!ringtoneMuted) {
      startRingtone(next.id);
    } else {
      previewRingtone(next.id);
    }
  };

  const toggleScreenShare = async () => {
    if (!activeCall) return;
    if (!isHopPicNativeApp()) {
      setDownloadAppModalOpen(true);
      return;
    }
    if (screenSharing) {
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      setScreenSharing(false);
      return;
    }
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      screenStreamRef.current = displayStream;
      const track = displayStream.getVideoTracks()[0];
      if (track) {
        track.onended = () => {
          setScreenSharing(false);
          screenStreamRef.current = null;
        };
        for (const pc of peersRef.current.values()) {
          pc.addTrack(track, displayStream);
        }
        if (localVideoRef.current) localVideoRef.current.srcObject = displayStream;
      }
      setScreenSharing(true);
      void apiRequest(`/api/calls/rooms/${encodeURIComponent(activeCall.roomId)}/mute`, {
        method: 'POST',
        body: JSON.stringify({ cameraOn: true }),
      }).catch(() => {});
    } catch {
      setMicWarning('Screen share was cancelled or blocked by your device.');
    }
  };

  const currentRingtoneMeta = HOPPIC_RINGTONES.find((r) => r.id === ringtoneId) || HOPPIC_RINGTONES[0];

  const groupMeta = activeCall?.kind === 'group' ? parseGroupTitle(activeCall.title) : null;
  const dmPeer = activeCall?.kind === 'dm'
    ? participants.find((p) => p.userId !== currentUser.id) || null
    : null;
  const dmRemoteStream = dmPeer ? remoteStreams[dmPeer.userId] : null;
  const dmHasRemoteVideo = Boolean(
    dmRemoteStream && dmRemoteStream.getVideoTracks().length > 0 && dmPeer?.cameraOn,
  );
  const dmDisplayName = dmPeer?.displayName || activeCall?.title || 'Friend';
  const dmAvatarUrl = dmPeer?.avatarUrl || '';
  const dmIsConnected = statusMsg === 'Connected' || Boolean(dmPeer);

  const visibleGroupParticipants: CallParticipant[] =
    participants.length > 0
      ? participants
      : [
          {
            userId: currentUser.id,
            username: currentUser.username,
            displayName: currentUser.displayName,
            avatarUrl: currentUser.avatarUrl || '',
            muted,
            cameraOn,
          },
        ];

  return (
    <>
      {/* Hidden audio playback elements for remote peers */}
      {Object.entries(remoteStreams).map(([uid, stream]) => (
        <audio
          key={`aud_${uid}`}
          autoPlay
          playsInline
          muted={deafened || !speakerOn}
          ref={(el) => {
            if (el) {
              remoteAudioRefs.current.set(uid, el);
              if (el.srcObject !== stream) el.srcObject = stream;
              el.muted = deafened || !speakerOn;
            } else {
              remoteAudioRefs.current.delete(uid);
            }
          }}
        />
      ))}

      {/* === 1. INCOMING 1:1 CALL SCREEN (Full-screen midnight radial glow) === */}
      {incomingInvite && !activeCall && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Incoming call"
          className="fixed inset-0 z-[150] flex flex-col items-center justify-between bg-[radial-gradient(ellipse_at_50%_20%,#261346_0%,#111530_45%,#050914_100%)] px-6 py-10 text-white"
        >
          {/* Top bar controls */}
          <div className="flex w-full max-w-md flex-col items-center gap-5">
            <div className="flex w-full items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setRingtoneMuted((v) => !v)}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 text-xs font-semibold text-slate-200 backdrop-blur-md transition hover:bg-white/10"
                >
                  {ringtoneMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                  <span>{ringtoneMuted ? 'Muted' : 'Ring On'}</span>
                </button>
                <button
                  type="button"
                  onClick={cycleRingtone}
                  title="Switch call ringtone"
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 text-xs font-semibold text-sky-200 backdrop-blur-md transition hover:bg-white/10"
                >
                  <Music2 className="h-3.5 w-3.5" />
                  <span className="max-w-[92px] truncate">{currentRingtoneMeta.name}</span>
                </button>
              </div>
              <span className="truncate text-[11px] font-medium text-slate-400">
                @{incomingInvite.fromUsername}
              </span>
            </div>

            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#12162e]/85 px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-100 backdrop-blur-md">
              <span className="h-2.5 w-2.5 rounded-full bg-pink-500 animate-pulse" />
              <span>Incoming {incomingInvite.mode === 'video' ? 'Video' : 'Voice'} Call</span>
            </div>
          </div>

          {/* Center pulsing avatar ring + caller identity */}
          <div className="flex flex-col items-center text-center">
            <div className="relative flex items-center justify-center">
              <div className="absolute h-64 w-64 rounded-full border border-fuchsia-500/15 bg-violet-600/5 animate-ping [animation-duration:2.6s]" />
              <div className="absolute h-48 w-48 rounded-full border border-pink-500/20 bg-fuchsia-600/10" />
              <div className="relative rounded-full bg-gradient-to-tr from-pink-500 via-fuchsia-500 to-violet-500 p-[3px] shadow-[0_0_55px_rgba(217,70,239,0.45)]">
                <div className="flex h-36 w-36 items-center justify-center overflow-hidden rounded-full bg-[#090d1b]">
                  {incomingInvite.fromAvatarUrl ? (
                    <img
                      src={incomingInvite.fromAvatarUrl}
                      alt={incomingInvite.fromDisplayName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="text-4xl font-black tracking-tight text-pink-50">
                      {getInitials(incomingInvite.fromDisplayName || incomingInvite.fromUsername)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <h2 className="mt-10 text-3xl font-black tracking-tight text-white">
              {incomingInvite.fromDisplayName || incomingInvite.fromUsername}
            </h2>
            <p className="mt-2 text-sm text-slate-300/85">Someone is calling you...</p>

            {/* Secondary action buttons */}
            <div className="mt-8 flex items-center gap-8">
              <button
                type="button"
                onClick={toggleMute}
                className="flex flex-col items-center gap-2 text-xs font-medium text-slate-300"
              >
                <span
                  className={`flex h-13 w-13 items-center justify-center rounded-full border transition ${
                    muted
                      ? 'border-rose-400/60 bg-rose-500/25 text-rose-200'
                      : 'border-white/15 bg-white/10 text-white hover:bg-white/15'
                  }`}
                >
                  {muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                </span>
                <span>{muted ? 'Muted' : 'Mute'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onDeclineInvite(incomingInvite);
                  onOpenDmFromCall?.();
                }}
                className="flex flex-col items-center gap-2 text-xs font-medium text-slate-300"
              >
                <span className="flex h-13 w-13 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition hover:bg-white/15">
                  <MessageCircle className="h-5 w-5" />
                </span>
                <span>Message</span>
              </button>
            </div>
          </div>

          {/* Primary Decline / Accept buttons */}
          <div className="flex w-full max-w-xs items-center justify-between pb-4">
            <button
              type="button"
              onClick={() => onDeclineInvite(incomingInvite)}
              aria-label="Decline call"
              className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-red-600 text-white shadow-[0_0_40px_rgba(244,63,94,0.55)] transition active:scale-95 hover:brightness-110"
            >
              <PhoneOff className="h-7 w-7" />
            </button>
            <button
              type="button"
              onClick={() => onAcceptInvite(incomingInvite)}
              aria-label="Accept call"
              className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-green-600 text-white shadow-[0_0_40px_rgba(34,197,94,0.55)] transition active:scale-95 hover:brightness-110"
            >
              <Phone className="h-7 w-7" />
            </button>
          </div>
        </div>
      )}

      {/* === 2. ACTIVE CALL DOCK (Minimized Floating Pill) === */}
      {activeCall && minimized && (
        <div className="fixed bottom-[calc(70px+env(safe-area-inset-bottom,0px))] left-3 right-3 z-[135] flex items-center gap-2.5 rounded-full border border-violet-400/35 bg-[#0c1224]/95 px-3.5 py-2 text-white shadow-[0_12px_40px_rgba(0,0,0,0.65)] backdrop-blur-xl sm:left-auto lg:bottom-4 lg:right-4">
          <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400 animate-pulse" />
          <div className="min-w-0 flex-1 sm:flex-initial">
            <div className="max-w-[155px] truncate text-xs font-bold">{activeCall.title}</div>
            <div className="font-mono text-[10px] text-emerald-300">
              {formatCallDuration(durationSec)} · {participants.length || 1} in call
            </div>
          </div>
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute mic' : 'Mute mic'}
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${muted ? 'bg-rose-600' : 'bg-white/15'}`}
          >
            {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMinimized(false)}
            aria-label="Expand call"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onLeaveCall}
            aria-label="Leave call"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-rose-600 hover:bg-rose-500"
          >
            <PhoneOff className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* === 3. ACTIVE 1:1 DM VOICE/VIDEO CALL SCREEN === */}
      {activeCall && activeCall.kind === 'dm' && !minimized && (
        <div
          role="dialog"
          aria-label="Active call"
          className="fixed inset-0 z-[145] flex flex-col items-center justify-between bg-[radial-gradient(ellipse_at_50%_20%,#261346_0%,#111530_45%,#050914_100%)] px-6 py-8 text-white"
        >
          {/* Top controls + Connected pill */}
          <div className="flex w-full max-w-md flex-col items-center gap-4">
            <div className="flex w-full items-center justify-between">
              <button
                type="button"
                onClick={() => setMinimized(true)}
                aria-label="Minimize call"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-slate-200 backdrop-blur-md transition hover:bg-white/10"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => void toggleCamera()}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold backdrop-blur-md transition ${
                  cameraOn
                    ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
                    : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
                }`}
              >
                {cameraOn ? <Video className="h-3.5 w-3.5" /> : <VideoOff className="h-3.5 w-3.5" />}
                <span>{cameraOn ? 'Video On' : 'Video'}</span>
              </button>
            </div>

            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#12162e]/85 px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-100 backdrop-blur-md">
              <span className={`h-2.5 w-2.5 rounded-full ${dmIsConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400 animate-pulse'}`} />
              <span>
                {dmIsConnected
                  ? `${cameraOn || dmHasRemoteVideo ? 'Video' : 'Voice'} Call Connected`
                  : statusMsg}
              </span>
            </div>

            {micWarning && (
              <div className="w-full rounded-xl border border-amber-400/30 bg-amber-500/15 px-3 py-1.5 text-center text-[11px] text-amber-200">
                {micWarning}
              </div>
            )}
          </div>

          {/* Center avatar or video preview + timer */}
          <div className="flex w-full max-w-md flex-col items-center text-center">
            {dmHasRemoteVideo || cameraOn ? (
              <div className="relative h-64 w-full max-w-sm overflow-hidden rounded-3xl border border-white/15 bg-[#090d1b] shadow-[0_0_50px_rgba(168,85,247,0.3)]">
                {dmHasRemoteVideo ? (
                  <video
                    autoPlay
                    playsInline
                    ref={(el) => {
                      if (el && dmRemoteStream && el.srcObject !== dmRemoteStream) el.srcObject = dmRemoteStream;
                    }}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <video
                    ref={localVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className="h-full w-full object-cover"
                  />
                )}
                {dmHasRemoteVideo && cameraOn && (
                  <video
                    ref={localVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className="absolute bottom-3 right-3 h-24 w-16 rounded-xl border border-white/25 object-cover shadow-lg"
                  />
                )}
              </div>
            ) : (
              <div className="relative flex items-center justify-center">
                <div className="absolute h-48 w-48 rounded-full bg-fuchsia-600/20 blur-2xl" />
                <div className="relative rounded-full bg-gradient-to-tr from-pink-500 via-fuchsia-500 to-violet-500 p-[3px] shadow-[0_0_55px_rgba(236,72,153,0.45)]">
                  <div className="flex h-36 w-36 items-center justify-center overflow-hidden rounded-full bg-[#090d1b]">
                    {dmAvatarUrl ? (
                      <img src={dmAvatarUrl} alt={dmDisplayName} className="h-full w-full object-cover" />
                    ) : (
                      <span className="text-4xl font-black tracking-tight text-pink-50">
                        {getInitials(dmDisplayName)}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}

            <h2 className="mt-8 text-3xl font-black tracking-tight text-white">{dmDisplayName}</h2>
            <p className="mt-1.5 text-sm text-slate-300/85">
              {muted ? 'Your mic is muted' : dmIsConnected ? 'Speaking now' : statusMsg}
            </p>

            {/* Mint-green monospace timer pill */}
            <div className="mt-5 inline-flex min-w-[92px] items-center justify-center rounded-full border border-emerald-400/25 bg-[#0e1526]/90 px-5 py-2 font-mono text-base font-bold tracking-wider text-emerald-300 shadow-inner">
              {formatCallDuration(durationSec)}
            </div>

            {/* 3 circular icon buttons with labels */}
            <div className="mt-8 flex items-center justify-center gap-7">
              <button
                type="button"
                onClick={toggleMute}
                className="flex flex-col items-center gap-2 text-xs font-medium text-slate-200"
              >
                <span
                  className={`flex h-14 w-14 items-center justify-center rounded-full border transition ${
                    muted
                      ? 'border-rose-400/60 bg-rose-500/25 text-rose-200'
                      : 'border-white/15 bg-white/10 text-white hover:bg-white/15'
                  }`}
                >
                  {muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                </span>
                <span>{muted ? 'Unmute' : 'Mute'}</span>
              </button>

              <button
                type="button"
                onClick={() => setSpeakerOn((v) => !v)}
                className="flex flex-col items-center gap-2 text-xs font-medium text-slate-200"
              >
                <span
                  className={`flex h-14 w-14 items-center justify-center rounded-full border transition ${
                    !speakerOn
                      ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                      : 'border-white/15 bg-white/10 text-white hover:bg-white/15'
                  }`}
                >
                  {speakerOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
                </span>
                <span>Speaker</span>
              </button>

              <button
                type="button"
                onClick={handleOpenMessages}
                className="flex flex-col items-center gap-2 text-xs font-medium text-slate-200"
              >
                <span className="flex h-14 w-14 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition hover:bg-white/15">
                  <MessageCircle className="h-5 w-5" />
                </span>
                <span>Message</span>
              </button>
            </div>
          </div>

          {/* Bottom End Call button */}
          <div className="pb-4">
            <button
              type="button"
              onClick={onLeaveCall}
              aria-label="End call"
              className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-red-600 text-white shadow-[0_0_38px_rgba(244,63,94,0.5)] transition active:scale-95 hover:brightness-110"
            >
              <PhoneOff className="h-6 w-6" />
            </button>
          </div>
        </div>
      )}

      {/* === 4. COMMUNITY VOICE CHAT CHANNEL (Full-screen dark midnight room + 2-col tiles + floating pill dock) === */}
      {activeCall && activeCall.kind === 'group' && !minimized && (
        <div
          role="dialog"
          aria-label="Community voice channel"
          className="fixed inset-0 z-[145] flex flex-col bg-[#060a14] text-white"
        >
          {/* Compact midnight top header */}
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/[0.06] bg-[#0b0f1e]/95 px-4 py-3 backdrop-blur-md">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMinimized(true)}
                aria-label="Minimize voice room"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-300 transition hover:bg-white/10"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <div className="truncate text-[10px] font-bold uppercase tracking-[0.16em] text-violet-300/90">
                  {groupMeta?.communityName}
                </div>
                <div className="flex items-center gap-1.5">
                  <Volume2 className="h-4 w-4 shrink-0 text-sky-400" />
                  <span className="truncate text-base font-black tracking-tight text-white">
                    {groupMeta?.channelName}
                  </span>
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[11px] font-medium text-emerald-400">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  <span>
                    {statusMsg === 'Connected'
                      ? `Connected · ${latencyMs ?? 33}ms`
                      : statusMsg}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setVcAlertsOn((v) => !v)}
                aria-label={vcAlertsOn ? 'Mute room notifications' : 'Unmute room notifications'}
                className={`flex h-9 w-9 items-center justify-center rounded-full border transition ${
                  vcAlertsOn
                    ? 'border-fuchsia-400/35 bg-fuchsia-500/15 text-fuchsia-200'
                    : 'border-white/10 bg-white/5 text-slate-400'
                }`}
              >
                {vcAlertsOn ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => void handleInviteCopy()}
                aria-label="Copy invite link"
                title={copiedNotice ? 'Invite link copied!' : 'Copy invite link'}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/5 text-slate-200 transition hover:bg-white/10"
              >
                <UserPlus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setMinimized(true)}
                aria-label="Open channel chat"
                className="relative flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/5 text-slate-200 transition hover:bg-white/10"
              >
                <MessageCircle className="h-4 w-4" />
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-pink-500" />
              </button>
            </div>
          </header>

          {micWarning && (
            <div className="border-b border-amber-400/25 bg-amber-500/15 px-4 py-1.5 text-center text-[11px] text-amber-200">
              {micWarning}
            </div>
          )}

          {copiedNotice && (
            <div className="border-b border-emerald-400/25 bg-emerald-500/15 px-4 py-1.5 text-center text-[11px] font-semibold text-emerald-200">
              Invite link copied to clipboard!
            </div>
          )}

          {/* 2-Column Participant Grid */}
          <div className="flex-1 overflow-y-auto px-4 pb-28 pt-4">
            <div className="mx-auto grid max-w-2xl grid-cols-2 gap-3.5">
              {visibleGroupParticipants.map((p) => {
                const isMe = p.userId === currentUser.id;
                const rStream = !isMe ? remoteStreams[p.userId] : null;
                const hasRemoteVideo = Boolean(rStream && rStream.getVideoTracks().length > 0 && p.cameraOn);
                const isMuted = isMe ? muted : p.muted;
                const isDeafened = isMe ? deafened : false;
                const isSpeaking = !isMuted && !isDeafened;
                const ringClass = pickRingGradient(p.userId || p.username);

                return (
                  <div
                    key={p.userId}
                    className={`relative flex min-h-[168px] flex-col items-center justify-center overflow-hidden rounded-2xl border bg-[#0e1526] p-4 text-center transition ${
                      isSpeaking
                        ? 'border-violet-400/75 shadow-[0_0_28px_rgba(139,92,246,0.28)]'
                        : 'border-white/[0.06]'
                    }`}
                  >
                    {isMe && cameraOn ? (
                      <video
                        ref={localVideoRef}
                        autoPlay
                        muted
                        playsInline
                        className="h-28 w-full rounded-xl object-cover"
                      />
                    ) : hasRemoteVideo ? (
                      <video
                        autoPlay
                        playsInline
                        ref={(el) => {
                          if (el && rStream && el.srcObject !== rStream) el.srcObject = rStream;
                        }}
                        className="h-28 w-full rounded-xl object-cover"
                      />
                    ) : (
                      <div className="relative">
                        <div className={`rounded-full bg-gradient-to-tr ${ringClass} p-[2.5px] ${isSpeaking ? 'shadow-[0_0_22px_rgba(168,85,247,0.4)]' : ''}`}>
                          <div className="flex h-[72px] w-[72px] items-center justify-center overflow-hidden rounded-full bg-[#070b15]">
                            {p.avatarUrl ? (
                              <img src={p.avatarUrl} alt={p.displayName} className="h-full w-full object-cover" />
                            ) : (
                              <span className="text-xl font-black tracking-tight text-white">
                                {getInitials(p.displayName || p.username)}
                              </span>
                            )}
                          </div>
                        </div>

                        {isDeafened ? (
                          <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#0e1526] bg-rose-500 text-white">
                            <VolumeX className="h-3 w-3" />
                          </span>
                        ) : isMuted ? (
                          <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#0e1526] bg-[#1e2438] text-rose-400">
                            <MicOff className="h-3 w-3" />
                          </span>
                        ) : null}
                      </div>
                    )}

                    <div className="mt-3 max-w-full truncate text-sm font-bold text-white">
                      {isMe ? `${p.displayName || p.username} (You)` : p.displayName || p.username}
                    </div>

                    {/* Active equalizer bars vs idle dotted bar */}
                    {isSpeaking ? (
                      <div className="mt-2 flex h-4 items-end gap-[3px]" aria-hidden="true">
                        <span className="h-2.5 w-[3px] rounded-full bg-gradient-to-t from-violet-500 to-fuchsia-400 animate-pulse" />
                        <span className="h-4 w-[3px] rounded-full bg-gradient-to-t from-fuchsia-500 to-pink-400 animate-pulse [animation-delay:120ms]" />
                        <span className="h-2 w-[3px] rounded-full bg-gradient-to-t from-indigo-500 to-violet-400 animate-pulse [animation-delay:240ms]" />
                        <span className="h-3.5 w-[3px] rounded-full bg-gradient-to-t from-violet-500 to-fuchsia-400 animate-pulse [animation-delay:360ms]" />
                        <span className="h-2 w-[3px] rounded-full bg-gradient-to-t from-pink-500 to-rose-400 animate-pulse [animation-delay:480ms]" />
                      </div>
                    ) : (
                      <div className="mt-2.5 flex h-3 items-center gap-1" aria-hidden="true">
                        <span className="h-1 w-1 rounded-full bg-white/15" />
                        <span className="h-1 w-1 rounded-full bg-white/15" />
                        <span className="h-1 w-1 rounded-full bg-white/15" />
                        <span className="h-1 w-1 rounded-full bg-white/15" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Helpful status hint above dock so VC feels clear */}
          <div className="pointer-events-none fixed bottom-[calc(102px+env(safe-area-inset-bottom,0px))] left-0 right-0 z-[145] flex justify-center px-4">
            <p className="text-center text-[11px] font-medium text-slate-400">
              {muted
                ? 'Your mic is muted — tap Mic to speak.'
                : deafened
                ? 'Audio deafened — tap Deafen to hear everyone.'
                : screenSharing
                ? 'Sharing your screen live inside this room.'
                : 'Tap Mic to mute · Screen share requires the HopPic App.'}
            </p>
          </div>

          {/* Floating Bottom Rounded Pill Dock with clear text labels */}
          <div className="pointer-events-none fixed bottom-[calc(14px+env(safe-area-inset-bottom,0px))] left-0 right-0 z-[146] flex justify-center px-2">
            <div className="pointer-events-auto flex max-w-full items-center gap-1.5 overflow-x-auto rounded-3xl border border-white/10 bg-[#0d1322]/95 px-2.5 py-2 shadow-[0_14px_45px_rgba(0,0,0,0.75)] backdrop-blur-xl sm:gap-2 sm:px-3">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
                className="flex min-w-[48px] flex-col items-center gap-1"
              >
                <span
                  className={`flex h-11 w-11 items-center justify-center rounded-full transition ${
                    muted
                      ? 'bg-rose-500/25 text-rose-300 ring-1 ring-rose-400/40'
                      : 'bg-[#1a2238] text-white hover:bg-[#242f4b]'
                  }`}
                >
                  {muted ? <MicOff className="h-[18px] w-[18px]" /> : <Mic className="h-[18px] w-[18px]" />}
                </span>
                <span className="text-[10px] font-medium text-slate-300">{muted ? 'Unmute' : 'Mic'}</span>
              </button>

              <button
                type="button"
                onClick={toggleDeafen}
                aria-label={deafened ? 'Undeafen audio' : 'Deafen audio'}
                className="flex min-w-[48px] flex-col items-center gap-1"
              >
                <span
                  className={`flex h-11 w-11 items-center justify-center rounded-full transition ${
                    deafened
                      ? 'bg-rose-500/25 text-rose-300 ring-1 ring-rose-400/40'
                      : 'bg-[#1a2238] text-white hover:bg-[#242f4b]'
                  }`}
                >
                  {deafened ? <HeadphoneOff className="h-[18px] w-[18px]" /> : <Headphones className="h-[18px] w-[18px]" />}
                </span>
                <span className="text-[10px] font-medium text-slate-300">Deafen</span>
              </button>

              <button
                type="button"
                onClick={() => void toggleCamera()}
                aria-label={cameraOn ? 'Turn camera off' : 'Turn camera on'}
                className="flex min-w-[48px] flex-col items-center gap-1"
              >
                <span
                  className={`flex h-11 w-11 items-center justify-center rounded-full transition ${
                    cameraOn
                      ? 'bg-sky-500/25 text-sky-300 ring-1 ring-sky-400/45'
                      : 'bg-[#1a2238] text-white hover:bg-[#242f4b]'
                  }`}
                >
                  {cameraOn ? <Video className="h-[18px] w-[18px]" /> : <VideoOff className="h-[18px] w-[18px]" />}
                </span>
                <span className="text-[10px] font-medium text-slate-300">Video</span>
              </button>

              <button
                type="button"
                onClick={() => void toggleScreenShare()}
                aria-label="Share screen"
                title={isHopPicNativeApp() ? 'Share your screen' : 'Available in the HopPic App'}
                className="flex min-w-[48px] flex-col items-center gap-1"
              >
                <span
                  className={`flex h-11 w-11 items-center justify-center rounded-full transition ${
                    screenSharing
                      ? 'bg-emerald-500/25 text-emerald-300 ring-1 ring-emerald-400/45'
                      : 'bg-[#1a2238] text-white hover:bg-[#242f4b]'
                  }`}
                >
                  {screenSharing ? <Monitor className="h-[18px] w-[18px]" /> : <MonitorUp className="h-[18px] w-[18px]" />}
                </span>
                <span className="text-[10px] font-medium text-slate-300">Screen</span>
              </button>

              <button
                type="button"
                onClick={() => setStudioVoiceOn((v) => !v)}
                aria-label="Toggle Studio Voice"
                title={studioVoiceOn ? 'Studio Voice ON' : 'Studio Voice OFF'}
                className="flex min-w-[48px] flex-col items-center gap-1"
              >
                <span
                  className={`flex h-11 w-11 items-center justify-center rounded-full transition ${
                    studioVoiceOn
                      ? 'bg-amber-400/15 text-amber-300 ring-1 ring-amber-400/35'
                      : 'bg-[#1a2238] text-slate-300 hover:bg-[#242f4b]'
                  }`}
                >
                  <Sparkles className="h-[18px] w-[18px]" />
                </span>
                <span className="text-[10px] font-medium text-slate-300">Studio</span>
              </button>

              <button
                type="button"
                onClick={onLeaveCall}
                className="ml-1 flex min-w-[54px] flex-col items-center gap-1"
              >
                <span className="flex h-11 w-14 items-center justify-center rounded-full bg-gradient-to-r from-rose-500 to-red-500 text-white shadow-[0_0_24px_rgba(244,63,94,0.45)] transition active:scale-95 hover:brightness-110">
                  <PhoneOff className="h-[18px] w-[18px]" />
                </span>
                <span className="text-[10px] font-semibold text-rose-300">Leave</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <DownloadAppModal
        open={downloadAppModalOpen}
        reason="Screen sharing is only available in the HopPic App. Download the package for your device to share your screen in voice rooms."
        onClose={() => setDownloadAppModalOpen(false)}
      />
    </>
  );
};
