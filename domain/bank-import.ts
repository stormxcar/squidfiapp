import { normalizeCsvHeader } from "./csv";

export type BankTemplateCode = "vietcombank" | "mbbank" | "techcombank" | "bidv" | "vietinbank" | "acb" | "vpbank" | "generic";
export type ImportDetection = "fee" | "transfer" | "internal_transfer" | null;
export type ImportDraftRow = {
  rowIndex: number;
  occurredOn: string;
  note: string;
  amountMinor: number;
  kind: "expense" | "income" | "transfer";
  accountId: string;
  categoryId: string | null;
  transferDirection?: "in" | "out" | null;
  transferPairKey?: string | null;
  detection?: ImportDetection;
};

const bankTemplates: { code: Exclude<BankTemplateCode, "generic">; name: string; signals: string[] }[] = [
  { code: "vietcombank", name: "Vietcombank", signals: ["vietcombank", "vcb", "sotienghi no", "sotienghico"] },
  { code: "mbbank", name: "MB Bank", signals: ["mbbank", "mb bank", "mat giaodich", "sotienghino"] },
  { code: "techcombank", name: "Techcombank", signals: ["techcombank", "tcb", "ngayhach toan"] },
  { code: "bidv", name: "BIDV", signals: ["bidv", "sothamchieu", "phatsinhno"] },
  { code: "vietinbank", name: "VietinBank", signals: ["vietinbank", "ctg", "sotien no"] },
  { code: "acb", name: "ACB", signals: ["acb", "ngayhieuluc", "giaodich"] },
  { code: "vpbank", name: "VPBank", signals: ["vpbank", "vp bank", "ngaygiaodich"] },
];

export function detectBankTemplate(headers: string[], fileName = "") {
  const headerText = headers.map(normalizeCsvHeader).join(" ");
  const fileText = normalizeCsvHeader(fileName);
  let best: { code: BankTemplateCode; name: string; score: number } = { code: "generic", name: "CSV thông dụng", score: 0 };
  for (const template of bankTemplates) {
    const score = template.signals.reduce((total, signal) => {
      const normalized = normalizeCsvHeader(signal);
      return total + (fileText.includes(normalized) ? 3 : 0) + (headerText.includes(normalized) ? 1 : 0);
    }, 0);
    if (score > best.score) best = { code: template.code, name: template.name, score };
  }
  return { ...best, confidence: best.score >= 3 ? "high" as const : best.score > 0 ? "medium" as const : "generic" as const };
}

export function detectImportNote(note: string): Exclude<ImportDetection, "internal_transfer"> {
  const value = normalizeCsvHeader(note);
  if (/(phidichvu|phigiaodich|phichuyenkhoan|phiduytri|phisms|bankfee|servicefee|chargefee)/.test(value)) return "fee";
  if (/(chuyenkhoan|chuyentien|transfer|ckden|ckdi|naprutnoibo)/.test(value)) return "transfer";
  return null;
}

/** Pairs only unambiguous opposite entries on the same date, amount and different accounts. */
export function detectInternalTransferPairs(rows: ImportDraftRow[]) {
  const result = rows.map((row) => ({ ...row, detection: row.detection ?? detectImportNote(row.note), transferPairKey: null as string | null }));
  const groups = new Map<string, number[]>();
  result.forEach((row, index) => {
    if (row.kind === "transfer" || !row.accountId || row.amountMinor <= 0) return;
    const key = `${row.occurredOn}|${row.amountMinor}`;
    groups.set(key, [...(groups.get(key) ?? []), index]);
  });
  for (const indexes of groups.values()) {
    if (indexes.length !== 2) continue;
    const [leftIndex, rightIndex] = indexes;
    const left = result[leftIndex];
    const right = result[rightIndex];
    if (left.kind === right.kind || left.accountId === right.accountId) continue;
    if (left.detection !== "transfer" && right.detection !== "transfer") continue;
    const key = `pair-${Math.min(left.rowIndex, right.rowIndex)}-${Math.max(left.rowIndex, right.rowIndex)}`;
    result[leftIndex] = { ...left, kind: "transfer", detection: "internal_transfer", transferPairKey: key, transferDirection: left.kind === "income" ? "in" : "out", categoryId: null };
    result[rightIndex] = { ...right, kind: "transfer", detection: "internal_transfer", transferPairKey: key, transferDirection: right.kind === "income" ? "in" : "out", categoryId: null };
  }
  return result;
}

export function importRowErrors(row: ImportDraftRow, options: { accountIds: ReadonlySet<string>; categoryKinds: ReadonlyMap<string, "expense" | "income" | "transfer">; today: string }) {
  const errors: string[] = [];
  if (!isValidIsoDate(row.occurredOn)) errors.push("Ngày giao dịch không hợp lệ.");
  else if (row.occurredOn > options.today) errors.push("Ngày giao dịch không được ở tương lai.");
  if (!Number.isSafeInteger(row.amountMinor) || row.amountMinor <= 0) errors.push("Số tiền phải lớn hơn 0.");
  if (!row.note.trim()) errors.push("Nội dung không được để trống.");
  else if (row.note.trim().length > 500) errors.push("Nội dung tối đa 500 ký tự.");
  if (!options.accountIds.has(row.accountId)) errors.push("Tài khoản không còn khả dụng.");
  if (row.kind === "transfer") {
    if (!row.transferPairKey || !row.transferDirection) errors.push("Chuyển khoản nội bộ chưa có đủ cặp đối ứng.");
  } else if (!row.categoryId || options.categoryKinds.get(row.categoryId) !== row.kind) {
    errors.push(`Danh mục không phù hợp khoản ${row.kind === "income" ? "thu" : "chi"}.`);
  }
  return errors;
}

export function chunkRows<T>(rows: T[], size = 400) {
  if (!Number.isSafeInteger(size) || size <= 0) throw new Error("Kích thước chunk không hợp lệ");
  const chunks: T[][] = [];
  for (let index = 0; index < rows.length; index += size) chunks.push(rows.slice(index, index + size));
  return chunks;
}

function isValidIsoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}
