import type { UiMessage } from "../hooks/useChat";
import { Markdown } from "./Markdown";
import { SourceChips } from "./SourceChips";
import { ApprovalCard } from "./ApprovalCard";
import type { Decision } from "../api/types";

interface Props {
  message: UiMessage;
  /** true = koi run chal raha hai (Approve/Reject band). */
  busy?: boolean;
  onDecide?: (messageId: string, decision: Decision) => void;
}

export function MessageBubble({ message, busy = false, onDecide }: Props) {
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
          <ApprovalCard
            approval={message.approval}
            state={message.approvalState ?? { phase: "pending" }}
            busy={busy}
            onDecide={(d) => onDecide?.(message.id, d)}
          />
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
