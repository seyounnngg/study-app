export type AiProvider = "gemini" | "openai" | "ollama";

export interface AiImage {
  mimeType: string;
  /** Base64-encoded image bytes, without the "data:...;base64," prefix. */
  data: string;
}

export type AiMode = "auto" | "gemini" | "openai" | "ollama" | "compare";

export interface AiResult {
  provider: AiProvider;
  model: string;
  text: string;
  durationMs: number;
  /** Normalized finish reason, lowercased (e.g. "stop" | "length" | "max_tokens"); undefined for Ollama. */
  finishReason?: string;
}

export class ProviderAuthError extends Error {
  constructor(
    public provider: AiProvider,
    message: string,
  ) {
    super(message);
    this.name = "ProviderAuthError";
  }
}

export class ProviderUnavailableError extends Error {
  constructor(
    public provider: AiProvider,
    message: string,
    /** HTTP status when the provider answered with an error (absent for network failures). */
    public status?: number,
  ) {
    super(message);
    this.name = "ProviderUnavailableError";
  }
}

export interface ProviderErrorInfo {
  provider: AiProvider;
  error: string;
  code: "auth" | "unavailable";
}

export interface CompareResult {
  openai: AiResult | ProviderErrorInfo;
  ollama: AiResult | ProviderErrorInfo;
}

export interface FallbackResult extends AiResult {
  fellBack: boolean;
  fallbackReason?: string;
}
