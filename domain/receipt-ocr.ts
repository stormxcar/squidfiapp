import { parseVndToMinor } from "./money";
import type { TransactionDraft } from "./transaction-draft";

export type ReceiptDraft = TransactionDraft;

const datePatterns = [
  /\b(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})\b/,
  /\b(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})\b/,
];

function normalizeDate(text: string): string | null {
  for (const pattern of datePatterns) {
    const match = text.match(pattern);
    if (!match) continue;
    const [first, second, third] = match.slice(1).map(Number);
    const year = first > 31 ? first : third;
    const month = second;
    const day = first > 31 ? third : first;
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }
  return null;
}

function amountFromToken(token: string): number | null {
  const normalized = token.replace(/\s/g, "").replace(/,/g, ".");
  const digits = normalized.replace(/\./g, "");
  if (!/^\d{3,15}$/.test(digits)) return null;
  try {
    return parseVndToMinor(digits);
  } catch {
    return null;
  }
}

export function parseReceiptText(text: string): ReceiptDraft {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const lower = text.toLocaleLowerCase("vi");
  const totalTerms = /(tổng|thanh toán|total|amount|cộng tiền|phải trả|net)/i;
  const tokenPattern = /\b\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?\b|\b\d{4,15}\b/g;
  const prioritized = lines.filter((line) => totalTerms.test(line));
  const ignoredLine = /(mst|mã số thuế|tax code|điện thoại|phone|tel|hotline|barcode)/i;
  const amountsIn = (source: string[]) => source
    .filter((line) => !ignoredLine.test(line))
    .flatMap((line) => [...line.matchAll(tokenPattern)].map((match) => amountFromToken(match[0])))
    .filter((value): value is number => value !== null);
  const prioritizedAmounts = amountsIn(prioritized);
  const fallbackAmounts = amountsIn(lines);
  const amountCandidates = prioritizedAmounts.length ? prioritizedAmounts : fallbackAmounts;
  const amountMinor = amountCandidates.length ? Math.max(...new Set(amountCandidates)) : null;
  const occurredOn = normalizeDate(text);
  const merchantName = lines.find((line) => !/^\d|^(hóa đơn|invoice|date|ngày|tel|đt|mst)/i.test(line) && !totalTerms.test(line) && line.length >= 3)?.slice(0, 120) ?? null;
  const note = merchantName ?? "Hóa đơn từ ảnh";
  const warnings: string[] = [];
  if (!amountMinor) warnings.push("Chưa nhận diện chắc chắn tổng tiền.");
  if (!occurredOn) warnings.push("Chưa nhận diện được ngày trên hóa đơn.");
  const confidence = Math.round(((prioritizedAmounts.length ? 0.55 : amountMinor ? 0.35 : 0) + (occurredOn ? 0.2 : 0) + (merchantName ? 0.15 : 0)) * 100) / 100;
  return {
    kind: "expense",
    amountMinor,
    occurredOn,
    categoryName: null,
    accountName: null,
    destinationAccountName: null,
    merchantName,
    note: note || (lower ? "Hóa đơn từ ảnh" : ""),
    confidence,
    warnings,
    source: "ocr",
    rawText: text.slice(0, 2000),
  };
}
