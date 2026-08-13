export type Balance = { memberId: string; amount: number };
export type Transfer = { from: string; to: string; amount: number };

export function splitEqually(total: number, memberIds: string[]): Record<string, number> {
  if (!Number.isInteger(total) || total < 0) throw new Error("Số tiền phải là số nguyên không âm");
  if (memberIds.length === 0) throw new Error("Cần ít nhất một thành viên");

  const base = Math.floor(total / memberIds.length);
  let remainder = total % memberIds.length;

  return [...memberIds].sort().reduce<Record<string, number>>((result, id) => {
    result[id] = base + (remainder > 0 ? 1 : 0);
    remainder -= remainder > 0 ? 1 : 0;
    return result;
  }, {});
}

export function optimizeSettlements(balances: Balance[]): Transfer[] {
  const total = balances.reduce((sum, item) => sum + item.amount, 0);
  if (total !== 0) throw new Error("Tổng số dư phải bằng 0");

  const debtors = balances
    .filter((item) => item.amount < 0)
    .map((item) => ({ ...item, amount: -item.amount }))
    .sort((a, b) => b.amount - a.amount || a.memberId.localeCompare(b.memberId));
  const creditors = balances
    .filter((item) => item.amount > 0)
    .map((item) => ({ ...item }))
    .sort((a, b) => b.amount - a.amount || a.memberId.localeCompare(b.memberId));

  const transfers: Transfer[] = [];
  let debtorIndex = 0;
  let creditorIndex = 0;

  while (debtorIndex < debtors.length && creditorIndex < creditors.length) {
    const debtor = debtors[debtorIndex];
    const creditor = creditors[creditorIndex];
    const amount = Math.min(debtor.amount, creditor.amount);
    transfers.push({ from: debtor.memberId, to: creditor.memberId, amount });
    debtor.amount -= amount;
    creditor.amount -= amount;
    if (debtor.amount === 0) debtorIndex += 1;
    if (creditor.amount === 0) creditorIndex += 1;
  }

  return transfers;
}
