export const BACKUP_VERSION = 2;

export const personalBackupCollections = [
  "accounts",
  "categories",
  "transactions",
  "budgets",
  "savings_goals",
  "savings_goal_contributions",
  "personal_debts",
  "personal_debt_payments",
  "recurring_transactions",
  "recurring_bills",
] as const;

export type PersonalBackupCollection = typeof personalBackupCollections[number];

export type BackupPreview = {
  backup: Record<string, unknown>;
  exportedAt: string;
  personalCounts: Record<PersonalBackupCollection, number>;
  personalTotal: number;
  groupCount: number;
  groupExpenseCount: number;
};

const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const arrayLength = (value: unknown) => Array.isArray(value) ? value.length : 0;

export function parseBackupPreview(content: string): BackupPreview {
  let parsed: unknown;
  try { parsed = JSON.parse(content); } catch { throw new Error("Tệp JSON không hợp lệ"); }
  if (!isRecord(parsed)) throw new Error("Tệp sao lưu không hợp lệ");
  if (parsed.version !== BACKUP_VERSION) throw new Error(`Chỉ hỗ trợ bản sao lưu phiên bản ${BACKUP_VERSION}`);
  if (typeof parsed.exported_at !== "string" || Number.isNaN(Date.parse(parsed.exported_at))) throw new Error("Bản sao lưu thiếu thời gian xuất hợp lệ");

  const personalCounts = Object.fromEntries(personalBackupCollections.map((key) => [key, arrayLength(parsed[key])])) as Record<PersonalBackupCollection, number>;
  const groups = Array.isArray(parsed.groups) ? parsed.groups : [];
  const groupExpenseCount = groups.reduce((sum, entry) => {
    if (!isRecord(entry)) return sum;
    return sum + arrayLength(entry.expenses);
  }, 0);
  return {
    backup: parsed,
    exportedAt: parsed.exported_at,
    personalCounts,
    personalTotal: Object.values(personalCounts).reduce((sum, count) => sum + count, 0),
    groupCount: groups.length,
    groupExpenseCount,
  };
}
