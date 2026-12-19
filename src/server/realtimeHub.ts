/**
 * @file src/server/realtimeHub.ts
 * @description Runtime-agnostic (Node & Cloudflare Worker safe) real-time SSE subscriber hub
 * and bounded transient LIVE signaling/frame relay buffer.
 */

export interface RealtimeEventEnvelope {
  type:
    | 'connected'
    | 'ping'
    | 'chat_message'
    | 'typing'
    | 'chat_reaction'
    | 'chat_read'
    | 'chat_delete'
    | 'room_message'
    | 'reaction_update'
    | 'notification_event'
    | 'like_received'
    | 'platform_config'
    | 'staff_announcement'
    | 'call_signal'
    | 'call_invite'
    | 'call_end'
    | 'voice_room_update';
  payload: Record<string, unknown>;
}

const sseClientsByUser = new Map<string, Set<ReadableStreamDefaultController<Uint8Array>>>();
const encoder = new TextEncoder();

export function encodeSseEvent(evt: RealtimeEventEnvelope): Uint8Array {
  return encoder.encode(`data: ${JSON.stringify(evt)}\n\n`);
}

export function subscribeUserRealtime(
  userId: string,
  controller: ReadableStreamDefaultController<Uint8Array>,
): void {
  let set = sseClientsByUser.get(userId);
  if (!set) {
    set = new Set();
    sseClientsByUser.set(userId, set);
  }
  set.add(controller);
}

export function unsubscribeUserRealtime(
  userId: string,
  controller: ReadableStreamDefaultController<Uint8Array>,
): void {
  const set = sseClientsByUser.get(userId);
  if (!set) return;
  set.delete(controller);
  if (set.size === 0) {
    sseClientsByUser.delete(userId);
  }
}

export function publishRealtimeToUsers(userIds: string[], evt: RealtimeEventEnvelope): void {
  const chunk = encodeSseEvent(evt);
  const uniqueIds = new Set(userIds.filter(Boolean));
  for (const uid of uniqueIds) {
    const set = sseClientsByUser.get(uid);
    if (!set) continue;
    for (const controller of Array.from(set)) {
      try {
        controller.enqueue(chunk);
      } catch {
        set.delete(controller);
      }
    }
    if (set.size === 0) {
      sseClientsByUser.delete(uid);
    }
  }
}

export function publishRealtimeToAll(evt: RealtimeEventEnvelope): void {
  const chunk = encodeSseEvent(evt);
  for (const [uid, set] of sseClientsByUser.entries()) {
    for (const controller of Array.from(set)) {
      try {
        controller.enqueue(chunk);
      } catch {
        set.delete(controller);
      }
    }
    if (set.size === 0) {
      sseClientsByUser.delete(uid);
    }
  }
}

// ============================================================================
// TRANSIENT BOUNDED LIVE WEBRTC SIGNALING & FRAME RELAY
// ============================================================================
export interface LiveSignalItem {
  seq: number;
  fromUserId: string;
  targetUserId: string | null;
  kind: string;
  data: unknown;
  createdAtMs: number;
}

interface LiveSignalRoom {
  nextSeq: number;
  signals: LiveSignalItem[];
  latestFrame: { dataUrl: string; seq: number } | null;
  viewersLastSeenMs: Map<string, number>;
}

const liveRooms = new Map<string, LiveSignalRoom>();

function getOrCreateRoom(streamId: string): LiveSignalRoom {
  let room = liveRooms.get(streamId);
  if (!room) {
    room = {
      nextSeq: 1,
      signals: [],
      latestFrame: null,
      viewersLastSeenMs: new Map(),
    };
    liveRooms.set(streamId, room);
  }
  return room;
}

export function pushLiveSignal(
  streamId: string,
  signal: { fromUserId: string; targetUserId: string | null; kind: string; data: unknown },
): number {
  const room = getOrCreateRoom(streamId);
  const seq = room.nextSeq++;
  const now = Date.now();
  room.signals.push({
    seq,
    fromUserId: signal.fromUserId,
    targetUserId: signal.targetUserId,
    kind: signal.kind,
    data: signal.data,
    createdAtMs: now,
  });
  // Keep buffer tightly bounded to last 120 signals / 2 minutes
  if (room.signals.length > 120) {
    room.signals = room.signals.slice(-120);
  }
  return seq;
}

export function setLiveLatestFrame(streamId: string, frameDataUrl: string): number {
  const room = getOrCreateRoom(streamId);
  const seq = room.nextSeq++;
  room.latestFrame = { dataUrl: frameDataUrl, seq };
  return seq;
}

export function readLiveSignalsForRecipient(
  streamId: string,
  recipientId: string,
  afterSeq: number,
): { latestSeq: number; latestFrame: { dataUrl: string; seq: number } | null; signals: LiveSignalItem[] } {
  const room = liveRooms.get(streamId);
  if (!room) {
    return { latestSeq: afterSeq, latestFrame: null, signals: [] };
  }
  const cutoff = Date.now() - 120_000;
  room.signals = room.signals.filter((s) => s.createdAtMs >= cutoff);
  const filtered = room.signals.filter(
    (s) =>
      s.seq > afterSeq &&
      s.fromUserId !== recipientId &&
      (!s.targetUserId || s.targetUserId === recipientId),
  );
  return {
    latestSeq: Math.max(afterSeq, room.nextSeq - 1),
    latestFrame: room.latestFrame,
    signals: filtered,
  };
}

export function touchLiveViewer(streamId: string, viewerKey: string): number {
  const room = getOrCreateRoom(streamId);
  const now = Date.now();
  room.viewersLastSeenMs.set(viewerKey, now);
  for (const [key, seenAt] of room.viewersLastSeenMs.entries()) {
    if (now - seenAt > 45_000) {
      room.viewersLastSeenMs.delete(key);
    }
  }
  return room.viewersLastSeenMs.size;
}

export function removeLiveViewer(streamId: string, viewerKey: string): number {
  const room = liveRooms.get(streamId);
  if (!room) return 0;
  room.viewersLastSeenMs.delete(viewerKey);
  return room.viewersLastSeenMs.size;
}

export function clearLiveRoom(streamId: string): void {
  liveRooms.delete(streamId);
}

// ============================================================================
// REAL-TIME GROUP VOICE CHANNEL PRESENCE (WEBRTC MESH COORDINATION)
// ============================================================================
export interface VoiceRoomParticipant {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  muted: boolean;
  cameraOn: boolean;
  joinedAtMs: number;
}

const voiceRooms = new Map<string, Map<string, VoiceRoomParticipant>>();

export function getVoiceRoomParticipants(roomId: string): VoiceRoomParticipant[] {
  const room = voiceRooms.get(roomId);
  if (!room) return [];
  const cutoff = Date.now() - 10 * 60_000;
  for (const [uid, p] of room.entries()) {
    if (p.joinedAtMs < cutoff && !sseClientsByUser.has(uid)) {
      room.delete(uid);
    }
  }
  return Array.from(room.values());
}

export function joinVoiceRoom(
  roomId: string,
  participant: Omit<VoiceRoomParticipant, 'joinedAtMs'>,
): VoiceRoomParticipant[] {
  let room = voiceRooms.get(roomId);
  if (!room) {
    room = new Map();
    voiceRooms.set(roomId, room);
  }
  room.set(participant.userId, { ...participant, joinedAtMs: Date.now() });
  return Array.from(room.values());
}

export function leaveVoiceRoom(roomId: string, userId: string): VoiceRoomParticipant[] {
  const room = voiceRooms.get(roomId);
  if (!room) return [];
  room.delete(userId);
  const list = Array.from(room.values());
  if (list.length === 0) voiceRooms.delete(roomId);
  return list;
}

export function updateVoiceRoomParticipant(
  roomId: string,
  userId: string,
  patch: { muted?: boolean; cameraOn?: boolean },
): VoiceRoomParticipant[] {
  const room = voiceRooms.get(roomId);
  if (!room) return [];
  const existing = room.get(userId);
  if (existing) {
    if (typeof patch.muted === 'boolean') existing.muted = patch.muted;
    if (typeof patch.cameraOn === 'boolean') existing.cameraOn = patch.cameraOn;
  }
  return Array.from(room.values());
}

