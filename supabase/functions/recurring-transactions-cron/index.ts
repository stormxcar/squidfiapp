import { createClient } from "npm:@supabase/supabase-js@2";

const jsonHeaders = { "Content-Type": "application/json" };

function response(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: jsonHeaders });
}

function safeEqual(left: string, right: string) {
  if (!left || left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1)
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return difference === 0;
}

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return response({ error: "Chỉ hỗ trợ POST" }, 405);
  }

  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  if (!serviceRoleKey || !supabaseUrl)
    return response({ error: "Worker chưa được cấu hình đầy đủ" }, 503);

  const invocationId = request.headers.get("X-Invocation-Id") ?? crypto.randomUUID();
  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const authorization = request.headers.get("Authorization") ?? "";
  const providedWorkerSecret = request.headers.get("X-Worker-Secret") ?? "";
  const { data: workerSecret, error: workerSecretError } = await supabase.rpc(
    "get_push_worker_secret",
  );
  const serviceRoleAllowed = safeEqual(
    authorization,
    `Bearer ${serviceRoleKey}`,
  );
  const cronAllowed =
    !workerSecretError &&
    typeof workerSecret === "string" &&
    safeEqual(providedWorkerSecret, workerSecret);
  if (!serviceRoleAllowed && !cronAllowed)
    return response({ error: "Không được phép" }, 401);
  try {
    const { data, error } = await supabase.rpc("generate_all_due_recurring_transactions", {
      p_limit: 500,
      p_invocation_id: invocationId,
    });
    if (error) throw error;
    const { data: billNotifications, error: billError } = await supabase.rpc("enqueue_due_bill_notifications", {
      p_horizon_days: 3,
    });
    if (billError) throw billError;

    return response({ ok: true, invocationId, result: data, billNotifications: Number(billNotifications ?? 0) });
  } catch (error) {
    const safeMessage = error instanceof Error ? error.message.slice(0, 500) : "unknown error";
    await supabase.from("automation_runs").upsert({ job_name: "recurring-transactions-cron", invocation_id: invocationId, status: "failed", error_code: "EDGE_RPC_ERROR", error_message: safeMessage, finished_at: new Date().toISOString() }, { onConflict: "invocation_id" });
    console.error("recurring-transactions-cron failed", safeMessage);
    return response({ error: "Không thể tạo giao dịch định kỳ đến hạn", invocationId }, 500);
  }
});
