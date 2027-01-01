/**
 * @file src/components/VoiceMessageWidgets.tsx
 * @description Real MediaRecorder voice note capture control and sleek inline voice
 * message playback bubble shared by Inbox DMs and Community chat rooms.
 */

import React, { useEffect, useRef, useState } from 'react';
import { Mic, Pause, Play, Send, Square, Trash2 } from 'lucide-react';

function fmtSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

interface VoiceMessageRecorderProps {
  disabled?: boolean;
  disabledReason?: string;
  onSendVoice: (payload: { audioUrl: string; durationSec: number }) => Promise<void> | void;
  onCancel?: () => void;
}

export const VoiceMessageRecorder: React.FC<VoiceMessageRecorderProps> = ({
  disabled = false,
  disabledReason,
  onSendVoice,
  onCancel,
}) => {
  const [recording, setRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const stopTracks = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => () => stopTracks(), []);

  const startRecording = async () => {
    if (disabled) return;
    setErrorMsg(null);
    setPreviewUrl(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === 'string') {
            setPreviewUrl(reader.result);
          }
        };
        reader.readAsDataURL(blob);
        stopTracks();
      };
      recorder.start();
      setRecording(true);
      setElapsedSec(0);
      timerRef.current = window.setInterval(() => {
        setElapsedSec((s) => {
          if (s >= 119) {
            recorder.stop();
            setRecording(false);
            return 120;
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      setErrorMsg('Microphone permission required to record voice messages.');
    }
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setRecording(false);
  };

  const cancel = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.onstop = null;
      recorderRef.current.stop();
    }
    stopTracks();
    setRecording(false);
    setPreviewUrl(null);
    setElapsedSec(0);
    setErrorMsg(null);
    onCancel?.();
  };

  const send = async () => {
    if (!previewUrl) return;
    setSending(true);
    try {
      await onSendVoice({ audioUrl: previewUrl, durationSec: Math.max(1, elapsedSec) });
      setPreviewUrl(null);
      setElapsedSec(0);
    } finally {
      setSending(false);
    }
  };

  if (!recording && !previewUrl) {
    return (
      <div className="relative">
        <button
          type="button"
          disabled={disabled}
          onClick={() => void startRecording()}
          title={disabled ? disabledReason || 'Voice messages disabled for your role' : 'Record voice message'}
          aria-label="Record voice message"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] text-[var(--hp-text)] transition hover:bg-[var(--hp-surface-2)] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Mic className="h-4 w-4" />
        </button>
        {errorMsg && (
          <div className="absolute bottom-12 right-0 z-30 w-52 rounded-lg border border-rose-500/40 bg-[#0d1424] p-2 text-[11px] text-rose-200 shadow-xl">
            {errorMsg}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-1 items-center gap-2 rounded-full border border-rose-400/35 bg-[#0e1526] px-3 py-1.5 text-white">
      <button
        type="button"
        onClick={cancel}
        aria-label="Discard voice message"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-rose-300 hover:bg-rose-500/20"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>

      {recording ? (
        <>
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-rose-500 animate-pulse" />
          <div className="flex flex-1 items-center gap-1 overflow-hidden">
            {[10, 18, 12, 22, 16, 20, 10, 18, 14, 22].map((h, idx) => (
              <span
                key={idx}
                className="w-[3px] rounded-full bg-gradient-to-t from-rose-500 to-pink-300 animate-pulse"
                style={{ height: `${h}px`, animationDelay: `${idx * 90}ms` }}
              />
            ))}
          </div>
          <span className="font-mono text-xs font-bold tabular-nums text-rose-200">
            {fmtSec(elapsedSec)}
          </span>
          <button
            type="button"
            onClick={stopRecording}
            aria-label="Stop recording"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-rose-600 text-white hover:bg-rose-500"
          >
            <Square className="h-3.5 w-3.5 fill-white" />
          </button>
        </>
      ) : (
        <>
          <audio src={previewUrl || undefined} controls className="h-8 flex-1 min-w-[120px]" />
          <span className="font-mono text-[11px] tabular-nums text-slate-300">{fmtSec(elapsedSec)}</span>
          <button
            type="button"
            disabled={sending}
            onClick={() => void send()}
            aria-label="Send voice message"
            className="inline-flex h-8 items-center gap-1 rounded-full bg-[#1677FF] px-3 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{sending ? '...' : 'Send'}</span>
          </button>
        </>
      )}
    </div>
  );
};

interface VoiceMessageBubbleProps {
  audioUrl: string;
  durationSec?: number | null;
  isSentByMe?: boolean;
}

export const VoiceMessageBubble: React.FC<VoiceMessageBubbleProps> = ({
  audioUrl,
  durationSec,
  isSentByMe = false,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [curTime, setCurTime] = useState(0);
  const [totalDur, setTotalDur] = useState(durationSec || 0);

  const toggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`flex min-w-[210px] max-w-[270px] items-center gap-3 rounded-2xl px-3 py-2.5 ${
        isSentByMe
          ? 'bg-gradient-to-r from-[#1677FF] to-[#2563eb] text-white'
          : 'border border-white/10 bg-[#121a2d] text-slate-100'
      }`}
    >
      <audio
        ref={audioRef}
        src={audioUrl}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setProgress(0);
          setCurTime(0);
        }}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setTotalDur(d);
        }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          if (Number.isFinite(el.duration) && el.duration > 0) {
            setCurTime(el.currentTime);
            setProgress((el.currentTime / el.duration) * 100);
          }
        }}
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? 'Pause voice message' : 'Play voice message'}
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition ${
          isSentByMe ? 'bg-white/20 text-white hover:bg-white/30' : 'bg-[#1677FF] text-white hover:brightness-110'
        }`}
      >
        {playing ? <Pause className="h-4 w-4 fill-white" /> : <Play className="ml-0.5 h-4 w-4 fill-white" />}
      </button>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex h-4 items-center gap-[3px]" aria-hidden="true">
          {[35, 65, 50, 90, 45, 80, 60, 100, 55, 75, 40, 85, 50, 70, 45, 60].map((pct, idx) => {
            const active = (idx / 16) * 100 <= progress;
            return (
              <span
                key={idx}
                className={`w-[3px] rounded-full transition-colors ${
                  active
                    ? isSentByMe
                      ? 'bg-white'
                      : 'bg-sky-400'
                    : isSentByMe
                    ? 'bg-white/35'
                    : 'bg-white/20'
                }`}
                style={{ height: `${Math.max(4, Math.round((pct / 100) * 16))}px` }}
              />
            );
          })}
        </div>
        <div className="flex items-center justify-between font-mono text-[10px] tabular-nums opacity-85">
          <span>{playing || curTime > 0 ? fmtSec(curTime) : 'Voice message'}</span>
          <span>{fmtSec(totalDur || durationSec || 0)}</span>
        </div>
      </div>
    </div>
  );
};
