import type { UiMessage } from "../hooks/useChat";
import { Markdown } from "./Markdown";
import { SourceChips } from "./SourceChips";

export function MessageBubble({ message }: { message: UiMessage }) {
  const isUser = message.role === "user";
  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[88%] rounded-2xl px-4 py-2.5 text-[15px] leading-relaxed sm:max-w-[75%] ${
          isUser ? "bg-slate-900 text-white" : "border border-slate-200 bg-white text-slate-900"
        }`}
      >
        {isUser ? (
          <p className="whitespace-pre-wrap break-words">{message.content}</p>
        ) : message.content ? (
          <Markdown text={message.content} />
        ) : message.streaming ? (
          <span className="typing" aria-label="Agent soch raha hai">
            <span />
            <span />
            <span />
          </span>
        ) : null}

        {message.approval && (
          <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <p className="font-medium">Approval chahiye</p>
            <p className="mt-1 whitespace-pre-wrap break-words">{message.approval.preview}</p>
            <p className="mt-2 text-xs text-amber-700">
              Approve/Reject button agle update (PR 2) mein aayega. Abhi Telegram ya test page se karo.
            </p>
          </div>
        )}
        {message.sources && <SourceChips sources={message.sources} />}
        {message.error && (
          <p role="alert" className="mt-2 text-sm text-red-600">
            {message.error}
          </p>
        )}
      </div>
    </div>
  );
}
