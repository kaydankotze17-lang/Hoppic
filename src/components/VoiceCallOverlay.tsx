/**
 * @file src/components/VoiceCallOverlay.tsx
 * @description Real WebRTC 1:1 audio/video, Incoming Call, and Community Voice Channel
 * overlay coordinated through server-side SSE signaling (/api/calls/*).
 * Styled natively for HopPic with customizable per-user call screen themes, fixed camera
 * preview binding, safe-area 100dvh layout, and real screen sharing with Android foreground service.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  Check,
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
  Palette,
  Phone,
  PhoneOff,
  Sparkles,
  UserPlus,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  isHopPicNativeApp,
  startNativeScreenShareService,
  stopNativeScreenShareService,
  supportsDisplayMedia,
} from '../lib/nativeApp';
import {
  HOPPIC_RINGTONES,
  getSavedRingtoneId,
  previewRingtone,
  saveRingtoneId,
  startRingtone,
  stopRingtone,
} from '../lib/ringtones';
import { copyTextToClipboard } from '../lib/share';
import {
  CALL_THEMES,
  type CallThemeId,
  getCallThemeById,
  getUserCallCustomBgUrl,
  getUserCallThemeId,
  saveUserCallCustomBgUrl,
  saveUserCallThemeId,
} from '../shared/callThemes';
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
  const [localVideoStream, setLocalVideoStream] = useState<MediaStream | null>(null);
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

  // Per-user customizable HopPic call screen theme
  const [callThemeId, setCallThemeId] = useState<CallThemeId>(() => getUserCallThemeId(currentUser.id));
  const [customBgUrl, setCustomBgUrl] = useState<string>(() => getUserCallCustomBgUrl(currentUser.id));
  const [bgInputDraft, setBgInputDraft] = useState<string>(() => getUserCallCustomBgUrl(currentUser.id));
  const [themePickerOpen, setThemePickerOpen] = useState(false);

  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const rawAudioStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRefs = useRef<Map<string, HTMLAudioElement>>(new Map());
  const activeCallRef = useRef<ActiveCallSession | null>(activeCall);
  activeCallRef.current = activeCall;

  // Reload per-user call theme when switching accounts
  useEffect(() => {
    const nextTheme = getUserCallThemeId(currentUser.id);
    const nextBg = getUserCallCustomBgUrl(currentUser.id);
    setCallThemeId(nextTheme);
    setCustomBgUrl(nextBg);
    setBgInputDraft(nextBg);
  }, [currentUser.id]);

  // Listen to storage updates from SettingsView
  useEffect(() => {
    const onThemeEvent = () => {
      setCallThemeId(getUserCallThemeId(currentUser.id));
      const bg = getUserCallCustomBgUrl(currentUser.id);
      setCustomBgUrl(bg);
      setBgInputDraft(bg);
    };
    window.addEventListener('hoppic-call-theme-changed', onThemeEvent);
    return () => window.removeEventListener('hoppic-call-theme-changed', onThemeEvent);
  }, [currentUser.id]);

  const callTheme = getCallThemeById(callThemeId);
  const callBgStyle: React.CSSProperties = customBgUrl
    ? {
        backgroundImage: `linear-gradient(180deg, rgba(6,16,31,0.58) 0%, rgba(6,16,31,0.82) 100%), url("${customBgUrl}")`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }
    : {
        background: callTheme.background,
      };

  // Dedicated effect binds local video stream whenever the <video> mounts or stream changes (fixes black camera preview!)
  useEffect(() => {
    const el = localVideoRef.current;
    if (!el) return;
    if (localVideoStream && localVideoStream.getVideoTracks().length > 0) {
      el.srcObject = localVideoStream;
      el.muted = true;
      el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [localVideoStream, cameraOn, screenSharing, minimized, activeCall?.kind]);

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
      if (!muteOutput) el.play().catch(() => {});
    });
  }, [deafened, speakerOn, remoteStreams]);

  // Listen for Android foreground notification "Stop Sharing" button
  useEffect(() => {
    const onStopNativeShare = () => {
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
        screenStreamRef.current = null;
      }
      setScreenSharing(false);
      const camTracks = localStreamRef.current?.getVideoTracks() || [];
      setLocalVideoStream(camTracks.length > 0 ? new MediaStream(camTracks) : null);
    };
    window.addEventListener('hoppic-screenshare-stopped', onStopNativeShare);
    return () => window.removeEventListener('hoppic-screenshare-stopped', onStopNativeShare);
  }, []);

  // Call duration timer once session is active
  useEffect(() => {
    if (!activeCall) {
      setDurationSec(0);
      setLatencyMs(null);
      setThemePickerOpen(false);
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
      if (screenStreamRef.current) {
        screenStreamRef.current.getVideoTracks().forEach((track) => {
          pc.addTrack(track, screenStreamRef.current!);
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
        const stream = e.streams[0] || new MediaStream([e.track]);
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
    setLocalVideoStream(null);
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
          let rawStream: MediaStream | null = null;
          try {
            rawStream = await navigator.mediaDevices.getUserMedia({
              audio: {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
                channelCount: 1,
              },
              video: wantVideo ? { facingMode: { ideal: 'user' } } : false,
            });
          } catch {
            // Fallback: try audio-only first so voice still works, then video separately if requested
            rawStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false }).catch(() => null);
            if (wantVideo) {
              const vOnly = await navigator.mediaDevices.getUserMedia({ video: true }).catch(() => null);
              if (vOnly) {
                if (rawStream) vOnly.getVideoTracks().forEach((t) => rawStream!.addTrack(t));
                else rawStream = vOnly;
              }
            }
          }

          if (!rawStream) {
            setMicWarning('Listen-only mode (microphone/camera permission declined).');
          } else if (cancelled) {
            rawStream.getTracks().forEach((t) => t.stop());
            return;
          } else {
            rawAudioStreamRef.current = rawStream;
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
            const vTracks = rawStream.getVideoTracks();
            if (vTracks.length > 0) {
              // Wrap video tracks in a fresh MediaStream reference so <video> always paints
              setLocalVideoStream(new MediaStream(vTracks));
              setCameraOn(true);
            } else {
              setCameraOn(false);
            }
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
            body: JSON.stringify({ muted: false, cameraOn: Boolean(localStreamRef.current?.getVideoTracks().length) }),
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
      stopNativeScreenShareService();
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
      setLocalVideoStream(null);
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
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = !next;
      });
    }
    if (rawAudioStreamRef.current) {
      rawAudioStreamRef.current.getAudioTracks().forEach((t) => {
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
      if (!navigator.mediaDevices?.getUserMedia) {
        setMicWarning('Camera API unavailable on this device.');
        return;
      }
      try {
        let videoStream: MediaStream;
        try {
          videoStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: 'user' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          });
        } catch {
          videoStream = await navigator.mediaDevices.getUserMedia({ video: true });
        }
        const vTrack = videoStream.getVideoTracks()[0];
        if (!vTrack) {
          setMicWarning('No video track returned by camera.');
          return;
        }
        if (stream) {
          stream.getVideoTracks().forEach((t) => {
            t.stop();
            stream.removeTrack(t);
          });
          stream.addTrack(vTrack);
        } else {
          localStreamRef.current = videoStream;
        }
        // Fresh MediaStream wrapper guarantees Chromium/Android WebView paints the newly attached track
        setLocalVideoStream(new MediaStream([vTrack]));
        setCameraOn(true);
        setMicWarning(null);
        for (const pc of peersRef.current.values()) {
          const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
          if (sender) {
            await sender.replaceTrack(vTrack).catch(() => {});
          } else {
            pc.addTrack(vTrack, localStreamRef.current!);
          }
        }
      } catch {
        setMicWarning('Camera permission denied or camera is in use by another app.');
        return;
      }
    } else {
      if (stream) {
        stream.getVideoTracks().forEach((t) => {
          t.stop();
          stream.removeTrack(t);
        });
      }
      setLocalVideoStream(screenStreamRef.current ? new MediaStream(screenStreamRef.current.getVideoTracks()) : null);
      setCameraOn(false);
    }
    void apiRequest(`/api/calls/rooms/${encodeURIComponent(activeCall.roomId)}/mute`, {
      method: 'POST',
      body: JSON.stringify({ cameraOn: next }),
    }).catch(() => {});
  };

  const toggleScreenShare = async () => {
    if (!activeCall) return;
    if (!isHopPicNativeApp() && !supportsDisplayMedia()) {
      setDownloadAppModalOpen(true);
      return;
    }
    if (screenSharing) {
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      stopNativeScreenShareService();
      setScreenSharing(false);
      const camTracks = localStreamRef.current?.getVideoTracks() || [];
      setLocalVideoStream(camTracks.length > 0 ? new MediaStream(camTracks) : null);
      return;
    }
    try {
      if (isHopPicNativeApp()) {
        startNativeScreenShareService();
      }
      let displayStream: MediaStream;
      try {
        displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      } catch {
        displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      }
      screenStreamRef.current = displayStream;
      const track = displayStream.getVideoTracks()[0];
      if (track) {
        track.onended = () => {
          stopNativeScreenShareService();
          setScreenSharing(false);
          screenStreamRef.current = null;
          const camTracks = localStreamRef.current?.getVideoTracks() || [];
          setLocalVideoStream(camTracks.length > 0 ? new MediaStream(camTracks) : null);
        };
        for (const pc of peersRef.current.values()) {
          const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
          if (sender) {
            await sender.replaceTrack(track).catch(() => {});
          } else {
            pc.addTrack(track, displayStream);
          }
        }
        setLocalVideoStream(new MediaStream([track]));
      }
      setScreenSharing(true);
      setMicWarning(null);
      void apiRequest(`/api/calls/rooms/${encodeURIComponent(activeCall.roomId)}/mute`, {
        method: 'POST',
        body: JSON.stringify({ cameraOn: true }),
      }).catch(() => {});
    } catch {
      stopNativeScreenShareService();
      if (!isHopPicNativeApp()) {
        setMicWarning('Screen share was cancelled or blocked by your browser.');
      } else {
        setMicWarning('Screen share permission was declined.');
      }
    }
  };

  const handleSelectCallTheme = (id: CallThemeId) => {
    setCallThemeId(id);
    saveUserCallThemeId(id, currentUser.id);
    window.dispatchEvent(new CustomEvent('hoppic-call-theme-changed'));
  };

  const handleSaveCustomBg = () => {
    saveUserCallCustomBgUrl(bgInputDraft, currentUser.id);
    setCustomBgUrl(/^https:\/\//i.test(bgInputDraft.trim()) ? bgInputDraft.trim() : '');
    window.dispatchEvent(new CustomEvent('hoppic-call-theme-changed'));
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
    if (!ringtoneMuted) startRingtone(next.id);
    else previewRingtone(next.id);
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
            cameraOn: cameraOn || screenSharing,
          },
        ];

  const themePickerPopover = themePickerOpen && (
    <div
      className="fixed right-3 top-[max(3.75rem,calc(env(safe-area-inset-top)+3.25rem))] z-[170] w-[min(92vw,310px)] rounded-2xl border border-white/15 bg-[#0a1628]/95 p-3.5 text-white shadow-2xl"
      role="dialog"
      aria-label="Call Screen Theme"
    >
      <div className="mb-2.5 flex items-center justify-between">
        <span className="text-xs font-bold tracking-tight">My Call Screen Theme</span>
        <button
          type="button"
          onClick={() => setThemePickerOpen(false)}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {CALL_THEMES.map((t) => {
          const active = callThemeId === t.id && !customBgUrl;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setCustomBgUrl('');
                setBgInputDraft('');
                saveUserCallCustomBgUrl('', currentUser.id);
                handleSelectCallTheme(t.id);
              }}
              className={`flex items-center gap-2 rounded-xl border p-2 text-left transition ${
                active
                  ? 'border-[var(--hp-accent)] bg-white/10'
                  : 'border-white/10 bg-white/[0.04] hover:bg-white/10'
              }`}
            >
              <span
                className={`h-7 w-7 shrink-0 rounded-lg bg-gradient-to-br ${t.previewGradient} ring-1 ring-white/20`}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[11px] font-bold">{t.name}</span>
              </span>
              {active && <Check className="h-3.5 w-3.5 shrink-0 text-[var(--hp-cyan)]" />}
            </button>
          );
        })}
      </div>
      <div className="mt-3 border-t border-white/10 pt-2.5">
        <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          Custom Background URL (HTTPS)
        </label>
        <div className="flex gap-1.5">
          <input
            type="url"
            value={bgInputDraft}
            onChange={(e) => setBgInputDraft(e.target.value)}
            placeholder="https://..."
            className="min-w-0 flex-1 rounded-lg border border-white/15 bg-black/30 px-2.5 py-1.5 text-[11px] text-white outline-none focus:border-[var(--hp-accent)]"
          />
          <button
            type="button"
            onClick={handleSaveCustomBg}
            className="rounded-lg bg-[var(--hp-accent)] px-2.5 text-[11px] font-bold text-[var(--hp-accent-text)]"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );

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
              if (!el.muted) el.play().catch(() => {});
            } else {
              remoteAudioRefs.current.delete(uid);
            }
          }}
        />
      ))}

      {themePickerPopover}

      {/* === 1. INCOMING 1:1 CALL SCREEN (HopPic Signature Theme, safe-area 100dvh) === */}
      {incomingInvite && !activeCall && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Incoming call"
          style={callBgStyle}
          className="hp-page-enter fixed inset-0 z-[150] flex h-[100dvh] max-h-[100dvh] flex-col items-center justify-between overflow-y-auto px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] text-white"
        >
          <div className="flex w-full max-w-md flex-col items-center gap-4">
            <div className="flex w-full items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setRingtoneMuted((v) => !v)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-black/25 px-3 text-xs font-semibold text-slate-100 transition hover:bg-white/10"
                >
                  {ringtoneMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                  <span>{ringtoneMuted ? 'Muted' : 'Ring On'}</span>
                </button>
                <button
                  type="button"
                  onClick={cycleRingtone}
                  title="Switch call ringtone"
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-black/25 px-3 text-xs font-semibold text-slate-100 transition hover:bg-white/10"
                >
                  <Music2 className="h-3.5 w-3.5" style={{ color: callTheme.accentSoftHex }} />
                  <span className="max-w-[88px] truncate">{currentRingtoneMeta.name}</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setThemePickerOpen((v) => !v)}
                aria-label="Customize call screen theme"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-black/25 text-white hover:bg-white/10"
              >
                <Palette className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em]" style={{ color: callTheme.accentSoftHex }}>
              <span className="h-2 w-2 rounded-full animate-pulse" style={{ backgroundColor: callTheme.accentHex }} />
              <span>Incoming {incomingInvite.mode === 'video' ? 'Video' : 'Voice'} Call</span>
            </div>
          </div>

          <div className="my-4 flex flex-col items-center text-center">
            <div className="relative flex items-center justify-center">
              <div
                className="absolute h-56 w-56 rounded-full border opacity-35 animate-ping [animation-duration:2.6s]"
                style={{ borderColor: callTheme.accentSoftHex }}
              />
              <div
                className="relative rounded-full p-[3px] shadow-2xl"
                style={{
                  background: `linear-gradient(135deg, ${callTheme.accentHex}, ${callTheme.accentSoftHex})`,
                }}
              >
                <div className="flex h-32 w-32 items-center justify-center overflow-hidden rounded-full bg-[#06101f]">
                  {incomingInvite.fromAvatarUrl ? (
                    <img
                      src={incomingInvite.fromAvatarUrl}
                      alt={incomingInvite.fromDisplayName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="text-4xl font-black tracking-tight text-white">
                      {getInitials(incomingInvite.fromDisplayName || incomingInvite.fromUsername)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <h2 className="mt-7 text-3xl font-black tracking-tight text-white">
              {incomingInvite.fromDisplayName || incomingInvite.fromUsername}
            </h2>
            <p className="mt-1 text-sm text-slate-300">@{incomingInvite.fromUsername} is calling you</p>

            <div className="mt-6 flex items-center gap-8">
              <button
                type="button"
                onClick={toggleMute}
                className="flex flex-col items-center gap-1.5 text-xs font-medium text-slate-200"
              >
                <span
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl border transition ${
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
                className="flex flex-col items-center gap-1.5 text-xs font-medium text-slate-200"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-white transition hover:bg-white/15">
                  <MessageCircle className="h-5 w-5" />
                </span>
                <span>Message</span>
              </button>
            </div>
          </div>

          <div className="flex w-full max-w-xs items-center justify-between pb-2">
            <button
              type="button"
              onClick={() => onDeclineInvite(incomingInvite)}
              aria-label="Decline call"
              className="flex flex-col items-center gap-1.5"
            >
              <span className="flex h-[68px] w-[68px] items-center justify-center rounded-full bg-rose-600 text-white shadow-xl transition active:scale-95 hover:bg-rose-500">
                <PhoneOff className="h-7 w-7" />
              </span>
              <span className="text-xs font-semibold text-rose-200">Decline</span>
            </button>
            <button
              type="button"
              onClick={() => onAcceptInvite(incomingInvite)}
              aria-label="Accept call"
              className="flex flex-col items-center gap-1.5"
            >
              <span className="flex h-[68px] w-[68px] items-center justify-center rounded-full bg-emerald-500 text-white shadow-xl transition active:scale-95 hover:bg-emerald-400">
                <Phone className="h-7 w-7" />
              </span>
              <span className="text-xs font-semibold text-emerald-200">Accept</span>
            </button>
          </div>
        </div>
      )}

      {/* === 2. ACTIVE CALL DOCK (Minimized Floating Bar) === */}
      {activeCall && minimized && (
        <div className="fixed bottom-[calc(70px+env(safe-area-inset-bottom,0px))] left-3 right-3 z-[135] flex items-center gap-2.5 rounded-2xl border border-white/15 bg-[#091628]/95 px-3.5 py-2.5 text-white shadow-2xl sm:left-auto lg:bottom-4 lg:right-4">
          <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400 animate-pulse" />
          <div className="min-w-0 flex-1 sm:flex-initial">
            <div className="max-w-[160px] truncate text-xs font-bold">{activeCall.title}</div>
            <div className="font-mono text-[10px] text-emerald-300">
              {formatCallDuration(durationSec)} · {participants.length || 1} in call
            </div>
          </div>
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute mic' : 'Mute mic'}
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${muted ? 'bg-rose-600' : 'bg-white/15'}`}
          >
            {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMinimized(false)}
            aria-label="Expand call"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onLeaveCall}
            aria-label="Leave call"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-600 hover:bg-rose-500"
          >
            <PhoneOff className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* === 3. ACTIVE 1:1 DM VOICE/VIDEO CALL SCREEN (HopPic Theme, safe-area 100dvh) === */}
      {activeCall && activeCall.kind === 'dm' && !minimized && (
        <div
          role="dialog"
          aria-label="Active call"
          style={callBgStyle}
          className="hp-page-enter fixed inset-0 z-[145] flex h-[100dvh] max-h-[100dvh] flex-col items-center justify-between overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(0.85rem,env(safe-area-inset-top))] text-white"
        >
          <div className="flex w-full max-w-md flex-col items-center gap-3">
            <div className="flex w-full items-center justify-between">
              <button
                type="button"
                onClick={() => setMinimized(true)}
                aria-label="Minimize call"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-black/25 text-white transition hover:bg-white/10"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setThemePickerOpen((v) => !v)}
                  aria-label="Call screen theme"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-black/25 text-white transition hover:bg-white/10"
                >
                  <Palette className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void toggleCamera()}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition ${
                    cameraOn
                      ? 'border-sky-400/60 bg-sky-500/25 text-sky-100'
                      : 'border-white/15 bg-black/25 text-slate-100 hover:bg-white/10'
                  }`}
                >
                  {cameraOn ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
                  <span>{cameraOn ? 'Video On' : 'Video'}</span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-100">
              <span className={`h-2 w-2 rounded-full ${dmIsConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400 animate-pulse'}`} />
              <span>
                {dmIsConnected
                  ? `${cameraOn || dmHasRemoteVideo ? 'Video' : 'Voice'} Call · ${formatCallDuration(durationSec)}`
                  : statusMsg}
              </span>
            </div>

            {micWarning && (
              <div className="w-full rounded-xl border border-amber-400/30 bg-amber-500/15 px-3 py-1.5 text-center text-[11px] text-amber-100">
                {micWarning}
              </div>
            )}
          </div>

          <div className="my-3 flex w-full max-w-md flex-col items-center text-center">
            {dmHasRemoteVideo || cameraOn || screenSharing ? (
              <div className="relative aspect-[3/4] max-h-[48dvh] w-full max-w-[340px] overflow-hidden rounded-2xl border border-white/15 bg-[#06101f] shadow-2xl">
                {dmHasRemoteVideo ? (
                  <video
                    autoPlay
                    playsInline
                    ref={(el) => {
                      if (el && dmRemoteStream && el.srcObject !== dmRemoteStream) {
                        el.srcObject = dmRemoteStream;
                        el.play().catch(() => {});
                      }
                    }}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <video
                    ref={localVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className={`h-full w-full object-cover ${screenSharing ? '' : '-scale-x-100'}`}
                  />
                )}
                {dmHasRemoteVideo && (cameraOn || screenSharing) && (
                  <video
                    ref={localVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className={`absolute bottom-3 right-3 h-28 w-20 rounded-xl border border-white/25 object-cover shadow-lg ${screenSharing ? '' : '-scale-x-100'}`}
                  />
                )}
              </div>
            ) : (
              <div className="relative flex items-center justify-center">
                <div
                  className="relative rounded-full p-[3px] shadow-2xl"
                  style={{
                    background: `linear-gradient(135deg, ${callTheme.accentHex}, ${callTheme.accentSoftHex})`,
                  }}
                >
                  <div className="flex h-32 w-32 items-center justify-center overflow-hidden rounded-full bg-[#06101f]">
                    {dmAvatarUrl ? (
                      <img src={dmAvatarUrl} alt={dmDisplayName} className="h-full w-full object-cover" />
                    ) : (
                      <span className="text-4xl font-black tracking-tight text-white">
                        {getInitials(dmDisplayName)}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}

            <h2 className="mt-5 text-2xl font-black tracking-tight text-white">{dmDisplayName}</h2>
            <p className="mt-1 text-xs text-slate-300">
              {muted ? 'Your mic is muted' : screenSharing ? 'Sharing your screen' : dmIsConnected ? 'Speaking now' : statusMsg}
            </p>
          </div>

          <div className="w-full max-w-sm space-y-4">
            <div className="grid grid-cols-4 gap-2 rounded-2xl border border-white/15 bg-black/30 p-2">
              <button type="button" onClick={toggleMute} className="flex flex-col items-center gap-1 rounded-xl py-2 text-[11px] font-medium hover:bg-white/10">
                <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${muted ? 'bg-rose-500/25 text-rose-200' : 'bg-white/10 text-white'}`}>
                  {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </span>
                <span>{muted ? 'Unmute' : 'Mic'}</span>
              </button>
              <button type="button" onClick={() => setSpeakerOn((v) => !v)} className="flex flex-col items-center gap-1 rounded-xl py-2 text-[11px] font-medium hover:bg-white/10">
                <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${!speakerOn ? 'bg-amber-500/25 text-amber-200' : 'bg-white/10 text-white'}`}>
                  {speakerOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                </span>
                <span>Speaker</span>
              </button>
              <button type="button" onClick={() => void toggleScreenShare()} className="flex flex-col items-center gap-1 rounded-xl py-2 text-[11px] font-medium hover:bg-white/10">
                <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${screenSharing ? 'bg-emerald-500/25 text-emerald-200' : 'bg-white/10 text-white'}`}>
                  {screenSharing ? <Monitor className="h-4 w-4" /> : <MonitorUp className="h-4 w-4" />}
                </span>
                <span>Screen</span>
              </button>
              <button type="button" onClick={handleOpenMessages} className="flex flex-col items-center gap-1 rounded-xl py-2 text-[11px] font-medium hover:bg-white/10">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white">
                  <MessageCircle className="h-4 w-4" />
                </span>
                <span>Chat</span>
              </button>
            </div>

            <div className="flex justify-center">
              <button
                type="button"
                onClick={onLeaveCall}
                aria-label="End call"
                className="inline-flex h-12 min-w-[160px] items-center justify-center gap-2 rounded-2xl bg-rose-600 px-6 text-sm font-bold text-white shadow-xl transition active:scale-95 hover:bg-rose-500"
              >
                <PhoneOff className="h-4 w-4" />
                <span>End Call</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* === 4. COMMUNITY VOICE CHANNEL (HopPic Theme, non-scrolling 6-col dock, safe-area 100dvh) === */}
      {activeCall && activeCall.kind === 'group' && !minimized && (
        <div
          role="dialog"
          aria-label="Community voice channel"
          style={callBgStyle}
          className="hp-page-enter fixed inset-0 z-[145] flex h-[100dvh] max-h-[100dvh] flex-col text-white"
        >
          <header className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-black/25 px-3 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMinimized(true)}
                aria-label="Minimize voice room"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-200 transition hover:bg-white/10"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <div className="truncate text-[10px] font-bold uppercase tracking-[0.14em]" style={{ color: callTheme.accentSoftHex }}>
                  {groupMeta?.communityName}
                </div>
                <div className="flex items-center gap-1.5">
                  <Volume2 className="h-3.5 w-3.5 shrink-0" style={{ color: callTheme.accentHex }} />
                  <span className="truncate text-sm font-black tracking-tight text-white">
                    {groupMeta?.channelName}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  <span>{statusMsg === 'Connected' ? `Connected · ${latencyMs ?? 28}ms` : statusMsg}</span>
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setThemePickerOpen((v) => !v)}
                aria-label="Call screen theme"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-black/25 text-white hover:bg-white/10"
              >
                <Palette className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setVcAlertsOn((v) => !v)}
                aria-label={vcAlertsOn ? 'Mute room alerts' : 'Unmute room alerts'}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-black/25 text-slate-100 hover:bg-white/10"
              >
                {vcAlertsOn ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => void handleInviteCopy()}
                aria-label="Copy invite link"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-black/25 text-slate-100 hover:bg-white/10"
              >
                <UserPlus className="h-4 w-4" />
              </button>
            </div>
          </header>

          {micWarning && (
            <div className="border-b border-amber-400/25 bg-amber-500/15 px-4 py-1.5 text-center text-[11px] text-amber-100">
              {micWarning}
            </div>
          )}

          {copiedNotice && (
            <div className="border-b border-emerald-400/25 bg-emerald-500/15 px-4 py-1.5 text-center text-[11px] font-semibold text-emerald-100">
              Invite link copied!
            </div>
          )}

          <div className="min-h-0 flex-1 overflow-y-auto px-3.5 py-4">
            <div className="mx-auto grid max-w-3xl grid-cols-2 gap-3 sm:grid-cols-3">
              {visibleGroupParticipants.map((p) => {
                const isMe = p.userId === currentUser.id;
                const rStream = !isMe ? remoteStreams[p.userId] : null;
                const hasRemoteVideo = Boolean(rStream && rStream.getVideoTracks().length > 0 && p.cameraOn);
                const isMuted = isMe ? muted : p.muted;
                const isDeafened = isMe ? deafened : false;
                const isSpeaking = !isMuted && !isDeafened;

                return (
                  <div
                    key={p.userId}
                    style={{
                      backgroundColor: callTheme.surfaceBg,
                      borderColor: isSpeaking ? callTheme.accentHex : 'rgba(255,255,255,0.1)',
                    }}
                    className="relative flex min-h-[164px] flex-col items-center justify-center overflow-hidden rounded-2xl border p-3.5 text-center transition"
                  >
                    {isMe && (cameraOn || screenSharing) ? (
                      <video
                        ref={localVideoRef}
                        autoPlay
                        muted
                        playsInline
                        className={`h-28 w-full rounded-xl object-cover ${screenSharing ? '' : '-scale-x-100'}`}
                      />
                    ) : hasRemoteVideo ? (
                      <video
                        autoPlay
                        playsInline
                        ref={(el) => {
                          if (el && rStream && el.srcObject !== rStream) {
                            el.srcObject = rStream;
                            el.play().catch(() => {});
                          }
                        }}
                        className="h-28 w-full rounded-xl object-cover"
                      />
                    ) : (
                      <div className="relative">
                        <div
                          className="rounded-full p-[2.5px]"
                          style={{
                            background: isSpeaking
                              ? `linear-gradient(135deg, ${callTheme.accentHex}, ${callTheme.accentSoftHex})`
                              : 'rgba(255,255,255,0.18)',
                          }}
                        >
                          <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full bg-[#06101f]">
                            {p.avatarUrl ? (
                              <img src={p.avatarUrl} alt={p.displayName} className="h-full w-full object-cover" />
                            ) : (
                              <span className="text-lg font-black text-white">
                                {getInitials(p.displayName || p.username)}
                              </span>
                            )}
                          </div>
                        </div>
                        {isDeafened ? (
                          <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-rose-600 text-white">
                            <VolumeX className="h-3 w-3" />
                          </span>
                        ) : isMuted ? (
                          <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#0f172a] text-rose-400 ring-1 ring-white/20">
                            <MicOff className="h-3 w-3" />
                          </span>
                        ) : null}
                      </div>
                    )}

                    <div className="mt-2.5 max-w-full truncate text-xs font-bold text-white">
                      {isMe ? `${p.displayName || p.username} (You)` : p.displayName || p.username}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Non-scrolling 6-column bottom dock fitting 390px cleanly */}
          <footer className="shrink-0 border-t border-white/10 bg-[#06101f]/92 px-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5">
            <div className="mx-auto grid max-w-md grid-cols-6 gap-1">
              <button type="button" onClick={toggleMute} className="flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl hover:bg-white/10">
                <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${muted ? 'bg-rose-500/25 text-rose-200' : 'bg-white/10 text-white'}`}>
                  {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </span>
                <span className="text-[10px] font-medium text-slate-200">{muted ? 'Unmute' : 'Mic'}</span>
              </button>
              <button type="button" onClick={toggleDeafen} className="flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl hover:bg-white/10">
                <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${deafened ? 'bg-rose-500/25 text-rose-200' : 'bg-white/10 text-white'}`}>
                  {deafened ? <HeadphoneOff className="h-4 w-4" /> : <Headphones className="h-4 w-4" />}
                </span>
                <span className="text-[10px] font-medium text-slate-200">Deafen</span>
              </button>
              <button type="button" onClick={() => void toggleCamera()} className="flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl hover:bg-white/10">
                <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${cameraOn ? 'bg-sky-500/25 text-sky-200' : 'bg-white/10 text-white'}`}>
                  {cameraOn ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
                </span>
                <span className="text-[10px] font-medium text-slate-200">Video</span>
              </button>
              <button type="button" onClick={() => void toggleScreenShare()} className="flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl hover:bg-white/10">
                <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${screenSharing ? 'bg-emerald-500/25 text-emerald-200' : 'bg-white/10 text-white'}`}>
                  {screenSharing ? <Monitor className="h-4 w-4" /> : <MonitorUp className="h-4 w-4" />}
                </span>
                <span className="text-[10px] font-medium text-slate-200">Screen</span>
              </button>
              <button type="button" onClick={() => setStudioVoiceOn((v) => !v)} className="flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl hover:bg-white/10">
                <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${studioVoiceOn ? 'bg-amber-400/20 text-amber-200' : 'bg-white/10 text-slate-300'}`}>
                  <Sparkles className="h-4 w-4" />
                </span>
                <span className="text-[10px] font-medium text-slate-200">Studio</span>
              </button>
              <button type="button" onClick={onLeaveCall} className="flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl hover:bg-white/10">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-600 text-white">
                  <PhoneOff className="h-4 w-4" />
                </span>
                <span className="text-[10px] font-semibold text-rose-200">Leave</span>
              </button>
            </div>
          </footer>
        </div>
      )}

      <DownloadAppModal
        open={downloadAppModalOpen}
        reason="Screen sharing works natively inside the HopPic App (and desktop browsers). Download HopPic for your device to share your screen smoothly in the background."
        onClose={() => setDownloadAppModalOpen(false)}
      />
    </>
  );
};
