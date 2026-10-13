// All Gemini keys can come in one comma-separated GEMINI_API_KEYS, in the
// order TRANSLATE_A, TRANSLATE_B, EXPLAIN_A, EXPLAIN_B, CONCEPTS_TUTOR_A,
// CONCEPTS_TUTOR_B, TRANSLATE_C, EXPLAIN_C, CONCEPTS_TUTOR_C (= AI Studio
// "Study App" 1-9; the C keys were appended later, hence the order). The
// deployment platform keeps only a handful of env vars, so one var beats
// nine. When it's set it wins outright; the per-key vars below are the
// fallback (and local dev).
const packedGeminiKeys = (process.env.GEMINI_API_KEYS ?? "")
  .split(",")
  .map((k) => k.trim());
const hasPackedGeminiKeys = packedGeminiKeys.some(Boolean);

function geminiKey(index: number, ...envNames: string[]): string {
  if (hasPackedGeminiKeys) return packedGeminiKeys[index] ?? "";
  for (const name of envNames) {
    const value = process.env[name];
    if (value) return value;
  }
  return process.env.GEMINI_API_KEY ?? "";
}

export const config = {
  geminiApiKey: process.env.GEMINI_API_KEY ?? "",
  geminiModel: process.env.GEMINI_MODEL ?? "gemini-3.6-flash",
  // Separate free-tier Gemini projects per feature so one heavy consumer
  // (translation, chunked across many calls) can't starve the others of
  // quota; each feature rotates through its A/B/C projects (lib/ai/keyRotation).
  // The bare GEMINI_API_KEY_EXPLAIN / _CONCEPTS_TUTOR names predate the split.
  geminiApiKeyTranslateA: geminiKey(0, "GEMINI_API_KEY_TRANSLATE_A"),
  geminiApiKeyTranslateB: geminiKey(1, "GEMINI_API_KEY_TRANSLATE_B"),
  geminiApiKeyExplainA: geminiKey(2, "GEMINI_API_KEY_EXPLAIN_A", "GEMINI_API_KEY_EXPLAIN"),
  geminiApiKeyExplainB: geminiKey(3, "GEMINI_API_KEY_EXPLAIN_B"),
  geminiApiKeyConceptsTutorA: geminiKey(4, "GEMINI_API_KEY_CONCEPTS_TUTOR_A", "GEMINI_API_KEY_CONCEPTS_TUTOR"),
  geminiApiKeyConceptsTutorB: geminiKey(5, "GEMINI_API_KEY_CONCEPTS_TUTOR_B"),
  geminiApiKeyTranslateC: geminiKey(6, "GEMINI_API_KEY_TRANSLATE_C"),
  geminiApiKeyExplainC: geminiKey(7, "GEMINI_API_KEY_EXPLAIN_C"),
  geminiApiKeyConceptsTutorC: geminiKey(8, "GEMINI_API_KEY_CONCEPTS_TUTOR_C"),
  openaiApiKey: process.env.OPENAI_API_KEY ?? "",
  openaiModel: process.env.OPENAI_MODEL ?? "gpt-5.4-mini",
  openaiBaseUrl: process.env.OPENAI_BASE_URL,
  ollamaBaseUrl: process.env.OLLAMA_BASE_URL ?? "http://localhost:11434",
  ollamaModel: process.env.OLLAMA_MODEL ?? "qwen3.5:9b",
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB ?? 20),
  maxPageChars: Number(process.env.MAX_PAGE_CHARS ?? 8000),
  dataDir: process.env.DATA_DIR ?? "data",
  libraryChunkMaxChars: Number(process.env.LIBRARY_CHUNK_MAX_CHARS ?? 6000),
  conceptGroupMaxChars: Number(process.env.CONCEPT_GROUP_MAX_CHARS ?? 12000),
};
