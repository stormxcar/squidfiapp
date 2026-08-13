const test = require("node:test");
const assert = require("node:assert/strict");
const {
  calculateAccountBalance,
  createTransfer,
  getBudgetHealth,
  getNextMonthlyDueDate,
  parseVndToMinor,
  formatVndInput,
  numberToVietnameseWords,
} = require("../.test-build/money.js");

test("parseVndToMinor chấp nhận định dạng tiền Việt và chặn giá trị xấu", () => {
  assert.equal(parseVndToMinor("1.250.000 đ"), 1250000);
  assert.throws(() => parseVndToMinor("-100"), /không hợp lệ/);
  assert.throws(() => parseVndToMinor("0"), /lớn hơn 0/);
});

test("định dạng số tiền và đọc số tiền bằng chữ tiếng Việt", () => {
  assert.equal(formatVndInput("10000"), "10.000");
  assert.equal(formatVndInput("100.000đ"), "100.000");
  assert.equal(formatVndInput("0001250000"), "1.250.000");
  assert.equal(numberToVietnameseWords(10000), "Mười nghìn đồng");
  assert.equal(numberToVietnameseWords(105000), "Một trăm lẻ năm nghìn đồng");
  assert.equal(numberToVietnameseWords(1250000), "Một triệu hai trăm năm mươi nghìn đồng");
});

test("số dư tài khoản phản ánh thu, chi và chuyển tiền", () => {
  const account = { id: "cash", openingBalanceMinor: 500000 };
  const balance = calculateAccountBalance(account, [
    { id: "income", accountId: "cash", kind: "income", amountMinor: 250000, occurredOn: "2026-08-01" },
    { id: "expense", accountId: "cash", kind: "expense", amountMinor: 100000, occurredOn: "2026-08-02" },
    { id: "transfer", accountId: "cash", kind: "transfer-out", amountMinor: 50000, occurredOn: "2026-08-03" },
  ]);
  assert.equal(balance, 600000);
  assert.equal(calculateAccountBalance({ ...account, isArchived: true }, [{ id: "expense", accountId: "cash", kind: "expense", amountMinor: 100000, occurredOn: "2026-08-02" }]), 400000);
});

test("chuyển khoản luôn tạo cặp bút toán đối ứng", () => {
  const [outgoing, incoming] = createTransfer({ pairId: "tx-1", sourceAccountId: "cash", destinationAccountId: "bank", amountMinor: 200000, occurredOn: "2026-08-09" });
  assert.equal(outgoing.kind, "transfer-out");
  assert.equal(incoming.kind, "transfer-in");
  assert.equal(outgoing.amountMinor, incoming.amountMinor);
  assert.throws(() => createTransfer({ pairId: "bad", sourceAccountId: "cash", destinationAccountId: "cash", amountMinor: 1, occurredOn: "2026-08-09" }), /cùng một tài khoản/);
});

test("ngân sách đổi trạng thái đúng tại mốc 80 và 100 phần trăm", () => {
  assert.equal(getBudgetHealth(799, 1000), "safe");
  assert.equal(getBudgetHealth(800, 1000), "watch");
  assert.equal(getBudgetHealth(1000, 1000), "over");
});

test("hóa đơn hàng tháng tiến đúng kỳ sau khi thanh toán", () => {
  assert.equal(getNextMonthlyDueDate("2026-08-15", "2026-08-15"), "2026-09-15");
  assert.equal(getNextMonthlyDueDate("2026-08-15", "2026-08-10"), "2026-08-15");
  assert.equal(getNextMonthlyDueDate("2026-01-31", "2026-01-31"), "2026-02-28");
});
