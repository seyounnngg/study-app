import ReactMarkdown from "react-markdown";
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

export default function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    // Headings are pinned to one modest size: the model mixes #/##/#### even
    // when told not to, and prose's default h1/h2 sizes dwarf the body text.
    <div
      className={`prose prose-invert prose-sm max-w-none prose-p:my-2 prose-headings:mt-5 prose-headings:mb-2 prose-headings:text-[0.95rem] prose-headings:font-semibold prose-headings:text-neutral-100 prose-ul:my-2 prose-ol:my-2 prose-li:my-0.5 prose-pre:bg-neutral-950 ${className ?? ""}`}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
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
        {normalizeModelMarkdown(children)}
      </ReactMarkdown>
    </div>
  );
}
