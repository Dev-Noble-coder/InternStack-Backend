import Redis from "ioredis";
import { config } from "../config";

let redisClient: Redis | undefined;

export function isRedisConfigured() {
  return Boolean(config.REDIS_URL);
}

export function getRedisClient(): Redis | undefined {
  if (!config.REDIS_URL) return undefined;
  redisClient ??= new Redis(config.REDIS_URL, { maxRetriesPerRequest: null });
  return redisClient;
}

export async function closeRedisClient() {
  const client = redisClient;
  redisClient = undefined;
  await client?.quit();
}
