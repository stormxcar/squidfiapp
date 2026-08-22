import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Content-Type": "application/json",
};
const respond = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });
const toHex = (buffer: ArrayBuffer) => [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, "0")).join("");

async function deleteCloudinaryAvatar(userId: string) {
  const cloudName = Deno.env.get("CLOUDINARY_CLOUD_NAME");
  const apiKey = Deno.env.get("CLOUDINARY_API_KEY");
  const apiSecret = Deno.env.get("CLOUDINARY_API_SECRET");
  if (!cloudName || !apiKey || !apiSecret) return;
  const publicId = `avatar-${userId}`;
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = toHex(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(`invalidate=true&public_id=${publicId}&timestamp=${timestamp}${apiSecret}`)));
  const body = new URLSearchParams({ public_id: publicId, timestamp: String(timestamp), api_key: apiKey, signature, invalidate: "true" });
  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/destroy`, { method: "POST", body });
  if (!response.ok) throw new Error("AVATAR_DELETE_FAILED");
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return respond({ error: "Method not allowed" }, 405);
  const authorization = request.headers.get("Authorization");
  const url = Deno.env.get("SUPABASE_URL");
  const publishableKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!authorization || !url || !publishableKey || !serviceKey) return respond({ error: "Unauthorized" }, 401);

  const userClient = createClient(url, publishableKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await userClient.auth.getUser();
  if (authError || !authData.user) return respond({ error: "Phiên đăng nhập không hợp lệ" }, 401);
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const userId = authData.user.id;
  const { data: requestRow, error: requestError } = await admin
    .from("account_deletion_requests")
    .insert({ user_id: userId, status: "processing" })
    .select("id")
    .single();
  if (requestError) return respond({ error: "Yêu cầu xóa tài khoản đang được xử lý" }, 409);

  try {
    const { error: validationError } = await admin.rpc("validate_account_deletion", { p_user_id: userId });
    if (validationError) throw validationError;
    // Avatar removal is best-effort and must not leave a live Auth user with
    // personal finance rows already removed if Cloudinary is unavailable.
    await deleteCloudinaryAvatar(userId).catch(() => console.warn("delete-account avatar cleanup deferred"));
    // Soft-delete the identity before purging data. If the following cleanup
    // fails, the user can no longer access the account and server logs retain
    // a retryable request without profile/email PII.
    const { error } = await admin.auth.admin.deleteUser(userId, true);
    if (error) throw error;
    const { error: purgeError } = await admin.rpc("purge_deleted_account_data", { p_user_id: userId });
    if (purgeError) throw purgeError;
    await admin.from("account_deletion_requests").update({ status: "completed", user_id: null, completed_at: new Date().toISOString() }).eq("id", requestRow.id);
    await admin.from("account_deletion_requests").delete().eq("status", "failed").lt("requested_at", new Date(Date.now() - 30 * 86400_000).toISOString());
    return respond({ ok: true });
  } catch (error) {
    const safeMessage = error instanceof Error ? error.message.slice(0, 120) : "DELETE_FAILED";
    await admin.from("account_deletion_requests").update({ status: "failed", error_code: safeMessage }).eq("id", requestRow.id);
    console.error("delete-account failed", safeMessage);
    return respond({ error: "Chưa thể hoàn tất xóa tài khoản. Yêu cầu đã được ghi nhận để kiểm tra." }, 500);
  }
});
