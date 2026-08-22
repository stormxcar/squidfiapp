export type NotificationCursor = { id: string; created_at: string };

export function mergeNotificationPage<T extends { id: string }>(
  current: readonly T[],
  page: readonly T[],
  reset: boolean,
) {
  if (reset) return [...page];
  const existing = new Set(current.map((item) => item.id));
  return [...current, ...page.filter((item) => !existing.has(item.id))];
}

export function nextNotificationCursor<T extends NotificationCursor>(
  page: readonly T[],
  previous: T | null,
  reset: boolean,
) {
  return page.at(-1) ?? (reset ? null : previous);
}

export function pushRetryDelayMinutes(attempt: number) {
  return Math.min(60, 2 ** Math.max(1, attempt));
}
