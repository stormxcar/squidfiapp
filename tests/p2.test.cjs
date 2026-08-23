const test = require("node:test");
const assert = require("node:assert/strict");
const { parseReceiptText } = require("../.test-build/receipt-ocr.js");
const {
  moveDashboardSection,
  normalizeDashboardPreferences,
} = require("../.test-build/dashboard-preferences.js");
const {
  auditLabel,
  nextReportRun,
  reportShareStatus,
  ruleMatches,
} = require("../.test-build/p2-automation.js");

test("OCR parser ưu tiên tổng tiền và đọc ngày hóa đơn", () => {
  const draft = parseReceiptText(
    "CỬA HÀNG MỰC\nNgày 14/08/2026\nTiền hàng 25.000\nTỔNG THANH TOÁN: 125.000",
  );
  assert.equal(draft.amountMinor, 125000);
  assert.equal(draft.occurredOn, "2026-08-14");
  assert.equal(draft.note, "CỬA HÀNG MỰC");
});

test("OCR parser không tự lưu khi không nhận diện số tiền", () => {
  const draft = parseReceiptText("Cửa hàng không có số tiền rõ ràng");
  assert.equal(draft.amountMinor, null);
  assert.equal(draft.occurredOn, null);
});

test("OCR parser không nhầm mã số thuế thành tổng tiền", () => {
  const draft = parseReceiptText(
    "CỬA HÀNG MỰC\nMST: 0312345678\nTỔNG THANH TOÁN: 85.000",
  );
  assert.equal(draft.amountMinor, 85000);
  assert.ok(draft.confidence >= 0.7);
});

test("dashboard preference loại mục lạ, chống trùng và bổ sung mục thiếu", () => {
  const value = normalizeDashboardPreferences({
    showQuickActions: false,
    order: ["recent", "recent", "unknown"],
    hidden: ["charts", "unknown", "charts"],
  });
  assert.equal(value.showQuickActions, false);
  assert.deepEqual(value.order, ["recent", "insights", "budgets", "charts"]);
  assert.deepEqual(value.hidden, ["charts"]);
});

test("dashboard section chỉ đổi vị trí trong biên hợp lệ", () => {
  const order = ["insights", "budgets", "charts", "recent"];
  assert.deepEqual(moveDashboardSection(order, "charts", -1), [
    "insights",
    "charts",
    "budgets",
    "recent",
  ]);
  assert.deepEqual(moveDashboardSection(order, "insights", -1), order);
  assert.deepEqual(moveDashboardSection(order, "recent", 1), order);
});

test("lịch báo cáo tuần và tháng luôn nằm trong tương lai", () => {
  const now = new Date("2026-08-21T02:00:00.000Z");
  const weekly = new Date(nextReportRun("weekly", 8, now));
  const monthly = new Date(nextReportRun("monthly", 8, now));
  assert.ok(weekly > now);
  assert.ok(monthly > now);
  assert.equal(monthly.getDate(), 1);
});

test("rule phân loại hỗ trợ contains, prefix và exact không phân biệt hoa thường", () => {
  assert.equal(
    ruleMatches("Thanh toán GRABFOOD", "grabfood", "contains"),
    true,
  );
  assert.equal(ruleMatches("Lương tháng 8", "lương", "starts_with"), true);
  assert.equal(ruleMatches("Tiền nhà", "tiền nhà", "exact"), true);
  assert.equal(ruleMatches("Tiền nhà tháng 8", "tiền nhà", "exact"), false);
});

test("liên kết báo cáo phân biệt các trạng thái bảo mật", () => {
  const future = "2026-08-22T10:00:00.000Z";
  const now = Date.parse("2026-08-22T09:00:00.000Z");
  assert.equal(
    reportShareStatus({ expiresAt: future, viewCount: 1, maxViews: 2 }, now),
    "active",
  );
  assert.equal(
    reportShareStatus({ expiresAt: future, viewCount: 2, maxViews: 2 }, now),
    "exhausted",
  );
  assert.equal(
    reportShareStatus(
      { expiresAt: "2026-08-22T08:00:00.000Z", viewCount: 0, maxViews: 2 },
      now,
    ),
    "expired",
  );
  assert.equal(
    reportShareStatus(
      { expiresAt: future, revokedAt: future, viewCount: 0, maxViews: 2 },
      now,
    ),
    "revoked",
  );
  assert.equal(auditLabel("transactions", "updated"), "Đã cập nhật giao dịch");
});
