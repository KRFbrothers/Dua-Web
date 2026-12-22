/** Backend (KRFbrothers/LangGraph app/api/schemas.py) ke shapes. */

export interface TokenResponse {
  access_token: string;
  token_type?: string;
  expires_in_minutes: number;
}

export interface ThreadSummary {
  thread_id: string;
  title: string;
  client: string;
  created_at: string;
  updated_at: string;
}

export interface ThreadList {
  threads: ThreadSummary[];
}

export interface ThreadCreated {
  thread_id: string;
}

export interface ChatMessage {
  role: "user" | "assistant" | "system" | "tool";
  content: string;
}

export interface ThreadMessages {
  thread_id: string;
  messages: ChatMessage[];
}

export interface PdfSource {
  kind: "pdf";
  filename: string;
  page?: number;
  score?: number;
}

export interface WebSource {
  kind: "web";
  title?: string;
  url: string;
}

export type Source = PdfSource | WebSource | ({ kind: string } & Record<string, unknown>);

/** `approval_required` event: /mail ya /event ne graph roka, Approve/Reject ka intezaar. */
export interface ApprovalRequired {
  action_id: string;
  kind: "gmail_draft" | "calendar_event" | string;
  preview: string;
  expires_at?: string | null;
}

/** Ek run ke SSE events, parse hone ke baad. */
export type RunEvent =
  | { type: "token"; text: string }
  | { type: "sources"; sources: Source[] }
  | { type: "approval_required"; approval: ApprovalRequired }
  | { type: "error"; message: string }
  | { type: "done"; threadId?: string; status?: string };

/** Approve/Reject (POST /v1/threads/{id}/runs/resume). Backend: app/api/schemas.py ResumeRequest. */
export type Decision = "approve" | "reject";

// --- PR 3: Morning brief (backend app/api/schemas.py BriefOut / BriefRunOut / BriefToday) ---

export interface BriefOut {
  /** YYYY-MM-DD, India ke time se. */
  day: string;
  text: string;
  created_at: string;
  mail_count: number;
  event_count: number;
  email_mode: string;
  /** false = Gemini ke bina seedhi list. */
  used_llm: boolean;
}

export interface BriefToday {
  enabled: boolean;
  reason?: string | null;
  email_mode?: string | null;
  scheduler_ready?: boolean;
  brief?: BriefOut | null;
}

export interface BriefRunOut {
  brief: BriefOut;
  /** true = aaj ka purana brief, Gemini call nahi hua. */
  cached: boolean;
  telegram_sent?: boolean | null;
}

// --- PR 3: PDFs aur Drive (backend app/api/schemas.py DocumentOut ... DriveSyncResponse) ---

export type DocStatus = "processing" | "ready" | "failed" | "no_text";

export interface DocumentOut {
  id: string;
  filename: string;
  status: DocStatus;
  error?: string | null;
  page_count?: number | null;
  chunk_count: number;
  size_bytes: number;
  source: "upload" | "drive";
  drive_link?: string | null;
}

export interface DocumentList {
  documents: DocumentOut[];
}

export interface UploadResponse {
  document: DocumentOut;
  /** true = ye file pehle se thi, dobara process nahi hui. */
  duplicate: boolean;
}

export interface DocsStatus {
  enabled: boolean;
  reason?: string | null;
}

export interface DriveStatus {
  enabled: boolean;
  ok?: boolean;
  reason?: string | null;
  service_account?: string | null;
  folder_name?: string | null;
  pdfs_in_folder?: number | null;
}

export interface DriveSyncItem {
  name: string;
  action: string;
  note?: string | null;
}

export interface DriveSyncResponse {
  folder_name: string;
  total_in_folder: number;
  added: number;
  updated: number;
  renamed: number;
  unchanged: number;
  removed: number;
  failed: number;
  skipped: number;
  remaining: number;
  items: DriveSyncItem[];
}
