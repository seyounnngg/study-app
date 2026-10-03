import { config } from "@/lib/config";

// Paired Gemini projects take turns going first (the same way translation
// alternates TRANSLATE_A / TRANSLATE_B per chunk), so neither project's
// free-tier daily quota runs out much sooner than its sibling. The second
// key in each pair is the fallback when the first fails.
const turns = new Map<string, number>();
function alternate(name: string, pair: string[]): string[] {
  const keys = pair.filter(Boolean);
  const turn = (turns.get(name) ?? 0) + 1;
  turns.set(name, turn);
  return turn % 2 === 0 ? [...keys].reverse() : keys;
}

export function nextExplainKeys(): string[] {
  return alternate("explain", [config.geminiApiKeyExplainA, config.geminiApiKeyExplainB]);
}

export function nextConceptsTutorKeys(): string[] {
  return alternate("conceptsTutor", [config.geminiApiKeyConceptsTutorA, config.geminiApiKeyConceptsTutorB]);
}
