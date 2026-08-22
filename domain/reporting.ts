export type ReportPreset = "day" | "week" | "month" | "year";
const iso = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

export function reportPresetRange(preset: ReportPreset, anchor = new Date()) {
  const start = new Date(
    anchor.getFullYear(),
    anchor.getMonth(),
    anchor.getDate(),
  );
  const end = new Date(start);
  if (preset === "week") {
    const offset = (start.getDay() + 6) % 7;
    start.setDate(start.getDate() - offset);
    end.setTime(start.getTime());
    end.setDate(end.getDate() + 6);
  }
  if (preset === "month") {
    start.setDate(1);
    end.setFullYear(start.getFullYear(), start.getMonth() + 1, 0);
  }
  if (preset === "year") {
    start.setMonth(0, 1);
    end.setFullYear(start.getFullYear(), 11, 31);
  }
  return { start: iso(start), end: iso(end) };
}

export function comparisonPercent(current: number, previous: number) {
  if (!Number.isFinite(current) || !Number.isFinite(previous)) return null;
  if (previous === 0) return current === 0 ? 0 : null;
  return Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
}

export function reportSeriesMax(series: { income: number; expense: number }[]) {
  return Math.max(
    1,
    ...series.flatMap((item) => [
      Math.max(0, item.income),
      Math.max(0, item.expense),
    ]),
  );
}
