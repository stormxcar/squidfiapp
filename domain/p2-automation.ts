export type ReportFrequency = "weekly" | "monthly";
export type RuleMatchType = "contains" | "starts_with" | "exact";

export function nextReportRun(
  frequency: ReportFrequency,
  hour: number,
  now = new Date(),
) {
  if (!Number.isInteger(hour) || hour < 0 || hour > 23)
    throw new Error("Giờ gửi báo cáo không hợp lệ");
  const next = new Date(now);
  next.setHours(hour, 0, 0, 0);
  if (next <= now) next.setDate(next.getDate() + 1);
  if (frequency === "weekly") {
    const daysUntilMonday = (8 - next.getDay()) % 7;
    next.setDate(next.getDate() + daysUntilMonday);
  } else {
    next.setMonth(next.getMonth() + (next.getDate() === 1 ? 0 : 1), 1);
  }
  return next.toISOString();
}

export function ruleMatches(
  value: string,
  pattern: string,
  type: RuleMatchType,
) {
  const source = value.trim().toLocaleLowerCase("vi");
  const target = pattern.trim().toLocaleLowerCase("vi");
  if (target.length < 2) return false;
  if (type === "exact") return source === target;
  if (type === "starts_with") return source.startsWith(target);
  return source.includes(target);
}

export function reportShareStatus(
  input: {
    revokedAt?: string | null;
    expiresAt: string;
    viewCount: number;
    maxViews: number;
  },
  now = Date.now(),
) {
  if (input.revokedAt) return "revoked" as const;
  if (Date.parse(input.expiresAt) <= now) return "expired" as const;
  if (input.viewCount >= input.maxViews) return "exhausted" as const;
  return "active" as const;
}

export function auditLabel(entity: string, action: string) {
  const entityLabels: Record<string, string> = {
    profiles: "Hồ sơ",
    accounts: "Tài khoản",
    categories: "Danh mục",
    transactions: "Giao dịch",
    budgets: "Ngân sách",
    merchants: "Merchant",
    savings_goals: "Mục tiêu tiết kiệm",
    savings_goal_contributions: "Đóng góp tiết kiệm",
    personal_debts: "Khoản nợ",
    recurring_transactions: "Giao dịch định kỳ",
    recurring_bills: "Hóa đơn định kỳ",
    report_schedules: "Lịch báo cáo",
    report_shares: "Liên kết báo cáo",
    transaction_category_rules: "Quy tắc phân loại",
  };
  const actionLabels: Record<string, string> = {
    created: "Đã tạo",
    updated: "Đã cập nhật",
    deleted: "Đã xóa",
  };
  return `${actionLabels[action] ?? "Đã thay đổi"} ${entityLabels[entity]?.toLocaleLowerCase("vi") ?? "dữ liệu"}`;
}
