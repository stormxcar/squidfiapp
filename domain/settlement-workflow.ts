export type SettlementStatus = "pending" | "requested" | "partial" | "paid" | "confirmed";

export function validatePartialSettlement(amountMinor: number, totalMinor: number): string | null {
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) return "Số đã trả phải lớn hơn 0.";
  if (!Number.isSafeInteger(totalMinor) || totalMinor <= 0) return "Tổng quyết toán không hợp lệ.";
  if (amountMinor >= totalMinor) return "Số trả một phần phải nhỏ hơn tổng quyết toán.";
  return null;
}

export function settlementProgress(status: SettlementStatus, paidMinor: number, totalMinor: number): number {
  if (status === "paid" || status === "confirmed") return 1;
  if (status !== "partial" || totalMinor <= 0) return 0;
  return Math.max(0, Math.min(1, paidMinor / totalMinor));
}
