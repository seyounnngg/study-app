import OpenAI from "openai";
import { config } from "@/lib/config";
import { type AiResult, ProviderAuthError, ProviderUnavailableError } from "@/lib/ai/types";

export async function completeWithOpenAI(prompt: string, imageDataUrls?: string[]): Promise<AiResult> {
  if (!config.openaiApiKey) {
    throw new ProviderAuthError("openai", "OPENAI_API_KEY가 설정되지 않았습니다.");
  }

  const client = new OpenAI({
    apiKey: config.openaiApiKey,
    baseURL: config.openaiBaseUrl,
  });

  const start = Date.now();
  try {
    const content =
      imageDataUrls && imageDataUrls.length > 0
        ? [
            { type: "text" as const, text: prompt },
            ...imageDataUrls.map((url) => ({ type: "image_url" as const, image_url: { url } })),
          ]
        : prompt;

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
    const message = err instanceof Error ? err.message : String(err);
    throw new ProviderUnavailableError("openai", message);
  }
}
