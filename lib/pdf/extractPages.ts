import { PDFParse } from "pdf-parse";
import { config } from "@/lib/config";

export interface ExtractedPage {
  pageNumber: number;
  text: string;
  truncated: boolean;
  scanned: boolean;
  // Text came from Gemini reading the page image (it had no text layer).
  ocr?: boolean;
  // Gemini was already asked to read this page, so don't ask again.
  ocrTried?: boolean;
}

export interface ExtractResult {
  pages: ExtractedPage[];
  pageCount: number;
}

const SCANNED_PAGE_MIN_CHARS = 30;

export async function extractPages(buffer: Buffer): Promise<ExtractResult> {
  const parser = new PDFParse({ data: buffer });
  try {
    const result = await parser.getText();

    const pages: ExtractedPage[] = result.pages.map((page) => {
      const raw = page.text ?? "";
      const truncated = raw.length > config.maxPageChars;
      const text = truncated ? raw.slice(0, config.maxPageChars) : raw;
      const scanned = raw.trim().length < SCANNED_PAGE_MIN_CHARS;

      return {
        pageNumber: page.num,
        text,
        truncated,
        scanned,
      };
    });

    return { pages, pageCount: result.total };
  } finally {
    await parser.destroy();
  }
}
