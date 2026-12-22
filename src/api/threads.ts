import { apiFetch, apiJson } from "./client";
import { readSseStream } from "./sse";
import type { RunEvent, ThreadCreated, ThreadList, ThreadMessages, TokenResponse } from "./types";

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
