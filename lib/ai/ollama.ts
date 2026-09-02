import { config } from "@/lib/config";
import { type AiImage, type AiResult, ProviderUnavailableError } from "@/lib/ai/types";

// Only takes effect if OLLAMA_MODEL is a vision-capable model (e.g. llava);
// a text-only model will typically just ignore the images field.
export async function completeWithOllama(prompt: string, image?: AiImage): Promise<AiResult> {
  const start = Date.now();

  let response: Response;
  try {
    response = await fetch(`${config.ollamaBaseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: config.ollamaModel,
        messages: [{ role: "user", content: prompt, ...(image ? { images: [image.data] } : {}) }],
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
