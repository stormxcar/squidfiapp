export type BudgetForecastInput = { limitMinor: number; rolloverMinor: number; spentMinor: number; periodStart: string; periodEnd: string; today: string };
export type BudgetForecast = { projectedMinor: number; availableMinor: number; projectedOverrunMinor: number; progress: number };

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

function dateNumber(value: string) { const [year, month, day] = value.split("-").map(Number); return Date.UTC(year, month - 1, day); }
