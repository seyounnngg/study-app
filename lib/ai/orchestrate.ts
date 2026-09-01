import { completeWithOpenAI } from "@/lib/ai/openai";
import { completeWithOllama } from "@/lib/ai/ollama";
import {
  type AiResult,
  type CompareResult,
  type FallbackResult,
  ProviderAuthError,
  ProviderUnavailableError,
} from "@/lib/ai/types";

export async function runWithFallback(prompt: string, imageDataUrls?: string[]): Promise<FallbackResult> {
  try {
    const result = await completeWithOpenAI(prompt, imageDataUrls);
    return { ...result, fellBack: false };
  } catch (err) {
    const reason =
      err instanceof ProviderAuthError
        ? "OpenAI 키가 유효하지 않아 로컬 Ollama로 전환했습니다."
        : err instanceof ProviderUnavailableError
          ? "OpenAI를 사용할 수 없어 로컬 Ollama로 전환했습니다."
          : "알 수 없는 오류로 로컬 Ollama로 전환했습니다.";

    const result = await completeWithOllama(prompt, imageDataUrls);
    return { ...result, fellBack: true, fallbackReason: reason };
  }
}

export async function runCompare(prompt: string, imageDataUrls?: string[]): Promise<CompareResult> {
  const [openai, ollama] = await Promise.allSettled([
    completeWithOpenAI(prompt, imageDataUrls),
    completeWithOllama(prompt, imageDataUrls),
  ]);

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
