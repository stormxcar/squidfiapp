export type BalanceEntry = { kind: "expense" | "income" | "transfer"; amountMinor: number; transferDirection?: "in" | "out" | null };

export function calculateAccountBalance(openingBalanceMinor: number, entries: BalanceEntry[]) {
  return entries.reduce((balance, entry) => {
    if (!Number.isSafeInteger(entry.amountMinor) || entry.amountMinor <= 0) return balance;
    if (entry.kind === "income" || (entry.kind === "transfer" && entry.transferDirection === "in")) return balance + entry.amountMinor;
    if (entry.kind === "expense" || (entry.kind === "transfer" && entry.transferDirection === "out")) return balance - entry.amountMinor;
    return balance;
  }, openingBalanceMinor);
}

export const availableCredit = (currentBalanceMinor: number, creditLimitMinor: number) => Math.max(0, creditLimitMinor + currentBalanceMinor);
export const reconciliationDifference = (currentBalanceMinor: number, enteredMinor: number, creditCard = false) => (creditCard ? -Math.abs(enteredMinor) : enteredMinor) - currentBalanceMinor;

export function categoryParentError(categoryId: string | null, parentId: string | null, kind: string, candidates: { id: string; parentId: string | null; kind: string; archived?: boolean }[]) {
  if (!parentId) return null;
  if (categoryId === parentId) return "Danh mục không thể làm cha của chính nó.";
  const parent = candidates.find((item) => item.id === parentId && !item.archived);
  if (!parent || parent.kind !== kind) return "Danh mục cha phải tồn tại và cùng loại.";
  if (categoryId && parent.parentId === categoryId) return "Không thể tạo vòng lặp danh mục.";
  return null;
}
