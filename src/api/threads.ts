import { apiFetch, apiJson } from "./client";
import { readSseStream } from "./sse";
import type { Decision, RunEvent, ThreadCreated, ThreadList, ThreadMessages, TokenResponse } from "./types";

export function loginWithGoogle(idToken: string): Promise<TokenResponse> {
  return apiJson<TokenResponse>("/v1/auth/google", {
    method: "POST",
    auth: false,
    json: { id_token: idToken },
  });
}

export function listThreads(limit = 30, signal?: AbortSignal): Promise<ThreadList> {
  return apiJson<ThreadList>(`/v1/threads?limit=${limit}`, { signal });
}

export function createThread(): Promise<ThreadCreated> {
  return apiJson<ThreadCreated>("/v1/threads", { method: "POST" });
}

export function getMessages(threadId: string, signal?: AbortSignal): Promise<ThreadMessages> {
  return apiJson<ThreadMessages>(`/v1/threads/${encodeURIComponent(threadId)}/messages`, { signal });
}

/** Message bhejo; jawab SSE events mein `onEvent` par aata hai. */
export async function streamRun(
  threadId: string,
  message: string,
  onEvent: (event: RunEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await apiFetch(`/v1/threads/${encodeURIComponent(threadId)}/runs/stream`, {
    method: "POST",
    json: { message, client: "web" },
    headers: { Accept: "text/event-stream" },
    signal,
  });
  if (!res.body) throw new Error("Stream nahi mila.");
  await readSseStream(res.body, onEvent, signal);
}

/**
 * /mail ya /event ka Approve ya Reject bhejo.
 * Galat, purana ya pehle se decide hua action = 409 (stream shuru hone se pehle, ApiError).
 * Write band (GOOGLE_WRITE_ENABLED off) = 503.
 * Theek raha to SSE: `token` (confirmation text) phir `done` {status: "done" | "rejected" | "expired" | ...}.
 */
export async function resumeRun(
  threadId: string,
  actionId: string,
  decision: Decision,
  onEvent: (event: RunEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await apiFetch(`/v1/threads/${encodeURIComponent(threadId)}/runs/resume`, {
    method: "POST",
    json: { action_id: actionId, decision, client: "web" },
    headers: { Accept: "text/event-stream" },
    signal,
  });
  if (!res.body) throw new Error("Stream nahi mila.");
  await readSseStream(res.body, onEvent, signal);
}
