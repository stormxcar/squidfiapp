const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createClient } = require("@supabase/supabase-js");

function loadEnv() {
  const result = {};
  const file = path.join(process.cwd(), ".env");
  if (!fs.existsSync(file)) return result;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (match) result[match[1]] = match[2].replace(/^['"]|['"]$/g, "");
  }
  return result;
}

const env = { ...loadEnv(), ...process.env };
const url = env.EXPO_PUBLIC_SUPABASE_URL;
const key = env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

test("RLS cô lập dữ liệu giữa hai tài khoản độc lập", async (t) => {
  const emailA = env.RLS_TEST_EMAIL_A;
  const passwordA = env.RLS_TEST_PASSWORD_A;
  const emailB = env.RLS_TEST_EMAIL_B;
  const passwordB = env.RLS_TEST_PASSWORD_B;
  if (!url || !key || !emailA || !passwordA || !emailB || !passwordB) {
    if (process.env.CI) throw new Error("Thiếu secrets Supabase cho RLS integration test trong CI");
    t.skip("Cần RLS_TEST_EMAIL_A/PASSWORD_A và RLS_TEST_EMAIL_B/PASSWORD_B để chạy integration test");
    return;
  }
  const clientA = createClient(url, key);
  const clientB = createClient(url, key);
  const [{ data: authA, error: errorA }, { data: authB, error: errorB }] = await Promise.all([
    clientA.auth.signInWithPassword({ email: emailA, password: passwordA }),
    clientB.auth.signInWithPassword({ email: emailB, password: passwordB }),
  ]);
  assert.ifError(errorA);
  assert.ifError(errorB);
  assert.ok(authA.user?.id && authB.user?.id && authA.user.id !== authB.user.id);

  const marker = `RLS test ${Date.now()}`;
  const { data: inserted, error: insertError } = await clientA.from("accounts").insert({ owner_id: authA.user.id, name: marker, type: "cash" }).select("id").single();
  assert.ifError(insertError);
  assert.ok(inserted?.id);
  try {
    const { data: leaked, error: readError } = await clientB.from("accounts").select("id").eq("id", inserted.id);
    assert.ifError(readError);
    assert.equal(leaked.length, 0, "tài khoản của A không được lộ cho B");
    const { data: own, error: ownError } = await clientA.from("accounts").select("id").eq("id", inserted.id).single();
    assert.ifError(ownError);
    assert.equal(own.id, inserted.id);
  } finally {
    await clientA.from("accounts").delete().eq("id", inserted.id);
  }
});
