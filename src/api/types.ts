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
