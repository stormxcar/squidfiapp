const test = require("node:test");
const assert = require("node:assert/strict");
const { parseReceiptText } = require("../.test-build/receipt-ocr.js");

test("OCR parser ưu tiên tổng tiền và đọc ngày hóa đơn", () => {
  const draft = parseReceiptText("CỬA HÀNG MỰC\nNgày 14/08/2026\nTiền hàng 25.000\nTỔNG THANH TOÁN: 125.000");
  assert.equal(draft.amountMinor, 125000);
  assert.equal(draft.occurredOn, "2026-08-14");
  assert.equal(draft.note, "CỬA HÀNG MỰC");
});

test("OCR parser không tự lưu khi không nhận diện số tiền", () => {
  const draft = parseReceiptText("Cửa hàng không có số tiền rõ ràng");
  assert.equal(draft.amountMinor, null);
  assert.equal(draft.occurredOn, null);
});
