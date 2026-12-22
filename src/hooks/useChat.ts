import { useCallback, useEffect, useRef, useState } from "react";
import { createThread, getMessages, streamRun } from "../api/threads";
import type { ApprovalRequired, RunEvent, Source } from "../api/types";

export interface UiMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
  approval?: ApprovalRequired;
  error?: string;
  /** true = assistant abhi likh raha hai. */
  streaming?: boolean;
}

let counter = 0;
const newId = () => `m${Date.now().toString(36)}${(counter++).toString(36)}`;

interface Options {
  threadId: string | null;
  /** Pehla message bhejte waqt naya thread bana. */
  onThreadCreated: (threadId: string) => void;
  /** Run khatam (sidebar refresh ke liye). */
  onRunFinished: () => void;
}

/** Ek SSE event ko assistant message par lagao (pure function, test mein bhi kaam aata hai). */
export function applyRunEvent(msg: UiMessage, event: RunEvent): UiMessage {
  switch (event.type) {
    case "token":
      return { ...msg, content: msg.content + event.text };
    case "sources":
      return { ...msg, sources: event.sources };
    case "approval_required":
      return { ...msg, approval: event.approval };
    case "error":
      return { ...msg, error: event.message, streaming: false };
    case "done":
      return { ...msg, streaming: false };
  }
}

export function useChat({ threadId, onThreadCreated, onRunFinished }: Options) {
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const runAbort = useRef<AbortController | null>(null);
  /** Jo thread humne abhi khud banaya, uski history load mat karo (khaali hai, aur UI mein message pehle se hai). */
  const skipLoadFor = useRef<string | null>(null);

  useEffect(() => {
    if (threadId && skipLoadFor.current === threadId) {
      skipLoadFor.current = null;
      return;
    }
    runAbort.current?.abort();
    setSending(false);
    setMessages([]);
    setHistoryError(null);
    if (!threadId) return;
    const ctrl = new AbortController();
    setLoadingHistory(true);
    getMessages(threadId, ctrl.signal)
      .then((res) => {
        setMessages(
          res.messages
            .filter((m) => m.role === "user" || m.role === "assistant")
            .map((m) => ({ id: newId(), role: m.role as "user" | "assistant", content: m.content })),
        );
      })
      .catch((err: Error) => {
        if (err.name !== "AbortError") setHistoryError(err.message);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoadingHistory(false);
      });
    return () => ctrl.abort();
  }, [threadId]);

  useEffect(() => () => runAbort.current?.abort(), []);

  const send = useCallback(
    async (text: string) => {
      const message = text.trim();
      if (!message || sending) return;
      setSending(true);
      const userMsg: UiMessage = { id: newId(), role: "user", content: message };
      const botId = newId();
      const botMsg: UiMessage = { id: botId, role: "assistant", content: "", streaming: true };
      setMessages((prev) => [...prev, userMsg, botMsg]);
      const update = (fn: (m: UiMessage) => UiMessage) =>
        setMessages((prev) => prev.map((m) => (m.id === botId ? fn(m) : m)));

      const ctrl = new AbortController();
      runAbort.current = ctrl;
      try {
        let id = threadId;
        if (!id) {
          id = (await createThread()).thread_id;
          skipLoadFor.current = id;
          onThreadCreated(id);
        }
        await streamRun(id, message, (ev) => update((m) => applyRunEvent(m, ev)), ctrl.signal);
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          update((m) => ({ ...m, error: (err as Error).message || "Kuch galat ho gaya.", streaming: false }));
        }
      } finally {
        update((m) => ({ ...m, streaming: false }));
        if (runAbort.current === ctrl) {
          runAbort.current = null;
          setSending(false);
        }
        onRunFinished();
      }
    },
    [threadId, sending, onThreadCreated, onRunFinished],
  );

  return { messages, loadingHistory, historyError, sending, send };
}
