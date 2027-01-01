/**
 * @file src/server/store.ts
 * @description Node.js persistent datastore for HopPic combining local atomic `server/data/db.json`
 * with automatic zero-SQL Supabase cloud sync whenever `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`
 * environment variables are set, so sessions, XP, likes, saves, views, and pets never vanish.
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  createCleanInitialDatabase,
  ensureExternalSourceAccount,
  getConfiguredStorageQuotaBytes,
  normalizeExistingDb,
  type StoredDatabase,
} from './storeCore';
import {
  ensureSupabaseReady,
  isSupabaseConfigured,
  loadPlatformStateFromSupabase,
  savePlatformStateToSupabase,
} from './supabaseClient';
import type { RuntimeEnv } from './runtimeEnv';
import { EXTERNAL_SOURCE_ACCOUNT } from '../shared/feedScrollRules';
import {
  loadExternalCatalogFromDisk,
  rewriteExternalCatalogToDisk,
} from './externalCatalogStore';

export * from './storeCore';

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');
export const UPLOADS_DIR = path.resolve(process.cwd(), 'public', 'uploads');

function ensureDirs(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function measureDirectoryBytes(dirPath: string): number {
  if (!fs.existsSync(dirPath)) return 0;
  let total = 0;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isFile()) {
      total += fs.statSync(full).size;
    }
  }
  return total;
}

export function computeActualStorageUsedBytes(): number {
  return measureDirectoryBytes(UPLOADS_DIR);
}

let cachedDb: StoredDatabase | null = null;
let supabaseHydrated = false;
let supabaseHydratePromise: Promise<void> | null = null;
let supabaseSaveTimer: ReturnType<typeof setTimeout> | null = null;
let supabaseSaveInFlight: Promise<void> | null = null;
let pendingSupabaseSnapshot: StoredDatabase | null = null;

function mergeUniqueById<T extends { id?: string }>(primary: T[] = [], secondary: T[] = []): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of [...primary, ...secondary]) {
    if (item && typeof item.id === 'string' && item.id) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
    }
    out.push(item);
  }
  return out;
}

function mergeUniqueByKey<T>(primary: T[] = [], secondary: T[] = [], keyFn: (item: T) => string): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of [...primary, ...secondary]) {
    if (!item) continue;
    const k = keyFn(item);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(item);
  }
  return out;
}

function mergeLocalAndCloudDb(local: StoredDatabase, cloud: StoredDatabase): StoredDatabase {
  const merged = normalizeExistingDb(cloud);
  // Preserve any users/sessions/videos/likes/saves/pets that existed only locally before sync
  merged.users = mergeUniqueById(merged.users, local.users);
  merged.sessions = mergeUniqueById(merged.sessions, local.sessions);
  merged.videos = mergeUniqueById(merged.videos, local.videos);
  merged.videoLikes = mergeUniqueByKey(merged.videoLikes, local.videoLikes, (x) => `${x.userId}:${x.videoId}`);
  merged.videoSaves = mergeUniqueByKey(
    merged.videoSaves,
    local.videoSaves,
    (x) => `${x.userId}:${x.videoId}:${x.collection || 'saved'}`,
  );
  merged.comments = mergeUniqueById(merged.comments, local.comments);
  merged.reports = mergeUniqueById(merged.reports, local.reports);
  merged.xpTransactions = mergeUniqueById(merged.xpTransactions || [], local.xpTransactions || []);
  merged.userPets = mergeUniqueById(merged.userPets || [], local.userPets || []);
  merged.auditLogs = mergeUniqueById(merged.auditLogs, local.auditLogs);
  if (local.videoViews && typeof local.videoViews === 'object') {
    merged.videoViews = { ...(merged.videoViews || {}), ...local.videoViews };
  }
  ensureExternalSourceAccount(merged);
  return merged;
}

function applyExternalEngagementOverlay(db: StoredDatabase): void {
  const likesByVid = new Map<string, number>();
  for (const like of db.videoLikes || []) {
    likesByVid.set(like.videoId, (likesByVid.get(like.videoId) || 0) + 1);
  }
  const savesByVid = new Map<string, number>();
  for (const save of db.videoSaves || []) {
    savesByVid.set(save.videoId, (savesByVid.get(save.videoId) || 0) + 1);
  }
  const commentsByVid = new Map<string, number>();
  for (const comment of db.comments || []) {
    commentsByVid.set(comment.videoId, (commentsByVid.get(comment.videoId) || 0) + 1);
  }
  const viewsMap = db.videoViews || {};
  for (const v of db.videos) {
    if (v.creatorId !== EXTERNAL_SOURCE_ACCOUNT.id) continue;
    const likeCount = likesByVid.get(v.id);
    if (likeCount) v.likesCount = Math.max(v.likesCount, likeCount);
    const saveCount = savesByVid.get(v.id);
    if (saveCount) v.savesCount = Math.max(v.savesCount, saveCount);
    const commentCount = commentsByVid.get(v.id);
    if (commentCount) v.commentsCount = Math.max(v.commentsCount, commentCount);
    const viewEntry = viewsMap[v.id] as { total?: number; count?: number } | number | undefined;
    if (typeof viewEntry === 'number' && viewEntry > v.viewsCount) {
      v.viewsCount = viewEntry;
    } else if (viewEntry && typeof viewEntry === 'object') {
      const n = Number(viewEntry.total ?? viewEntry.count ?? 0);
      if (Number.isFinite(n) && n > v.viewsCount) v.viewsCount = n;
    }
  }
}

function attachExternalCatalogToDb(db: StoredDatabase): void {
  const account = ensureExternalSourceAccount(db);
  const nativeVideos = db.videos.filter((v) => v.creatorId !== EXTERNAL_SOURCE_ACCOUNT.id);
  const legacyExternalInDb = db.videos.filter((v) => v.creatorId === EXTERNAL_SOURCE_ACCOUNT.id);
  const diskExternal = loadExternalCatalogFromDisk({
    id: account.id,
    username: account.username,
    displayName: account.displayName,
    avatarUrl: account.avatarUrl || '',
  });

  // Merge disk JSONL + any legacy external videos still sitting in db.json
  const mergedExternal = mergeUniqueById(diskExternal, legacyExternalInDb);
  if (legacyExternalInDb.length > 0) {
    rewriteExternalCatalogToDisk(mergedExternal);
  }

  db.videos = [...nativeVideos, ...mergedExternal];
  applyExternalEngagementOverlay(db);

  // Immediately shrink db.json if legacy external videos were still embedded inside it
  if (legacyExternalInDb.length > 0) {
    writeLocalAtomic(db);
  }
}

function writeLocalAtomic(db: StoredDatabase): void {
  ensureDirs();
  const baseQuota = getConfiguredStorageQuotaBytes();
  db.config.storageUsedBytes = computeActualStorageUsedBytes();
  db.config.storageQuotaBytes = Math.max(Number(db.config.storageQuotaBytes) || 0, baseQuota);
  // Keep db.json small and fast by persisting ONLY non-external videos in db.json;
  // external scraped videos live in compact append-only external-catalog.jsonl.
  const dbToPersist: StoredDatabase = {
    ...db,
    videos: db.videos.filter((v) => v.creatorId !== EXTERNAL_SOURCE_ACCOUNT.id),
  };
  const payload = dbToPersist.videos.length > 300 ? JSON.stringify(dbToPersist) : JSON.stringify(dbToPersist, null, 2);
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, payload, 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
}

async function flushSupabaseSave(env?: RuntimeEnv): Promise<void> {
  if (!isSupabaseConfigured(env) || !pendingSupabaseSnapshot) return;
  if (supabaseSaveInFlight) {
    await supabaseSaveInFlight;
    if (!pendingSupabaseSnapshot) return;
  }
  const snap = pendingSupabaseSnapshot;
  pendingSupabaseSnapshot = null;
  supabaseSaveInFlight = (async () => {
    try {
      const res = await savePlatformStateToSupabase(snap, env);
      if (!res.ok) {
        console.warn('[HopPic Storage] Cloud state sync failed:', res.error);
      }
    } catch (err) {
      console.warn(
        '[HopPic Storage] Cloud state sync error:',
        err instanceof Error ? err.message : err,
      );
    } finally {
      supabaseSaveInFlight = null;
    }
  })();
  await supabaseSaveInFlight;
}

function scheduleSupabaseSync(db: StoredDatabase, env?: RuntimeEnv): void {
  if (!isSupabaseConfigured(env)) return;
  // Never push a 100K-video snapshot inside a single Supabase JSON document;
  // mirror only core user/community/native-video state.
  pendingSupabaseSnapshot = {
    ...db,
    videos: db.videos.filter((v) => v.creatorId !== EXTERNAL_SOURCE_ACCOUNT.id),
  };
  if (supabaseSaveTimer) return;
  supabaseSaveTimer = setTimeout(() => {
    supabaseSaveTimer = null;
    void flushSupabaseSave(env);
  }, 650);
}

export async function hydrateDatabaseFromSupabase(env?: RuntimeEnv): Promise<void> {
  if (supabaseHydrated) return;
  if (supabaseHydratePromise) return supabaseHydratePromise;
  supabaseHydratePromise = (async () => {
    const localDb = loadDb();
    if (!isSupabaseConfigured(env)) {
      supabaseHydrated = true;
      return;
    }
    const ready = await ensureSupabaseReady(env);
    console.log(`[HopPic Persistence] ${ready.detail}`);
    const loaded = await loadPlatformStateFromSupabase<StoredDatabase>(env);
    if (loaded.ok && loaded.state) {
      const merged = mergeLocalAndCloudDb(localDb, loaded.state);
      cachedDb = merged;
      writeLocalAtomic(merged);
      console.log(
        `[HopPic Persistence] Restored ${merged.users.length} users, ${merged.sessions.length} active sessions, and ${merged.videos.length} videos from Supabase (${loaded.mode}).`,
      );
    } else if (loaded.ok && !loaded.state) {
      const saved = await savePlatformStateToSupabase(localDb, env);
      if (saved.ok) {
        console.log(
          `[HopPic Persistence] Initialized Supabase cloud state automatically (${saved.mode}).`,
        );
      }
    } else if (!loaded.ok) {
      console.warn('[HopPic Persistence] Cloud restore skipped:', loaded.error);
    }
    supabaseHydrated = true;
  })();
  await supabaseHydratePromise;
}

export function loadDb(): StoredDatabase {
  ensureDirs();
  const baseQuota = getConfiguredStorageQuotaBytes();
  if (cachedDb) {
    cachedDb.config.storageUsedBytes = computeActualStorageUsedBytes();
    cachedDb.config.storageQuotaBytes = Math.max(Number(cachedDb.config.storageQuotaBytes) || 0, baseQuota);
    return cachedDb;
  }
  if (!fs.existsSync(DB_PATH)) {
    const initial = createCleanInitialDatabase(computeActualStorageUsedBytes());
    writeLocalAtomic(initial);
    cachedDb = initial;
    return cachedDb;
  }
  const raw = fs.readFileSync(DB_PATH, 'utf8');
  const parsed = JSON.parse(raw) as StoredDatabase;
  const rawObj = parsed as unknown as {
    users?: Array<Record<string, unknown>>;
    videos?: Array<Record<string, unknown>>;
  };
  const hasLegacyDemoSeed =
    Boolean(rawObj.users?.some((u) => 'isDemoAccount' in u && Boolean(u['isDemoAccount']))) ||
    Boolean(rawObj.videos?.some((v) => 'isDemoSeed' in v && Boolean(v['isDemoSeed'])));
  if (hasLegacyDemoSeed) {
    const clean = createCleanInitialDatabase(computeActualStorageUsedBytes());
    writeLocalAtomic(clean);
    cachedDb = clean;
    return cachedDb;
  }
  cachedDb = normalizeExistingDb(parsed);
  attachExternalCatalogToDb(cachedDb);
  cachedDb.config.storageUsedBytes = computeActualStorageUsedBytes();
  cachedDb.config.storageQuotaBytes = Math.max(Number(cachedDb.config.storageQuotaBytes) || 0, baseQuota);
  return cachedDb;
}

export function saveDb(db: StoredDatabase, env?: RuntimeEnv): void {
  writeLocalAtomic(db);
  scheduleSupabaseSync(db, env);
}

export async function saveDbImmediate(db: StoredDatabase, env?: RuntimeEnv): Promise<void> {
  writeLocalAtomic(db);
  if (isSupabaseConfigured(env)) {
    pendingSupabaseSnapshot = db;
    if (supabaseSaveTimer) {
      clearTimeout(supabaseSaveTimer);
      supabaseSaveTimer = null;
    }
    await flushSupabaseSave(env);
  }
}

export function resetCachedDbForTests(): void {
  cachedDb = null;
  supabaseHydrated = false;
  supabaseHydratePromise = null;
}
