import type { BriefOut, BriefToday } from "../api/types";
import { Markdown } from "./Markdown";

interface Props {
  data: BriefToday | null;
  loading: boolean;
  error: string | null;
  running: boolean;
  note: string | null;
  onRun: (force: boolean) => void;
  onRefresh: () => void;
}

function madeAt(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

function BriefMeta({ brief }: { brief: BriefOut }) {
  return (
    <p className="text-xs text-slate-500">
      {brief.day} · {madeAt(brief.created_at)} · {brief.mail_count} mail · {brief.event_count} event
      {brief.used_llm ? "" : " · Gemini ke bina (seedhi list)"}
    </p>
  );
}

export function BriefTab({ data, loading, error, running, note, onRun, onRefresh }: Props) {
  const brief = data?.brief ?? null;
  return (
    <section className="flex-1 overflow-y-auto px-4 py-4" aria-label="Morning brief">
      <div className="mx-auto max-w-2xl space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="flex-1 text-base font-semibold text-slate-800">Aaj ka brief</h2>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading || running}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 disabled:opacity-50"
          >
            Refresh
          </button>
          {data?.enabled && (
            <button
              type="button"
              onClick={() => onRun(Boolean(brief))}
              disabled={running}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
            >
              {running ? "Ban raha hai..." : brief ? "Dobara banao" : "Abhi banao"}
            </button>
          )}
        </div>

        {loading && !data && <p className="text-sm text-slate-400">Load ho raha hai...</p>}
        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        {note && <p className="text-sm text-emerald-700">{note}</p>}

        {data && !data.enabled && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Morning brief band hai. {data.reason ?? ""}
          </p>
        )}

        {data?.enabled && !brief && !loading && (
          <p className="text-sm text-slate-500">
            Aaj ka brief abhi nahi bana. Roz subah apne aap banta hai, ya "Abhi banao" dabao.
          </p>
        )}

        {brief && (
          <article className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4">
            <BriefMeta brief={brief} />
            <div className="text-sm leading-relaxed text-slate-800">
              <Markdown text={brief.text} />
            </div>
          </article>
        )}

        {brief && (
          <p className="text-xs text-slate-400">"Dobara banao" se Gemini ki ek aur call hoti hai.</p>
        )}
      </div>
    </section>
  );
}
