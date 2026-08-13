import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function toHex(buffer: ArrayBuffer) {
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const authorization = request.headers.get("Authorization");
    if (!authorization) throw new Error("Bạn cần đăng nhập để tải ảnh");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authorization } } },
    );
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw new Error("Phiên đăng nhập không hợp lệ");

    const cloudName = Deno.env.get("CLOUDINARY_CLOUD_NAME");
    const apiKey = Deno.env.get("CLOUDINARY_API_KEY");
    const apiSecret = Deno.env.get("CLOUDINARY_API_SECRET");
    const assetFolder = Deno.env.get("CLOUDINARY_UPLOAD_FOLDER") || "jellyapp";
    if (!cloudName || !apiKey || !apiSecret) throw new Error("Cloudinary chưa được cấu hình");

    const timestamp = Math.floor(Date.now() / 1000);
    const publicId = `avatar-${data.user.id}`;
    const stringToSign = `asset_folder=${assetFolder}&invalidate=true&overwrite=true&public_id=${publicId}&timestamp=${timestamp}${apiSecret}`;
    const signature = toHex(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(stringToSign)));

    return Response.json({ cloudName, apiKey, assetFolder, publicId, timestamp, signature }, { headers: corsHeaders });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Không thể ký yêu cầu tải ảnh" }, { status: 400, headers: corsHeaders });
  }
});
