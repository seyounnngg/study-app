export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { resumeInterruptedDocuments } = await import("@/lib/library/recovery");
  // Not awaited: register() must finish before the server takes requests,
  // and resuming means hours-long translation in the worst case.
  resumeInterruptedDocuments().catch((err) => console.error("[library] resume on startup failed:", err));
}
