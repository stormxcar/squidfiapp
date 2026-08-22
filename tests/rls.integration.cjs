const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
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
const expectNoError = (result, context) => assert.equal(result.error, null, `${context}: ${result.error?.message ?? "unknown"}`);
const tokenHash = (token) => crypto.createHash("sha256").update(token).digest("hex");

async function assertHidden(client, table, id, label) {
  const result = await client.from(table).select("id").eq("id", id);
  expectNoError(result, `select ${label}`);
  assert.equal(result.data.length, 0, `${label} của A không được lộ cho B`);
}

async function assertCannotUpdateOrDelete(client, table, id, patch, label) {
  const update = await client.from(table).update(patch).eq("id", id).select("id");
  if (!update.error) assert.equal(update.data.length, 0, `B không được sửa ${label} của A`);
  const deletion = await client.from(table).delete().eq("id", id).select("id");
  if (!deletion.error) assert.equal(deletion.data.length, 0, `B không được xóa ${label} của A`);
}

test("RLS cô lập dữ liệu và bảo vệ RPC giữa hai tài khoản độc lập", async (t) => {
  const required = [url, key, env.RLS_TEST_EMAIL_A, env.RLS_TEST_PASSWORD_A, env.RLS_TEST_EMAIL_B, env.RLS_TEST_PASSWORD_B];
  if (required.some((value) => !value)) {
    if (process.env.CI) throw new Error("Thiếu secrets Supabase cho RLS integration test trong CI");
    t.skip("Cần RLS_TEST_EMAIL_A/PASSWORD_A và RLS_TEST_EMAIL_B/PASSWORD_B để chạy integration test");
    return;
  }

  const clientA = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const clientB = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const [{ data: authA, error: errorA }, { data: authB, error: errorB }] = await Promise.all([
    clientA.auth.signInWithPassword({ email: env.RLS_TEST_EMAIL_A, password: env.RLS_TEST_PASSWORD_A }),
    clientB.auth.signInWithPassword({ email: env.RLS_TEST_EMAIL_B, password: env.RLS_TEST_PASSWORD_B }),
  ]);
  assert.ifError(errorA);
  assert.ifError(errorB);
  const userA = authA.user?.id;
  const userB = authB.user?.id;
  assert.ok(userA && userB && userA !== userB);

  const marker = `RLS-${Date.now()}`;
  const ids = {};
  try {
    const account = await clientA.from("accounts").insert({ owner_id: userA, name: `${marker}-account`, type: "cash" }).select("id").single();
    expectNoError(account, "create account"); ids.account = account.data.id;
    const category = await clientA.from("categories").insert({ owner_id: userA, name: `${marker}-category`, kind: "expense", icon_key: "receipt-outline" }).select("id").single();
    expectNoError(category, "create category"); ids.category = category.data.id;
    const transaction = await clientA.from("transactions").insert({ owner_id: userA, account_id: ids.account, category_id: ids.category, kind: "expense", amount_minor: 125000, note: marker, occurred_on: "2026-08-13" }).select("id,updated_at").single();
    expectNoError(transaction, "create transaction"); ids.transaction = transaction.data.id;
    const budget = await clientA.from("budgets").insert({ owner_id: userA, category_id: ids.category, limit_minor: 1000000, period_start: "2026-08-01", period_end: "2026-08-31" }).select("id").single();
    expectNoError(budget, "create budget"); ids.budget = budget.data.id;
    const goal = await clientA.from("savings_goals").insert({ owner_id: userA, name: `${marker}-goal`, target_minor: 5000000 }).select("id").single();
    expectNoError(goal, "create goal"); ids.goal = goal.data.id;
    const contribution = await clientA.rpc("contribute_to_savings_goal", { p_goal_id: ids.goal, p_amount_minor: 100000, p_note: marker });
    expectNoError(contribution, "create goal contribution"); ids.contribution = contribution.data;
    const debt = await clientA.from("personal_debts").insert({ owner_id: userA, direction: "owed_to_me", counterparty_name: marker, amount_minor: 200000, note: marker }).select("id").single();
    expectNoError(debt, "create debt"); ids.debt = debt.data.id;
    const recurring = await clientA.from("recurring_transactions").insert({ owner_id: userA, title: marker, amount_minor: 50000, account_id: ids.account, category_id: ids.category, kind: "expense", recurrence_rule: "monthly", next_run_on: "2027-01-01", note: marker }).select("id").single();
    expectNoError(recurring, "create recurring transaction"); ids.recurring = recurring.data.id;
    const bill = await clientA.from("recurring_bills").insert({ owner_id: userA, name: marker, amount_minor: 75000, account_id: ids.account, category_id: ids.category, recurrence_rule: "monthly", next_due_on: "2027-01-01", note: marker }).select("id").single();
    expectNoError(bill, "create recurring bill"); ids.bill = bill.data.id;

    const personalRows = [
      ["accounts", ids.account, { name: "hacked" }, "tài khoản"],
      ["categories", ids.category, { name: "hacked" }, "danh mục"],
      ["transactions", ids.transaction, { note: "hacked" }, "giao dịch"],
      ["budgets", ids.budget, { limit_minor: 1 }, "ngân sách"],
      ["savings_goals", ids.goal, { name: "hacked" }, "mục tiêu"],
      ["savings_goal_contributions", ids.contribution, { note: "hacked" }, "đóng góp"],
      ["personal_debts", ids.debt, { note: "hacked" }, "khoản nợ"],
      ["recurring_transactions", ids.recurring, { note: "hacked" }, "giao dịch định kỳ"],
      ["recurring_bills", ids.bill, { note: "hacked" }, "hóa đơn định kỳ"],
    ];
    for (const [table, id, updatePatch, label] of personalRows) {
      await assertHidden(clientB, table, id, label);
      await assertCannotUpdateOrDelete(clientB, table, id, updatePatch, label);
    }

    const profileBeforeGroup = await clientB.from("profiles").select("id").eq("id", userA);
    expectNoError(profileBeforeGroup, "profile before group");
    assert.equal(profileBeforeGroup.data.length, 0, "B chưa chung nhóm không được xem profile A");
    const spoofAccount = await clientB.from("accounts").insert({ owner_id: userA, name: `${marker}-spoof`, type: "cash" });
    assert.ok(spoofAccount.error, "B không được insert account mang owner_id của A");

    const fakeSearch = await clientB.rpc("search_transactions", { p_owner_id: userA, p_limit: 50 });
    expectNoError(fakeSearch, "search owner spoof");
    assert.equal(fakeSearch.data.length, 0, "RPC search không được lộ giao dịch A");
    const fakeSummary = await clientB.rpc("get_finance_summary", { p_owner_id: userA, p_period_start: "2026-08-01", p_period_end: "2026-08-31" });
    expectNoError(fakeSummary, "summary owner spoof");
    assert.equal(Number(fakeSummary.data[0]?.transaction_count ?? 0), 0, "RPC summary không được tổng hợp dữ liệu A");
    const fakeEdit = await clientB.rpc("update_finance_transaction", { p_transaction_id: ids.transaction, p_expected_updated_at: transaction.data.updated_at, p_kind: "expense", p_amount_minor: 1, p_note: "hacked", p_occurred_on: "2026-08-13", p_account_id: ids.account, p_category_id: ids.category, p_destination_account_id: null });
    assert.ok(fakeEdit.error, "B không được sửa transaction A qua RPC");
    const fakeDelete = await clientB.rpc("delete_finance_transactions", { p_transaction_ids: [ids.transaction] });
    expectNoError(fakeDelete, "delete owner spoof");
    assert.equal(fakeDelete.data.length, 0, "B không được xóa transaction A qua RPC");
    const crossRestore = await clientB.rpc("restore_user_backup_v2", { p_backup: { version: 2, accounts: [{ id: ids.account, name: "hacked", type: "cash", opening_balance_minor: 0 }] } });
    assert.ok(crossRestore.error, "B không được restore bằng ID account của A");
    const backupB = await clientB.rpc("build_user_backup_v2");
    expectNoError(backupB, "build backup B");
    assert.ok(!JSON.stringify(backupB.data).includes(ids.transaction), "backup B không chứa transaction A");

    const group = await clientA.from("groups").insert({ created_by: userA, name: `${marker}-group` }).select("id").single();
    expectNoError(group, "create group"); ids.group = group.data.id;
    for (const table of ["groups", "group_members", "group_expenses", "settlements", "group_audit_logs"]) {
      const query = table === "groups" ? clientB.from(table).select("id").eq("id", ids.group) : clientB.from(table).select("*").eq("group_id", ids.group);
      const hidden = await query;
      expectNoError(hidden, `group hidden ${table}`);
      assert.equal(hidden.data.length, 0, `B chưa là thành viên không được xem ${table}`);
    }

    const invite = await clientA.rpc("create_group_invite_v2", { p_group_id: ids.group, p_expires_in_days: 7, p_max_uses: 1 });
    expectNoError(invite, "create invite");
    const inviteRow = await clientA.from("invitation_tokens").select("id").eq("token_hash", tokenHash(invite.data)).single();
    expectNoError(inviteRow, "find invite"); ids.invite = inviteRow.data.id;
    const tokenHidden = await clientB.from("invitation_tokens").select("id").eq("id", ids.invite);
    expectNoError(tokenHidden, "token hidden"); assert.equal(tokenHidden.data.length, 0, "member/non-owner không được xem token");
    const accepted = await clientB.rpc("accept_group_invite", { p_token: invite.data });
    expectNoError(accepted, "accept invite"); assert.equal(accepted.data, ids.group);
    const reused = await clientB.rpc("accept_group_invite", { p_token: invite.data });
    assert.ok(reused.error, "token vượt max_uses phải bị từ chối");

    const profileAfterGroup = await clientB.from("profiles").select("id").eq("id", userA);
    expectNoError(profileAfterGroup, "profile after group"); assert.equal(profileAfterGroup.data.length, 1, "thành viên chung nhóm được xem profile tối thiểu");
    const expense = await clientA.rpc("create_group_expense_with_splits", { p_group_id: ids.group, p_title: marker, p_total_minor: 100000, p_paid_by: userA, p_occurred_on: "2026-08-13", p_split_method: "equal", p_splits: [{ member_id: userA, owed_minor: 50000 }, { member_id: userB, owed_minor: 50000 }] });
    expectNoError(expense, "create group expense"); ids.expense = expense.data;
    const settlement = await clientA.rpc("create_group_settlement", { p_group_id: ids.group, p_payer_id: userB, p_payee_id: userA, p_amount_minor: 50000 });
    expectNoError(settlement, "create settlement"); ids.settlement = settlement.data;
    for (const [table, column, value] of [["groups", "id", ids.group], ["group_members", "group_id", ids.group], ["group_expenses", "id", ids.expense], ["group_expense_splits", "expense_id", ids.expense], ["settlements", "id", ids.settlement], ["group_audit_logs", "group_id", ids.group]]) {
      const visible = await clientB.from(table).select("*").eq(column, value);
      expectNoError(visible, `member select ${table}`); assert.ok(visible.data.length > 0, `thành viên hợp lệ được xem ${table}`);
    }
    const tokenStillHidden = await clientB.from("invitation_tokens").select("id").eq("id", ids.invite);
    expectNoError(tokenStillHidden, "token owner only"); assert.equal(tokenStillHidden.data.length, 0, "member không phải owner vẫn không được xem token");

    expectNoError(await clientA.rpc("update_group_settlement_status", { p_settlement_id: ids.settlement, p_status: "requested" }), "request settlement");
    expectNoError(await clientB.rpc("update_group_settlement_status", { p_settlement_id: ids.settlement, p_status: "partial", p_paid_minor: 20000 }), "partial settlement by payer");
    const partialSummary = await clientB.rpc("get_group_summary", { p_group_id: ids.group });
    expectNoError(partialSummary, "summary after partial settlement");
    assert.equal(Number(partialSummary.data.find((item) => item.member_id === userB).paid_minor), 20000, "trả một phần phải giảm đúng 20.000 đồng công nợ");
    expectNoError(await clientB.rpc("update_group_settlement_status", { p_settlement_id: ids.settlement, p_status: "paid" }), "full payment by payer");
    expectNoError(await clientA.rpc("update_group_settlement_status", { p_settlement_id: ids.settlement, p_status: "confirmed" }), "confirm settlement by payee");
    const confirmed = await clientA.from("settlements").select("status,paid_minor,confirmed_by,confirmed_at").eq("id", ids.settlement).single();
    expectNoError(confirmed, "confirmed settlement row"); assert.equal(confirmed.data.status, "confirmed"); assert.equal(confirmed.data.confirmed_by, userA); assert.ok(confirmed.data.confirmed_at);
    assert.ok((await clientB.rpc("update_group_settlement_status", { p_settlement_id: ids.settlement, p_status: "paid" })).error, "payer không được hủy xác nhận của người nhận");
    expectNoError(await clientA.rpc("update_group_settlement_status", { p_settlement_id: ids.settlement, p_status: "paid" }), "payee cancels confirmation");

    const revokedInvite = await clientA.rpc("create_group_invite_v2", { p_group_id: ids.group, p_expires_in_days: 7, p_max_uses: 2 });
    expectNoError(revokedInvite, "create revoked invite");
    const revokedRow = await clientA.from("invitation_tokens").select("id").eq("token_hash", tokenHash(revokedInvite.data)).single();
    expectNoError(revokedRow, "find revoked invite");
    expectNoError(await clientA.rpc("revoke_group_invite", { p_invite_id: revokedRow.data.id }), "revoke invite");
    assert.ok((await clientB.rpc("accept_group_invite", { p_token: revokedInvite.data })).error, "token revoked phải bị từ chối");

    const expiredInvite = await clientA.rpc("create_group_invite_v2", { p_group_id: ids.group, p_expires_in_days: 7, p_max_uses: 2 });
    expectNoError(expiredInvite, "create expired invite");
    const expiredRow = await clientA.from("invitation_tokens").select("id").eq("token_hash", tokenHash(expiredInvite.data)).single();
    expectNoError(expiredRow, "find expired invite");
    expectNoError(await clientA.from("invitation_tokens").update({ expires_at: new Date(Date.now() - 60000).toISOString() }).eq("id", expiredRow.data.id), "expire invite");
    assert.ok((await clientB.rpc("accept_group_invite", { p_token: expiredInvite.data })).error, "token hết hạn phải bị từ chối");
  } finally {
    if (ids.group) await clientA.from("groups").delete().eq("id", ids.group);
    if (ids.bill) await clientA.from("recurring_bills").delete().eq("id", ids.bill);
    if (ids.recurring) await clientA.from("recurring_transactions").delete().eq("id", ids.recurring);
    if (ids.debt) await clientA.from("personal_debts").delete().eq("id", ids.debt);
    if (ids.goal) await clientA.from("savings_goals").delete().eq("id", ids.goal);
    if (ids.budget) await clientA.from("budgets").delete().eq("id", ids.budget);
    if (ids.transaction) await clientA.from("transactions").delete().eq("id", ids.transaction);
    if (ids.category) await clientA.from("categories").delete().eq("id", ids.category);
    if (ids.account) await clientA.from("accounts").delete().eq("id", ids.account);
    await Promise.allSettled([clientA.auth.signOut(), clientB.auth.signOut()]);
  }
});
