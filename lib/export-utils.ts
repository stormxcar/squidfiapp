import * as FileSystem from "expo-file-system/legacy";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { supabase } from "@/lib/supabase";
import type { FinanceTransaction } from "@/data/finance-context";

const csvCell = (value: unknown) => `"${String(value ?? "").replace(/"/g, '""')}"`;
const safeFileName = (value: string) => value.replace(/[^a-z0-9-_]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "muc-export";
const shareFile = async (uri: string, mimeType: string, dialogTitle: string) => {
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType, dialogTitle, UTI: mimeType === "application/pdf" ? "com.adobe.pdf" : undefined });
  return uri;
};

export async function shareCapturedImage(uri: string) {
  return shareFile(uri, "image/png", "Chia sẻ ảnh báo cáo nhóm");
}

export async function exportTransactionsCsv(transactions: FinanceTransaction[]) {
  const header = ["id", "ngay", "noi_dung", "danh_muc", "tai_khoan", "loai", "so_tien_vnd"];
  const rows = transactions.map((item) => [item.id, item.occurredOn, item.title, item.category, item.account, item.kind, item.amount]);
  const csv = [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
  const uri = `${FileSystem.documentDirectory}${safeFileName(`muc-giao-dich-${new Date().toISOString().slice(0, 10)}`)}.csv`;
  await FileSystem.writeAsStringAsync(uri, `\uFEFF${csv}`);
  return shareFile(uri, "text/csv", "Xuất CSV giao dịch");
}

export async function buildUserBackup(userId: string) {
  const [profile, accounts, categories, transactions, budgets] = await Promise.all([
    supabase.from("profiles").select("display_name,avatar_url,locale,timezone,base_currency").eq("id", userId).single(),
    supabase.from("accounts").select("id,name,type,currency,opening_balance_minor,is_archived").eq("owner_id", userId),
    supabase.from("categories").select("id,name,kind,icon_key,color_token,is_default").eq("owner_id", userId),
    supabase.from("transactions").select("id,account_id,category_id,kind,amount_minor,currency,note,occurred_on").eq("owner_id", userId).order("occurred_on", { ascending: false }),
    supabase.from("budgets").select("id,category_id,limit_minor,period_start,period_end").eq("owner_id", userId),
  ]);
  const firstError = profile.error ?? accounts.error ?? categories.error ?? transactions.error ?? budgets.error;
  if (firstError) throw firstError;
  return { version: 1, exported_at: new Date().toISOString(), profile: profile.data, accounts: accounts.data ?? [], categories: categories.data ?? [], transactions: transactions.data ?? [], budgets: budgets.data ?? [] };
}

export async function exportUserBackup(userId: string) {
  const backup = await buildUserBackup(userId);
  const uri = `${FileSystem.documentDirectory}${safeFileName(`muc-backup-${new Date().toISOString().slice(0, 10)}`)}.json`;
  await FileSystem.writeAsStringAsync(uri, JSON.stringify(backup, null, 2));
  return shareFile(uri, "application/json", "Sao lưu dữ liệu Mực");
}

export async function restoreUserBackup(content: string) {
  let parsed: unknown;
  try { parsed = JSON.parse(content); } catch { throw new Error("Tệp JSON không hợp lệ"); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Tệp sao lưu không hợp lệ");
  const backup = parsed as Record<string, unknown>;
  if (backup.version !== 1) throw new Error("Phiên bản sao lưu không được hỗ trợ");
  const { data, error } = await supabase.rpc("restore_user_backup", { p_backup: backup });
  if (error) throw error;
  return data as { accounts: number; categories: number; transactions: number; budgets: number };
}

export async function exportTransactionsPdf(transactions: FinanceTransaction[]) {
  const expense = transactions.filter((item) => item.amount < 0).reduce((sum, item) => sum + Math.abs(item.amount), 0);
  const rows = transactions.slice(0, 100).map((item) => `<tr><td>${item.occurredOn}</td><td>${escapeHtml(item.title)}</td><td>${escapeHtml(item.category)}</td><td class="amount">${Math.abs(item.amount).toLocaleString("vi-VN")} đ</td></tr>`).join("");
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"/><style>body{font-family:Arial;color:#102a2a;padding:24px}h1{font-size:22px}p{color:#607575}table{width:100%;border-collapse:collapse;margin-top:20px}th,td{text-align:left;padding:9px 6px;border-bottom:1px solid #dce8e5;font-size:11px}.amount{text-align:right;font-weight:bold}th{color:#607575;font-size:10px;text-transform:uppercase}</style></head><body><h1>Báo cáo giao dịch Mực</h1><p>${new Date().toLocaleDateString("vi-VN")} · Tổng chi: <b>${expense.toLocaleString("vi-VN")} đ</b></p><table><thead><tr><th>Ngày</th><th>Nội dung</th><th>Danh mục</th><th style="text-align:right">Số tiền</th></tr></thead><tbody>${rows}</tbody></table></body></html>`;
  const result = await Print.printToFileAsync({ html });
  return shareFile(result.uri, "application/pdf", "Xuất PDF giao dịch");
}

export async function exportGroupReportPdf(input: {
  groupName: string;
  totalMinor: number;
  members: { name: string; balance: number }[];
  settlements: { from: string; to: string; amount: number }[];
}) {
  const memberRows = input.members.map((member) => `<tr><td>${escapeHtml(member.name)}</td><td class="amount">${member.balance >= 0 ? "Nhận lại" : "Cần trả"}</td><td class="amount">${formatVnd(member.balance)} đ</td></tr>`).join("");
  const settlementRows = input.settlements.map((item) => `<tr><td>${escapeHtml(item.from)}</td><td>${escapeHtml(item.to)}</td><td class="amount">${formatVnd(item.amount)} đ</td></tr>`).join("");
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"/><style>body{font-family:Arial;color:#102a2a;padding:24px}h1{font-size:22px}h2{font-size:15px;margin-top:26px}p{color:#607575}table{width:100%;border-collapse:collapse;margin-top:12px}th,td{text-align:left;padding:9px 6px;border-bottom:1px solid #dce8e5;font-size:11px}.amount{text-align:right;font-weight:bold}th{color:#607575;font-size:10px;text-transform:uppercase}</style></head><body><h1>${escapeHtml(input.groupName)}</h1><p>Báo cáo chi tiêu nhóm · ${new Date().toLocaleDateString("vi-VN")}</p><p>Tổng chi chung: <b>${formatVnd(input.totalMinor)} đ</b></p><h2>Số dư thành viên</h2><table><thead><tr><th>Thành viên</th><th>Trạng thái</th><th style="text-align:right">Số tiền</th></tr></thead><tbody>${memberRows || "<tr><td colspan=3>Chưa có dữ liệu</td></tr>"}</tbody></table><h2>Cần quyết toán</h2><table><thead><tr><th>Từ</th><th>Đến</th><th style="text-align:right">Số tiền</th></tr></thead><tbody>${settlementRows || "<tr><td colspan=3>Nhóm đang cân bằng</td></tr>"}</tbody></table></body></html>`;
  const result = await Print.printToFileAsync({ html });
  return shareFile(result.uri, "application/pdf", "Chia sẻ PDF báo cáo nhóm");
}

function escapeHtml(value: string) { return value.replace(/[&<>'"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[character] ?? character)); }
function formatVnd(value: number) { return Math.abs(value).toLocaleString("vi-VN"); }
