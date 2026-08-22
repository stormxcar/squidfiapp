const test = require("node:test");
const assert = require("node:assert/strict");
const { csvCell, inferCsvColumnMapping, parseCsv, parseImportAmount, parseImportDate, parseImportKind, spreadsheetText } = require("../.test-build/csv.js");
const { chunkRows, detectBankTemplate, detectImportNote, detectInternalTransferPairs, importRowErrors } = require("../.test-build/bank-import.js");
const { budgetThreshold, calculateBudgetForecast, remainingBudgetPerDay } = require("../.test-build/budget-forecast.js");
const { normalizeTransactionLabel, summarizeBulkKinds, transactionLabelError } = require("../.test-build/bulk-transactions.js");
const { debtPaymentError, debtRemaining, debtStatus, isDebtOverdue } = require("../.test-build/personal-debt.js");
const { availableCredit, calculateAccountBalance, categoryParentError, reconciliationDifference } = require("../.test-build/accounting.js");
const { comparisonPercent, reportPresetRange, reportSeriesMax } = require("../.test-build/reporting.js");
const { isFreshCache, isRetryableNetworkError, retryDelayMs, trimCacheTransactions } = require("../.test-build/offline.js");
const { hexToHsv, hsvToHex, rgbCss, rgbToHex } = require("../.test-build/theme-color.js");
const XLSX = require("xlsx");

test("CSV parser giữ quoted comma và escaped quote", () => {
  const table = parseCsv('Ngày,Nội dung,Số tiền\n13/08/2026,"Cafe, cùng bạn",120.000\n');
  assert.deepEqual(table.headers, ["Ngày", "Nội dung", "Số tiền"]);
  assert.deepEqual(table.rows[0], ["13/08/2026", "Cafe, cùng bạn", "120.000"]);
});

test("CSV amount/date parser nhận định dạng Việt Nam", () => {
  assert.equal(parseImportAmount("-1.250.000 đ"), -1250000);
  assert.equal(parseImportDate("13/08/2026"), "2026-08-13");
});

test("CSV mapping nhận diện cột ngân hàng và loại thu chi", () => {
  const mapping = inferCsvColumnMapping(["Ngày giao dịch", "Mô tả", "Số tiền", "Tài khoản", "Danh mục"]);
  assert.equal(mapping.date, 0);
  assert.equal(mapping.note, 1);
  assert.equal(mapping.amount, 2);
  assert.equal(mapping.account, 3);
  assert.equal(mapping.category, 4);
  assert.equal(parseImportKind("Ghi có", 120000), "income");
  assert.equal(parseImportKind("", -120000), "expense");
  const splitMapping = inferCsvColumnMapping(["Ngày", "Ghi có", "Ghi nợ"]);
  assert.equal(splitMapping.credit, 1);
  assert.equal(splitMapping.debit, 2);
});

test("CSV preview giữ dòng thiếu cột để người dùng thấy lỗi", () => {
  const table = parseCsv("Ngày,Nội dung,Số tiền\n13/08/2026,Cafe\n");
  assert.equal(table.rows.length, 1);
  assert.deepEqual(table.rows[0], ["13/08/2026", "Cafe"]);
});

test("bank template nhận diện ngân hàng và nội dung phí", () => {
  const bank = detectBankTemplate(["Ngày giao dịch", "Số tiền ghi nợ", "Số tiền ghi có", "Mô tả"], "lich-su-giao-dich-vietcombank.csv");
  assert.equal(bank.code, "vietcombank");
  assert.equal(bank.confidence, "high");
  assert.equal(detectImportNote("Thu phi duy tri tai khoan"), "fee");
  assert.equal(detectImportNote("Chuyen tien noi bo"), "transfer");
});

test("chỉ ghép chuyển khoản nội bộ khi cặp đối ứng không mơ hồ", () => {
  const rows = [
    { rowIndex: 0, occurredOn: "2026-08-13", note: "Chuyen tien noi bo", amountMinor: 500000, kind: "expense", categoryId: "expense", accountId: "a", detection: "transfer" },
    { rowIndex: 1, occurredOn: "2026-08-13", note: "Nhan chuyen tien", amountMinor: 500000, kind: "income", categoryId: "income", accountId: "b", detection: "transfer" },
  ];
  const paired = detectInternalTransferPairs(rows);
  assert.equal(paired[0].kind, "transfer");
  assert.equal(paired[1].kind, "transfer");
  assert.equal(paired[0].transferPairKey, paired[1].transferPairKey);
  assert.notEqual(paired[0].transferDirection, paired[1].transferDirection);
  const ambiguous = detectInternalTransferPairs([...rows, { ...rows[1], rowIndex: 2, accountId: "c" }]);
  assert.equal(ambiguous.every((row) => row.kind !== "transfer"), true);
});

test("bank import validate từng dòng và chia file lớn thành chunk", () => {
  const errors = importRowErrors({ rowIndex: 0, occurredOn: "2026-02-30", note: "", amountMinor: 0, kind: "expense", categoryId: "income", accountId: "missing", detection: null }, { accountIds: new Set(["account"]), categoryKinds: new Map([["income", "income"]]), today: "2026-08-21" });
  assert.equal(errors.length >= 4, true);
  const chunks = chunkRows(Array.from({ length: 5001 }, (_, index) => index), 400);
  assert.equal(chunks.length, 13);
  assert.equal(chunks.at(-1).length, 201);
});

test("số dư tài khoản và hạn mức thẻ phản ánh đủ chiều giao dịch", () => {
  const balance = calculateAccountBalance(1_000_000, [
    { kind: "expense", amountMinor: 200_000 },
    { kind: "income", amountMinor: 500_000 },
    { kind: "transfer", transferDirection: "out", amountMinor: 100_000 },
    { kind: "transfer", transferDirection: "in", amountMinor: 50_000 },
  ]);
  assert.equal(balance, 1_250_000);
  assert.equal(availableCredit(-3_000_000, 20_000_000), 17_000_000);
  assert.equal(reconciliationDifference(-3_000_000, 3_500_000, true), -500_000);
});

test("danh mục con chặn sai loại và vòng lặp trực tiếp", () => {
  const categories = [{ id: "food", parentId: null, kind: "expense" }, { id: "salary", parentId: null, kind: "income" }];
  assert.equal(categoryParentError("food", "food", "expense", categories), "Danh mục không thể làm cha của chính nó.");
  assert.equal(categoryParentError("coffee", "salary", "expense", categories), "Danh mục cha phải tồn tại và cùng loại.");
  assert.equal(categoryParentError("coffee", "food", "expense", categories), null);
});

test("khoảng báo cáo và so sánh kỳ xử lý biên lịch", () => {
  assert.deepEqual(reportPresetRange("month", new Date(2024, 1, 14)), { start: "2024-02-01", end: "2024-02-29" });
  assert.deepEqual(reportPresetRange("week", new Date(2026, 7, 21)), { start: "2026-08-17", end: "2026-08-23" });
  assert.equal(comparisonPercent(120, 100), 20);
  assert.equal(comparisonPercent(10, 0), null);
  assert.equal(reportSeriesMax([{ income: 20, expense: 70 }]), 70);
});

test("budget forecast tính rollover và vượt dự báo", () => {
  const result = calculateBudgetForecast({ limitMinor: 1000000, rolloverMinor: 200000, spentMinor: 600000, periodStart: "2026-08-01", periodEnd: "2026-08-31", today: "2026-08-16" });
  assert.equal(result.projectedMinor, 1162500);
  assert.equal(result.projectedOverrunMinor, 0);
  assert.equal(result.availableMinor, 600000);
});

test("ngân sách phân loại đủ mốc 80, 100, 120 phần trăm", () => {
  assert.equal(budgetThreshold(0.79), "safe");
  assert.equal(budgetThreshold(0.8), "attention");
  assert.equal(budgetThreshold(1), "over");
  assert.equal(budgetThreshold(1.2), "critical");
  assert.equal(remainingBudgetPerDay(1_000_000, 3), 333333);
  assert.equal(remainingBudgetPerDay(-1, 3), 0);
});

test("CSV export vô hiệu hóa công thức nguy hiểm nhưng giữ số âm", () => {
  assert.equal(csvCell("=HYPERLINK(\"bad\")"), '"\'=HYPERLINK(""bad"")"');
  assert.equal(csvCell("  +cmd"), '"\'  +cmd"');
  assert.equal(csvCell(-120000), '"-120000"');
});

test("XLSX export giữ số là số và vô hiệu hóa công thức trong text", () => {
  assert.equal(spreadsheetText("=HYPERLINK(\"bad\")"), "'=HYPERLINK(\"bad\")");
  assert.equal(spreadsheetText("  +cmd"), "'  +cmd");
  assert.equal(spreadsheetText("Cà phê"), "Cà phê");
  assert.equal(spreadsheetText(-120000), "-120000");
  const sheet = XLSX.utils.json_to_sheet([{ "Nội dung": spreadsheetText("=1+1"), "Số tiền": -120000 }]);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, "Giao dịch");
  const output = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
  assert.equal(output[0], 0x50);
  assert.equal(output[1], 0x4b);
  const parsed = XLSX.read(output, { type: "buffer" });
  assert.equal(parsed.Sheets["Giao dịch"].A2.v, "'=1+1");
  assert.equal(parsed.Sheets["Giao dịch"].B2.v, -120000);
});

test("nhãn giao dịch được chuẩn hóa và báo lỗi ngay", () => {
  assert.equal(normalizeTransactionLabel("  Công   Tác "), "công tác");
  assert.equal(transactionLabelError("   "), "Nhập tên nhãn trước khi lưu.");
  assert.equal(transactionLabelError("a".repeat(25)), "Nhãn tối đa 24 ký tự.");
  assert.equal(transactionLabelError("gia đình"), null);
});

test("tóm tắt loại giao dịch bảo vệ chuyển khoản và danh mục trộn", () => {
  assert.deepEqual(summarizeBulkKinds(["expense", "transfer"]), { hasTransfer: true, editableKind: "expense", hasMixedEditableKinds: false });
  assert.deepEqual(summarizeBulkKinds(["expense", "income"]), { hasTransfer: false, editableKind: null, hasMixedEditableKinds: true });
});

test("thanh toán nợ từng phần không vượt dư nợ", () => {
  assert.equal(debtRemaining(1_000_000, 250_000), 750_000);
  assert.equal(debtStatus(1_000_000, 250_000), "partial");
  assert.equal(debtStatus(1_000_000, 1_000_000), "settled");
  assert.equal(debtPaymentError(800_000, 750_000), "Số tiền trả không được lớn hơn dư nợ còn lại.");
  assert.equal(isDebtOverdue("2026-08-20", "partial", "2026-08-21"), true);
});

test("cache offline giới hạn bộ nhớ và hết hạn đúng", () => {
  const largeTransactionList = Array.from({ length: 10_000 }, (_, id) => ({
    id,
    note: "giao dịch",
  }));
  assert.equal(trimCacheTransactions(largeTransactionList).length, 200);
  assert.equal(isFreshCache(1_000, 2_000, 1_500), true);
  assert.equal(isFreshCache(1_000, 3_000, 1_500), false);
});

test("offline retry dùng exponential backoff có giới hạn", () => {
  assert.equal(retryDelayMs(0, 0.5), 1_000);
  assert.equal(retryDelayMs(3, 0.5), 8_000);
  assert.equal(retryDelayMs(20, 0.5), 60_000);
  assert.equal(isRetryableNetworkError(new Error("Network request failed")), true);
  assert.equal(isRetryableNetworkError({ status: 400, message: "invalid" }), false);
});

test("màu giao diện chuyển đổi HEX, RGB và HSV ổn định", () => {
  assert.equal(rgbToHex({ r: 23, g: 107, b: 98 }), "#176B62");
  assert.equal(rgbCss("#176B62"), "rgb(23, 107, 98)");
  assert.equal(hsvToHex(hexToHsv("#2563EB")), "#2563EB");
});
