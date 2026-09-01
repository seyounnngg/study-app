import { config } from "@/lib/config";
import { type AiResult, ProviderUnavailableError } from "@/lib/ai/types";

export async function completeWithOllama(prompt: string, imageDataUrls?: string[]): Promise<AiResult> {
  const start = Date.now();
  // Ollama's /api/chat expects raw base64 (no "data:image/...;base64," prefix).
  const images = imageDataUrls?.map((url) => url.replace(/^data:image\/\w+;base64,/, ""));

  let response: Response;
  try {
    response = await fetch(`${config.ollamaBaseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: config.ollamaModel,
        messages: [{ role: "user", content: prompt, ...(images && images.length > 0 ? { images } : {}) }],
        stream: false,
      }),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new ProviderUnavailableError("ollama", `Ollama에 연결할 수 없습니다: ${message}`);
  }

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new ProviderUnavailableError("ollama", `Ollama 요청 실패 (${response.status}): ${body}`);
  }

  const data = (await response.json()) as { message?: { content?: string } };
  const text = data.message?.content ?? "";

  return {
    provider: "ollama",
    model: config.ollamaModel,
    text,
    durationMs: Date.now() - start,
  };
}
