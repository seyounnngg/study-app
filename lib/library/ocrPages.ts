import { config } from "@/lib/config";
import { completeWithGemini } from "@/lib/ai/gemini";
import { ocrPagesPrompt } from "@/lib/ai/prompts";
import { getDocumentPages, readSourcePdf, saveDocumentPages } from "@/lib/library/store";

// Gemini's inline-request limit is 20MB including the base64 overhead (~4/3).
const MAX_INLINE_PDF_BYTES = 14 * 1024 * 1024;
const PAGES_PER_REQUEST = 10;
const MIN_TEXT_CHARS = 30;

export function parseOcrResponse(raw: string): Map<number, string> {
  const parts = raw.split(/^[ \t]*===PAGE===[ \t]*(\d+)[ \t]*$/m);
  const result = new Map<number, string>();
  for (let i = 1; i + 1 < parts.length; i += 2) {
    result.set(Number.parseInt(parts[i], 10), parts[i + 1].trim());
  }
  return result;
}

// Pages with no text layer (scans, slides exported as images) used to be
// skipped. Gemini reads PDFs directly, so hand it the file and ask for those
// pages' text, which then gets translated like any other page. Gemini only —
// OpenAI's chat API takes images, not PDFs. A page is asked about once
// (ocrTried), even if it turns out to hold no readable text.
export async function ocrScannedPages(docId: string): Promise<void> {
  const pages = await getDocumentPages(docId);
  const pending = pages.filter((p) => p.scanned && !p.ocrTried).map((p) => p.pageNumber);
  if (pending.length === 0) return;

  const markTried = async (texts: Map<number, string>) => {
    const next = pages.map((p) => {
      if (!pending.includes(p.pageNumber)) return p;
      const text = (texts.get(p.pageNumber) ?? "").slice(0, config.maxPageChars);
      return text.trim().length >= MIN_TEXT_CHARS
        ? { ...p, text, scanned: false, ocr: true, ocrTried: true }
        : { ...p, ocrTried: true };
    });
    await saveDocumentPages(docId, next);
  };

  const pdf = await readSourcePdf(docId);
  if (pdf.length > MAX_INLINE_PDF_BYTES) {
    console.warn(`[library] ${docId}: PDF too large for Gemini OCR (${pdf.length} bytes); scanned pages stay untranslated`);
    await markTried(new Map());
    return;
  }
  const file = { mimeType: "application/pdf", data: pdf.toString("base64") };
  const keys = [config.geminiApiKeyTranslateA, config.geminiApiKeyTranslateB].filter(Boolean);

  const texts = new Map<number, string>();
  for (let i = 0; i < pending.length; i += PAGES_PER_REQUEST) {
    const batch = pending.slice(i, i + PAGES_PER_REQUEST);
    for (const key of i / PAGES_PER_REQUEST % 2 === 0 ? keys : [...keys].reverse()) {
      try {
        const result = await completeWithGemini(ocrPagesPrompt(batch), file, key);
        for (const [page, text] of parseOcrResponse(result.text)) if (batch.includes(page)) texts.set(page, text);
        break;
      } catch (err) {
        console.warn(`[library] ${docId}: OCR request failed for pages ${batch.join(",")}:`, err);
      }
    }
  }
  await markTried(texts);
}
