import * as FileSystem from "expo-file-system/legacy";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { supabase } from "@/lib/supabase";
import { parseBackupPreview, type BackupPreview } from "@/domain/backup";
import { csvCell, spreadsheetText } from "@/domain/csv";

const safeFileName = (value: string) =>
  value
    .replace(/[^a-z0-9-_]+/gi, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase() || "muc-export";
const shareFile = async (
  uri: string,
  mimeType: string,
  dialogTitle: string,
) => {
  if (await Sharing.isAvailableAsync())
    await Sharing.shareAsync(uri, {
      mimeType,
      dialogTitle,
      UTI:
        mimeType === "application/pdf"
          ? "com.adobe.pdf"
          : mimeType ===
              "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            ? "org.openxmlformats.spreadsheetml.sheet"
            : undefined,
    });
  return uri;
};

export async function shareCapturedImage(uri: string) {
  return shareFile(uri, "image/png", "Chia sẻ ảnh báo cáo nhóm");
}

type ExportTransaction = {
  id: string;
  occurredOn: string;
  title: string;
  category: string;
  account: string;
  kind: string;
  amount: number;
  labels: string[];
};

const mapExportTransaction = (row: any): ExportTransaction => {
  const direction =
    row.kind === "income" || row.transfer_direction === "in" ? 1 : -1;
  const account = Array.isArray(row.accounts) ? row.accounts[0] : row.accounts;
  const category = Array.isArray(row.categories)
    ? row.categories[0]
    : row.categories;
  return {
    id: row.id,
    occurredOn: row.occurred_on,
    title: row.note || "Giao dịch",
    category: category?.name ?? "Chưa phân loại",
    account: account?.name ?? "Tài khoản",
    kind: row.kind,
    amount: direction * Number(row.amount_minor),
    labels: Array.isArray(row.labels) ? row.labels : [],
  };
};

export async function fetchAllTransactionsForExport(
  userId: string,
): Promise<ExportTransaction[]> {
  const result: ExportTransaction[] = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from("transactions")
      .select(
        "id,occurred_on,note,kind,amount_minor,transfer_direction,labels,accounts(name),categories(name)",
      )
      .eq("owner_id", userId)
      .order("occurred_on", { ascending: false })
      .order("id", { ascending: false })
      .range(from, from + pageSize - 1);
    if (error) throw error;
    const page = (data ?? []).map(mapExportTransaction);
    result.push(...page);
    if (page.length < pageSize) break;
  }
  return result;
}

export async function exportTransactionsCsv(userId: string) {
  const transactions = await fetchAllTransactionsForExport(userId);
  return writeTransactionsCsv(transactions, "muc-giao-dich");
}

export async function exportTransactionsXlsx(userId: string) {
  const XLSX = await import("xlsx");
  const transactions = await fetchAllTransactionsForExport(userId);
  const income = transactions
    .filter((item) => item.amount > 0)
    .reduce((sum, item) => sum + item.amount, 0);
  const expense = transactions
    .filter((item) => item.amount < 0)
    .reduce((sum, item) => sum + Math.abs(item.amount), 0);
  const transactionRows = transactions.map((item) => ({
    ID: spreadsheetText(item.id),
    Ngày: item.occurredOn,
    "Nội dung": spreadsheetText(item.title),
    "Danh mục": spreadsheetText(item.category),
    "Tài khoản": spreadsheetText(item.account),
    Loại: item.kind,
    Nhãn: spreadsheetText(item.labels.join(" | ")),
    "Số tiền (VND)": item.amount,
  }));
  const summaryRows = [
    { "Chỉ số": "Số giao dịch", "Giá trị": transactions.length },
    { "Chỉ số": "Tổng thu", "Giá trị": income },
    { "Chỉ số": "Tổng chi", "Giá trị": expense },
    { "Chỉ số": "Dòng tiền ròng", "Giá trị": income - expense },
    { "Chỉ số": "Ngày xuất", "Giá trị": new Date().toLocaleString("vi-VN") },
  ];
  const workbook = XLSX.utils.book_new();
  const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
  const transactionSheet = XLSX.utils.json_to_sheet(transactionRows);
  summarySheet["!cols"] = [{ wch: 20 }, { wch: 24 }];
  transactionSheet["!cols"] = [
    { wch: 38 },
    { wch: 12 },
    { wch: 34 },
    { wch: 20 },
    { wch: 20 },
    { wch: 12 },
    { wch: 24 },
    { wch: 18 },
  ];
  for (let row = 2; row <= transactions.length + 1; row += 1) {
    const cell = transactionSheet[`H${row}`];
    if (cell) cell.z = "#,##0;[Red]-#,##0";
  }
  XLSX.utils.book_append_sheet(workbook, summarySheet, "Tổng quan");
  XLSX.utils.book_append_sheet(workbook, transactionSheet, "Giao dịch");
  const base64 = XLSX.write(workbook, {
    type: "base64",
    bookType: "xlsx",
    compression: true,
  });
  const uri = `${FileSystem.documentDirectory}${safeFileName(`muc-giao-dich-${new Date().toISOString().slice(0, 10)}`)}.xlsx`;
  await FileSystem.writeAsStringAsync(uri, base64, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return shareFile(
    uri,
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Xuất XLSX giao dịch",
  );
}

export async function exportTransactionsCsvByRange(
  userId: string,
  start: string,
  end: string,
) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(start) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(end) ||
    end < start
  )
    throw new Error("Khoảng báo cáo không hợp lệ");
  const result: ExportTransaction[] = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from("transactions")
      .select(
        "id,occurred_on,note,kind,amount_minor,transfer_direction,labels,accounts(name),categories(name)",
      )
      .eq("owner_id", userId)
      .gte("occurred_on", start)
      .lte("occurred_on", end)
      .order("occurred_on", { ascending: false })
      .order("id", { ascending: false })
      .range(from, from + pageSize - 1);
    if (error) throw error;
    const page = (data ?? []).map(mapExportTransaction);
    result.push(...page);
    if (page.length < pageSize) break;
  }
  return writeTransactionsCsv(result, `muc-bao-cao-${start}-${end}`);
}

export async function fetchTransactionsByIdsForExport(
  userId: string,
  ids: string[],
): Promise<ExportTransaction[]> {
  const uniqueIds = [...new Set(ids)];
  const result: ExportTransaction[] = [];
  for (let offset = 0; offset < uniqueIds.length; offset += 200) {
    const batch = uniqueIds.slice(offset, offset + 200);
    const { data, error } = await supabase
      .from("transactions")
      .select(
        "id,occurred_on,note,kind,amount_minor,transfer_direction,labels,accounts(name),categories(name)",
      )
      .eq("owner_id", userId)
      .in("id", batch);
    if (error) throw error;
    result.push(...(data ?? []).map(mapExportTransaction));
  }
  return result.sort(
    (left, right) =>
      right.occurredOn.localeCompare(left.occurredOn) ||
      right.id.localeCompare(left.id),
  );
}

async function writeTransactionsCsv(
  transactions: ExportTransaction[],
  prefix: string,
) {
  const header = [
    "id",
    "ngay",
    "noi_dung",
    "danh_muc",
    "tai_khoan",
    "loai",
    "nhan",
    "so_tien_vnd",
  ];
  const rows = transactions.map((item) => [
    item.id,
    item.occurredOn,
    item.title,
    item.category,
    item.account,
    item.kind,
    item.labels.join(" | "),
    item.amount,
  ]);
  const csv = [header, ...rows]
    .map((row) => row.map(csvCell).join(","))
    .join("\n");
  const uri = `${FileSystem.documentDirectory}${safeFileName(`${prefix}-${new Date().toISOString().slice(0, 10)}`)}.csv`;
  await FileSystem.writeAsStringAsync(uri, `\uFEFF${csv}`);
  return shareFile(uri, "text/csv", "Xuất CSV giao dịch");
}

export async function exportTransactionsCsvByIds(
  userId: string,
  ids: string[],
) {
  if (!ids.length) throw new Error("Chưa chọn giao dịch để xuất");
  const transactions = await fetchTransactionsByIdsForExport(userId, ids);
  if (!transactions.length)
    throw new Error("Các giao dịch đã chọn không còn tồn tại");
  return writeTransactionsCsv(transactions, "muc-giao-dich-da-chon");
}

export async function buildUserBackup() {
  const { data, error } = await supabase.rpc("build_user_backup_v2");
  if (error) throw error;
  if (!data || typeof data !== "object")
    throw new Error("Supabase không trả về bản sao lưu hợp lệ");
  return data as Record<string, unknown>;
}

export async function exportUserBackup() {
  const backup = await buildUserBackup();
  const uri = `${FileSystem.documentDirectory}${safeFileName(`muc-backup-${new Date().toISOString().slice(0, 10)}`)}.json`;
  await FileSystem.writeAsStringAsync(uri, JSON.stringify(backup, null, 2));
  return shareFile(uri, "application/json", "Sao lưu dữ liệu Mực");
}

export async function createPreRestoreSnapshot() {
  const backup = await buildUserBackup();
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const uri = `${FileSystem.documentDirectory}${safeFileName(`muc-truoc-khoi-phuc-${stamp}`)}.json`;
  await FileSystem.writeAsStringAsync(uri, JSON.stringify(backup, null, 2));
  return uri;
}

export function previewUserBackup(content: string): BackupPreview {
  return parseBackupPreview(content);
}

export async function restoreUserBackup(backup: Record<string, unknown>) {
  const { data, error } = await supabase.rpc("restore_user_backup_v2", {
    p_backup: backup,
  });
  if (error) throw error;
  return data as Record<string, number>;
}

export async function exportTransactionsPdf(userId: string) {
  const transactions = await fetchAllTransactionsForExport(userId);
  const expense = transactions
    .filter((item) => item.amount < 0)
    .reduce((sum, item) => sum + Math.abs(item.amount), 0);
  const rows = transactions
    .map(
      (item) =>
        `<tr><td>${item.occurredOn}</td><td>${escapeHtml(item.title)}</td><td>${escapeHtml(item.category)}</td><td class="amount">${Math.abs(item.amount).toLocaleString("vi-VN")} đ</td></tr>`,
    )
    .join("");
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"/><style>body{font-family:Arial;color:#102a2a;padding:24px}h1{font-size:22px}p{color:#607575}table{width:100%;border-collapse:collapse;margin-top:20px}th,td{text-align:left;padding:9px 6px;border-bottom:1px solid #dce8e5;font-size:11px}.amount{text-align:right;font-weight:bold}th{color:#607575;font-size:10px;text-transform:uppercase}</style></head><body><h1>Báo cáo giao dịch Mực</h1><p>${new Date().toLocaleDateString("vi-VN")} · ${transactions.length.toLocaleString("vi-VN")} giao dịch · Tổng chi: <b>${expense.toLocaleString("vi-VN")} đ</b></p><table><thead><tr><th>Ngày</th><th>Nội dung</th><th>Danh mục</th><th style="text-align:right">Số tiền</th></tr></thead><tbody>${rows}</tbody></table></body></html>`;
  const result = await Print.printToFileAsync({ html });
  return shareFile(result.uri, "application/pdf", "Xuất PDF giao dịch");
}

export async function exportGroupReportPdf(input: {
  groupName: string;
  totalMinor: number;
  members: { name: string; balance: number }[];
  settlements: { from: string; to: string; amount: number }[];
}) {
  const memberRows = input.members
    .map(
      (member) =>
        `<tr><td>${escapeHtml(member.name)}</td><td class="amount">${member.balance >= 0 ? "Nhận lại" : "Cần trả"}</td><td class="amount">${formatVnd(member.balance)} đ</td></tr>`,
    )
    .join("");
  const settlementRows = input.settlements
    .map(
      (item) =>
        `<tr><td>${escapeHtml(item.from)}</td><td>${escapeHtml(item.to)}</td><td class="amount">${formatVnd(item.amount)} đ</td></tr>`,
    )
    .join("");
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"/><style>body{font-family:Arial;color:#102a2a;padding:24px}h1{font-size:22px}h2{font-size:15px;margin-top:26px}p{color:#607575}table{width:100%;border-collapse:collapse;margin-top:12px}th,td{text-align:left;padding:9px 6px;border-bottom:1px solid #dce8e5;font-size:11px}.amount{text-align:right;font-weight:bold}th{color:#607575;font-size:10px;text-transform:uppercase}</style></head><body><h1>${escapeHtml(input.groupName)}</h1><p>Báo cáo chi tiêu nhóm · ${new Date().toLocaleDateString("vi-VN")}</p><p>Tổng chi chung: <b>${formatVnd(input.totalMinor)} đ</b></p><h2>Số dư thành viên</h2><table><thead><tr><th>Thành viên</th><th>Trạng thái</th><th style="text-align:right">Số tiền</th></tr></thead><tbody>${memberRows || "<tr><td colspan=3>Chưa có dữ liệu</td></tr>"}</tbody></table><h2>Cần quyết toán</h2><table><thead><tr><th>Từ</th><th>Đến</th><th style="text-align:right">Số tiền</th></tr></thead><tbody>${settlementRows || "<tr><td colspan=3>Nhóm đang cân bằng</td></tr>"}</tbody></table></body></html>`;
  const result = await Print.printToFileAsync({ html });
  return shareFile(result.uri, "application/pdf", "Chia sẻ PDF báo cáo nhóm");
}

export async function exportSharedReportPdf(input: {
  title: string;
  start: string;
  end: string;
  report: {
    current?: { income?: number; expense?: number; count?: number };
    categories?: { name?: string | null; amount_minor?: number }[];
  };
}) {
  const current = input.report.current ?? {};
  const categoryRows = (input.report.categories ?? [])
    .slice(0, 12)
    .map(
      (item) =>
        `<tr><td>${escapeHtml(item.name ?? "Chưa phân loại")}</td><td class="amount">${formatVnd(Number(item.amount_minor ?? 0))} đ</td></tr>`,
    )
    .join("");
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"/><style>body{font-family:Arial;color:#102a2a;padding:28px}h1{font-size:22px}p{color:#607575}.metrics{display:flex;gap:20px;margin:22px 0}.metric{flex:1;padding:16px;background:#f1f7f5;border-radius:12px}.label{font-size:10px;color:#607575}.value{font-size:18px;font-weight:bold;margin-top:6px}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{text-align:left;padding:9px 6px;border-bottom:1px solid #dce8e5;font-size:11px}.amount{text-align:right;font-weight:bold}</style></head><body><h1>${escapeHtml(input.title)}</h1><p>${escapeHtml(input.start)} đến ${escapeHtml(input.end)} · Snapshot chia sẻ từ Mực</p><div class="metrics"><div class="metric"><div class="label">Tổng thu</div><div class="value">${formatVnd(Number(current.income ?? 0))} đ</div></div><div class="metric"><div class="label">Tổng chi</div><div class="value">${formatVnd(Number(current.expense ?? 0))} đ</div></div></div><p>${Number(current.count ?? 0).toLocaleString("vi-VN")} giao dịch</p><h2>Top danh mục</h2><table><tbody>${categoryRows || "<tr><td>Chưa có dữ liệu</td></tr>"}</tbody></table></body></html>`;
  const result = await Print.printToFileAsync({ html });
  return shareFile(result.uri, "application/pdf", "Tải báo cáo được chia sẻ");
}

function escapeHtml(value: string) {
  return value.replace(
    /[&<>'"]/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[
        character
      ] ?? character,
  );
}
function formatVnd(value: number) {
  return Math.abs(value).toLocaleString("vi-VN");
}
