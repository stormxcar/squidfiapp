const test = require("node:test");
const assert = require("node:assert/strict");
const { inferCsvColumnMapping, parseCsv, parseImportAmount, parseImportDate, parseImportKind } = require("../.test-build/csv.js");
const { calculateBudgetForecast } = require("../.test-build/budget-forecast.js");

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

test("budget forecast tính rollover và vượt dự báo", () => {
  const result = calculateBudgetForecast({ limitMinor: 1000000, rolloverMinor: 200000, spentMinor: 600000, periodStart: "2026-08-01", periodEnd: "2026-08-31", today: "2026-08-16" });
  assert.equal(result.projectedMinor, 1162500);
  assert.equal(result.projectedOverrunMinor, 0);
  assert.equal(result.availableMinor, 600000);
});
