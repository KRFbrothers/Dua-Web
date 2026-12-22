import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "../api/client";
import { createThread, getMessages, resumeRun, streamRun } from "../api/threads";
import type { ApprovalRequired, Decision, RunEvent, Source } from "../api/types";
import { closeOpenApprovals, createDecisionLock, type ApprovalState } from "./approval";

export interface UiMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
  approval?: ApprovalRequired;
  /** Approve/Reject card ki haalat (sirf jab `approval` ho). */
  approvalState?: ApprovalState;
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
      return { ...msg, approval: event.approval, approvalState: { phase: "pending" } };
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
  const lock = useRef(createDecisionLock());
  /** decide() ko taaza messages chahiye bina har render naya callback banaye. */
  const messagesRef = useRef<UiMessage[]>([]);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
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
      // Backend naye message par purana khula approval band kar deta hai (routes_threads.py close_open).
      setMessages((prev) => [...closeOpenApprovals(prev), userMsg, botMsg]);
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

  /** Approve/Reject card ka button. Ek action par sirf ek request (double-click lock). */
  const decide = useCallback(
    async (messageId: string, decision: Decision) => {
      const target = messagesRef.current.find((m) => m.id === messageId);
      const approval = target?.approval;
      if (!threadId || !approval || target?.approvalState?.phase !== "pending" || sending) return;
      const actionId = approval.action_id;
      if (!lock.current.tryLock(actionId)) return;

      setSending(true);
      const setState = (state: ApprovalState) =>
        setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, approvalState: state } : m)));
      setState({ phase: "deciding", decision });

      // Confirmation ka text naye assistant bubble mein. Pehle "typing" dikhta hai;
      // server ne kuch bhi na bheja (409, 503, network) to bubble hata dete hain.
      const botId = newId();
      setMessages((prev) => [...prev, { id: botId, role: "assistant", content: "", streaming: true }]);
      let gotEvent = false;
      let finalStatus: string | undefined;
      let streamError: string | undefined;
      const onEvent = (ev: RunEvent) => {
        gotEvent = true;
        if (ev.type === "done") finalStatus = ev.status;
        if (ev.type === "error") streamError = ev.message;
        setMessages((prev) => prev.map((m) => (m.id === botId ? applyRunEvent(m, ev) : m)));
      };

      const ctrl = new AbortController();
      runAbort.current = ctrl;
      try {
        await resumeRun(threadId, actionId, decision, onEvent, ctrl.signal);
        if (streamError) {
          setState({ phase: "done", decision, result: "error", note: "Pakka nahi pata bana ya nahi. Neeche wala message dekho." });
        } else {
          setState({ phase: "done", decision, result: finalStatus });
        }
      } catch (err) {
        const e = err as Error;
        if (e.name === "AbortError") {
          lock.current.release(actionId);
        } else if (err instanceof ApiError && err.status === 0) {
          // Network gaya: dobara try theek hai. Server pehle hi le chuka ho to agla try 409 dega (safe).
          lock.current.release(actionId);
          setState({ phase: "pending", note: e.message });
        } else if (err instanceof ApiError && err.status === 503) {
          setState({ phase: "closed", decision, note: "Write abhi band hai (server par GOOGLE_WRITE_ENABLED off). Kuch nahi bana." });
        } else {
          // 409 (purana / pehle se decide), 422, ya kuch aur: is card se ab kuch nahi hoga.
          setState({ phase: "closed", decision, note: e.message || "Kuch galat ho gaya." });
        }
      } finally {
        setMessages((prev) =>
          gotEvent
            ? prev.map((m) => (m.id === botId ? { ...m, streaming: false } : m))
            : prev.filter((m) => m.id !== botId),
        );
        if (runAbort.current === ctrl) {
          runAbort.current = null;
          setSending(false);
        }
        onRunFinished();
      }
    },
    [threadId, sending, onRunFinished],
  );

  return { messages, loadingHistory, historyError, sending, send, decide };
}
