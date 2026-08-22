const test = require("node:test");
const assert = require("node:assert/strict");
const { settlementProgress, validatePartialSettlement } = require("../.test-build/settlement-workflow.js");

test("trả một phần phải nằm giữa 0 và tổng quyết toán", () => {
  assert.equal(validatePartialSettlement(20000, 50000), null);
  assert.match(validatePartialSettlement(0, 50000), /lớn hơn 0/);
  assert.match(validatePartialSettlement(50000, 50000), /nhỏ hơn/);
});

test("tiến độ settlement phản ánh đúng trạng thái", () => {
  assert.equal(settlementProgress("pending", 0, 50000), 0);
  assert.equal(settlementProgress("partial", 20000, 50000), 0.4);
  assert.equal(settlementProgress("paid", 50000, 50000), 1);
  assert.equal(settlementProgress("confirmed", 50000, 50000), 1);
});
