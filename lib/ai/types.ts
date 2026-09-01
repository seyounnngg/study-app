export type AiProvider = "openai" | "ollama";

export type AiMode = "auto" | "openai" | "ollama" | "compare";

export interface AiResult {
  provider: AiProvider;
  model: string;
  text: string;
  durationMs: number;
  /** OpenAI's finish_reason (e.g. "stop" | "length"); undefined for Ollama. */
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
