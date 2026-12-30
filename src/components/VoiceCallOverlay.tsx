/**
 * @file src/components/VoiceCallOverlay.tsx
 * @description Real WebRTC 1:1 audio/video and Community Group Voice Channel overlay
 * coordinated through server-side SSE signaling (/api/calls/*).
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Phone,
  PhoneOff,
  Sparkles,
  Users,
  Video,
  VideoOff,
  Volume2,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { PrivateAccountDetails } from '../shared/types';
import { AvatarWithDecor } from './AvatarWithDecor';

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
}

const ICE_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export const VoiceCallOverlay: React.FC<VoiceCallOverlayProps> = ({
  currentUser,
  activeCall,
  incomingInvite,
  onAcceptInvite,
  onDeclineInvite,
  onLeaveCall,
  onSignalRegister,
}) => {
  const [participants, setParticipants] = useState<CallParticipant[]>([]);
  const [muted, setMuted] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [statusMsg, setStatusMsg] = useState('Connecting...');
  const [micWarning, setMicWarning] = useState<string | null>(null);
  const [studioVoiceOn, setStudioVoiceOn] = useState(true);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});

  const localStreamRef = useRef<MediaStream | null>(null);
  const rawAudioStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const activeCallRef = useRef<ActiveCallSession | null>(activeCall);
  activeCallRef.current = activeCall;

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
    setMinimized(false);
    setMicWarning(null);
    setStatusMsg(activeCall.kind === 'dm' ? 'Calling...' : 'Joining voice channel...');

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
            : 'In Voice Channel',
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

  return (
    <>
      {/* Hidden audio playback elements for remote peers */}
      {Object.entries(remoteStreams).map(([uid, stream]) => (
        <audio
          key={`aud_${uid}`}
          autoPlay
          playsInline
          ref={(el) => {
            if (el && el.srcObject !== stream) el.srcObject = stream;
          }}
        />
      ))}

      {/* Incoming 1:1 Call Ringing Modal */}
      {incomingInvite && !activeCall && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Incoming call"
          className="fixed right-4 top-4 z-[140] w-[min(92vw,340px)] rounded-3xl border border-[#00CFFF]/50 bg-gradient-to-br from-[#081931] via-[#0d2649] to-[#071426] p-5 text-white shadow-[0_20px_60px_rgba(0,0,0,0.65)] backdrop-blur-xl hp-toast-in"
        >
          <div className="flex items-center gap-3.5">
            <div className="relative">
              <div className="absolute inset-0 animate-ping rounded-full bg-[#00CFFF]/35" />
              <AvatarWithDecor
                avatarUrl={incomingInvite.fromAvatarUrl}
                displayName={incomingInvite.fromDisplayName}
                size="md"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#00CFFF]">
                Incoming {incomingInvite.mode === 'video' ? 'Video' : 'Voice'} Call
              </div>
              <div className="truncate text-base font-bold text-white">
                {incomingInvite.fromDisplayName}
              </div>
              <div className="truncate text-xs text-[#9CC5FF]">@{incomingInvite.fromUsername}</div>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onDeclineInvite(incomingInvite)}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-rose-600 text-xs font-bold text-white transition hover:bg-rose-500"
            >
              <PhoneOff className="h-4 w-4" />
              <span>Decline</span>
            </button>
            <button
              type="button"
              onClick={() => onAcceptInvite(incomingInvite)}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-emerald-500 text-xs font-bold text-[#052e16] transition hover:bg-emerald-400"
            >
              <Phone className="h-4 w-4" />
              <span>Accept</span>
            </button>
          </div>
        </div>
      )}

      {/* Active Call Dock (Minimized Floating Pill) */}
      {activeCall && minimized && (
        <div className="fixed bottom-[calc(70px+env(safe-area-inset-bottom,0px))] right-3 left-3 sm:left-auto z-[135] flex items-center gap-2.5 rounded-2xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] px-3.5 py-2.5 text-[var(--hp-text)] shadow-2xl lg:bottom-4 lg:right-4">
          <Volume2 className="h-4 w-4 animate-pulse text-[#00CFFF]" />
          <div className="min-w-0 flex-1 sm:flex-initial">
            <div className="max-w-[160px] truncate text-xs font-bold">{activeCall.title}</div>
            <div className="text-[10px] text-emerald-300">
              {participants.length || 1} in call · {statusMsg}
            </div>
          </div>
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute mic' : 'Mute mic'}
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${muted ? 'bg-rose-600' : 'bg-white/15'}`}
          >
            {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMinimized(false)}
            aria-label="Expand call"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/15"
          >
            <Maximize2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onLeaveCall}
            aria-label="Leave call"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-600 hover:bg-rose-500"
          >
            <PhoneOff className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Active Call Expanded Sapphire-Blue Stage */}
      {activeCall && !minimized && (
        <div
          role="dialog"
          aria-label="Voice call room"
          className="fixed bottom-[calc(70px+env(safe-area-inset-bottom,0px))] left-3 right-3 z-[135] mx-auto max-w-2xl overflow-hidden rounded-3xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] text-[var(--hp-text)] shadow-[0_24px_70px_rgba(0,0,0,0.75)] lg:bottom-5"
        >
          <div className="flex items-center justify-between border-b border-[#75AFFF]/20 px-4 py-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1677FF]/25 text-[#00CFFF]">
                {activeCall.kind === 'group' ? <Users className="h-4 w-4" /> : <Phone className="h-4 w-4" />}
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-white">{activeCall.title}</div>
                <div className="flex items-center gap-1.5 text-[11px] text-emerald-300">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>{statusMsg} · {participants.length || 1} connected</span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMinimized(true)}
              aria-label="Minimize call"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#75AFFF]/25 bg-white/5 text-[#B8E7FF] hover:bg-white/15"
            >
              <Minimize2 className="h-4 w-4" />
            </button>
          </div>

          {micWarning && (
            <div className="border-b border-amber-400/25 bg-amber-500/15 px-4 py-1.5 text-[11px] text-amber-200">
              {micWarning}
            </div>
          )}

          {/* Participants Grid */}
          <div className="grid max-h-[260px] grid-cols-2 gap-3 overflow-y-auto p-4 sm:grid-cols-3">
            {(participants.length > 0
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
                ]
            ).map((p) => {
              const isMe = p.userId === currentUser.id;
              const rStream = !isMe ? remoteStreams[p.userId] : null;
              const hasRemoteVideo = Boolean(rStream && rStream.getVideoTracks().length > 0 && p.cameraOn);
              return (
                <div
                  key={p.userId}
                  className="relative flex flex-col items-center justify-center overflow-hidden rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] p-3.5 text-center"
                >
                  {isMe && cameraOn ? (
                    <video
                      ref={localVideoRef}
                      autoPlay
                      muted
                      playsInline
                      className="h-24 w-full rounded-xl object-cover"
                    />
                  ) : hasRemoteVideo ? (
                    <video
                      autoPlay
                      playsInline
                      ref={(el) => {
                        if (el && rStream && el.srcObject !== rStream) el.srcObject = rStream;
                      }}
                      className="h-24 w-full rounded-xl object-cover"
                    />
                  ) : (
                    <AvatarWithDecor
                      avatarUrl={p.avatarUrl}
                      displayName={p.displayName}
                      size="md"
                    />
                  )}
                  <div className="mt-2 flex items-center gap-1 text-xs font-semibold text-white">
                    <span className="max-w-[110px] truncate">{isMe ? 'You' : p.displayName}</span>
                    {p.muted && <MicOff className="h-3 w-3 text-rose-400" />}
                  </div>
                  <div className="text-[10px] text-[#75AFFF]">@{p.username}</div>
                </div>
              );
            })}
          </div>

          {/* Call Controls Bar */}
          <div className="flex items-center justify-center gap-3 border-t border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-4 py-3">
            <button
              type="button"
              onClick={toggleMute}
              className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 text-xs font-bold transition ${
                muted ? 'bg-rose-600 text-white' : 'bg-[var(--hp-surface-2)] text-[var(--hp-text)] hover:brightness-110'
              }`}
            >
              {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              <span>{muted ? 'Unmute' : 'Mute'}</span>
            </button>
            <button
              type="button"
              onClick={() => void toggleCamera()}
              className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 text-xs font-bold transition ${
                cameraOn ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]' : 'bg-[var(--hp-surface-2)] text-[var(--hp-text)] hover:brightness-110'
              }`}
            >
              {cameraOn ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
              <span>{cameraOn ? 'Cam On' : 'Camera'}</span>
            </button>
            <button
              type="button"
              onClick={() => setStudioVoiceOn((v) => !v)}
              title="Toggle Studio Mic Enhancer (noise suppression, high-pass filter, EQ & compressor)"
              className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition ${
                studioVoiceOn
                  ? 'border border-[#00CFFF]/50 bg-[#00CFFF]/15 text-[#9EE8FF]'
                  : 'bg-white/10 text-white/70 hover:bg-white/15'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{studioVoiceOn ? 'Studio Voice ON' : 'Studio Voice OFF'}</span>
            </button>
            <button
              type="button"
              onClick={onLeaveCall}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-rose-600 px-5 text-xs font-bold text-white transition hover:bg-rose-500"
            >
              <PhoneOff className="h-4 w-4" />
              <span>Leave</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
};
