export const config = {
  geminiApiKey: process.env.GEMINI_API_KEY ?? "",
  geminiModel: process.env.GEMINI_MODEL ?? "gemini-3.6-flash",
  // Separate free-tier Gemini projects per feature so one heavy consumer
  // (translation, chunked across many calls) can't starve the others of
  // quota. Each falls back to the shared GEMINI_API_KEY if its own isn't set.
  geminiApiKeyTranslateA: process.env.GEMINI_API_KEY_TRANSLATE_A || process.env.GEMINI_API_KEY || "",
  geminiApiKeyTranslateB: process.env.GEMINI_API_KEY_TRANSLATE_B || process.env.GEMINI_API_KEY || "",
  // Concepts + AI tutor alternate between two projects too.
  // GEMINI_API_KEY_CONCEPTS_TUTOR is the pre-split name, still honored for A.
  geminiApiKeyConceptsTutorA:
    process.env.GEMINI_API_KEY_CONCEPTS_TUTOR_A ||
    process.env.GEMINI_API_KEY_CONCEPTS_TUTOR ||
    process.env.GEMINI_API_KEY ||
    "",
  geminiApiKeyConceptsTutorB: process.env.GEMINI_API_KEY_CONCEPTS_TUTOR_B || process.env.GEMINI_API_KEY || "",
  // Easy explanations alternate between two projects like translation does.
  // GEMINI_API_KEY_EXPLAIN is the pre-split name, still honored for A.
  geminiApiKeyExplainA:
    process.env.GEMINI_API_KEY_EXPLAIN_A || process.env.GEMINI_API_KEY_EXPLAIN || process.env.GEMINI_API_KEY || "",
  geminiApiKeyExplainB: process.env.GEMINI_API_KEY_EXPLAIN_B || process.env.GEMINI_API_KEY || "",
  openaiApiKey: process.env.OPENAI_API_KEY ?? "",
  openaiModel: process.env.OPENAI_MODEL ?? "gpt-5.4-mini",
  openaiBaseUrl: process.env.OPENAI_BASE_URL,
  ollamaBaseUrl: process.env.OLLAMA_BASE_URL ?? "http://localhost:11434",
  ollamaModel: process.env.OLLAMA_MODEL ?? "qwen3.5:9b",
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB ?? 20),
  maxPageChars: Number(process.env.MAX_PAGE_CHARS ?? 8000),
  dataDir: process.env.DATA_DIR ?? "data",
  libraryChunkMaxChars: Number(process.env.LIBRARY_CHUNK_MAX_CHARS ?? 6000),
};
