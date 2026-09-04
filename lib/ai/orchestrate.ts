import { completeWithGemini } from "@/lib/ai/gemini";
import { completeWithOpenAI } from "@/lib/ai/openai";
import { completeWithOllama } from "@/lib/ai/ollama";
import {
  type AiImage,
  type AiResult,
  type CompareResult,
  type FallbackResult,
  ProviderAuthError,
  ProviderUnavailableError,
} from "@/lib/ai/types";

function fallbackReasonFor(provider: string, err: unknown): string {
  if (err instanceof ProviderAuthError) return `${provider} 키가 유효하지 않아`;
  if (err instanceof ProviderUnavailableError) return `${provider}를 사용할 수 없어`;
  return `${provider}에서 알 수 없는 오류가 발생해`;
}

// Gemini free tier first (no cost), OpenAI as a paid safety net, local
// Ollama as the last resort if both hosted providers are unreachable.
export async function runWithFallback(prompt: string, image?: AiImage, geminiApiKey?: string): Promise<FallbackResult> {
  try {
    const result = await completeWithGemini(prompt, image, geminiApiKey);
    return { ...result, fellBack: false };
  } catch (geminiErr) {
    const geminiMessage = geminiErr instanceof Error ? geminiErr.message : String(geminiErr);
    const geminiReason = fallbackReasonFor("Gemini", geminiErr);

    try {
      const result = await completeWithOpenAI(prompt, image);
      return { ...result, fellBack: true, fallbackReason: `${geminiReason} OpenAI로 전환했습니다.` };
    } catch (openaiErr) {
      const openaiMessage = openaiErr instanceof Error ? openaiErr.message : String(openaiErr);
      const openaiReason = fallbackReasonFor("OpenAI", openaiErr);

      try {
        const result = await completeWithOllama(prompt, image);
        return {
          ...result,
          fellBack: true,
          fallbackReason: `Gemini, OpenAI 모두 사용할 수 없어(${openaiReason}) 로컬 Ollama로 전환했습니다.`,
        };
      } catch (ollamaErr) {
        const ollamaMessage = ollamaErr instanceof Error ? ollamaErr.message : String(ollamaErr);
        // Surface all three failures — silently showing only the last
        // error hides which upstream provider actually caused the chain
        // to fall through to Ollama.
        throw new Error(
          `Gemini 실패: ${geminiMessage} / OpenAI 실패: ${openaiMessage} / Ollama 실패: ${ollamaMessage}`,
        );
      }
    }
  }
}

export async function runCompare(prompt: string): Promise<CompareResult> {
  const [openai, ollama] = await Promise.allSettled([completeWithOpenAI(prompt), completeWithOllama(prompt)]);

  return {
    openai: toOutcome("openai", openai),
    ollama: toOutcome("ollama", ollama),
  };
}

function toOutcome(
  provider: "openai" | "ollama",
  settled: PromiseSettledResult<AiResult>,
): CompareResult["openai"] {
  if (settled.status === "fulfilled") {
    return settled.value;
  }
  const err = settled.reason;
  return {
    provider,
    error: err instanceof Error ? err.message : String(err),
    code: err instanceof ProviderAuthError ? "auth" : "unavailable",
  };
}
