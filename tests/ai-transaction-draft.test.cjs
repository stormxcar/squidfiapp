const test = require("node:test");
const assert = require("node:assert/strict");
const {
  parseVoiceTransactionText,
} = require("../.test-build/transaction-draft.js");

const context = {
  accounts: ["Tiền mặt", "Vietcombank"],
  categories: [
    { name: "Ăn uống", kind: "expense" },
    { name: "Di chuyển", kind: "expense" },
    { name: "Lương", kind: "income" },
  ],
  now: new Date(2026, 7, 23, 12, 0, 0),
  transcriptionConfidence: 0.94,
};

test("parser giọng nói đọc dấu chấm, nghìn, triệu và dạng 1tr2", () => {
  assert.equal(parseVoiceTransactionText("Chi 10.000", context).amountMinor, 10000);
  assert.equal(parseVoiceTransactionText("Chi 10 nghìn", context).amountMinor, 10000);
  assert.equal(parseVoiceTransactionText("Chi 1 triệu", context).amountMinor, 1000000);
  assert.equal(parseVoiceTransactionText("Chi 1tr2", context).amountMinor, 1200000);
  assert.equal(parseVoiceTransactionText("Chi tám mươi nghìn", context).amountMinor, 80000);
});

test("parser điền loại, ngày, tài khoản và danh mục nhưng không tự lưu", () => {
  const draft = parseVoiceTransactionText(
    "Chi 80 nghìn ăn trưa hôm nay bằng Tiền mặt",
    context,
  );
  assert.equal(draft.kind, "expense");
  assert.equal(draft.amountMinor, 80000);
  assert.equal(draft.categoryName, "Ăn uống");
  assert.equal(draft.accountName, "Tiền mặt");
  assert.equal(draft.occurredOn, "2026-08-23");
  assert.equal(draft.source, "voice");
});

test("parser cảnh báo khi câu nói thiếu dữ liệu bắt buộc", () => {
  const draft = parseVoiceTransactionText("Ăn trưa hôm qua", context);
  assert.equal(draft.amountMinor, null);
  assert.ok(draft.warnings.some((item) => item.includes("số tiền")));
  assert.ok(draft.confidence < 0.7);
});

test("parser không nhầm nhiều số và hiểu giao dịch thu", () => {
  const draft = parseVoiceTransactionText(
    "Nhận lương 12 triệu ngày 20/08 vào Vietcombank",
    context,
  );
  assert.equal(draft.kind, "income");
  assert.equal(draft.amountMinor, 12000000);
  assert.equal(draft.occurredOn, "2026-08-20");
  assert.equal(draft.accountName, "Vietcombank");
  assert.equal(draft.categoryName, "Lương");
});

test("parser chuyển tiền giữ đúng tài khoản gửi và nhận theo thứ tự câu nói", () => {
  const draft = parseVoiceTransactionText(
    "Chuyển 500 nghìn từ Tiền mặt sang Vietcombank hôm nay",
    context,
  );
  assert.equal(draft.kind, "transfer");
  assert.equal(draft.amountMinor, 500000);
  assert.equal(draft.accountName, "Tiền mặt");
  assert.equal(draft.destinationAccountName, "Vietcombank");
});
