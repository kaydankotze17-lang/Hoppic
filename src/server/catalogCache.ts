/**
 * @file src/server/catalogCache.ts
 * @description Worker-safe bounded TTL metadata cache and bandwidth/storage telemetry tracker.
 * Uses lazy Map storage (no top-level network or timer side effects) so Cloudflare Workers
 * and Node.js isolates can cache frequently accessed catalog/discovery slices and invalidate on writes.
 */

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  createdAt: number;
}

const MAX_CACHE_ENTRIES = 64;
const metadataCache = new Map<string, CacheEntry<unknown>>();

let cacheHits = 0;
let cacheMisses = 0;
let invalidationCount = 0;
let bandwidthServedBytes = 0;
let requestsServedCount = 0;

export function getCatalogCache<T>(key: string, nowMs = Date.now()): T | null {
  const entry = metadataCache.get(key);
  if (!entry) {
    cacheMisses += 1;
    return null;
  }
  if (entry.expiresAt <= nowMs) {
    metadataCache.delete(key);
    cacheMisses += 1;
    return null;
  }
  cacheHits += 1;
  return entry.value as T;
}

export function setCatalogCache<T>(key: string, value: T, ttlMs = 15_000, nowMs = Date.now()): T {
  if (metadataCache.size >= MAX_CACHE_ENTRIES && !metadataCache.has(key)) {
    const oldestKey = metadataCache.keys().next().value;
    if (oldestKey) metadataCache.delete(oldestKey);
  }
  metadataCache.set(key, {
    value,
    createdAt: nowMs,
    expiresAt: nowMs + Math.max(1000, ttlMs),
  });
  return value;
}

export function invalidateCatalogCache(prefix?: string): number {
  invalidationCount += 1;
  if (!prefix) {
    const cleared = metadataCache.size;
    metadataCache.clear();
    return cleared;
  }
  let cleared = 0;
  for (const key of Array.from(metadataCache.keys())) {
    if (key.startsWith(prefix)) {
      metadataCache.delete(key);
      cleared += 1;
    }
  }
  return cleared;
}

export function recordBandwidthTelemetry(bytes: number): void {
  requestsServedCount += 1;
  if (Number.isFinite(bytes) && bytes > 0) {
    bandwidthServedBytes += Math.round(bytes);
  }
}

export function getCatalogTelemetryStats() {
  const totalLookups = cacheHits + cacheMisses;
  return {
    entriesCount: metadataCache.size,
    maxEntries: MAX_CACHE_ENTRIES,
    hits: cacheHits,
    misses: cacheMisses,
    hitRatePct: totalLookups > 0 ? Number(((cacheHits / totalLookups) * 100).toFixed(1)) : 0,
    invalidations: invalidationCount,
    bandwidthServedBytes,
    requestsServedCount,
  };
}
