import { ApiError, apiFetch, apiJson } from "./client";
import type { DocsStatus, DocumentList, DriveStatus, DriveSyncItem, DriveSyncResponse, UploadResponse } from "./types";

/** Backend ki default limit (app/config.py max_upload_mb = 20). */
export const MAX_UPLOAD_MB = 20;
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;

/** Upload se pehle browser mein check. `null` = theek hai, warna wajah. */
export function validatePdf(file: Pick<File, "name" | "size" | "type">): string | null {
  if (file.size === 0) return "File khaali hai.";
  if (file.size > MAX_UPLOAD_BYTES) return `File ${MAX_UPLOAD_MB} MB se badi hai.`;
  const looksPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!looksPdf) return "Sirf PDF file chalegi.";
  return null;
}

export function getDocsStatus(signal?: AbortSignal): Promise<DocsStatus> {
  return apiJson<DocsStatus>("/v1/docs/status", { signal });
}

export function listDocs(signal?: AbortSignal): Promise<DocumentList> {
  return apiJson<DocumentList>("/v1/docs", { signal });
}

/**
 * PDF bhejo (multipart, field "file"). Server isi request mein text nikalta aur index karta hai,
 * isliye badi PDF mein 1-2 minute lag sakte hain. Content-Type browser khud lagata hai (boundary ke saath).
 */
export function uploadDoc(file: File, signal?: AbortSignal): Promise<UploadResponse> {
  const problem = validatePdf(file);
  if (problem) return Promise.reject(new ApiError(400, problem));
  const form = new FormData();
  form.append("file", file, file.name);
  return apiJson<UploadResponse>("/v1/docs/upload", { method: "POST", body: form, signal });
}

/** 204 = hat gayi. Drive wali PDF par server 400 deta hai (Drive folder se hatao). */
export async function deleteDoc(id: string): Promise<void> {
  await apiFetch(`/v1/docs/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function getDriveStatus(signal?: AbortSignal): Promise<DriveStatus> {
  return apiJson<DriveStatus>("/v1/docs/drive/status", { signal });
}

/** Ek round. 409 = sync pehle se chal raha, 502 = Drive error, 503 = Drive band. */
export function driveSyncOnce(signal?: AbortSignal): Promise<DriveSyncResponse> {
  return apiJson<DriveSyncResponse>("/v1/docs/drive/sync", { method: "POST", signal });
}

export interface SyncTotals {
  added: number;
  updated: number;
  renamed: number;
  removed: number;
  failed: number;
  skipped: number;
}

export interface SyncProgress {
  round: number;
  folderName: string;
  totalInFolder: number;
  remaining: number;
  totals: SyncTotals;
  /** Jin files par note hai (fail, skip, scan wali PDF...). */
  notes: DriveSyncItem[];
  /** false = abhi aur round chalega. */
  finished: boolean;
  /** Kyun ruka: sab ho gaya, ya aage badh nahi raha (kuch files har baar fail/skip). */
  stopReason?: "done" | "no_progress" | "max_rounds";
}

export const MAX_SYNC_ROUNDS = 20;

/**
 * `remaining > 0` tak sync dobara chalao, har round ke baad `onProgress`.
 * Server ek request mein max 5 files karta hai (DRIVE_SYNC_MAX_FILES). Jo files har baar
 * fail ya skip hoti hain wo `remaining` mein rehti hain, isliye jis round mein ek bhi
 * nayi/badli file index na ho, wahin ruk jaate hain (backend test page bhi yahi karta hai).
 */
export async function runDriveSync(
  onProgress: (p: SyncProgress) => void,
  opts: { signal?: AbortSignal; maxRounds?: number; syncOnce?: typeof driveSyncOnce } = {},
): Promise<SyncProgress> {
  const { signal, maxRounds = MAX_SYNC_ROUNDS, syncOnce = driveSyncOnce } = opts;
  const totals: SyncTotals = { added: 0, updated: 0, renamed: 0, removed: 0, failed: 0, skipped: 0 };
  const notes: DriveSyncItem[] = [];
  let last: SyncProgress | null = null;
  for (let round = 1; round <= maxRounds; round++) {
    const r = await syncOnce(signal);
    totals.added += r.added;
    totals.updated += r.updated;
    totals.renamed += r.renamed;
    totals.removed += r.removed;
    totals.failed += r.failed;
    totals.skipped += r.skipped;
    for (const it of r.items) if (it.note) notes.push(it);

    let stopReason: SyncProgress["stopReason"];
    if (r.remaining <= 0) stopReason = "done";
    else if (r.added + r.updated === 0) stopReason = "no_progress";
    else if (round === maxRounds) stopReason = "max_rounds";

    last = {
      round,
      folderName: r.folder_name,
      totalInFolder: r.total_in_folder,
      remaining: r.remaining,
      totals: { ...totals },
      notes: [...notes],
      finished: stopReason !== undefined,
      stopReason,
    };
    onProgress(last);
    if (stopReason) break;
  }
  return last!;
}

/** "Nayi 3, badli 1, hati 0, fail 1, chhodi 0" jaisi line. */
export function syncSummary(p: SyncProgress): string {
  const t = p.totals;
  let line = `Nayi ${t.added}, badli ${t.updated}, naam badla ${t.renamed}, hati ${t.removed}, fail ${t.failed}, chhodi ${t.skipped}`;
  if (p.remaining > 0) line += `, abhi baaki ${p.remaining}`;
  return line;
}

/** Sync ki live line (UI). */
export function syncLine(p: SyncProgress): string {
  if (!p.finished) return `Round ${p.round} chal raha... ${syncSummary(p)}`;
  if (p.stopReason === "done") return `Ho gaya. ${syncSummary(p)}`;
  if (p.stopReason === "no_progress")
    return `Ruk gaya: baaki files har baar fail ya skip ho rahi hain. ${syncSummary(p)}`;
  return `${p.round} round ke baad ruka. ${syncSummary(p)}. Dobara dabao.`;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}
