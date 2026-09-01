# 공부앱

PDF를 업로드하면 페이지별로 한국어 번역을 보여주고, 페이지마다 "쉬운 설명" 토글로 같은 내용을 쉬운 말로 풀어서 볼 수 있는 개인용 웹앱. OpenAI를 우선 사용하고, 키가 없거나 무효하면 로컬 Ollama(`qwen3.5:9b`)로 자동 전환된다.

## 준비

1. 의존성 설치
   ```bash
   npm install
   ```
2. `.env.local`에 환경변수 설정 (`.env.example` 참고)
   - `OPENAI_API_KEY`: 교수님이 발급한 키. 비워두면 처음부터 Ollama만 사용됨.
   - Ollama는 로컬에 `ollama serve`가 떠 있고 `ollama pull qwen3.5:9b`가 되어 있어야 함.

## 실행

```bash
npm run dev
```

`http://localhost:3000` 접속.

아이패드 등 같은 Wi-Fi의 다른 기기에서 보려면:

```bash
next dev -H 0.0.0.0
```

이후 맥의 LAN IP로 `http://<맥-IP>:3000` 접속.

## 사용법

1. PDF 업로드, 모드 선택(자동/OpenAI만/Ollama만/비교)
2. 페이지 이동 시 자동으로 번역 표시
3. "쉬운 설명으로 보기" 체크 시 그 페이지의 쉬운 설명 생성
4. 이미 본 페이지는 브라우저 메모리에 캐시되어 다시 호출하지 않음 (새로고침하면 초기화)

## OpenAI vs Ollama 품질 비교

브라우저에서 모드를 "비교"로 선택하면 두 provider의 번역/설명이 나란히 뜬다.

터미널에서 특정 페이지만 빠르게 비교하려면:

```bash
npm run compare -- ./sample.pdf --page 3
```

## 제한사항 (v1)

- 서버에 아무것도 저장하지 않음(PDF, 텍스트, 결과 모두 비영속) — 새로고침하면 처음부터 다시 업로드해야 함
- 스캔/이미지 전용 PDF 페이지는 OCR 미지원으로 텍스트 추출 불가
- 페이지당 텍스트가 너무 길면(`MAX_PAGE_CHARS`, 기본 8,000자) 앞부분만 처리됨
