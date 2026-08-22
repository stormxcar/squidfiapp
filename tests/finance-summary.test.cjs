const test = require("node:test");
const assert = require("node:assert/strict");
const { getLocalMonthRange, mapFinanceSummary } = require("../.test-build/finance-summary.js");

test("khoảng tháng dùng ngày lịch địa phương và xử lý năm nhuận", () => {
  assert.deepEqual(getLocalMonthRange(new Date(2024, 1, 15, 23, 30)), {
    start: "2024-02-01",
    end: "2024-02-29",
  });
  assert.deepEqual(getLocalMonthRange(new Date(2025, 11, 31, 0, 30)), {
    start: "2025-12-01",
    end: "2025-12-31",
  });
});

test("map aggregate bigint từ Supabase thành số dùng trong app", () => {
  assert.deepEqual(mapFinanceSummary({
    total_balance_minor: "12500000",
    period_income_minor: 15000000,
    period_expense_minor: "2500000",
    transaction_count: "1000",
  }), {
    balance: 12500000,
    periodIncome: 15000000,
    periodExpense: 2500000,
    transactionCount: 1000,
  });
});

test("aggregate rỗng có giá trị an toàn bằng không", () => {
  assert.deepEqual(mapFinanceSummary(), {
    balance: 0,
    periodIncome: 0,
    periodExpense: 0,
    transactionCount: 0,
  });
});
