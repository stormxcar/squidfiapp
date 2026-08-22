const test = require("node:test");
const assert = require("node:assert/strict");
const { MAX_PIN_ATTEMPTS, normalizePinAttemptState, pinLockSeconds, recordPinFailure } = require("../.test-build/pin-security.js");

test("PIN khóa sau năm lần sai", () => {
  let state = { attempts: 0, lockedUntil: null };
  for (let index = 0; index < MAX_PIN_ATTEMPTS; index += 1) state = recordPinFailure(state, 1_000).state;
  assert.equal(pinLockSeconds(state, 1_000), 30);
});

test("PIN tự mở lượt thử mới sau thời gian khóa", () => {
  const state = normalizePinAttemptState({ attempts: 5, lockedUntil: 31_000 }, 31_001);
  assert.deepEqual(state, { attempts: 0, lockedUntil: null });
});
