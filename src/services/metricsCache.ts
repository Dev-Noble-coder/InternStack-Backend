import { logger } from "../logging/logger";
import { getRedisClient, isRedisConfigured } from "./redisClient";

type Loader<T> = () => T | Promise<T>;
type CacheEntry = { value: unknown; expiresAt: number };

export type MetricsRedisClient = {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, mode: "PX", ttlMs: number): Promise<unknown>;
  scan(
    cursor: string,
    match: "MATCH",
    pattern: string,
    count: "COUNT",
    batchSize: number,
  ): Promise<[string, string[]]>;
  del(...keys: string[]): Promise<number>;
};

const DEFAULT_TTL_MS = 60_000;
const DEFAULT_MAX_ENTRIES = 500;
const KEY_NAMESPACE = "metrics:";
const REDIS_BATCH_SIZE = 500;
const REDIS_OPERATION_TIMEOUT_MS = 1_000;

type MetricsCacheOptions = {
  maxEntries?: number;
  redisProvider?: () => MetricsRedisClient | undefined;
  redisConfigured?: () => boolean;
};

export class MetricsCache {
  private readonly entries = new Map<string, CacheEntry>();
  private readonly pending = new Map<string, Promise<unknown>>();
  private readonly generations = new Map<string, number>();
  private readonly maxEntries: number;
  private readonly redisProvider: () => MetricsRedisClient | undefined;
  private readonly redisConfigured: () => boolean;

  constructor(options: MetricsCacheOptions | number = {}) {
    const normalized = typeof options === "number" ? { maxEntries: options } : options;
    this.maxEntries = normalized.maxEntries ?? DEFAULT_MAX_ENTRIES;
    this.redisProvider = normalized.redisProvider ?? getRedisClient;
    this.redisConfigured = normalized.redisConfigured ?? isRedisConfigured;
  }

  getOrSet<T>(key: string, loader: Loader<T>): Promise<T>;
  getOrSet<T>(key: string, ttlMs: number, loader: Loader<T>): Promise<T>;
  getOrSet<T>(
    key: string,
    ttlOrLoader: number | Loader<T>,
    maybeLoader?: Loader<T>,
  ): Promise<T> {
    const ttlMs = typeof ttlOrLoader === "number" ? ttlOrLoader : DEFAULT_TTL_MS;
    const loader = typeof ttlOrLoader === "number" ? maybeLoader : ttlOrLoader;
    if (!loader) return Promise.reject(new TypeError("A cache loader is required"));

    const cacheKey = this.namespacedKey(key);
    const existingLoad = this.pending.get(cacheKey);
    if (existingLoad) return existingLoad as Promise<T>;

    const load = this.resolveValue(cacheKey, ttlMs, loader);
    this.pending.set(cacheKey, load);
    const clearPending = () => {
      if (this.pending.get(cacheKey) === load) this.pending.delete(cacheKey);
      if (!this.pending.has(cacheKey) && !this.entries.has(cacheKey))
        this.generations.delete(cacheKey);
    };
    void load.then(clearPending, clearPending);
    return load;
  }

  async invalidatePrefix(prefix: string): Promise<number> {
    const namespacedPrefix = `${KEY_NAMESPACE}${prefix}`;
    let invalidated = this.invalidateMemoryPrefix(namespacedPrefix);

    if (!this.redisConfigured()) return invalidated;

    let client: MetricsRedisClient | undefined;
    try {
      client = this.redisProvider();
      if (!client) return invalidated;
      let cursor = "0";
      do {
        const [nextCursor, keys] = await this.withTimeout(
          client.scan(
            cursor,
            "MATCH",
            `${namespacedPrefix}*`,
            "COUNT",
            REDIS_BATCH_SIZE,
          ),
        );
        for (let index = 0; index < keys.length; index += REDIS_BATCH_SIZE) {
          const batch = keys.slice(index, index + REDIS_BATCH_SIZE);
          if (batch.length > 0) {
            invalidated += await this.withTimeout(client.del(...batch));
          }
        }
        cursor = nextCursor;
      } while (cursor !== "0");
    } catch (error) {
      logger.error("Metrics Redis cache invalidation failed", error, undefined, {
        prefix: namespacedPrefix,
      });
    }
    return invalidated;
  }

  clear() {
    return this.invalidatePrefix("");
  }

  private async resolveValue<T>(
    cacheKey: string,
    ttlMs: number,
    loader: Loader<T>,
  ): Promise<T> {
    let useRedis = false;
    let client: MetricsRedisClient | undefined;
    try {
      useRedis = this.redisConfigured();
      if (useRedis) client = this.redisProvider();
    } catch (error) {
      logger.error("Metrics Redis client unavailable; loading without cache", error);
      return loader();
    }

    if (useRedis && !client) {
      logger.error("Metrics Redis client unavailable; loading without cache");
      return loader();
    }

    if (useRedis && client) {
      const generation = this.generations.get(cacheKey) ?? 0;
      let cached: string | null;
      try {
        cached = await this.withTimeout(client.get(cacheKey));
      } catch (error) {
        logger.error("Metrics Redis read failed; loading without cache", error, undefined, {
          key: cacheKey,
        });
        return loader();
      }

      if (cached !== null) {
        try {
          return JSON.parse(cached) as T;
        } catch (error) {
          logger.error("Metrics Redis value was invalid JSON; loading without cache", error, undefined, {
            key: cacheKey,
          });
          return loader();
        }
      }

      const value = await loader();
      try {
        const serialized = JSON.stringify(value);
        if (serialized === undefined)
          throw new TypeError("Metrics cache value is not JSON serializable");
        if ((this.generations.get(cacheKey) ?? 0) === generation) {
          await this.withTimeout(
            client.set(cacheKey, serialized, "PX", Math.max(1, Math.floor(ttlMs))),
          );
        }
      } catch (error) {
        logger.error("Metrics Redis write failed; returning uncached value", error, undefined, {
          key: cacheKey,
        });
      }
      return value;
    }

    return this.getOrSetInMemory(cacheKey, ttlMs, loader);
  }

  private async getOrSetInMemory<T>(
    cacheKey: string,
    ttlMs: number,
    loader: Loader<T>,
  ): Promise<T> {
    const existing = this.entries.get(cacheKey);
    if (existing && existing.expiresAt > Date.now()) return existing.value as T;
    if (existing) this.entries.delete(cacheKey);

    const generation = this.generations.get(cacheKey) ?? 0;
    const value = await loader();
    if ((this.generations.get(cacheKey) ?? 0) === generation) {
      this.entries.set(cacheKey, {
        value,
        expiresAt: Date.now() + Math.max(0, ttlMs),
      });
      this.evictExpiredAndExcess();
    }
    return value;
  }

  private invalidateMemoryPrefix(prefix: string) {
    const keys = new Set([...this.entries.keys(), ...this.pending.keys()]);
    let invalidated = 0;
    for (const key of keys) {
      if (!key.startsWith(prefix)) continue;
      if (this.entries.delete(key)) invalidated += 1;
      if (this.pending.has(key)) {
        this.generations.set(key, (this.generations.get(key) ?? 0) + 1);
        this.pending.delete(key);
        invalidated += 1;
      }
    }
    return invalidated;
  }

  private namespacedKey(key: string) {
    return `${KEY_NAMESPACE}${key}`;
  }

  private async withTimeout<T>(operation: Promise<T>): Promise<T> {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        operation,
        new Promise<never>((_resolve, reject) => {
          timeout = setTimeout(
            () => reject(new Error("Metrics Redis operation timed out")),
            REDIS_OPERATION_TIMEOUT_MS,
          );
        }),
      ]);
    } finally {
      if (timeout) clearTimeout(timeout);
    }
  }

  private evictExpiredAndExcess() {
    const now = Date.now();
    for (const [key, entry] of this.entries) {
      if (entry.expiresAt <= now) this.entries.delete(key);
    }
    const maxEntries = Math.max(0, this.maxEntries);
    while (this.entries.size > maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey === undefined) break;
      this.entries.delete(oldestKey);
    }
  }
}

export const metricsCache = new MetricsCache();
