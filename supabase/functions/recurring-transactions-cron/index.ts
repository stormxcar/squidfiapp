import { createClient } from "npm:@supabase/supabase-js@2";

const jsonHeaders = { "Content-Type": "application/json" };

function response(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: jsonHeaders });
}

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return response({ error: "Chỉ hỗ trợ POST" }, 405);
  }

  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const authorization = request.headers.get("Authorization");

  // Edge Functions are deployed without Supabase's default JWT check so that
  // the scheduler can call them. Keep an explicit service-role check here;
  // never put this key in the Expo app or EXPO_PUBLIC_* variables.
  if (!serviceRoleKey || authorization !== `Bearer ${serviceRoleKey}`) {
    return response({ error: "Không được phép" }, 401);
  }
  if (!supabaseUrl) {
    return response({ error: "Thiếu SUPABASE_URL" }, 500);
  }

  try {
    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data, error } = await supabase.rpc("generate_all_due_recurring_transactions", {
      p_limit: 500,
    });
    if (error) throw error;

    return response({ ok: true, result: data });
  } catch (error) {
    console.error("recurring-transactions-cron failed", error instanceof Error ? error.message : "unknown error");
    return response({ error: "Không thể tạo giao dịch định kỳ đến hạn" }, 500);
  }
});
