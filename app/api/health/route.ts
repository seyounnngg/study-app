import { NextResponse } from "next/server";
import OpenAI from "openai";
import { config } from "@/lib/config";
import { geminiQuotaMark, recentGeminiFailure } from "@/lib/ai/geminiQuota";

// One light per Gemini project, in GEMINI_API_KEYS order, which maps 1:1
// onto the AI Studio projects "Study App" 1-9 — the n-th light is the n-th
// project on the usage page.
const GEMINI_KEYS = [
  { label: "TRANSLATE_A", key: () => config.geminiApiKeyTranslateA },
  { label: "TRANSLATE_B", key: () => config.geminiApiKeyTranslateB },
  { label: "EXPLAIN_A", key: () => config.geminiApiKeyExplainA },
  { label: "EXPLAIN_B", key: () => config.geminiApiKeyExplainB },
  { label: "CONCEPTS_TUTOR_A", key: () => config.geminiApiKeyConceptsTutorA },
  { label: "CONCEPTS_TUTOR_B", key: () => config.geminiApiKeyConceptsTutorB },
  { label: "TRANSLATE_C", key: () => config.geminiApiKeyTranslateC },
  { label: "EXPLAIN_C", key: () => config.geminiApiKeyExplainC },
  { label: "CONCEPTS_TUTOR_C", key: () => config.geminiApiKeyConceptsTutorC },
];

type GeminiState = "ok" | "exhausted" | "failing" | "error";

function formatKst(ms: number): string {
  return new Date(ms).toLocaleTimeString("ko-KR", { timeZone: "Asia/Seoul", hour: "numeric", minute: "2-digit" });
}

async function checkGemini(
  label: string,
  key: string,
): Promise<{ label: string; ok: boolean; state: GeminiState; detail: string }> {
  if (!key) {
    return { label, ok: false, state: "error", detail: `${label} 키가 설정되지 않았습니다 (GEMINI_API_KEYS의 해당 순서 확인).` };
  }
  const mark = geminiQuotaMark(key);
  if (mark) {
    const detail = mark.daily
      ? `오늘 무료 한도 소진 (${formatKst(mark.until)}에 초기화)`
      : `분당 한도 초과 (${formatKst(mark.until)}쯤 풀림)`;
    return { label, ok: false, state: "exhausted", detail };
  }
  const failure = recentGeminiFailure(key);
  if (failure) {
    const code = failure.status ? ` (${failure.status})` : "";
    return {
      label,
      ok: false,
      state: "failing",
      detail: `${formatKst(failure.at)} 요청 실패${code}: ${failure.message.slice(0, 160)}`,
    };
  }
  try {
    // Fetching model metadata (rather than generating content) checks the
    // key without spending generation tokens against the free-tier quota.
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${config.geminiModel}`, {
      headers: { "X-goog-api-key": key },
    });
    if (res.status === 400 || res.status === 403) {
      return { label, ok: false, state: "error", detail: "API 키가 유효하지 않습니다." };
    }
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      const message = (body as { error?: { message?: string } })?.error?.message;
      return { label, ok: false, state: "error", detail: message ?? `Gemini 응답 오류 (${res.status})` };
    }
    return { label, ok: true, state: "ok", detail: "정상" };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { label, ok: false, state: "error", detail: `Gemini에 연결할 수 없습니다: ${message}` };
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
  const [gemini, openai, ollama] = await Promise.all([
    Promise.all(GEMINI_KEYS.map((g) => checkGemini(g.label, g.key()))),
    checkOpenAI(),
    checkOllama(),
  ]);
  return NextResponse.json({ gemini, openai, ollama });
}
