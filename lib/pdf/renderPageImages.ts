import { PDFParse } from "pdf-parse";

const DEFAULT_WIDTH = 900;

export async function renderPageImages(
  buffer: Buffer,
  pageNumbers: number[],
  desiredWidth = DEFAULT_WIDTH,
): Promise<Map<number, string>> {
  const parser = new PDFParse({ data: buffer });
  try {
    const result = await parser.getScreenshot({
      partial: pageNumbers,
      desiredWidth,
      imageBuffer: false,
      imageDataUrl: true,
    });
    return new Map(result.pages.map((p) => [p.pageNumber, p.dataUrl]));
  } finally {
    await parser.destroy();
  }
}
