export const FINANCE_CACHE_VERSION = 1;
export const MAX_CACHED_TRANSACTIONS = 200;
export const MAX_OFFLINE_OPERATIONS = 100;

export function retryDelayMs(attempt: number, random = 0.5) {
  const base = Math.min(
    60_000,
    1_000 * 2 ** Math.max(0, Math.min(attempt, 6)),
  );
  return Math.round(base * (0.75 + Math.max(0, Math.min(random, 1)) * 0.5));
}

export function isRetryableNetworkError(error: unknown) {
  const value = error as { message?: string; status?: number; code?: string } | null;
  if (!value) return false;
  if (
    typeof value.status === "number" &&
    (value.status === 408 || value.status === 429 || value.status >= 500)
  )
    return true;
  return (
    /network|fetch|timeout|offline|connection|socket|abort/i.test(
      value.message ?? "",
    ) || ["PGRST000", "08000", "08003", "08006"].includes(value.code ?? "")
  );
}

export function trimCacheTransactions<T>(items: T[]) {
  return items.slice(0, MAX_CACHED_TRANSACTIONS);
}

export function isFreshCache(
  savedAt: number,
  now = Date.now(),
  maxAgeMs = 7 * 86_400_000,
) {
  return (
    Number.isFinite(savedAt) && savedAt <= now && now - savedAt <= maxAgeMs
  );
}
