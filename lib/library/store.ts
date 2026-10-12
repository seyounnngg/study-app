import { randomUUID } from "node:crypto";
import path from "node:path";
import fs from "node:fs/promises";
import { config } from "@/lib/config";
import { extractPages } from "@/lib/pdf/extractPages";
import type {
  Concept,
  ConceptsData,
  DocumentDetail,
  DocumentMeta,
  DocumentStatus,
  Folder,
  Section,
  TutorMessage,
  TutorThread,
} from "@/lib/library/types";

const ROOT = path.join(/* turbopackIgnore: true */ process.cwd(), config.dataDir);
const FOLDERS_DIR = path.join(ROOT, "folders");
const DOCUMENTS_DIR = path.join(ROOT, "documents");

async function ensureDir(dir: string) {
  await fs.mkdir(dir, { recursive: true });
}

async function readJson<T>(filePath: string): Promise<T | null> {
  try {
    const raw = await fs.readFile(filePath, "utf-8");
    return JSON.parse(raw) as T;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw err;
  }
}

async function writeJson(filePath: string, data: unknown) {
  await ensureDir(path.dirname(filePath));
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), "utf-8");
}

// ---- per-document write serialization (see plan: concurrent chunk-append +
// explain-persist can race on the same sections.json) ----
const locks = new Map<string, Promise<unknown>>();
function withDocLock<T>(docId: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(docId) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  locks.set(
    docId,
    next.catch(() => undefined),
  );
  return next;
}

// ---- folders ----

function folderMetaPath(id: string) {
  return path.join(FOLDERS_DIR, id, "meta.json");
}

async function listAllFoldersRaw(): Promise<Folder[]> {
  await ensureDir(FOLDERS_DIR);
  const ids = await fs.readdir(FOLDERS_DIR).catch(() => []);
  const folders = await Promise.all(ids.map((id) => readJson<Folder>(folderMetaPath(id))));
  return folders.filter((f): f is Folder => f !== null);
}

export async function listFolders(parentId: string | null = null): Promise<Folder[]> {
  const all = await listAllFoldersRaw();
  return all.filter((f) => f.parentId === parentId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function listAllFolders(): Promise<Folder[]> {
  const all = await listAllFoldersRaw();
  return all.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function getFolder(id: string): Promise<Folder | null> {
  return readJson<Folder>(folderMetaPath(id));
}

// Ancestor chain from root to the given folder (inclusive), for breadcrumbs.
export async function getFolderPath(folderId: string): Promise<Folder[]> {
  const chain: Folder[] = [];
  let current = await getFolder(folderId);
  while (current) {
    chain.unshift(current);
    current = current.parentId ? await getFolder(current.parentId) : null;
  }
  return chain;
}

export async function createFolder(name: string, parentId: string | null = null): Promise<Folder> {
  const folder: Folder = { id: randomUUID(), name, parentId, createdAt: new Date().toISOString() };
  await writeJson(folderMetaPath(folder.id), folder);
  return folder;
}

export async function renameFolder(id: string, name: string): Promise<Folder> {
  const existing = await readJson<Folder>(folderMetaPath(id));
  if (!existing) throw new Error(`폴더를 찾을 수 없습니다: ${id}`);
  const updated: Folder = { ...existing, name };
  await writeJson(folderMetaPath(id), updated);
  return updated;
}

export async function moveFolder(id: string, parentId: string | null): Promise<Folder> {
  const existing = await readJson<Folder>(folderMetaPath(id));
  if (!existing) throw new Error(`폴더를 찾을 수 없습니다: ${id}`);
  if (parentId !== null) {
    if (parentId === id) throw new Error("폴더를 자기 자신 안으로 옮길 수 없습니다.");
    const destinationAncestors = await getFolderPath(parentId);
    if (destinationAncestors.some((f) => f.id === id)) {
      throw new Error("폴더를 자기 자신의 하위 폴더로 옮길 수 없습니다.");
    }
  }
  const updated: Folder = { ...existing, parentId };
  await writeJson(folderMetaPath(id), updated);
  return updated;
}

export async function deleteFolder(id: string): Promise<void> {
  const [subfolders, documents] = await Promise.all([listFolders(id), listDocuments(id)]);
  if (subfolders.length > 0 || documents.length > 0) {
    throw new Error("폴더가 비어있지 않습니다. 하위 폴더나 문서를 먼저 삭제하거나 옮기세요.");
  }
  await fs.rm(path.join(FOLDERS_DIR, id), { recursive: true, force: true });
}

// ---- documents ----

function documentDir(id: string) {
  return path.join(DOCUMENTS_DIR, id);
}
function documentMetaPath(id: string) {
  return path.join(documentDir(id), "meta.json");
}
function documentSourcePath(id: string) {
  return path.join(documentDir(id), "source.pdf");
}
function documentPagesPath(id: string) {
  return path.join(documentDir(id), "pages.json");
}
function documentSectionsPath(id: string) {
  return path.join(documentDir(id), "sections.json");
}
function documentConceptsPath(id: string) {
  return path.join(documentDir(id), "concepts.json");
}
function documentTutorPath(id: string) {
  return path.join(documentDir(id), "tutor.json");
}

export async function listDocuments(folderId?: string | null): Promise<DocumentMeta[]> {
  await ensureDir(DOCUMENTS_DIR);
  const ids = await fs.readdir(DOCUMENTS_DIR).catch(() => []);
  const metas = await Promise.all(ids.map((id) => readJson<DocumentMeta>(documentMetaPath(id))));
  const all = metas.filter((m): m is DocumentMeta => m !== null);
  const filtered = folderId === undefined ? all : all.filter((m) => m.folderId === folderId);
  return filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getDocumentMeta(docId: string): Promise<DocumentMeta | null> {
  return readJson<DocumentMeta>(documentMetaPath(docId));
}

export async function createDocument(params: {
  name: string;
  folderId: string | null;
  originalFilename: string;
  buffer: Buffer;
}): Promise<DocumentMeta> {
  const id = randomUUID();
  const createdAt = new Date().toISOString();

  const initialMeta: DocumentMeta = {
    id,
    name: params.name,
    folderId: params.folderId,
    originalFilename: params.originalFilename,
    pageCount: 0,
    status: "extracting",
    createdAt,
  };
  await writeJson(documentMetaPath(id), initialMeta);
  await fs.writeFile(documentSourcePath(id), params.buffer);

  const { pages, pageCount } = await extractPages(params.buffer);
  await writeJson(documentPagesPath(id), pages);

  const meta: DocumentMeta = { ...initialMeta, pageCount, status: "translating" };
  await writeJson(documentMetaPath(id), meta);
  return meta;
}

export async function getDocumentSections(docId: string): Promise<Section[]> {
  return (await readJson<Section[]>(documentSectionsPath(docId))) ?? [];
}

export async function getDocumentPages(docId: string): Promise<DocumentDetail["pages"]> {
  return (await readJson<DocumentDetail["pages"]>(documentPagesPath(docId))) ?? [];
}

export async function getDocument(docId: string): Promise<DocumentDetail | null> {
  const meta = await getDocumentMeta(docId);
  if (!meta) return null;
  const pages = (await readJson<DocumentDetail["pages"]>(documentPagesPath(docId))) ?? [];
  const sections = (await readJson<Section[]>(documentSectionsPath(docId))) ?? [];
  const translatedPageCount = new Set(sections.flatMap((s) => s.pages)).size;
  const concepts = await readJson<ConceptsData>(documentConceptsPath(docId));
  const tutorThreads = await readTutorThreads(docId);
  return { meta, pages, sections, translatedPageCount, concepts, tutorThreads };
}

export async function renameDocument(docId: string, name: string): Promise<DocumentMeta> {
  const existing = await getDocumentMeta(docId);
  if (!existing) throw new Error(`문서를 찾을 수 없습니다: ${docId}`);
  const updated: DocumentMeta = { ...existing, name };
  await writeJson(documentMetaPath(docId), updated);
  return updated;
}

export async function deleteDocument(docId: string): Promise<void> {
  await fs.rm(documentDir(docId), { recursive: true, force: true });
}

export async function moveDocument(docId: string, folderId: string | null): Promise<DocumentMeta> {
  const existing = await getDocumentMeta(docId);
  if (!existing) throw new Error(`문서를 찾을 수 없습니다: ${docId}`);
  const updated: DocumentMeta = { ...existing, folderId };
  await writeJson(documentMetaPath(docId), updated);
  return updated;
}

export async function updateDocumentStatus(docId: string, status: DocumentStatus, error?: string): Promise<void> {
  return withDocLock(docId, async () => {
    const existing = await getDocumentMeta(docId);
    if (!existing) return;
    const updated: DocumentMeta = { ...existing, status, error };
    await writeJson(documentMetaPath(docId), updated);
  });
}

export async function updateDocumentSummary(docId: string, summary: DocumentMeta["summary"]): Promise<DocumentMeta> {
  return withDocLock(docId, async () => {
    const existing = await getDocumentMeta(docId);
    if (!existing) throw new Error(`문서를 찾을 수 없습니다: ${docId}`);
    const updated: DocumentMeta = { ...existing, summary };
    await writeJson(documentMetaPath(docId), updated);
    return updated;
  });
}

// Clears prior sections/summary and flips status back to "translating" so
// translateDocument(docId) can be re-run from scratch (full re-generate).
export async function resetDocumentTranslation(docId: string): Promise<void> {
  return withDocLock(docId, async () => {
    const existing = await getDocumentMeta(docId);
    if (!existing) throw new Error(`문서를 찾을 수 없습니다: ${docId}`);
    const updated: DocumentMeta = { ...existing, status: "translating", error: undefined, summary: undefined };
    await writeJson(documentMetaPath(docId), updated);
    await writeJson(documentSectionsPath(docId), []);
  });
}

export async function appendSections(docId: string, newSections: Section[]): Promise<void> {
  return withDocLock(docId, async () => {
    // The background translation job can still be mid-flight when a user
    // deletes the document; without this guard, a write here would recreate
    // an orphaned directory (meta.json/source.pdf gone, sections.json back).
    if (!(await getDocumentMeta(docId))) return;
    const current = (await readJson<Section[]>(documentSectionsPath(docId))) ?? [];
    await writeJson(documentSectionsPath(docId), [...current, ...newSections]);
  });
}

export async function replaceSection(docId: string, sectionId: string, replacement: Section): Promise<void> {
  return withDocLock(docId, async () => {
    if (!(await getDocumentMeta(docId))) return;
    const sections = (await readJson<Section[]>(documentSectionsPath(docId))) ?? [];
    const idx = sections.findIndex((s) => s.id === sectionId);
    if (idx === -1) throw new Error(`섹션을 찾을 수 없습니다: ${sectionId}`);
    sections[idx] = replacement;
    await writeJson(documentSectionsPath(docId), sections);
  });
}

export async function replaceConcept(docId: string, conceptId: string, replacement: Concept): Promise<void> {
  return withDocLock(docId, async () => {
    if (!(await getDocumentMeta(docId))) return;
    const data = await readJson<ConceptsData>(documentConceptsPath(docId));
    const idx = data?.concepts.findIndex((c) => c.id === conceptId) ?? -1;
    if (!data || idx === -1) throw new Error(`개념을 찾을 수 없습니다: ${conceptId}`);
    data.concepts[idx] = replacement;
    await writeJson(documentConceptsPath(docId), data);
  });
}

export async function getDocumentConcepts(docId: string): Promise<ConceptsData | null> {
  return readJson<ConceptsData>(documentConceptsPath(docId));
}

export async function saveDocumentConcepts(docId: string, data: ConceptsData): Promise<void> {
  return withDocLock(docId, async () => {
    if (!(await getDocumentMeta(docId))) return;
    await writeJson(documentConceptsPath(docId), data);
  });
}

// null (not `[]`) means "never generated" — distinguishes that from a
// regenerate-in-progress or a genuinely empty result.
export async function resetDocumentConcepts(docId: string): Promise<void> {
  return withDocLock(docId, async () => {
    await fs.rm(documentConceptsPath(docId), { force: true });
  });
}

// tutor.json used to hold a flat TutorMessage[] (a single implicit chat).
// A legacy file is detected by its entries having `role` instead of
// `messages`, and is wrapped as the first thread on first read so existing
// conversations survive the move to multi-thread chats.
// ---- tutor images ----
// Chat images live as files next to tutor.json rather than base64 inside it:
// a few photos used to make that file (and every chat-room open) megabytes.

const TUTOR_IMAGE_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/heic": "heic",
  "image/heif": "heif",
};
const TUTOR_IMAGE_FILE_RE = /^[0-9a-f-]{36}\.[a-z0-9]{2,5}$/;

function tutorImagesDir(docId: string) {
  return path.join(documentDir(docId), "tutor-images");
}

function tutorImageUrl(docId: string, file: string) {
  return `/api/library/documents/${docId}/tutor/images/${file}`;
}

export async function saveTutorImage(docId: string, mimeType: string, base64: string): Promise<string> {
  const file = `${randomUUID()}.${TUTOR_IMAGE_EXT[mimeType] ?? "img"}`;
  await ensureDir(tutorImagesDir(docId));
  await fs.writeFile(path.join(tutorImagesDir(docId), file), Buffer.from(base64, "base64"));
  return tutorImageUrl(docId, file);
}

export async function readTutorImage(docId: string, file: string): Promise<{ data: Buffer; mimeType: string } | null> {
  if (!TUTOR_IMAGE_FILE_RE.test(file)) return null;
  const ext = file.split(".").pop();
  const mimeType = Object.entries(TUTOR_IMAGE_EXT).find(([, e]) => e === ext)?.[0] ?? "application/octet-stream";
  try {
    return { data: await fs.readFile(path.join(tutorImagesDir(docId), file)), mimeType };
  } catch {
    return null;
  }
}

async function removeTutorImages(docId: string, messages: TutorMessage[]) {
  for (const m of messages) {
    const file = m.image?.url?.split("/").pop();
    if (file && TUTOR_IMAGE_FILE_RE.test(file)) {
      await fs.rm(path.join(tutorImagesDir(docId), file), { force: true });
    }
  }
}

// One-time move of images older chats stored inline as base64 into files.
async function extractInlineTutorImages(docId: string, threads: TutorThread[]): Promise<boolean> {
  let changed = false;
  for (const thread of threads) {
    for (const message of thread.messages) {
      const dataUrl = message.image?.dataUrl;
      if (!message.image || message.image.url || !dataUrl) continue;
      const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
      message.image = { mimeType: message.image.mimeType, url: await saveTutorImage(docId, message.image.mimeType, base64) };
      changed = true;
    }
  }
  return changed;
}

async function readTutorThreads(docId: string): Promise<TutorThread[]> {
  const raw = await readJson<unknown[]>(documentTutorPath(docId));
  if (!raw || raw.length === 0) return [];
  if ("role" in (raw[0] as Record<string, unknown>)) {
    const legacyThread: TutorThread = {
      id: randomUUID(),
      title: "이전 채팅",
      createdAt: new Date(0).toISOString(),
      updatedAt: new Date().toISOString(),
      messages: raw as TutorMessage[],
    };
    await extractInlineTutorImages(docId, [legacyThread]);
    await writeJson(documentTutorPath(docId), [legacyThread]);
    return [legacyThread];
  }
  const threads = raw as TutorThread[];
  if (await extractInlineTutorImages(docId, threads)) await writeJson(documentTutorPath(docId), threads);
  return threads;
}

export async function createTutorThread(docId: string, title: string | null = null): Promise<TutorThread> {
  return withDocLock(docId, async () => {
    const threads = await readTutorThreads(docId);
    const now = new Date().toISOString();
    const thread: TutorThread = { id: randomUUID(), title, createdAt: now, updatedAt: now, messages: [] };
    await writeJson(documentTutorPath(docId), [...threads, thread]);
    return thread;
  });
}

export async function renameTutorThread(docId: string, threadId: string, title: string): Promise<TutorThread> {
  return withDocLock(docId, async () => {
    const threads = await readTutorThreads(docId);
    const idx = threads.findIndex((t) => t.id === threadId);
    if (idx === -1) throw new Error(`채팅방을 찾을 수 없습니다: ${threadId}`);
    const updated: TutorThread = { ...threads[idx], title };
    threads[idx] = updated;
    await writeJson(documentTutorPath(docId), threads);
    return updated;
  });
}

export async function deleteTutorThread(docId: string, threadId: string): Promise<void> {
  return withDocLock(docId, async () => {
    const threads = await readTutorThreads(docId);
    const next = threads.filter((t) => t.id !== threadId);
    await writeJson(documentTutorPath(docId), next);
    await removeTutorImages(docId, threads.find((t) => t.id === threadId)?.messages ?? []);
  });
}

export async function appendTutorMessages(docId: string, threadId: string, newMessages: TutorMessage[]): Promise<TutorThread> {
  return withDocLock(docId, async () => {
    const threads = await readTutorThreads(docId);
    const idx = threads.findIndex((t) => t.id === threadId);
    if (idx === -1) throw new Error(`채팅방을 찾을 수 없습니다: ${threadId}`);
    const updated: TutorThread = {
      ...threads[idx],
      messages: [...threads[idx].messages, ...newMessages],
      updatedAt: new Date().toISOString(),
    };
    threads[idx] = updated;
    if (!(await getDocumentMeta(docId))) return updated;
    await writeJson(documentTutorPath(docId), threads);
    return updated;
  });
}

export async function updateSectionExplain(
  docId: string,
  sectionId: string,
  explain: Section["explain"],
): Promise<Section> {
  return withDocLock(docId, async () => {
    const sections = (await readJson<Section[]>(documentSectionsPath(docId))) ?? [];
    const idx = sections.findIndex((s) => s.id === sectionId);
    if (idx === -1) throw new Error(`섹션을 찾을 수 없습니다: ${sectionId}`);
    sections[idx] = { ...sections[idx], explain };
    await writeJson(documentSectionsPath(docId), sections);
    return sections[idx];
  });
}

// Batch-generated explanations land here; sections that were removed (or
// already got an on-demand explanation in the meantime) are left alone.
export async function fillSectionExplains(
  docId: string,
  explains: Map<string, NonNullable<Section["explain"]>>,
): Promise<void> {
  return withDocLock(docId, async () => {
    if (!(await getDocumentMeta(docId))) return;
    const sections = (await readJson<Section[]>(documentSectionsPath(docId))) ?? [];
    let changed = false;
    for (const [i, section] of sections.entries()) {
      const explain = explains.get(section.id);
      if (explain && !section.explain) {
        sections[i] = { ...section, explain };
        changed = true;
      }
    }
    if (changed) await writeJson(documentSectionsPath(docId), sections);
  });
}

export async function saveDocumentPages(docId: string, pages: DocumentDetail["pages"]): Promise<void> {
  return withDocLock(docId, async () => {
    if (!(await getDocumentMeta(docId))) return;
    await writeJson(documentPagesPath(docId), pages);
  });
}

export async function readSourcePdf(docId: string): Promise<Buffer> {
  return fs.readFile(documentSourcePath(docId));
}

export function getSourcePdfPath(docId: string): string {
  return documentSourcePath(docId);
}
