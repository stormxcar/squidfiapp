export type Account = {
  id: string;
  openingBalanceMinor: number;
  isArchived?: boolean;
};

export type LedgerTransaction = {
  id: string;
  accountId: string;
  kind: "income" | "expense" | "transfer-in" | "transfer-out";
  amountMinor: number;
  occurredOn: string;
  transferPairId?: string;
};

export type BudgetHealth = "safe" | "watch" | "over";

const wholeNumber = /^\d+$/;
const vietnameseDigits = ["không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"] as const;
const groupUnits = ["", "nghìn", "triệu", "tỷ", "nghìn tỷ", "triệu tỷ"] as const;

export function formatVndInput(input: string): string {
  const digits = input.replace(/\D/g, "").slice(0, 15).replace(/^0+(?=\d)/, "");
  if (!digits) return "";
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function vndInputError(input: string): string | null {
  if (!input.trim()) return null;
  const normalized = input.replace(/[.\s,₫đ]/gi, "").trim();
  if (!/^\d+$/.test(normalized)) return "Chỉ nhập chữ số cho số tiền.";
  const value = Number(normalized);
  if (!Number.isSafeInteger(value)) return "Số tiền vượt quá giới hạn cho phép.";
  if (value <= 0) return "Số tiền phải lớn hơn 0.";
  return null;
}

function readThreeDigits(value: number, readHundreds: boolean): string {
  const hundreds = Math.floor(value / 100);
  const tens = Math.floor((value % 100) / 10);
  const units = value % 10;
  const words: string[] = [];
  if (hundreds > 0 || readHundreds) words.push(`${vietnameseDigits[hundreds]} trăm`);
  if (tens > 1) words.push(`${vietnameseDigits[tens]} mươi`);
  else if (tens === 1) words.push("mười");
  else if (units > 0 && (hundreds > 0 || readHundreds)) words.push("lẻ");
  if (units > 0) {
    if (units === 1 && tens > 1) words.push("mốt");
    else if (units === 4 && tens > 1) words.push("tư");
    else if (units === 5 && tens > 0) words.push("lăm");
    else words.push(vietnameseDigits[units]);
  }
  return words.join(" ");
}

export function numberToVietnameseWords(value: number): string {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error("Số tiền không hợp lệ");
  if (value === 0) return "Không đồng";
  const groups: number[] = [];
  let remaining = value;
  while (remaining > 0) {
    groups.push(remaining % 1000);
    remaining = Math.floor(remaining / 1000);
  }
  const words: string[] = [];
  for (let index = groups.length - 1; index >= 0; index -= 1) {
    const group = groups[index];
    if (group === 0) continue;
    words.push(readThreeDigits(group, words.length > 0 && group < 100));
    if (groupUnits[index]) words.push(groupUnits[index]);
  }
  const result = `${words.join(" ")} đồng`;
  return result.charAt(0).toUpperCase() + result.slice(1);
}

export function parseVndToMinor(input: string): number {
  const normalized = input.replace(/[.\s,₫đ]/gi, "").trim();
  if (!wholeNumber.test(normalized)) throw new Error("Số tiền không hợp lệ");
  const value = Number(normalized);
  if (!Number.isSafeInteger(value) || value <= 0) throw new Error("Số tiền phải lớn hơn 0");
  return value;
}

export function formatMoney(value: number): string {
  return `${Math.abs(value).toLocaleString("vi-VN")} đ`;
}

export function calculateAccountBalance(account: Account, transactions: LedgerTransaction[]): number {
  return transactions
    .filter((transaction) => transaction.accountId === account.id)
    .reduce((balance, transaction) => {
      const direction = transaction.kind === "income" || transaction.kind === "transfer-in" ? 1 : -1;
      return balance + direction * transaction.amountMinor;
    }, account.openingBalanceMinor);
}

export function createTransfer(params: {
  pairId: string;
  sourceAccountId: string;
  destinationAccountId: string;
  amountMinor: number;
  occurredOn: string;
}): [LedgerTransaction, LedgerTransaction] {
  if (params.sourceAccountId === params.destinationAccountId) throw new Error("Không thể chuyển trong cùng một tài khoản");
  if (!Number.isSafeInteger(params.amountMinor) || params.amountMinor <= 0) throw new Error("Số tiền chuyển không hợp lệ");

  return [
    { id: `${params.pairId}:out`, accountId: params.sourceAccountId, kind: "transfer-out", amountMinor: params.amountMinor, occurredOn: params.occurredOn, transferPairId: params.pairId },
    { id: `${params.pairId}:in`, accountId: params.destinationAccountId, kind: "transfer-in", amountMinor: params.amountMinor, occurredOn: params.occurredOn, transferPairId: params.pairId },
  ];
}

export function getBudgetHealth(spentMinor: number, limitMinor: number): BudgetHealth {
  if (!Number.isSafeInteger(limitMinor) || limitMinor <= 0) throw new Error("Hạn mức ngân sách phải lớn hơn 0");
  if (spentMinor >= limitMinor) return "over";
  if (spentMinor >= limitMinor * 0.8) return "watch";
  return "safe";
}

export function getNextMonthlyDueDate(currentDueDate: string, paidOn: string): string {
  const due = new Date(`${currentDueDate}T12:00:00Z`);
  const paid = new Date(`${paidOn}T12:00:00Z`);
  if (Number.isNaN(due.getTime()) || Number.isNaN(paid.getTime())) throw new Error("Ngày không hợp lệ");

  const originalDay = due.getUTCDate();
  while (due <= paid) {
    due.setUTCDate(1);
    due.setUTCMonth(due.getUTCMonth() + 1);
    const daysInTargetMonth = new Date(Date.UTC(due.getUTCFullYear(), due.getUTCMonth() + 1, 0)).getUTCDate();
    due.setUTCDate(Math.min(originalDay, daysInTargetMonth));
  }
  return due.toISOString().slice(0, 10);
}
