import { completeWithOpenAI } from "@/lib/ai/openai";
import { completeWithOllama } from "@/lib/ai/ollama";
import { runCompare, runWithFallback } from "@/lib/ai/orchestrate";
import { easyExplainPrompt, translatePrompt } from "@/lib/ai/prompts";
import type { AiMode, CompareResult, FallbackResult } from "@/lib/ai/types";

export type TaskOutcome =
  | { mode: "single"; result: FallbackResult }
  | { mode: "compare"; result: CompareResult };

async function dispatch(prompt: string, mode: AiMode, imageDataUrls?: string[]): Promise<TaskOutcome> {
  if (mode === "compare") {
    return { mode: "compare", result: await runCompare(prompt, imageDataUrls) };
  }
  if (mode === "openai") {
    const result = await completeWithOpenAI(prompt, imageDataUrls);
    return { mode: "single", result: { ...result, fellBack: false } };
  }
  if (mode === "ollama") {
    const result = await completeWithOllama(prompt, imageDataUrls);
    return { mode: "single", result: { ...result, fellBack: false } };
  }
  return { mode: "single", result: await runWithFallback(prompt, imageDataUrls) };
}

export function translatePage(pageText: string, mode: AiMode, imageDataUrl?: string): Promise<TaskOutcome> {
  return dispatch(translatePrompt(pageText), mode, imageDataUrl ? [imageDataUrl] : undefined);
}

export function explainPage(koreanText: string, mode: AiMode): Promise<TaskOutcome> {
  return dispatch(easyExplainPrompt(koreanText), mode);
}
