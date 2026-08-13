const test = require("node:test");
const assert = require("node:assert/strict");
const { optimizeSettlements, splitEqually } = require("../.test-build/settlement.js");

test("chia đều giữ nguyên tổng tiền và xử lý phần dư ổn định", () => {
  const result = splitEqually(100, ["lan", "an", "minh"]);
  assert.deepEqual(result, { an: 34, lan: 33, minh: 33 });
  assert.equal(Object.values(result).reduce((sum, value) => sum + value, 0), 100);
});

test("chia đều từ chối danh sách thành viên rỗng", () => {
  assert.throws(() => splitEqually(100, []), /Cần ít nhất một thành viên/);
});

test("tối ưu quyết toán tạo đúng hai lượt chuyển", () => {
  const result = optimizeSettlements([
    { memberId: "lan", amount: 620000 },
    { memberId: "minh", amount: -420000 },
    { memberId: "an", amount: -200000 },
  ]);
  assert.deepEqual(result, [
    { from: "minh", to: "lan", amount: 420000 },
    { from: "an", to: "lan", amount: 200000 },
  ]);
});

test("tối ưu quyết toán từ chối số dư không cân bằng", () => {
  assert.throws(() => optimizeSettlements([{ memberId: "lan", amount: 1 }]), /Tổng số dư phải bằng 0/);
});
