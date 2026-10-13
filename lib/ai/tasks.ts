import { completeWithGemini } from "@/lib/ai/gemini";
import { completeWithOpenAI } from "@/lib/ai/openai";
import { completeWithOllama } from "@/lib/ai/ollama";
import { INTERACTIVE_RETRY, runCompare, runWithFallback, type RetryPolicy } from "@/lib/ai/orchestrate";
import { easyExplainPrompt, translatePrompt } from "@/lib/ai/prompts";
import type { AiMode, CompareResult, FallbackResult } from "@/lib/ai/types";

export type TaskOutcome =
  | { mode: "single"; result: FallbackResult }
  | { mode: "compare"; result: CompareResult };

async function dispatch(
  prompt: string,
  mode: AiMode,
  geminiApiKey?: string | string[],
  policy: RetryPolicy = INTERACTIVE_RETRY,
): Promise<TaskOutcome> {
  if (mode === "compare") {
    return { mode: "compare", result: await runCompare(prompt) };
  }
  if (mode === "gemini") {
    const key = Array.isArray(geminiApiKey) ? geminiApiKey[0] : geminiApiKey;
    const result = await completeWithGemini(prompt, undefined, key);
    return { mode: "single", result: { ...result, fellBack: false } };
  }
  if (mode === "openai") {
    const result = await completeWithOpenAI(prompt);
    return { mode: "single", result: { ...result, fellBack: false } };
  }
  if (mode === "ollama") {
    const result = await completeWithOllama(prompt);
    return { mode: "single", result: { ...result, fellBack: false } };
  }
  return { mode: "single", result: await runWithFallback(prompt, undefined, geminiApiKey, policy) };
}

export function translatePage(
  pageText: string,
  mode: AiMode,
  geminiApiKey?: string | string[],
  policy?: RetryPolicy,
): Promise<TaskOutcome> {
  return dispatch(translatePrompt(pageText), mode, geminiApiKey, policy);
}

export function explainPage(koreanText: string, mode: AiMode, geminiApiKey?: string | string[]): Promise<TaskOutcome> {
  return dispatch(easyExplainPrompt(koreanText), mode, geminiApiKey);
}
