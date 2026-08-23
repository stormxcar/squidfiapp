import { supabase } from "@/lib/supabase";

export type VoiceTranscriptionResult = {
  text: string;
  confidence: number;
  durationSeconds: number;
};

type FunctionErrorContext = { context?: { clone?: () => Response } | Response };

async function responseErrorMessage(error: unknown) {
  const context = (error as FunctionErrorContext | null)?.context;
  const response =
    context && "clone" in context && typeof context.clone === "function"
      ? context.clone()
      : null;
  if (response) {
    try {
      const payload = (await response.json()) as { error?: string };
      if (payload.error) return payload.error;
    } catch {
      // The fallback below intentionally avoids leaking provider details.
    }
  }
  return "Không thể phân tích bản ghi. Hãy kiểm tra mạng và thử lại.";
}

export async function transcribeVoiceRecording(
  uri: string,
  durationMs: number,
): Promise<VoiceTranscriptionResult> {
  if (!uri || durationMs < 500)
    throw new Error("Bản ghi quá ngắn. Hãy nói rõ giao dịch rồi thử lại.");
  if (durationMs > 32_000)
    throw new Error("Bản ghi chỉ được dài tối đa 30 giây.");

  const body = new FormData();
  body.append(
    "file",
    {
      uri,
      name: `muc-voice-${Date.now()}.m4a`,
      type: "audio/mp4",
    } as unknown as Blob,
  );
  body.append("duration_ms", String(Math.round(durationMs)));

  const { data, error } = await supabase.functions.invoke<VoiceTranscriptionResult>(
    "voice-to-transaction",
    { body },
  );
  if (error) throw new Error(await responseErrorMessage(error));
  if (!data?.text?.trim())
    throw new Error("Không nghe rõ nội dung. Hãy ghi lại ở nơi yên tĩnh hơn.");
  return data;
}
