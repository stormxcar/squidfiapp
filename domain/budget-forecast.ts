export type BudgetForecastInput = { limitMinor: number; rolloverMinor: number; spentMinor: number; periodStart: string; periodEnd: string; today: string };
export type BudgetForecast = { projectedMinor: number; availableMinor: number; projectedOverrunMinor: number; progress: number };
export type BudgetThreshold = "safe" | "attention" | "over" | "critical";

export function calculateBudgetForecast(input: BudgetForecastInput): BudgetForecast {
  const start = dateNumber(input.periodStart);
  const end = dateNumber(input.periodEnd);
  const current = dateNumber(input.today);
  const totalDays = Math.max(1, Math.floor((end - start) / 86400000) + 1);
  const elapsedDays = current < start ? 0 : Math.min(totalDays, Math.floor((current - start) / 86400000) + 1);
  const projectedMinor = elapsedDays === 0 ? 0 : elapsedDays >= totalDays ? input.spentMinor : Math.ceil(input.spentMinor * totalDays / elapsedDays);
  const availableMinor = input.limitMinor + Math.max(0, input.rolloverMinor) - input.spentMinor;
  return { projectedMinor, availableMinor, projectedOverrunMinor: Math.max(0, projectedMinor - (input.limitMinor + Math.max(0, input.rolloverMinor))), progress: input.limitMinor > 0 ? input.spentMinor / (input.limitMinor + Math.max(0, input.rolloverMinor)) : 0 };
}

export function budgetThreshold(progress: number): BudgetThreshold {
  if (!Number.isFinite(progress) || progress < 0.8) return "safe";
  if (progress < 1) return "attention";
  if (progress < 1.2) return "over";
  return "critical";
}

export function remainingBudgetPerDay(availableMinor: number, daysRemaining: number) {
  if (!Number.isFinite(availableMinor) || !Number.isFinite(daysRemaining) || daysRemaining <= 0) return 0;
  return Math.max(0, Math.floor(availableMinor / Math.max(1, Math.floor(daysRemaining))));
}

function dateNumber(value: string) { const [year, month, day] = value.split("-").map(Number); return Date.UTC(year, month - 1, day); }
