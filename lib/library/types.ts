import type { AiProvider } from "@/lib/ai/types";
import type { ExtractedPage } from "@/lib/pdf/extractPages";

export interface Folder {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: string;
}

export type DocumentStatus = "extracting" | "translating" | "ready" | "error";

export interface DocumentSummary {
  text: string;
  provider: AiProvider;
  model: string;
  durationMs: number;
}

export interface DocumentMeta {
  id: string;
  name: string;
  folderId: string | null;
  originalFilename: string;
  pageCount: number;
  status: DocumentStatus;
  error?: string;
  createdAt: string;
  summary?: DocumentSummary;
}

export interface SectionTranslateMeta {
  provider: AiProvider;
  model: string;
  durationMs: number;
  fellBack: boolean;
  fallbackReason?: string;
}

export interface SectionExplain {
  text: string;
  provider: AiProvider;
  model: string;
  durationMs: number;
}

export interface Section {
  id: string;
  pages: number[];
  title?: string;
  translatedText: string;
  translateMeta: SectionTranslateMeta;
  explain?: SectionExplain;
}

export interface Concept {
  id: string;
  pages: number[];
  title: string;
  body: string;
  keyPoints: string[];
  example?: string;
  misconception?: string;
}

export interface ConceptsMeta {
  provider: AiProvider;
  model: string;
  durationMs: number;
}

export interface ConceptsData {
  concepts: Concept[];
  meta: ConceptsMeta;
}

export interface TutorAttachment {
  mimeType: string;
  // Saved images are files served from `url`. `dataUrl` is the inline form:
  // the not-yet-sent preview in the browser, and how older chats stored them.
  url?: string;
  dataUrl?: string;
}

export interface TutorMessage {
  role: "user" | "assistant";
  content: string;
  quote?: string;
  image?: TutorAttachment;
  provider?: AiProvider;
  durationMs?: number;
}

export interface TutorThread {
  id: string;
  title: string | null;
  createdAt: string;
  updatedAt: string;
  messages: TutorMessage[];
}

export interface DocumentDetail {
  meta: DocumentMeta;
  pages: ExtractedPage[];
  sections: Section[];
  translatedPageCount: number;
  concepts: ConceptsData | null;
  tutorThreads: TutorThread[];
}
