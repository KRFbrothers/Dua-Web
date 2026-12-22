import type { ThreadSummary } from "../api/types";

interface Props {
  threads: ThreadSummary[];
  loading: boolean;
  error: string | null;
  activeId: string | null;
  open: boolean;
  onClose: () => void;
  onSelect: (threadId: string) => void;
  onNewChat: () => void;
  onRetry: () => void;
  onLogout: () => void;
}

function when(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const sameDay = d.toDateString() === new Date().toDateString();
  return sameDay
    ? d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
    : d.toLocaleDateString([], { day: "numeric", month: "short" });
}

export function Sidebar(props: Props) {
  const { threads, loading, error, activeId, open, onClose, onSelect, onNewChat, onRetry, onLogout } = props;
  return (
    <>
      {/* Mobile: peeche ka dhundla parda, tap = band */}
      <div
        className={`fixed inset-0 z-20 bg-slate-900/30 md:hidden ${open ? "block" : "hidden"}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className={`fixed inset-y-0 left-0 z-30 flex w-72 flex-col border-r border-slate-200 bg-white transition-transform md:static md:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
        aria-label="Chats"
      >
        <div className="flex items-center gap-2 p-3">
          <button
            type="button"
            onClick={onNewChat}
            className="flex-1 rounded-xl bg-slate-900 px-3 py-2 text-sm font-medium text-white"
          >
            + Nayi chat
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-2 text-slate-500 md:hidden"
            aria-label="Sidebar band karo"
          >
            ✕
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2 pb-2">
          {loading && threads.length === 0 && <p className="px-2 py-3 text-sm text-slate-400">Load ho raha hai...</p>}
          {error && (
            <div className="px-2 py-3 text-sm text-red-600">
              <p>{error}</p>
              <button type="button" onClick={onRetry} className="mt-1 underline">
                Dobara try karo
              </button>
            </div>
          )}
          {!loading && !error && threads.length === 0 && (
            <p className="px-2 py-3 text-sm text-slate-400">Abhi koi chat nahi.</p>
          )}
          <ul className="space-y-0.5">
            {threads.map((t) => (
              <li key={t.thread_id}>
                <button
                  type="button"
                  onClick={() => onSelect(t.thread_id)}
                  aria-current={t.thread_id === activeId ? "page" : undefined}
                  className={`w-full rounded-lg px-3 py-2 text-left ${
                    t.thread_id === activeId ? "bg-slate-100" : "hover:bg-slate-50"
                  }`}
                >
                  <span className="block truncate text-sm text-slate-800">{t.title || "Bina naam ki chat"}</span>
                  <span className="block text-xs text-slate-400">
                    {when(t.updated_at)}
                    {t.client && t.client !== "web" ? ` · ${t.client}` : ""}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <div className="border-t border-slate-200 p-3">
          <button type="button" onClick={onLogout} className="text-sm text-slate-500 hover:text-slate-800">
            Logout
          </button>
        </div>
      </aside>
    </>
  );
}
