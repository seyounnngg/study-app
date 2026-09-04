import { NextResponse } from "next/server";
import OpenAI from "openai";
import { config } from "@/lib/config";

async function checkGemini(): Promise<{ ok: boolean; detail: string }> {
  // Representative check: the app now spreads calls across four separate
  // Gemini projects (lib/config.ts), each falling back to GEMINI_API_KEY if
  // unset — checking that base key alone would wrongly report "not
  // configured" for a setup that only sets the per-feature keys.
  const key = config.geminiApiKeyTranslateA || config.geminiApiKey;
  if (!key) {
    return { ok: false, detail: "GEMINI_API_KEY가 설정되지 않았습니다." };
  }
  try {
    // Listing models (rather than generating content) checks the key
    // without spending generation tokens against the free-tier quota.
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${config.geminiModel}`, {
      headers: { "X-goog-api-key": key },
    });
    if (res.status === 400 || res.status === 403) {
      return { ok: false, detail: "API 키가 유효하지 않습니다." };
    }
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      const message = (body as { error?: { message?: string } })?.error?.message;
      return { ok: false, detail: message ?? `Gemini 응답 오류 (${res.status})` };
    }
    return { ok: true, detail: "정상" };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, detail: `Gemini에 연결할 수 없습니다: ${message}` };
  }
}

async function checkOpenAI(): Promise<{ ok: boolean; detail: string }> {
  if (!config.openaiApiKey) {
    return { ok: false, detail: "OPENAI_API_KEY가 설정되지 않았습니다." };
  }
  try {
    const client = new OpenAI({ apiKey: config.openaiApiKey, baseURL: config.openaiBaseUrl });
    await client.models.list();
    return { ok: true, detail: "정상" };
  } catch (err) {
    const status = (err as { status?: number })?.status;
    if (status === 401) {
      return { ok: false, detail: "API 키가 유효하지 않습니다 (회수되었을 수 있음)." };
    }
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, detail: message };
  }
}

async function checkOllama(): Promise<{ ok: boolean; detail: string }> {
  try {
    const res = await fetch(`${config.ollamaBaseUrl}/api/tags`);
    if (!res.ok) {
      return { ok: false, detail: `Ollama 응답 오류 (${res.status})` };
    }
    const data = (await res.json()) as { models?: { name: string }[] };
    const hasModel = data.models?.some((m) => m.name === config.ollamaModel);
    return {
      ok: Boolean(hasModel),
      detail: hasModel ? "정상" : `${config.ollamaModel} 모델을 찾을 수 없습니다.`,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, detail: `Ollama에 연결할 수 없습니다: ${message}` };
  }
}

export async function GET() {
  const [gemini, openai, ollama] = await Promise.all([checkGemini(), checkOpenAI(), checkOllama()]);
  return NextResponse.json({ gemini, openai, ollama });
}
