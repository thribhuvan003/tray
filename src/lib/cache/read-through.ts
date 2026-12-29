import "server-only";

type MemoryEntry = { value: string; expiresAt: number };

const memory = new Map<string, MemoryEntry>();

let redisClient: import("ioredis").default | null | undefined;

async function redis() {
  if (redisClient !== undefined) return redisClient;
  const url = process.env.REDIS_URL;
  if (!url) {
    redisClient = null;
    return null;
  }
  const { default: Redis } = await import("ioredis");
  const client = new Redis(url, {
    maxRetriesPerRequest: 1,
    lazyConnect: true,
    enableOfflineQueue: false,
  });
  try {
    await client.connect();
    redisClient = client;
  } catch {
    client.disconnect();
    redisClient = null;
  }
  return redisClient;
}

export async function cachedJson<T>(
  key: string,
  ttlMs: number,
  load: () => Promise<T>
): Promise<T> {
  const client = await redis();
  if (client) {
    try {
      const hit = await client.get(key);
      if (hit) return JSON.parse(hit) as T;
    } catch {
      // Fall through to the source of truth.
    }
  } else {
    const hit = memory.get(key);
    if (hit && hit.expiresAt > Date.now()) return JSON.parse(hit.value) as T;
  }

  const value = await load();
  const encoded = JSON.stringify(value);
  if (client) {
    try {
      await client.set(key, encoded, "PX", ttlMs);
    } catch {
      // Cache write failure must not fail the read.
    }
  } else {
    memory.set(key, { value: encoded, expiresAt: Date.now() + ttlMs });
  }
  return value;
}

export async function invalidateCachePrefix(prefix: string): Promise<void> {
  for (const key of memory.keys()) {
    if (key.startsWith(prefix)) memory.delete(key);
  }
  const client = await redis();
  if (!client) return;
  try {
    const keys = await client.keys(`${prefix}*`);
    if (keys.length > 0) await client.del(...keys);
  } catch {
    // Stale entries expire on their TTL.
  }
}

export function menuCacheKey(tenantId: string): string {
  return `tray:menu:${tenantId}`;
}

export function kitchenCacheKey(tenantId: string, dayIso: string): string {
  return `tray:kitchen:${tenantId}:${dayIso}`;
}
