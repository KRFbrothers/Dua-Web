import { useEffect, useRef } from "react";
import type { UiMessage } from "../hooks/useChat";
import { MessageBubble } from "./MessageBubble";
import { Composer } from "./Composer";

interface Props {
  messages: UiMessage[];
  loadingHistory: boolean;
  historyError: string | null;
  sending: boolean;
  onSend: (text: string) => void;
}

export function ChatWindow({ messages, loadingHistory, historyError, sending, onSend }: Props) {
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 overflow-y-auto px-3 py-4" aria-live="polite">
        <div className="mx-auto flex max-w-3xl flex-col gap-3">
          {loadingHistory && <p className="text-center text-sm text-slate-400">Purane messages aa rahe hain...</p>}
          {historyError && (
            <p role="alert" className="text-center text-sm text-red-600">
              {historyError}
            </p>
          )}
          {!loadingHistory && !historyError && messages.length === 0 && (
            <div className="mt-16 text-center text-slate-400">
              <p className="text-lg text-slate-600">Kya madad karun?</p>
              <p className="mt-1 text-sm">PDF ke liye /pdf, web ke liye /web, dono ke liye /dono.</p>
            </div>
          )}
          {messages.map((m) => (
            <MessageBubble key={m.id} message={m} />
          ))}
          <div ref={endRef} />
        </div>
      </div>
      <Composer disabled={sending} onSend={onSend} />
    </section>
  );
}
