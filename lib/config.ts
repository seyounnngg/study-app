export const config = {
  geminiApiKey: process.env.GEMINI_API_KEY ?? "",
  geminiModel: process.env.GEMINI_MODEL ?? "gemini-3.6-flash",
  openaiApiKey: process.env.OPENAI_API_KEY ?? "",
  openaiModel: process.env.OPENAI_MODEL ?? "gpt-4o-mini",
  openaiBaseUrl: process.env.OPENAI_BASE_URL,
  ollamaBaseUrl: process.env.OLLAMA_BASE_URL ?? "http://localhost:11434",
  ollamaModel: process.env.OLLAMA_MODEL ?? "qwen3.5:9b",
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB ?? 20),
  maxPageChars: Number(process.env.MAX_PAGE_CHARS ?? 8000),
  dataDir: process.env.DATA_DIR ?? "data",
  libraryChunkMaxChars: Number(process.env.LIBRARY_CHUNK_MAX_CHARS ?? 6000),
};
