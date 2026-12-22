import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { CommandBar, applyCommand, commandHint } from "./CommandBar";

export function Composer({ disabled, onSend }: { disabled: boolean; onSend: (text: string) => void }) {
  const [text, setText] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (disabled || !text.trim()) return;
    onSend(text);
    setText("");
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter = bhejo, Shift+Enter = nayi line. Mobile keyboard ka composition mat todo.
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) submit(e);
  };

  const pickCommand = (cmd: string) => {
    const next = applyCommand(text, cmd);
    setText(next);
    // Cursor aakhir mein, taaki seedha likhna shuru ho.
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(next.length, next.length);
    });
  };

  const hint = commandHint(text);

  return (
    <form
      onSubmit={submit}
      className="sticky bottom-0 border-t border-slate-200 bg-slate-50/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur"
    >
      <CommandBar text={text} disabled={false} onPick={pickCommand} />
      <div className="mx-auto flex max-w-3xl items-end gap-2">
        <label htmlFor="composer" className="sr-only">
          Message
        </label>
        <textarea
          id="composer"
          ref={inputRef}
          rows={1}
          value={text}
          maxLength={8000}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Kuch poochho... ya upar se command chuno"
          aria-describedby={hint ? "composer-hint" : undefined}
          className="max-h-40 min-h-11 flex-1 resize-none rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-[15px] outline-none focus:border-slate-500"
        />
        <button
          type="submit"
          disabled={disabled || !text.trim()}
          className="h-11 rounded-2xl bg-slate-900 px-4 text-sm font-medium text-white disabled:opacity-40"
        >
          Bhejo
        </button>
      </div>
      {hint && (
        <p id="composer-hint" className="mx-auto mt-1.5 max-w-3xl px-1 text-xs text-slate-500">
          {hint}
        </p>
      )}
    </form>
  );
}
