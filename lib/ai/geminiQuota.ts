// Remembers which Gemini keys recently got a 429, so the status badge can
// show a spent key as yellow instead of green. The health check itself only
// fetches model metadata (to avoid burning quota), which still succeeds once
// the quota is gone — so a real generate call is the only reliable signal.
// Kept on globalThis so dev-mode module reloads don't forget it.

interface QuotaMark {
  until: number;
  daily: boolean;
}

const store = globalThis as typeof globalThis & { __geminiQuota?: Map<string, QuotaMark> };
const marks = (store.__geminiQuota ??= new Map());

// Free-tier daily quotas reset at midnight Pacific time.
function msUntilPacificMidnight(now: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const elapsed = (get("hour") * 3600 + get("minute") * 60 + get("second")) * 1000;
  return 24 * 3600 * 1000 - elapsed;
}

export function markGeminiQuotaExceeded(key: string, errorBody: unknown) {
  const details = (errorBody as { error?: { details?: Array<Record<string, unknown>> } })?.error?.details ?? [];
  const quotaIds = details.flatMap((d) => (d.violations as Array<{ quotaId?: string }> | undefined) ?? []).map((v) => v.quotaId ?? "");
  const daily = quotaIds.some((id) => id.includes("PerDay"));
  const retryDelay = details.map((d) => d.retryDelay).find((v): v is string => typeof v === "string");
  const now = new Date();
  const waitMs = daily ? msUntilPacificMidnight(now) : (Number.parseFloat(retryDelay ?? "60") || 60) * 1000;
  marks.set(key, { until: now.getTime() + waitMs, daily });
}

// Any other failed generate call (503 overload, 400 location/argument
// errors, network) — remembered for a while so a deployment that keeps
// falling back to OpenAI shows why on the status badge.
interface FailureMark {
  at: number;
  status: number | null;
  message: string;
}
const RECENT_FAILURE_MS = 30 * 60 * 1000;
const failureStore = globalThis as typeof globalThis & { __geminiFailures?: Map<string, FailureMark> };
const failures = (failureStore.__geminiFailures ??= new Map());

export function recordGeminiFailure(key: string, status: number | null, message: string) {
  failures.set(key, { at: Date.now(), status, message });
}

export function recentGeminiFailure(key: string): FailureMark | null {
  const mark = failures.get(key);
  if (!mark) return null;
  if (Date.now() - mark.at > RECENT_FAILURE_MS) {
    failures.delete(key);
    return null;
  }
  return mark;
}

export function clearGeminiQuotaMark(key: string) {
  marks.delete(key);
  failures.delete(key);
}

export function geminiQuotaMark(key: string): QuotaMark | null {
  const mark = marks.get(key);
  if (!mark) return null;
  if (Date.now() >= mark.until) {
    marks.delete(key);
    return null;
  }
  return mark;
}
