import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });

const MAX_AUDIO_BYTES = 25 * 1024 * 1024;
const MAX_DURATION_MS = 32_000;
const ALLOWED_TYPES = new Set([
  "audio/aac",
  "audio/m4a",
  "audio/mp4",
  "audio/mpeg",
  "audio/ogg",
  "audio/wav",
  "audio/webm",
  "video/mp4",
]);

type GroqSegment = { avg_logprob?: number; no_speech_prob?: number };
type GroqResult = {
  text?: string;
  duration?: number;
  segments?: GroqSegment[];
};

function transcriptionConfidence(result: GroqResult) {
  const segments = result.segments ?? [];
  if (!segments.length) return result.text?.trim() ? 0.72 : 0;
  const averageLogProbability =
    segments.reduce((sum, item) => sum + (item.avg_logprob ?? -1), 0) /
    segments.length;
  const averageNoSpeech =
    segments.reduce((sum, item) => sum + (item.no_speech_prob ?? 0), 0) /
    segments.length;
  const speechProbability = Math.max(0, 1 - averageNoSpeech);
  const wordProbability = Math.max(0, Math.min(1, Math.exp(averageLogProbability)));
  return Math.round((wordProbability * 0.75 + speechProbability * 0.25) * 100) / 100;
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS")
    return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST")
    return json({ error: "Phương thức không được hỗ trợ." }, 405);

  const authorization = request.headers.get("Authorization");
  if (!authorization)
    return json({ error: "Phiên đăng nhập không hợp lệ." }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const groqKey = Deno.env.get("GROQ_API_KEY");
  if (!supabaseUrl || !anonKey || !groqKey)
    return json({ error: "Dịch vụ giọng nói chưa được cấu hình đầy đủ." }, 503);

  const client = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
  const { data: authData, error: authError } = await client.auth.getUser();
  if (authError || !authData.user)
    return json({ error: "Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại." }, 401);

  let input: FormData;
  try {
    input = await request.formData();
  } catch {
    return json({ error: "Tệp ghi âm không hợp lệ." }, 400);
  }

  const audio = input.get("file");
  const durationMs = Number(input.get("duration_ms") ?? 0);
  if (!(audio instanceof File) || audio.size === 0)
    return json({ error: "Chưa có nội dung ghi âm để phân tích." }, 400);
  if (audio.size > MAX_AUDIO_BYTES)
    return json({ error: "Bản ghi vượt quá giới hạn 25 MB." }, 413);
  if (!Number.isFinite(durationMs) || durationMs <= 0 || durationMs > MAX_DURATION_MS)
    return json({ error: "Bản ghi phải dài tối đa 30 giây." }, 400);
  if (audio.type && !ALLOWED_TYPES.has(audio.type))
    return json({ error: "Định dạng ghi âm chưa được hỗ trợ." }, 415);

  const { data: quotaAllowed, error: quotaError } = await client.rpc(
    "consume_voice_ai_quota",
    { p_limit: 20 },
  );
  if (quotaError)
    return json({ error: "Chưa thể kiểm tra giới hạn sử dụng. Hãy thử lại sau." }, 503);
  if (!quotaAllowed)
    return json({ error: "Bạn đã dùng hết 20 lượt nhận diện trong giờ này. Hãy thử lại sau hoặc nhập thủ công." }, 429);

  const groqBody = new FormData();
  groqBody.append("file", audio, audio.name || "voice.m4a");
  groqBody.append("model", "whisper-large-v3-turbo");
  groqBody.append("language", "vi");
  groqBody.append("response_format", "verbose_json");
  groqBody.append("temperature", "0");
  groqBody.append(
    "prompt",
    "Giao dịch tài chính cá nhân bằng tiếng Việt. Giữ nguyên số tiền, tên tài khoản, tên cửa hàng, hôm nay và hôm qua.",
  );

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  try {
    const response = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${groqKey}` },
      body: groqBody,
      signal: controller.signal,
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403)
        return json({ error: "Dịch vụ giọng nói đang cấu hình sai. Hãy thử lại sau." }, 502);
      if (response.status === 429)
        return json({ error: "Đã vượt giới hạn nhận diện giọng nói. Hãy thử lại sau hoặc nhập thủ công." }, 429);
      return json({ error: "Dịch vụ nhận diện giọng nói đang bận. Hãy thử lại." }, 502);
    }
    const result = (await response.json()) as GroqResult;
    const text = result.text?.trim() ?? "";
    if (!text)
      return json({ error: "Không nghe rõ nội dung. Hãy ghi lại ở nơi yên tĩnh hơn." }, 422);
    return json({
      text: text.slice(0, 2000),
      confidence: transcriptionConfidence(result),
      durationSeconds: result.duration ?? durationMs / 1000,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError")
      return json({ error: "Nhận diện giọng nói mất quá nhiều thời gian. Hãy thử lại." }, 504);
    return json({ error: "Không thể kết nối dịch vụ giọng nói. Hãy kiểm tra mạng và thử lại." }, 502);
  } finally {
    clearTimeout(timeout);
  }
});
