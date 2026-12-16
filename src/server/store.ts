/**
 * @file src/server/store.ts
 * @description Node.js persistent local datastore for HopPic (`server/data/db.json`)
 * re-exporting all runtime-agnostic storeCore types and helpers.
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  createCleanInitialDatabase,
  getConfiguredStorageQuotaBytes,
  normalizeExistingDb,
  type StoredDatabase,
} from './storeCore';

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
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), 'utf8');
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
    fs.writeFileSync(DB_PATH, JSON.stringify(clean, null, 2), 'utf8');
    cachedDb = clean;
    return cachedDb;
  }
  cachedDb = normalizeExistingDb(parsed);
  cachedDb.config.storageUsedBytes = computeActualStorageUsedBytes();
  cachedDb.config.storageQuotaBytes = Math.max(Number(cachedDb.config.storageQuotaBytes) || 0, baseQuota);
  return cachedDb;
}

export function saveDb(db: StoredDatabase): void {
  ensureDirs();
  const baseQuota = getConfiguredStorageQuotaBytes();
  db.config.storageUsedBytes = computeActualStorageUsedBytes();
  db.config.storageQuotaBytes = Math.max(Number(db.config.storageQuotaBytes) || 0, baseQuota);
  const payload = db.videos.length > 300 ? JSON.stringify(db) : JSON.stringify(db, null, 2);
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, payload, 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
}

export function resetCachedDbForTests(): void {
  cachedDb = null;
}
