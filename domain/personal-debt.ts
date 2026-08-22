export type PersonalDebtStatus = "open" | "partial" | "settled";

export function debtRemaining(amountMinor: number, paidMinor: number) {
  return Math.max(0, amountMinor - paidMinor);
}

export function debtStatus(amountMinor: number, paidMinor: number): PersonalDebtStatus {
  if (paidMinor <= 0) return "open";
  return paidMinor >= amountMinor ? "settled" : "partial";
}

export function debtPaymentError(amountMinor: number, remainingMinor: number) {
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) return "Số tiền trả phải lớn hơn 0.";
  if (amountMinor > remainingMinor) return "Số tiền trả không được lớn hơn dư nợ còn lại.";
  return null;
}

export function isDebtOverdue(dueOn: string | null, status: PersonalDebtStatus, today: string) {
  return Boolean(dueOn && status !== "settled" && dueOn < today);
}
