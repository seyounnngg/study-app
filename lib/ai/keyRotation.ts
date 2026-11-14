import { config } from "@/lib/config";

// Each feature has several Gemini projects (A/B/C). Requests take turns on
// which one goes first, round-robin, so no project's free-tier daily quota
// runs out much sooner than its siblings; the rest follow in order as
// fallbacks when the first one fails. Missing keys are skipped.

export function translateKeys(): string[] {
  return [config.geminiApiKeyTranslateA, config.geminiApiKeyTranslateB, config.geminiApiKeyTranslateC].filter(Boolean);
}

function explainKeys(): string[] {
  return [config.geminiApiKeyExplainA, config.geminiApiKeyExplainB, config.geminiApiKeyExplainC].filter(Boolean);
}

function conceptsTutorKeys(): string[] {
  return [config.geminiApiKeyConceptsTutorA, config.geminiApiKeyConceptsTutorB, config.geminiApiKeyConceptsTutorC].filter(
    Boolean,
  );
}

export function allGeminiKeys(): string[] {
  return [...new Set([...translateKeys(), ...explainKeys(), ...conceptsTutorKeys()])];
}

// The keys starting from position `start` and wrapping around.
export function rotateKeys(keys: string[], start: number): string[] {
  if (keys.length === 0) return keys;
  const i = start % keys.length;
  return [...keys.slice(i), ...keys.slice(0, i)];
}

const turns = new Map<string, number>();
function nextTurn(name: string, keys: string[]): string[] {
  const turn = turns.get(name) ?? 0;
  turns.set(name, turn + 1);
  return rotateKeys(keys, turn);
}

export function nextTranslateKeys(): string[] {
  return nextTurn("translate", translateKeys());
}

export function nextExplainKeys(): string[] {
  return nextTurn("explain", explainKeys());
}

export function nextConceptsTutorKeys(): string[] {
  return nextTurn("conceptsTutor", conceptsTutorKeys());
}
