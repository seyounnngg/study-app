import ReactMarkdown from "react-markdown";
import remarkCjkFriendly from "remark-cjk-friendly";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";

// Models sometimes emit things react-markdown would print literally: HTML
// line breaks (`<br>`, most often inside table cells) and LaTeX in `\(…\)` /
// `\[…\]` form, which remark-math (`$…$` only) doesn't recognise.
function normalizeModelMarkdown(text: string): string {
  return text
    .split("\n")
    .map((line) => line.replace(/<br\s*\/?>/gi, line.trimStart().startsWith("|") ? " " : "  \n"))
    .join("\n")
    .replace(/\\\[([\s\S]+?)\\\]/g, (_, m) => `$$${m}$$`)
    .replace(/\\\(([\s\S]+?)\\\)/g, (_, m) => `$${m}$`);
}

// "(p.12)", "(p.3-5)", "(p.12, p.15)" citations (the tutor is asked to use
// that form) become links the custom `a` renderer below turns into page
// badges. Only the parenthesised form, so prose mentioning "p.12" in passing
// is left alone.
const CITATION_RE = /\(\s*(p\.\s?\d+(?:\s*[-–~]\s*\d+)?(?:\s*,\s*p\.\s?\d+(?:\s*[-–~]\s*\d+)?)*)\s*\)/g;
const PAGE_HREF_PREFIX = "#page-";

// A citation identical to the previous one is dropped: an answer about a
// single page otherwise ends every line with the same badge.
function linkPageCitations(text: string): string {
  let previous = "";
  return text.replace(CITATION_RE, (_, list: string) => {
    const labels = list.split(",").map((item) => item.trim().replace(/\s+/g, ""));
    const key = labels.join(",");
    if (key === previous) return "";
    previous = key;
    return labels.map((label) => ` [${label}](${PAGE_HREF_PREFIX}${Number.parseInt(label.slice(2), 10)})`).join("");
  });
}

// Dark: the app's panels. Light: the white print page, which keeps a real
// heading hierarchy (title → section → item).
const TONE_CLASSES = {
  dark: "prose-invert prose-headings:mt-5 prose-headings:mb-2 prose-headings:text-[0.95rem] prose-headings:font-semibold prose-headings:text-neutral-100 prose-pre:bg-neutral-950",
  light:
    "prose-headings:text-neutral-900 prose-h1:mb-6 prose-h2:mt-10 prose-h2:border-b prose-h2:border-neutral-300 prose-h2:pb-1 prose-h3:mt-6 prose-blockquote:font-normal prose-blockquote:not-italic prose-blockquote:text-neutral-700 prose-pre:bg-neutral-100 prose-pre:text-neutral-900",
};

export default function Markdown({
  children,
  className,
  onPageClick,
  tone = "dark",
}: {
  children: string;
  className?: string;
  // "light" is for the white print page.
  tone?: "dark" | "light";
  // When set, "(p.N)" citations render as buttons that jump the PDF there.
  onPageClick?: (pageNumber: number) => void;
}) {
  const source = normalizeModelMarkdown(children);
  return (
    // In the panels (dark tone) headings are pinned to one modest size: the
    // model mixes #/##/#### even when told not to, and prose's default h1/h2
    // sizes dwarf the body text.
    <div
      className={`prose prose-sm max-w-none prose-p:my-2 prose-ul:my-2 prose-ol:my-2 prose-li:my-0.5 ${TONE_CLASSES[tone]} ${className ?? ""}`}
    >
      <ReactMarkdown
        // remark-cjk-friendly: plain CommonMark won't close bold when the
        // closing ** follows punctuation and precedes a letter, so
        // **종단 시스템(end system)**을 or **"강조"**다 printed the asterisks.
        remarkPlugins={[remarkGfm, remarkCjkFriendly, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          // eslint-disable-next-line @typescript-eslint/no-unused-vars -- must be destructured out so it isn't spread onto the DOM <a>
          a: ({ node, href, children: linkChildren, ...props }) => {
            if (onPageClick && href?.startsWith(PAGE_HREF_PREFIX)) {
              const page = Number.parseInt(href.slice(PAGE_HREF_PREFIX.length), 10);
              return (
                <button
                  type="button"
                  onClick={() => onPageClick(page)}
                  className="mx-0.5 inline-block rounded bg-neutral-800 px-1.5 py-0 align-baseline text-xs leading-5 text-neutral-300 no-underline hover:bg-neutral-700"
                >
                  {linkChildren}
                </button>
              );
            }
            return (
              <a href={href} target="_blank" rel="noreferrer" {...props}>
                {linkChildren}
              </a>
            );
          },
          // A wide table in a narrow panel would otherwise either force the
          // whole layout wider or get crushed into unreadably tiny, wrapped
          // columns — scope the overflow to just the table so it keeps its
          // natural column widths and scrolls sideways on its own. `w-max`
          // (width: max-content) is needed, not just overriding prose's own
          // `table { width: 100% }`: with `width: auto`, the browser's table
          // layout algorithm will still happily shrink every column down to
          // fit the container, since Korean (and CJK generally) text can
          // wrap at any syllable and so has no long unbreakable run to floor
          // the column width the way an English word would.
          // eslint-disable-next-line @typescript-eslint/no-unused-vars -- must be destructured out so it isn't spread onto the DOM <table>
          table: ({ node, className, ...props }) => (
            <div className="overflow-x-auto">
              <table className={`w-max ${className ?? ""}`} {...props} />
            </div>
          ),
        }}
      >
        {onPageClick ? linkPageCitations(source) : source}
      </ReactMarkdown>
    </div>
  );
}
