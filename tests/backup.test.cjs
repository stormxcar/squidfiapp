const test = require("node:test");
const assert = require("node:assert/strict");
const { parseBackupPreview } = require("../.test-build/backup.js");

test("backup v2 tạo preview dữ liệu cá nhân và nhóm", () => {
  const preview = parseBackupPreview(JSON.stringify({
    version: 2,
    exported_at: "2026-08-13T10:00:00.000Z",
    accounts: [{ id: "a" }],
    categories: [{ id: "c" }, { id: "d" }],
    transactions: [{ id: "t" }],
    groups: [{ expenses: [{ id: "e" }, { id: "f" }] }],
  }));
  assert.equal(preview.personalCounts.accounts, 1);
  assert.equal(preview.personalCounts.categories, 2);
  assert.equal(preview.personalCounts.transactions, 1);
  assert.equal(preview.personalTotal, 4);
  assert.equal(preview.groupCount, 1);
  assert.equal(preview.groupExpenseCount, 2);
});

test("backup cũ hoặc thời gian sai bị từ chối trước khi gọi database", () => {
  assert.throws(() => parseBackupPreview('{"version":1,"exported_at":"2026-01-01"}'), /phiên bản 2/);
  assert.throws(() => parseBackupPreview('{"version":2,"exported_at":"sai"}'), /thời gian/);
});
