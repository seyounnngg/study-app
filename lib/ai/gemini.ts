import { config } from "@/lib/config";
import { type AiImage, type AiResult, ProviderAuthError, ProviderUnavailableError } from "@/lib/ai/types";

const MAX_RATE_LIMIT_RETRIES = 3;
const DEFAULT_RETRY_DELAY_MS = 2000;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

interface GeminiErrorBody {
  error?: {
    code?: number;
    message?: string;
    status?: string;
    details?: Array<{ "@type"?: string; retryDelay?: string }>;
  };
}

// Google returns the wait time as a RetryInfo detail (e.g. "19s"), not a
// header — mirrors OpenAI's retry-after handling in lib/ai/openai.ts.
function parseRetryDelayMs(body: GeminiErrorBody): number {
  const detail = body.error?.details?.find(
    (d) => d["@type"] === "type.googleapis.com/google.rpc.RetryInfo",
  );
  const match = detail?.retryDelay?.match(/^([\d.]+)s$/);
  if (match) return Number(match[1]) * 1000;
  return DEFAULT_RETRY_DELAY_MS;
}

interface GeminiResponse {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
    finishReason?: string;
  }>;
}

export async function completeWithGemini(prompt: string, image?: AiImage, apiKey?: string): Promise<AiResult> {
  const key = apiKey || config.geminiApiKey;
  if (!key) {
    throw new ProviderAuthError("gemini", "GEMINI_API_KEY가 설정되지 않았습니다.");
  }

  const start = Date.now();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${config.geminiModel}:generateContent`;
  const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [{ text: prompt }];
  if (image) parts.push({ inlineData: { mimeType: image.mimeType, data: image.data } });

  for (let attempt = 0; attempt <= MAX_RATE_LIMIT_RETRIES; attempt++) {
    let response: Response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-goog-api-key": key },
        body: JSON.stringify({ contents: [{ parts }] }),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      throw new ProviderUnavailableError("gemini", `Gemini에 연결할 수 없습니다: ${message}`);
    }

    if (response.ok) {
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
    if (response.status === 400 || response.status === 403) {
      throw new ProviderAuthError("gemini", `Gemini API 키가 유효하지 않습니다: ${body.error?.message ?? ""}`);
    }
    if (response.status === 429 && attempt < MAX_RATE_LIMIT_RETRIES) {
      await sleep(parseRetryDelayMs(body));
      continue;
    }
    throw new ProviderUnavailableError(
      "gemini",
      `Gemini 요청 실패 (${response.status}): ${body.error?.message ?? "알 수 없는 오류"}`,
    );
  }

  // Unreachable: the loop above always returns or throws.
  throw new ProviderUnavailableError("gemini", "재시도 한도를 초과했습니다.");
}
