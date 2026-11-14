import { completeWithGemini } from "@/lib/ai/gemini";
import { geminiUsageToday, isGeminiKeyHealthy } from "@/lib/ai/geminiQuota";
import { allGeminiKeys } from "@/lib/ai/keyRotation";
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

export interface RetryPolicy {
  /** How many times a 503 may be retried before giving up on Gemini. */
  maxRetries: number;
}

// 503 "model is experiencing high demand" is Google-side congestion that
// usually clears within seconds, so it's worth waiting a little rather than
// failing the request. Background work (translation and the explanations made
// alongside it) can afford the full schedule — 2→4→8→16→32s, ~1 minute at
// worst. Anything a user is watching (tutor, explain button, block
// re-generate, concepts, summary) only gets 2s→4s before it gives up.
export const BACKGROUND_RETRY: RetryPolicy = { maxRetries: 5 };
export const INTERACTIVE_RETRY: RetryPolicy = { maxRetries: 2 };

const INITIAL_BACKOFF_MS = 2000;
const MAX_BACKOFF_MS = 32000;

function backoffMs(retry: number): number {
  // Random jitter (0-1s) so retries from parallel requests don't all land on
  // Google at the same instant.
  return Math.min(INITIAL_BACKOFF_MS * 2 ** retry, MAX_BACKOFF_MS) + Math.random() * 1000;
}

function isOverloaded(err: unknown): boolean {
  return err instanceof ProviderUnavailableError && err.status === 503;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Tries the given Gemini keys in order. Only a 503 is retried — after a
// backoff, on the next key in rotation so no single project takes every
// retry. Anything else (quota 429, bad key, other errors) is that key's own
// problem: drop it and try the next one immediately, no waiting. Once the
// 503 retries run out the rest of the keys are skipped too: congestion is
// per model, so they'd be turned away the same way.
export async function completeWithGeminiKeys(
  prompt: string,
  image: AiImage | undefined,
  keys: (string | undefined)[],
  policy: RetryPolicy,
  deps: {
    call?: typeof completeWithGemini;
    wait?: (ms: number) => Promise<unknown>;
    spareKeys?: () => string[];
  } = {},
): Promise<AiResult> {
  const call = deps.call ?? completeWithGemini;
  const wait = deps.wait ?? sleep;
  const tried = new Set(keys);
  const pool = [...keys];
  let position = 0;
  let retries = 0;
  let lastErr: unknown = new ProviderAuthError("gemini", "Gemini API 키가 없습니다.");

  while (pool.length > 0) {
    position %= pool.length;
    try {
      return await call(prompt, image, pool[position]);
    } catch (err) {
      lastErr = err;
      if (isOverloaded(err)) {
        if (retries >= policy.maxRetries) break;
        const delay = backoffMs(retries);
        retries += 1;
        console.warn(`[ai] Gemini 503, retry ${retries}/${policy.maxRetries} in ${(delay / 1000).toFixed(1)}s`);
        await wait(delay);
        position += 1;
      } else {
        pool.splice(position, 1);
      }
    }
  }

  // The feature's own keys are all spent: borrow other features' keys — only
  // ones that look healthy, least-used today first — one try each, no
  // waiting. A congested model (503) can still turn these away too.
  for (const key of (deps.spareKeys ?? spareGeminiKeys)().filter((k) => !tried.has(k)).slice(0, MAX_SPARE_KEYS)) {
    try {
      console.warn(`[ai] own Gemini keys failed, borrowing a spare key (…${key.slice(-4)})`);
      return await call(prompt, image, key);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

const MAX_SPARE_KEYS = 3;

function spareGeminiKeys(): string[] {
  return allGeminiKeys()
    .filter(isGeminiKeyHealthy)
    .sort((a, b) => geminiUsageToday(a) - geminiUsageToday(b));
}

// Gemini only — trying every given Gemini project, since one project hitting
// a free-tier rate limit doesn't mean a sibling project sharing the same call
// (e.g. translation's round-robin keys) is also rate-limited. If they all
// fail the request fails; there is deliberately no paid OpenAI fallback.
export async function runWithFallback(
  prompt: string,
  image?: AiImage,
  geminiApiKey?: string | string[],
  policy: RetryPolicy = INTERACTIVE_RETRY,
): Promise<FallbackResult> {
  const geminiKeys = geminiApiKey === undefined ? [undefined] : Array.isArray(geminiApiKey) ? geminiApiKey : [geminiApiKey];

  let geminiErr: unknown;
  try {
    const result = await completeWithGeminiKeys(prompt, image, geminiKeys, policy);
    return { ...result, fellBack: false };
  } catch (err) {
    geminiErr = err;
  }

  const geminiMessage = geminiErr instanceof Error ? geminiErr.message : String(geminiErr);
  console.warn(`[ai] Gemini failed (${geminiKeys.length} key(s)): ${geminiMessage}`);

  // No OpenAI fallback (turned off on purpose: Gemini only, no paid API).
  // Local Ollama is still tried, which only exists on a dev machine.
  try {
    const result = await completeWithOllama(prompt, image);
    return { ...result, fellBack: true, fallbackReason: "Gemini를 사용할 수 없어 로컬 Ollama로 전환했습니다." };
  } catch {
    throw new Error(`Gemini 요청에 실패했습니다: ${geminiMessage}`);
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
