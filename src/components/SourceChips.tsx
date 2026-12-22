import type { Source } from "../api/types";
import { safeUrl } from "./Markdown";

function label(src: Source): string {
  if (src.kind === "pdf") {
    const name = typeof src.filename === "string" ? src.filename : "PDF";
    return typeof src.page === "number" ? `${name} · p.${src.page}` : name;
  }
  if (src.kind === "web") {
    if (typeof src.title === "string" && src.title.trim()) return src.title;
    try {
      return new URL(String(src.url)).hostname;
    } catch {
      return "Web";
    }
  }
  return src.kind;
}

export function SourceChips({ sources }: { sources: Source[] }) {
  if (sources.length === 0) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Sources">
      {sources.map((src, i) => {
        const text = label(src);
        const url = src.kind === "web" && typeof src.url === "string" ? safeUrl(src.url) : "";
        const base =
          "inline-flex max-w-full items-center gap-1 truncate rounded-full border px-2.5 py-1 text-xs";
        const tag = (
          <span className="shrink-0 font-medium uppercase text-slate-400">{src.kind === "pdf" ? "PDF" : "Web"}</span>
        );
        return url ? (
          <a
            key={i}
            href={url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            title={url}
            className={`${base} border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100`}
          >
            {tag}
            <span className="truncate">{text}</span>
          </a>
        ) : (
          <span key={i} className={`${base} border-slate-200 bg-white text-slate-700`} title={text}>
            {tag}
            <span className="truncate">{text}</span>
          </span>
        );
      })}
    </div>
  );
}
