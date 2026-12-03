import { metricsCache } from "../metricsCache";

export const ADMIN_METRICS_PREFIX = "admin:metrics:";
export const ADMIN_METRICS_TTL_MS = 5 * 60 * 1000;

export function invalidateAdminMetrics(): Promise<number> {
  return metricsCache.invalidatePrefix(ADMIN_METRICS_PREFIX);
}
