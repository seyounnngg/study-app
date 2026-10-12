// Shared by both translate prompts. The source text comes from pdf-parse,
// which drops slide indentation, keeps slide line-wraps, and mixes diagram
// labels into the body — the model has to be told how to read that, or it
// renders every line as a same-level, mostly-bold bullet.
const TRANSLATION_FORMAT_RULES = [
  "원문 텍스트는 PDF 슬라이드에서 자동 추출한 것이라 다음 특징이 있습니다. 이를 감안해서 원래 슬라이드 구조를 복원해 번역하세요:",
  "- 들여쓰기가 사라져 있습니다. 불릿 기호 없이 시작하는 줄(특히 ':'로 끝나는 줄)은 상위 항목이고, '§', '•', '▪', '', 'Ø', 'ü', '–', 'o' 같은 기호(뒤에 탭이 붙기도 함)로 시작하는 줄은 바로 앞 상위 항목의 하위 항목입니다. 이 기호 자체는 출력하지 마세요.",
  "- 슬라이드 폭 때문에 한 문장이 여러 줄로 쪼개져 있습니다(예: 'Billions of connected' + 'computing devices:'). 이어지는 줄은 한 문장으로 합치세요.",
  "- 도식/그림 안의 짧은 라벨(예: 'mobile network', 'home network', 'datacenter network')이 본문 사이에 흩어져 섞여 있을 수 있습니다. 이런 라벨은 번역하지 말고 완전히 빼세요. '그림: …' 같은 그림 설명 줄도 만들지 마세요.",
  "- 'Introduction: 1-5' 같은 페이지 번호/머리글·바닥글은 번역하지 말고 빼세요.",
  "- 제목과 그림 라벨 한두 단어뿐인 표지/구분 슬라이드는 그 제목을 '### 소제목' 한 줄로만 쓰고, 남은 단어를 따로 한 줄로 두지 마세요.",
  "",
  "서식 규칙 (마크다운):",
  "- 상위 항목은 '- ', 하위 항목은 그 아래 두 칸 들여쓴 '  - '로 계층을 표현하세요. 모든 줄을 같은 레벨로 평평하게 나열하지 마세요.",
  "- 상위 항목이 '용어: 설명' 형태면 용어 부분만 **굵게** 하고(예: '- **패킷 스위치(packet switch)**: 패킷(데이터 조각)을 전달'), 하위 항목에는 굵게를 쓰지 마세요. 그 외에는 시험에 나올 핵심 용어 몇 개만 굵게 하고, 항목 전체나 문장 전체를 굵게 하지 마세요.",
  "- 전문 용어(개념 이름, 기술/제품/프로토콜 이름 등)는 한국어로 번역하되 바로 뒤에 괄호로 영어 원어를 함께 적으세요(예: '종단 시스템(end system)', '대역폭(bandwidth)'). 같은 용어가 여러 번 나와도 나올 때마다 매번 적으세요. 원문에 이미 영어 약어(HTTP, TCP, ISP 등)로 나온 것은 그대로 쓰고, '전송 속도', '연결된' 같은 일반 단어에는 붙이지 마세요.",
  "- 소제목은 반드시 '### '만 쓰세요('#', '##', '####' 등 다른 수준은 쓰지 마세요). 원문 슬라이드 제목이 있으면 그걸 소제목으로 쓰고, 한 페이지에 제목 하나 정도만 두세요.",
  "- 코드/SQL은 ```코드블록```, 표는 마크다운 표로 정리하세요. 기울임(*...*)은 쓰지 마세요.",
];

export function translatePrompt(pageText: string): string {
  return [
    "다음은 대학 강의자료/PDF의 한 페이지 원문입니다. 자연스러운 한국어로 번역하세요.",
    "번역 외의 설명이나 서두는 추가하지 말고 번역 결과만 출력하세요.",
    "원문이 이미 한국어라면 그대로 다듬어서 출력하세요.",
    "",
    ...TRANSLATION_FORMAT_RULES,
    "",
    "--- 원문 ---",
    pageText,
  ].join("\n");
}

export interface BatchTranslatePage {
  pageNumber: number;
  text: string;
}

export function batchTranslatePrompt(pages: BatchTranslatePage[]): string {
  const pageBlocks = pages
    .map((p) => `--- PAGE ${p.pageNumber} ---\n${p.text}`)
    .join("\n\n");
  const pageNumbers = pages.map((p) => p.pageNumber).join(", ");

  return [
    "다음은 대학 강의자료/PDF의 여러 페이지 원문입니다. 아래 페이지들을 전부 빠짐없이 자연스러운 한국어로 번역하세요.",
    "요약하거나 내용을 생략하지 마세요 — 이것은 번역 작업이지 요약 작업이 아닙니다. 모든 정보를 그대로 포함해야 합니다.",
    "",
    "페이지를 다음 규칙으로 섹션으로 묶으세요:",
    "- 같은 슬라이드의 애니메이션 단계별 반복(문장이 한 줄씩 추가되는 등)이나, 하나의 예제/설명이 여러 페이지에 걸쳐 이어지는 경우는 하나의 섹션으로 묶으세요.",
    "- 서로 다른 주제/내용이면 별도 섹션으로 나누세요.",
    "- 각 입력 페이지는 반드시 정확히 하나의 섹션에 포함되어야 하며, 페이지 순서를 바꾸지 마세요.",
    "",
    "섹션 제목(TITLE)은 그 섹션이 실제로 다루는 구체적인 주제를 한국어로 간결하게 요약해서 작성하세요 (예: '트랜잭션의 개념과 정의', 'ACID 속성 중 원자성과 일관성'). TITLE 줄에는 마크다운 서식(**굵게** 등)을 쓰지 말고 순수 텍스트로만 작성하세요 — 서식은 본문에만 적용합니다.",
    "원문 슬라이드 제목이 여러 섹션에 걸쳐 똑같이 반복되는 경우(예: 매 페이지 상단에 'Transactions'만 반복)에는 그 제목을 그대로 복사하지 말고, 각 섹션의 실제 내용을 반영하는 더 구체적인 제목을 새로 붙이세요. 번역 본문의 내용을 절대 지어내면 안 되지만, 제목은 내용을 요약해서 새로 작성해도 됩니다.",
    "",
    ...TRANSLATION_FORMAT_RULES,
    "- 섹션이 여러 페이지를 묶은 경우, 페이지별 내용을 이어붙여 하나의 긴 목록으로 만들지 말고 슬라이드(주제)가 바뀌는 지점마다 '### 소제목'으로 나누세요. 내용을 요약·생략하지 말고 구조만 정리하는 것입니다.",
    "",
    "출력은 반드시 아래 형식만 사용하세요 (섹션 구분자/PAGES/TITLE 줄 자체는 이 형식 그대로 지키고, 그 아래 번역 텍스트에만 위의 마크다운 서식을 적용하세요):",
    "",
    "===SECTION===",
    "PAGES: <이 섹션에 포함된 페이지 번호, 쉼표로 구분, 예: 8,9,10,11>",
    "TITLE: <원문에 있는 제목, 없으면 빈 줄>",
    "<번역 텍스트>",
    "",
    "(섹션마다 위 블록을 반복)",
    "",
    `이번 요청의 전체 페이지 번호: ${pageNumbers}`,
    "",
    "--- 원문 ---",
    pageBlocks,
  ].join("\n");
}

export function documentSummaryPrompt(fullTranslatedText: string): string {
  return [
    "다음은 대학 강의자료 PDF 전체를 페이지 순서대로 한국어로 번역한 내용입니다.",
    "이 문서 전체가 어떤 내용을 다루는지 핵심을 3~5문장으로 간결하게 요약하세요.",
    "학생이 이 문서를 열기 전에 전체 흐름과 주요 주제를 파악할 수 있도록 안내하는 요약이어야 합니다.",
    "가독성을 위해 핵심 용어/키워드는 **굵게** 표시하세요. 그 외 서두나 목록 없이 자연스러운 문단으로 출력하세요.",
    "",
    "--- 전체 번역 내용 ---",
    fullTranslatedText,
  ].join("\n");
}

export function ocrPagesPrompt(pageNumbers: number[]): string {
  return [
    `첨부한 PDF에서 ${pageNumbers.map((n) => `${n}페이지`).join(", ")}의 글자를 읽어 그대로 옮겨 적으세요.`,
    "번역하거나 요약하지 말고 원래 언어 그대로 적으세요. 제목, 본문, 목록 항목을 위에서 아래 순서대로 한 줄씩 쓰고, 목록 항목은 줄 앞에 '•'를 붙이세요.",
    "도식 안의 짧은 라벨이나 페이지 번호/머리글·바닥글은 빼세요. 읽을 글자가 없는 페이지는 내용 없이 구분선 줄만 쓰세요.",
    "",
    "출력 형식(반드시 지킬 것): 페이지마다 아래처럼 구분선 줄 다음에 그 페이지의 글자를 쓰고, 다른 말은 쓰지 마세요.",
    "===PAGE=== <페이지 번호>",
    "<그 페이지의 글자>",
  ].join("\n");
}

export interface ConceptSourceSection {
  pages: number[];
  title?: string;
  translatedText: string;
}

// Same convention as the translation body, so terms read the same way in
// the 개념 tab as in 설명.
const CONCEPT_ENGLISH_TERMS_RULE =
  "전문 용어(개념 이름, 기술/제품/프로토콜 이름 등)는 한국어로 쓰되 바로 뒤에 괄호로 영어 원어를 함께 적으세요(예: '종단 시스템(end system)', '대역폭(bandwidth)'). TITLE, BODY, POINTS, EXAMPLE, MISCONCEPTION 모두에 적용하고, 같은 용어가 여러 번 나와도 나올 때마다 매번 적으세요. 이미 영어 약어(HTTP, TCP, ISP 등)인 것은 그대로 쓰고, 일반 단어에는 붙이지 마세요.";

export function conceptsPrompt(sections: ConceptSourceSection[], part?: { index: number; total: number }): string {
  const body = sections
    .map((s) => `--- PAGES ${s.pages.join(",")}${s.title ? ` : ${s.title}` : ""} ---\n${s.translatedText}`)
    .join("\n\n");

  return [
    "다음은 대학 강의자료 PDF를 페이지 순서대로 한국어로 번역한 내용입니다 (구간마다 그 구간이 담당하는 페이지 번호가 표시되어 있습니다).",
    "이 자료에서 학생이 꼭 알아야 할 핵심 개념들을 슬라이드/페이지 순서대로 뽑아내세요.",
    "사소하거나 지나가는 언급은 제외하고, 시험에 나올 법한 진짜 핵심 개념만 선정하세요. 개념 개수는 자료 분량에 맞게 알아서 정하되, 너무 잘게 쪼개지 마세요.",
    "각 개념의 PAGES는 그 개념이 실제로 등장하는 페이지 번호(위 구간 표시를 참고)를 쉼표로 구분해서 적으세요.",
    ...(part && part.total > 1
      ? [`이 내용은 긴 자료를 나눈 ${part.total}개 부분 중 ${part.index}번째입니다. 이 부분에 나오는 개념만 뽑으세요.`]
      : []),
    CONCEPT_ENGLISH_TERMS_RULE,
    "",
    "각 개념마다 아래 형식을 그대로 사용하세요 (해당 없는 항목은 줄 자체를 생략해도 됩니다):",
    "",
    "===CONCEPT===",
    "PAGES: <페이지 번호, 쉼표 구분>",
    "TITLE: <개념 이름, 간결하게>",
    "BODY: <이 개념이 무엇인지 설명하는 한 문단 (정의)>",
    "POINTS:",
    "- <핵심 포인트 1>",
    "- <핵심 포인트 2>",
    "EXAMPLE: <이해를 돕는 구체적인 예시 한 문단>",
    "MISCONCEPTION: <학생들이 자주 혼동하거나 오해하는 점 한 문단>",
    "",
    "(개념마다 위 블록을 반복, 자료에 나오는 순서대로)",
    "",
    "--- 원문(번역) ---",
    body,
  ].join("\n");
}

export function singleConceptPrompt(params: { title: string; pages: number[]; sections: ConceptSourceSection[] }): string {
  const body = params.sections
    .map((s) => `--- PAGES ${s.pages.join(",")}${s.title ? ` : ${s.title}` : ""} ---\n${s.translatedText}`)
    .join("\n\n");

  return [
    "다음은 대학 강의자료 PDF의 일부를 한국어로 번역한 내용입니다.",
    `이 자료에서 "${params.title}" 개념 하나만 학생이 시험 대비로 정리하기 좋게 다시 작성하세요. 이 개념이 등장하는 페이지는 ${params.pages.join(", ")}입니다.`,
    "아래 형식 그대로 개념 블록 하나만 출력하세요 (해당 없는 항목은 줄 자체를 생략해도 됩니다). 서두나 다른 설명은 쓰지 마세요.",
    "수식은 $...$ 형식의 LaTeX로 쓰고, 표 안에서 <br> 같은 HTML 태그는 쓰지 마세요.",
    CONCEPT_ENGLISH_TERMS_RULE.replace("TITLE, ", ""),
    "",
    "===CONCEPT===",
    `PAGES: ${params.pages.join(",")}`,
    `TITLE: ${params.title}`,
    "BODY: <이 개념이 무엇인지 설명하는 한 문단 (정의)>",
    "POINTS:",
    "- <핵심 포인트 1>",
    "- <핵심 포인트 2>",
    "EXAMPLE: <이해를 돕는 구체적인 예시 한 문단>",
    "MISCONCEPTION: <학생들이 자주 혼동하거나 오해하는 점 한 문단>",
    "",
    "--- 원문(번역) ---",
    body,
  ].join("\n");
}

export interface TutorHistoryTurn {
  role: "user" | "assistant";
  content: string;
}

// The latest turns go in verbatim; anything older only as a one-line
// excerpt. Sending a long thread's full history on every question made each
// answer slower and pricier the longer the chat got.
const TUTOR_RECENT_TURNS = 10;
const TUTOR_OLDER_TURNS = 20;
const TUTOR_TURN_MAX_CHARS = 4000;
const TUTOR_OLDER_EXCERPT_CHARS = 150;

function historyBlocks(history: TutorHistoryTurn[]): { older: string; recent: string } {
  const label = (t: TutorHistoryTurn) => (t.role === "user" ? "학생" : "AI 튜터");
  const oneLine = (text: string, max: number) => {
    const flat = text.replace(/\s+/g, " ").trim();
    return flat.length > max ? `${flat.slice(0, max)}…` : flat;
  };
  const recentTurns = history.slice(-TUTOR_RECENT_TURNS);
  const olderTurns = history.slice(0, -TUTOR_RECENT_TURNS).slice(-TUTOR_OLDER_TURNS);
  return {
    older: olderTurns.map((t) => `- ${label(t)}: ${oneLine(t.content, TUTOR_OLDER_EXCERPT_CHARS)}`).join("\n"),
    recent: recentTurns
      .map((t) => {
        const content = t.content.length > TUTOR_TURN_MAX_CHARS ? `${t.content.slice(0, TUTOR_TURN_MAX_CHARS)}…` : t.content;
        return `${label(t)}: ${content}`;
      })
      .join("\n"),
  };
}

export function tutorPrompt(params: {
  context: string;
  contextNote?: string;
  currentPage?: number;
  quote?: string;
  history: TutorHistoryTurn[];
  question: string;
  hasImage?: boolean;
}): string {
  const { context, contextNote, currentPage, quote, history, question, hasImage } = params;
  const { older, recent } = historyBlocks(history);

  return [
    "당신은 대학 강의자료를 바탕으로 학생의 질문에 답하는 AI 튜터입니다.",
    "먼저 아래 강의자료 내용을 최대한 활용해서 답변하세요. 강의자료에 없는 내용이거나 자료만으로는 충분히 답할 수 없는 질문이면 너가 알고 있는 일반 지식으로 답변해도 되지만, 그 경우 강의자료에는 없는 내용이라는 걸 답변에 짧게 알려주세요.",
    "친절하고 이해하기 쉽게 설명하고, 필요하면 예시를 들어주세요. 마크다운 서식(목록, **굵게** 등)을 적절히 활용하세요. 수식은 반드시 $...$(인라인) 또는 $$...$$(블록) 형식의 LaTeX로 쓰고, \\( \\)나 \\[ \\] 형식은 쓰지 마세요. 표 셀 안에서 줄바꿈이 필요해도 <br> 같은 HTML 태그는 쓰지 마세요.",
    "강의자료의 각 구간 앞에는 [p.페이지] 표시가 있습니다. 강의자료 내용을 근거로 설명한 문장이나 항목 끝에는 그 근거 페이지를 (p.12) 또는 (p.12, p.15) 형식으로 붙이세요. 같은 페이지를 연달아 반복하지는 말고, 강의자료에 없는 일반 지식에는 붙이지 마세요.",
    ...(currentPage ? [`학생은 지금 PDF의 p.${currentPage}를 보고 있습니다. "이거", "여기"처럼 가리키는 말은 이 페이지를 기준으로 해석하세요.`] : []),
    ...(hasImage ? ["학생이 이미지를 함께 첨부했습니다 — 이미지 내용을 확인하고 질문에 반영해서 답변하세요."] : []),
    "",
    `--- 강의자료 번역${contextNote ? ` (${contextNote})` : ""} ---`,
    context || "(아직 번역된 내용이 없습니다)",
    "",
    ...(quote ? ["--- 학생이 강조해서 물어보는 부분 ---", quote, ""] : []),
    ...(older ? ["--- 더 이전 대화 (요약) ---", older, ""] : []),
    ...(recent ? ["--- 최근 대화 ---", recent, ""] : []),
    "--- 학생의 새 질문 ---",
    question,
  ].join("\n");
}

const EASY_EXPLAIN_RULES = [
  "같은 내용을 대학생이 이해하기 쉬운 쉬운 말로 풀어서 다시 설명하세요.",
  "원문의 논리 구조와 핵심 개념은 그대로 유지하되, 어려운 전문용어나 문장은 쉬운 표현이나 비유로 바꾸세요.",
  "친근하고 편안한 톤으로 쓰고, 어울리는 곳에 이모지를 자연스럽게 섞으세요.",
  "내용에 여러 핵심 포인트가 있다면 번호 목록(1. 2. 3. ...)으로 나누고, 각 항목은 **핵심 키워드**로 시작하세요. 포인트가 하나뿐이면 짧은 문단으로 써도 됩니다.",
];

export function easyExplainPrompt(koreanText: string): string {
  return [
    "다음은 대학 강의자료를 한국어로 번역한 내용입니다.",
    ...EASY_EXPLAIN_RULES,
    "설명 외의 서두 없이 결과만 출력하세요.",
    "",
    "--- 번역문 ---",
    koreanText,
  ].join("\n");
}

// Several sections' easy explanations in one request (free-tier quota counts
// requests, not size). Each answer comes back in its own ===EXPLAIN=== N
// block so it can be matched back to its section.
export function batchEasyExplainPrompt(sections: Array<{ index: number; text: string }>): string {
  return [
    "다음은 대학 강의자료를 한국어로 번역한 여러 블록입니다.",
    "각 블록마다 따로 쉬운 설명을 작성하세요. 블록끼리 내용을 섞지 마세요.",
    ...EASY_EXPLAIN_RULES,
    "",
    "출력 형식(반드시 지킬 것): 블록마다 아래처럼 구분선 줄 다음에 설명을 쓰고, 다른 서두나 맺음말은 쓰지 마세요.",
    "===EXPLAIN=== <블록 번호>",
    "<그 블록의 쉬운 설명>",
    "",
    ...sections.flatMap((s) => [`--- 블록 ${s.index} ---`, s.text, ""]),
  ].join("\n");
}
