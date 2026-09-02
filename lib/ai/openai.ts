import OpenAI from "openai";
import { config } from "@/lib/config";
import { type AiImage, type AiResult, ProviderAuthError, ProviderUnavailableError } from "@/lib/ai/types";

const MAX_RATE_LIMIT_RETRIES = 3;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// OpenAI tells us exactly how long to wait, either via the `retry-after`
// header (seconds) or in the error message text ("Please try again in
// 309ms."). Rate limits here are a rolling per-minute token budget, not a
// dead key, so a short wait-and-retry usually just works.
function parseRetryDelayMs(err: unknown): number {
  const headers = (err as { headers?: Record<string, string> })?.headers;
  const retryAfter = headers?.["retry-after"];
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds)) return seconds * 1000;
  }
  const message = err instanceof Error ? err.message : String(err);
  const match = message.match(/try again in ([\d.]+)(ms|s)/i);
  if (match) {
    const value = Number(match[1]);
    return match[2].toLowerCase() === "s" ? value * 1000 : value;
  }
  return 2000;
}

export async function completeWithOpenAI(prompt: string, image?: AiImage): Promise<AiResult> {
  if (!config.openaiApiKey) {
    throw new ProviderAuthError("openai", "OPENAI_API_KEY가 설정되지 않았습니다.");
  }

  const client = new OpenAI({
    apiKey: config.openaiApiKey,
    baseURL: config.openaiBaseUrl,
  });

  const start = Date.now();
  const content = image
    ? [
        { type: "text" as const, text: prompt },
        { type: "image_url" as const, image_url: { url: `data:${image.mimeType};base64,${image.data}` } },
      ]
    : prompt;

  for (let attempt = 0; attempt <= MAX_RATE_LIMIT_RETRIES; attempt++) {
    try {
      const response = await client.chat.completions.create({
        model: config.openaiModel,
        messages: [{ role: "user", content }],
      });

      const choice = response.choices[0];
      const text = choice?.message?.content ?? "";
      return {
        provider: "openai",
        model: config.openaiModel,
        text,
        durationMs: Date.now() - start,
        finishReason: choice?.finish_reason,
      };
    } catch (err) {
      const status = (err as { status?: number })?.status;
      const code = (err as { code?: string })?.code;
      if (status === 401 || code === "invalid_api_key") {
        throw new ProviderAuthError("openai", "OpenAI API 키가 유효하지 않습니다.");
      }
      if (status === 429 && attempt < MAX_RATE_LIMIT_RETRIES) {
        await sleep(parseRetryDelayMs(err));
        continue;
      }
      const message = err instanceof Error ? err.message : String(err);
      throw new ProviderUnavailableError("openai", message);
    }
  }

  // Unreachable: the loop above always returns or throws.
  throw new ProviderUnavailableError("openai", "재시도 한도를 초과했습니다.");
}
