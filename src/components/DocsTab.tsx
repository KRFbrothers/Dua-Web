import { useRef } from "react";
import { formatBytes, MAX_UPLOAD_MB, syncLine, type SyncProgress } from "../api/docs";
import type { DocsStatus, DocumentOut, DriveStatus } from "../api/types";
import { safeUrl } from "./Markdown";

interface Props {
  status: DocsStatus | null;
  docs: DocumentOut[];
  drive: DriveStatus | null;
  loading: boolean;
  error: string | null;
  uploading: boolean;
  uploadMsg: string | null;
  deletingId: string | null;
  syncing: boolean;
  sync: SyncProgress | null;
  syncError: string | null;
  onRefresh: () => void;
  onUpload: (file: File) => void;
  onDelete: (doc: DocumentOut) => void;
  onSync: () => void;
  /** Test ke liye badla ja sakta hai. */
  confirmDelete?: (doc: DocumentOut) => boolean;
}

const STATUS_LABEL: Record<string, { text: string; cls: string }> = {
  ready: { text: "Ready", cls: "bg-emerald-50 text-emerald-700" },
  processing: { text: "Process ho rahi", cls: "bg-sky-50 text-sky-700" },
  failed: { text: "Fail", cls: "bg-red-50 text-red-700" },
  no_text: { text: "Text nahi mila", cls: "bg-amber-50 text-amber-800" },
};

function defaultConfirm(doc: DocumentOut): boolean {
  return window.confirm(`"${doc.filename}" hatani hai? File aur uska search index dono hat jaayenge.`);
}

function DocRow({ doc, deleting, onDelete }: { doc: DocumentOut; deleting: boolean; onDelete: () => void }) {
  const label = STATUS_LABEL[doc.status] ?? { text: doc.status, cls: "bg-slate-100 text-slate-600" };
  const link = doc.drive_link ? safeUrl(doc.drive_link) : "";
  const isDrive = doc.source === "drive";
  const meta = [formatBytes(doc.size_bytes), doc.page_count != null ? `${doc.page_count} page` : null, isDrive ? "Drive" : "Upload"]
    .filter(Boolean)
    .join(" · ");
  return (
    <li className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-slate-800">
          {link ? (
            <a href={link} target="_blank" rel="noopener noreferrer" className="hover:underline">
              {doc.filename}
            </a>
          ) : (
            doc.filename
          )}
        </p>
        <p className="text-xs text-slate-500">
          <span className={`mr-1.5 rounded px-1.5 py-0.5 ${label.cls}`}>{label.text}</span>
          {meta}
        </p>
        {doc.error && <p className="mt-0.5 text-xs text-red-600">{doc.error}</p>}
      </div>
      <button
        type="button"
        onClick={onDelete}
        disabled={isDrive || deleting}
        title={isDrive ? "Drive wali PDF yahan se nahi hatti. Drive folder se hatao, phir sync karo." : "PDF hatao"}
        aria-label={`${doc.filename} hatao`}
        className="rounded-lg px-2 py-1 text-sm text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-transparent"
      >
        {deleting ? "..." : "Hatao"}
      </button>
    </li>
  );
}

export function DocsTab(props: Props) {
  const { status, docs, drive, loading, error, uploading, uploadMsg, deletingId, syncing, sync, syncError } = props;
  const confirmDelete = props.confirmDelete ?? defaultConfirm;
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <section className="flex-1 overflow-y-auto px-4 py-4" aria-label="PDFs">
      <div className="mx-auto max-w-2xl space-y-5">
        <div className="flex items-center gap-2">
          <h2 className="flex-1 text-base font-semibold text-slate-800">PDFs</h2>
          <button
            type="button"
            onClick={props.onRefresh}
            disabled={loading}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 disabled:opacity-50"
          >
            Refresh
          </button>
        </div>

        {loading && !status && <p className="text-sm text-slate-400">Load ho raha hai...</p>}
        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        {status && !status.enabled && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            PDF feature band hai. {status.reason ?? ""}
          </p>
        )}

        {status?.enabled && (
          <>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <h3 className="text-sm font-medium text-slate-800">PDF upload</h3>
              <p className="mt-0.5 text-xs text-slate-500">Sirf PDF, max {MAX_UPLOAD_MB} MB.</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  aria-label="PDF chuno"
                  disabled={uploading}
                  className="min-w-0 flex-1 text-sm"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) props.onUpload(f);
                    e.target.value = "";
                  }}
                />
              </div>
              {uploadMsg && <p className="mt-2 text-sm text-slate-600">{uploadMsg}</p>}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex items-center gap-2">
                <h3 className="flex-1 text-sm font-medium text-slate-800">Google Drive folder</h3>
                <button
                  type="button"
                  onClick={props.onSync}
                  disabled={syncing || !drive?.enabled}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
                >
                  {syncing ? "Sync ho raha..." : "Drive se sync karo"}
                </button>
              </div>
              {drive && !drive.enabled && (
                <p className="mt-1 text-xs text-slate-500">Drive sync band hai. {drive.reason ?? ""}</p>
              )}
              {drive?.enabled && drive.ok && (
                <p className="mt-1 text-xs text-slate-500">
                  Folder "{drive.folder_name}" · {drive.pdfs_in_folder ?? 0} PDF
                </p>
              )}
              {drive?.enabled && !drive.ok && (
                <p className="mt-1 text-xs text-amber-700">{drive.reason ?? "Folder nahi dikh raha."}</p>
              )}
              {sync && (
                <p role="status" className="mt-2 text-sm text-slate-700">
                  {syncLine(sync)}
                </p>
              )}
              {sync && sync.notes.length > 0 && (
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-slate-500">
                  {sync.notes.slice(-10).map((n, i) => (
                    <li key={`${n.name}-${i}`}>
                      {n.name}: {n.note}
                    </li>
                  ))}
                </ul>
              )}
              {syncError && <p className="mt-2 text-sm text-red-600">{syncError}</p>}
            </div>

            <div>
              <h3 className="mb-2 text-sm font-medium text-slate-800">Saari PDFs ({docs.length})</h3>
              {docs.length === 0 && !loading && <p className="text-sm text-slate-400">Abhi koi PDF nahi.</p>}
              <ul className="space-y-2">
                {docs.map((d) => (
                  <DocRow
                    key={d.id}
                    doc={d}
                    deleting={deletingId === d.id}
                    onDelete={() => {
                      if (confirmDelete(d)) props.onDelete(d);
                    }}
                  />
                ))}
              </ul>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
