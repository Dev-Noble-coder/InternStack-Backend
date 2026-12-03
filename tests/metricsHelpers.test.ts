import express from "express";
import request from "supertest";
import { errorHandler } from "../src/middleware/errorHandler";
import { MetricsCache, MetricsRedisClient } from "../src/services/metricsCache";
import { logger } from "../src/logging/logger";
import {
  ADMIN_METRICS_PREFIX,
  invalidateAdminMetrics,
} from "../src/services/metrics/cache";
import { metricsCache } from "../src/services/metricsCache";
import {
  metricsExpiringListingsQuery,
  getMetricsRangeDates,
  metricsTopCompaniesQuery,
  schemas,
  validateQuery,
} from "../src/validation";

describe("metrics query validation and date ranges", () => {
  it("validates and defaults top-company and expiring-listing query values", () => {
    expect(metricsTopCompaniesQuery.safeParse({}).data).toEqual({
      range: "30d",
      limit: 5,
    });
    expect(metricsTopCompaniesQuery.safeParse({ range: "90d", limit: "20" }).data).toEqual({
      range: "90d",
      limit: 20,
    });
    expect(metricsTopCompaniesQuery.safeParse({ limit: "0" }).success).toBe(false);
    expect(metricsTopCompaniesQuery.safeParse({ limit: "21" }).success).toBe(false);
    expect(metricsExpiringListingsQuery.safeParse({}).data).toEqual({ days: 7 });
    expect(metricsExpiringListingsQuery.safeParse({ days: "30" }).data).toEqual({ days: 30 });
    expect(metricsExpiringListingsQuery.safeParse({ days: "31" }).success).toBe(false);
  });

  it("aligns current and previous windows to Lagos midnights, including a UTC date rollover", () => {
    const dates = getMetricsRangeDates(
      "7d",
      new Date("2026-12-31T23:30:00.000Z"),
    );
    expect(dates.start.toISOString()).toBe("2026-12-25T23:00:00.000Z");
    expect(dates.end.toISOString()).toBe("2027-01-01T23:00:00.000Z");
    expect(dates.previousStart.toISOString()).toBe("2026-12-18T23:00:00.000Z");
    expect(dates.previousEnd.toISOString()).toBe("2026-12-25T23:00:00.000Z");
  });

  it.each([
    ["7d", 7],
    ["30d", 30],
    ["90d", 90],
  ] as const)("uses equal %s current and previous window lengths", (range, days) => {
    const { start, end, previousStart, previousEnd } = getMetricsRangeDates(
      range,
      new Date("2026-06-10T08:45:00.000Z"),
    );
    expect(end.getTime() - start.getTime()).toBe(days * 24 * 60 * 60 * 1000);
    expect(previousEnd.getTime() - previousStart.getTime()).toBe(
      days * 24 * 60 * 60 * 1000,
    );
    expect(previousEnd.getTime()).toBe(start.getTime());
  });

  it("stores parsed Express 5 query values in res.locals and keeps the standard validation error shape", async () => {
    const app = express();
    app.get("/metrics", validateQuery(schemas.metricsRangeQuery), (_req, res) => {
      res.json({ query: res.locals.query });
    });
    app.use(errorHandler);

    const valid = await request(app).get("/metrics?range=7d").expect(200);
    expect(valid.body.query).toEqual({ range: "7d" });
    const defaulted = await request(app).get("/metrics").expect(200);
    expect(defaulted.body.query).toEqual({ range: "30d" });
    const invalid = await request(app).get("/metrics?range=all").expect(400);
    expect(invalid.body.error).toMatchObject({
      code: "VALIDATION_ERROR",
      message: "Request validation failed",
    });
    expect(invalid.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: "range" })]),
    );
  });
});

describe("metrics cache", () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  const memoryCache = (maxEntries?: number) =>
    new MetricsCache({ maxEntries, redisConfigured: () => false });

  it("expires values after the requested TTL and defaults to 60 seconds", async () => {
    jest.useFakeTimers();
    const cache = memoryCache();
    const loader = jest.fn().mockResolvedValueOnce("first").mockResolvedValue("second");

    await expect(cache.getOrSet("short", 1000, loader)).resolves.toBe("first");
    await jest.advanceTimersByTimeAsync(999);
    await expect(cache.getOrSet("short", 1000, loader)).resolves.toBe("first");
    await jest.advanceTimersByTimeAsync(1);
    await expect(cache.getOrSet("short", 1000, loader)).resolves.toBe("second");

    const defaultLoader = jest.fn().mockResolvedValueOnce(1).mockResolvedValue(2);
    await expect(cache.getOrSet("default", defaultLoader)).resolves.toBe(1);
    await jest.advanceTimersByTimeAsync(59_999);
    await expect(cache.getOrSet("default", defaultLoader)).resolves.toBe(1);
    await jest.advanceTimersByTimeAsync(1);
    await expect(cache.getOrSet("default", defaultLoader)).resolves.toBe(2);
  });

  it("evicts the oldest entry when the maximum entry count is exceeded", async () => {
    const cache = memoryCache(2);
    await cache.getOrSet("one", 10_000, () => 1);
    await cache.getOrSet("two", 10_000, () => 2);
    await cache.getOrSet("three", 10_000, () => 3);
    const reloadOne = jest.fn().mockReturnValue(10);

    await expect(cache.getOrSet("one", 10_000, reloadOne)).resolves.toBe(10);
    expect(reloadOne).toHaveBeenCalledTimes(1);
  });

  it("deduplicates concurrent loads for the same key", async () => {
    const cache = memoryCache();
    let resolveLoader!: (value: string) => void;
    const loader = jest.fn(
      () => new Promise<string>((resolve) => (resolveLoader = resolve)),
    );
    const first = cache.getOrSet("shared", 1000, loader);
    const second = cache.getOrSet("shared", 1000, loader);

    expect(loader).toHaveBeenCalledTimes(1);
    await Promise.resolve();
    expect(loader).toHaveBeenCalledTimes(1);
    resolveLoader("loaded");
    await expect(Promise.all([first, second])).resolves.toEqual([
      "loaded",
      "loaded",
    ]);
  });

  it("invalidates matching keys, keeps other prefixes, and prevents stale in-flight loads from recaching", async () => {
    const cache = memoryCache();
    await cache.getOrSet("admin:metrics:overview", 10_000, () => "stale");
    await cache.getOrSet("student:metrics:me", 10_000, () => "student");
    let resolveOld!: (value: string) => void;
    const oldLoad = cache.getOrSet(
      "admin:metrics:pipeline",
      10_000,
      () => new Promise<string>((resolve) => (resolveOld = resolve)),
    );
    await Promise.resolve();
    await cache.invalidatePrefix("admin:metrics:");
    const freshLoad = cache.getOrSet(
      "admin:metrics:pipeline",
      10_000,
      () => "fresh",
    );
    await expect(freshLoad).resolves.toBe("fresh");
    resolveOld("stale");
    await oldLoad;

    await expect(
      cache.getOrSet("admin:metrics:overview", 10_000, () => "reloaded"),
    ).resolves.toBe("reloaded");
    await expect(
      cache.getOrSet("admin:metrics:pipeline", 10_000, () => "reloaded"),
    ).resolves.toBe("fresh");
    await expect(
      cache.getOrSet("student:metrics:me", 10_000, () => "reloaded"),
    ).resolves.toBe("student");
  });

  it("invalidates all admin metrics keys through the shared helper", async () => {
    const invalidate = jest.spyOn(metricsCache, "invalidatePrefix").mockResolvedValue(0);
    await invalidateAdminMetrics();
    expect(invalidate).toHaveBeenCalledWith(ADMIN_METRICS_PREFIX);
  });

  it("uses Redis JSON values, namespaced keys, and the requested TTL", async () => {
    const values = new Map<string, string>();
    const redis = {
      get: jest.fn(async (key: string) => values.get(key) ?? null),
      set: jest.fn(async (key: string, value: string) => {
        values.set(key, value);
        return "OK";
      }),
      scan: jest.fn(async () => ["0", []] as [string, string[]]),
      del: jest.fn(async () => 0),
    } as unknown as MetricsRedisClient;
    const cache = new MetricsCache({
      redisConfigured: () => true,
      redisProvider: () => redis,
    });

    await expect(cache.getOrSet("admin:metrics:overview", 300_000, () => ({ total: 4 })))
      .resolves.toEqual({ total: 4 });
    expect(redis.set).toHaveBeenCalledWith(
      "metrics:admin:metrics:overview",
      JSON.stringify({ total: 4 }),
      "PX",
      300_000,
    );
    await expect(cache.getOrSet("admin:metrics:overview", 300_000, () => ({ total: 5 })))
      .resolves.toEqual({ total: 4 });
  });

  it("runs the loader uncached when Redis is down", async () => {
    const redis = {
      get: jest.fn().mockRejectedValue(new Error("Redis unavailable")),
      set: jest.fn(),
      scan: jest.fn(),
      del: jest.fn(),
    } as unknown as MetricsRedisClient;
    const cache = new MetricsCache({
      redisConfigured: () => true,
      redisProvider: () => redis,
    });
    const loader = jest.fn().mockResolvedValue({ ok: true });
    jest.spyOn(logger, "error").mockImplementation(() => undefined);

    await expect(cache.getOrSet("admin:metrics:down", 300_000, loader)).resolves.toEqual({ ok: true });
    await expect(cache.getOrSet("admin:metrics:down", 300_000, loader)).resolves.toEqual({ ok: true });
    expect(loader).toHaveBeenCalledTimes(2);
    expect(redis.set).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalled();
  });

  it("invalidates Redis keys with SCAN MATCH and batched DEL", async () => {
    const redis = {
      get: jest.fn(),
      set: jest.fn(),
      scan: jest.fn()
        .mockResolvedValueOnce(["17", ["metrics:admin:metrics:a", "metrics:admin:metrics:b"]])
        .mockResolvedValueOnce(["0", ["metrics:admin:metrics:c"]]),
      del: jest.fn().mockResolvedValue(2).mockResolvedValueOnce(2).mockResolvedValueOnce(1),
    } as unknown as MetricsRedisClient;
    const cache = new MetricsCache({
      redisConfigured: () => true,
      redisProvider: () => redis,
    });

    await expect(cache.invalidatePrefix("admin:metrics:")).resolves.toBe(3);
    expect(redis.scan).toHaveBeenNthCalledWith(1, "0", "MATCH", "metrics:admin:metrics:*", "COUNT", 500);
    expect(redis.scan).toHaveBeenNthCalledWith(2, "17", "MATCH", "metrics:admin:metrics:*", "COUNT", 500);
    expect(redis.del).toHaveBeenNthCalledWith(1, "metrics:admin:metrics:a", "metrics:admin:metrics:b");
    expect(redis.del).toHaveBeenNthCalledWith(2, "metrics:admin:metrics:c");
  });
});
