const test = require("node:test");
const assert = require("node:assert/strict");
const {
  mergeNotificationPage,
  nextNotificationCursor,
  pushRetryDelayMinutes,
} = require("../.test-build/notifications.js");

test("notification pagination deduplicates realtime rows", () => {
  const current = [{ id: "n2" }, { id: "n1" }];
  const page = [{ id: "n1" }, { id: "n0" }];
  assert.deepEqual(mergeNotificationPage(current, page, false).map((item) => item.id), ["n2", "n1", "n0"]);
});

test("notification cursor keeps previous cursor on an empty next page", () => {
  const previous = { id: "n1", created_at: "2026-08-13T00:00:00Z" };
  assert.equal(nextNotificationCursor([], previous, false), previous);
  assert.equal(nextNotificationCursor([], previous, true), null);
});

test("push retry delay is bounded", () => {
  assert.equal(pushRetryDelayMinutes(1), 2);
  assert.equal(pushRetryDelayMinutes(5), 32);
  assert.equal(pushRetryDelayMinutes(10), 60);
});
