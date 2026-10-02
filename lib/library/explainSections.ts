import { config } from "@/lib/config";
import { completeWithGemini } from "@/lib/ai/gemini";
import { batchEasyExplainPrompt } from "@/lib/ai/prompts";
import type { AiResult } from "@/lib/ai/types";
import { fillSectionExplains } from "@/lib/library/store";
import type { Section } from "@/lib/library/types";

// EXPLAIN_A / EXPLAIN_B take turns going first, the same way translation
// alternates TRANSLATE_A / TRANSLATE_B, so neither project's daily quota
// runs out much sooner than the other.
let turn = 0;
export function nextExplainKeys(): string[] {
  const pair = [config.geminiApiKeyExplainA, config.geminiApiKeyExplainB].filter(Boolean);
  turn += 1;
  return turn % 2 === 0 ? [...pair].reverse() : pair;
}

export function parseBatchExplain(raw: string, count: number, truncated: boolean): Map<number, string> {
  const parts = raw.split(/^[ \t]*===EXPLAIN===[ \t]*(\d+)[ \t]*$/m);
  const blocks: Array<[number, string]> = [];
  for (let i = 1; i + 1 < parts.length; i += 2) {
    blocks.push([Number.parseInt(parts[i], 10), parts[i + 1].trim()]);
  }
  // A cut-off response's last block is incomplete; leave that section for
  // the on-demand button rather than saving half an explanation.
  if (truncated) blocks.pop();
  const result = new Map<number, string>();
  for (const [index, text] of blocks) {
    if (index >= 1 && index <= count && text && !result.has(index)) result.set(index, text);
  }
  return result;
}

// Pre-generates easy explanations for a batch of freshly translated sections
// in one request. Gemini only: these are made ahead of time and may never be
// opened, so if both explain keys are out of quota we skip instead of paying
// for OpenAI — the per-section button still works (with the full fallback).
export async function explainSectionsBatch(docId: string, sections: Section[]): Promise<void> {
  const targets = sections.filter((s) => !s.explain && s.translatedText.trim());
  if (targets.length === 0) return;

  const prompt = batchEasyExplainPrompt(targets.map((s, i) => ({ index: i + 1, text: s.translatedText })));
  let result: AiResult | null = null;
  for (const key of nextExplainKeys()) {
    try {
      result = await completeWithGemini(prompt, undefined, key);
      break;
    } catch {
      // try the other explain key
    }
  }
  if (!result) return;

  const truncated = result.finishReason !== undefined && result.finishReason !== "stop";
  const parsed = parseBatchExplain(result.text, targets.length, truncated);
  const explains = new Map<string, NonNullable<Section["explain"]>>();
  for (const [index, text] of parsed) {
    explains.set(targets[index - 1].id, {
      text,
      provider: result.provider,
      model: result.model,
      durationMs: result.durationMs,
    });
  }
  if (explains.size > 0) await fillSectionExplains(docId, explains);
}
