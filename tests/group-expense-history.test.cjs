const test = require("node:test");
const assert = require("node:assert/strict");
const { groupExpenseCursor, mergeCursorPage, validateAmountRange } = require("../.test-build/group-expense-history.js");

test("cursor chi phí nhóm lấy đúng cặp ngày và id cuối trang", () => {
  assert.deepEqual(groupExpenseCursor([
    { id: "b", occurred_on: "2026-08-13" },
    { id: "a", occurred_on: "2026-08-12" },
  ]), { occurredOn: "2026-08-12", id: "a" });
  assert.equal(groupExpenseCursor([]), null);
});

test("merge trang cursor không tạo bản ghi trùng khi realtime làm mới", () => {
  const current = [{ id: "a" }, { id: "b" }];
  assert.deepEqual(mergeCursorPage(current, [{ id: "b" }, { id: "c" }], false), [{ id: "a" }, { id: "b" }, { id: "c" }]);
  assert.deepEqual(mergeCursorPage(current, [{ id: "z" }], true), [{ id: "z" }]);
});

test("filter khoảng tiền chặn biên âm, đảo chiều và số không an toàn", () => {
  assert.equal(validateAmountRange(100000, 500000), null);
  assert.match(validateAmountRange(500000, 100000), /tối thiểu/);
  assert.match(validateAmountRange(-1, null), /không hợp lệ/);
  assert.match(validateAmountRange(Number.MAX_SAFE_INTEGER + 1, null), /không hợp lệ/);
});
