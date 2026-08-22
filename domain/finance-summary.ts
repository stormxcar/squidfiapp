export type FinancePeriod = {
  start: string;
  end: string;
};

const pad2 = (value: number) => String(value).padStart(2, "0");

/**
 * Builds calendar dates from the device's local timezone. Avoid using
 * toISOString() here because converting midnight to UTC can move the date to
 * the previous day in positive UTC offsets such as Asia/Ho_Chi_Minh.
 */
export function getLocalMonthRange(date = new Date()): FinancePeriod {
  const year = date.getFullYear();
  const month = date.getMonth();
  const lastDay = new Date(year, month + 1, 0).getDate();
  const monthValue = pad2(month + 1);
  return {
    start: `${year}-${monthValue}-01`,
    end: `${year}-${monthValue}-${pad2(lastDay)}`,
  };
}

export type FinanceSummaryRow = {
  total_balance_minor?: number | string | null;
  period_income_minor?: number | string | null;
  period_expense_minor?: number | string | null;
  transaction_count?: number | string | null;
};

export type FinanceSummary = {
  balance: number;
  periodIncome: number;
  periodExpense: number;
  transactionCount: number;
};

const safeNumber = (value: number | string | null | undefined) => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

export function mapFinanceSummary(row?: FinanceSummaryRow | null): FinanceSummary {
  return {
    balance: safeNumber(row?.total_balance_minor),
    periodIncome: safeNumber(row?.period_income_minor),
    periodExpense: safeNumber(row?.period_expense_minor),
    transactionCount: safeNumber(row?.transaction_count),
  };
}
