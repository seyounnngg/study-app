import { readFile } from "node:fs/promises";
import { PDFParse } from "pdf-parse";
import { completeWithOpenAI } from "../lib/ai/openai";
import { completeWithOllama } from "../lib/ai/ollama";
import { translatePrompt, easyExplainPrompt } from "../lib/ai/prompts";

function parseArgs(argv: string[]) {
  const file = argv[0];
  const pageArgIndex = argv.indexOf("--page");
  const page = pageArgIndex >= 0 ? Number(argv[pageArgIndex + 1]) : 1;
  return { file, page };
}

async function runBoth(label: string, prompt: string) {
  console.log(`\n=== ${label} ===`);
  const [openai, ollama] = await Promise.allSettled([
    completeWithOpenAI(prompt),
    completeWithOllama(prompt),
  ]);

  if (openai.status === "fulfilled") {
    console.log(`\n[OpenAI · ${openai.value.durationMs}ms]\n${openai.value.text}`);
  } else {
    console.log(`\n[OpenAI · 실패] ${openai.reason}`);
  }

  if (ollama.status === "fulfilled") {
    console.log(`\n[Ollama · ${ollama.value.durationMs}ms]\n${ollama.value.text}`);
  } else {
    console.log(`\n[Ollama · 실패] ${ollama.reason}`);
  }

  return { openai, ollama };
}

async function main() {
  const { file, page } = parseArgs(process.argv.slice(2));
  if (!file) {
    console.error("사용법: npm run compare -- <pdf경로> [--page N]");
    process.exit(1);
  }

  const buffer = await readFile(file);
  const parser = new PDFParse({ data: buffer });
  const result = await parser.getText({ partial: [page] });
  await parser.destroy();

  const pageText = result.pages[0]?.text ?? "";
  if (!pageText.trim()) {
    console.error(`페이지 ${page}에서 텍스트를 추출하지 못했습니다.`);
    process.exit(1);
  }

  const translateOutcome = await runBoth("번역", translatePrompt(pageText));

  const translationForExplain =
    translateOutcome.openai.status === "fulfilled"
      ? translateOutcome.openai.value.text
      : translateOutcome.ollama.status === "fulfilled"
        ? translateOutcome.ollama.value.text
        : null;

  if (translationForExplain) {
    await runBoth("쉬운 설명", easyExplainPrompt(translationForExplain));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
