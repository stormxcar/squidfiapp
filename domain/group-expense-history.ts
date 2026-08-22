export type GroupExpenseCursorRow = { id: string; occurred_on: string };

export function mergeCursorPage<T extends { id: string }>(current: T[], page: T[], reset: boolean): T[] {
  if (reset) return page;
  const known = new Set(current.map((item) => item.id));
  return [...current, ...page.filter((item) => !known.has(item.id))];
}

export function groupExpenseCursor(rows: GroupExpenseCursorRow[]): { occurredOn: string; id: string } | null {
  const last = rows.at(-1);
  return last ? { occurredOn: last.occurred_on, id: last.id } : null;
}

export function validateAmountRange(minMinor: number | null, maxMinor: number | null): string | null {
  if (minMinor !== null && (!Number.isSafeInteger(minMinor) || minMinor < 0)) return "Số tiền tối thiểu không hợp lệ.";
  if (maxMinor !== null && (!Number.isSafeInteger(maxMinor) || maxMinor < 0)) return "Số tiền tối đa không hợp lệ.";
  if (minMinor !== null && maxMinor !== null && minMinor > maxMinor) return "Số tiền tối thiểu phải nhỏ hơn tối đa.";
  return null;
}
