import { createClient } from "npm:@supabase/supabase-js@2";

const headers = { "Content-Type": "application/json" };
const respond = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers });

function safeEqual(left: string, right: string) {
  if (!left || left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1)
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return difference === 0;
}

Deno.serve(async (request) => {
  if (request.method !== "POST")
    return respond({ error: "Method not allowed" }, 405);
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const url = Deno.env.get("SUPABASE_URL");
  if (!serviceKey || !url)
    return respond({ error: "Worker chưa được cấu hình đầy đủ" }, 503);
  const client = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const authorization = request.headers.get("Authorization") ?? "";
  const providedWorkerSecret = request.headers.get("X-Worker-Secret") ?? "";
  const { data: workerSecret, error: workerSecretError } = await client.rpc(
    "get_push_worker_secret",
  );
  const serviceRoleAllowed = safeEqual(
    authorization,
    `Bearer ${serviceKey}`,
  );
  const cronAllowed =
    !workerSecretError &&
    typeof workerSecret === "string" &&
    safeEqual(providedWorkerSecret, workerSecret);
  if (!serviceRoleAllowed && !cronAllowed)
    return respond({ error: "Unauthorized" }, 401);
  const invocationId =
    request.headers.get("X-Invocation-Id") ?? crypto.randomUUID();
  await client
    .from("automation_runs")
    .upsert(
      {
        job_name: "push-notifications",
        invocation_id: invocationId,
        status: "running",
        processed_count: 0,
        created_count: 0,
        started_at: new Date().toISOString(),
        finished_at: null,
        error_code: null,
        error_message: null,
      },
      { onConflict: "invocation_id" },
    );
  try {
    const { data: renewedBudgets, error: budgetError } = await client.rpc(
      "generate_all_due_budget_periods",
    );
    if (budgetError) throw budgetError;
    const { data: debtReminders, error: debtReminderError } = await client.rpc(
      "generate_all_debt_due_notifications",
    );
    if (debtReminderError) throw debtReminderError;
    const { data: reportSchedules, error: reportScheduleError } =
      await client.rpc("generate_due_report_notifications", { p_limit: 200 });
    if (reportScheduleError) throw reportScheduleError;
    const { data, error } = await client.rpc("claim_push_deliveries", {
      p_limit: 100,
    });
    if (error) throw error;
    const deliveries = data ?? [];
    let sent = 0;
    let failed = 0;
    if (deliveries.length) {
      const result = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "Accept-Encoding": "gzip, deflate",
        },
        body: JSON.stringify(
          deliveries.map((delivery) => ({
            to: delivery.expo_push_token,
            title: delivery.title,
            body: delivery.body,
            data: delivery.payload,
            sound: "notification_push.mp3",
            channelId: "activity",
          })),
        ),
      });
      const response = await result.json().catch(() => ({}));
      const tickets = Array.isArray(response?.data) ? response.data : [];
      await Promise.all(
        deliveries.map(async (delivery, index) => {
          const ticket = tickets[index];
          const success = result.ok && ticket?.status === "ok";
          await client.rpc("complete_push_delivery", {
            p_delivery_id: delivery.delivery_id,
            p_success: success,
            p_ticket_id: success ? ticket.id : null,
            p_error_code: success
              ? null
              : (ticket?.details?.error ?? `HTTP_${result.status}`),
          });
          if (success) sent += 1;
          else failed += 1;
        }),
      );
    }
    await client
      .from("automation_runs")
      .update({
        status: "succeeded",
        processed_count: deliveries.length,
        created_count: sent,
        metadata: {
          failed_count: failed,
          renewed_budgets: Number(renewedBudgets ?? 0),
          debt_reminders: Number(debtReminders ?? 0),
          report_schedules: reportSchedules,
        },
        finished_at: new Date().toISOString(),
      })
      .eq("invocation_id", invocationId);
    return respond({
      ok: true,
      invocationId,
      claimed: deliveries.length,
      sent,
      failed,
      renewedBudgets: Number(renewedBudgets ?? 0),
      debtReminders: Number(debtReminders ?? 0),
      reportSchedules,
    });
  } catch (error) {
    const safeMessage =
      error instanceof Error ? error.message.slice(0, 500) : "unknown error";
    await client
      .from("automation_runs")
      .update({
        status: "failed",
        error_code: "PUSH_WORKER_ERROR",
        error_message: safeMessage,
        finished_at: new Date().toISOString(),
      })
      .eq("invocation_id", invocationId);
    console.error("push-notifications failed", safeMessage);
    return respond(
      { error: "Cannot deliver notifications", invocationId },
      500,
    );
  }
});
