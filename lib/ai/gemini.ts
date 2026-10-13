import { config } from "@/lib/config";
import { clearGeminiQuotaMark, markGeminiQuotaExceeded, recordGeminiFailure } from "@/lib/ai/geminiQuota";
import { type AiImage, type AiResult, ProviderAuthError, ProviderUnavailableError } from "@/lib/ai/types";

interface GeminiErrorBody {
  error?: {
    code?: number;
    message?: string;
  };
}

interface GeminiResponse {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
    finishReason?: string;
  }>;
}

// No retries here on purpose: a 429/5xx on one Gemini key fails straight
// through so runWithFallback moves on to the next key (then OpenAI) instead
// of waiting out the rate limit.
export async function completeWithGemini(prompt: string, image?: AiImage, apiKey?: string): Promise<AiResult> {
  const key = apiKey || config.geminiApiKey;
  if (!key) {
    throw new ProviderAuthError("gemini", "GEMINI_API_KEY가 설정되지 않았습니다.");
  }

  const start = Date.now();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${config.geminiModel}:generateContent`;
  const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [{ text: prompt }];
  if (image) parts.push({ inlineData: { mimeType: image.mimeType, data: image.data } });

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-goog-api-key": key },
      body: JSON.stringify({ contents: [{ parts }] }),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    recordGeminiFailure(key, null, message);
    throw new ProviderUnavailableError("gemini", `Gemini에 연결할 수 없습니다: ${message}`);
  }

  if (response.ok) {
    clearGeminiQuotaMark(key);
    const data = (await response.json()) as GeminiResponse;
    const candidate = data.candidates?.[0];
    const text = candidate?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    return {
      provider: "gemini",
      model: config.geminiModel,
      text,
      durationMs: Date.now() - start,
      finishReason: candidate?.finishReason?.toLowerCase(),
    };
  }

  const body = (await response.json().catch(() => ({}))) as GeminiErrorBody;
  const detail = body.error?.message ?? "알 수 없는 오류";
  if (response.status === 429) markGeminiQuotaExceeded(key, body);
  else recordGeminiFailure(key, response.status, detail);
  // A 400 is only a bad key when Google says so — it's also what an
  // unsupported server location or an oversized request returns, which used
  // to be mislabeled "키가 유효하지 않습니다".
  if (response.status === 403 || (response.status === 400 && /api key/i.test(detail))) {
    throw new ProviderAuthError("gemini", `Gemini API 키가 유효하지 않습니다: ${detail}`);
  }
  throw new ProviderUnavailableError(
    "gemini",
    `Gemini 요청 실패 (${response.status}): ${detail}`,
  );
}
