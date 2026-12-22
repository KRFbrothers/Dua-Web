/** Quick command chips. Tap karne par composer mein command lag jaati hai. */

export interface QuickCommand {
  cmd: string;
  hint: string;
}

export const QUICK_COMMANDS: QuickCommand[] = [
  { cmd: "/pdf", hint: "Sirf tumhari PDFs mein dhoondho" },
  { cmd: "/web", hint: "Web par dhoondho" },
  { cmd: "/dono", hint: "PDF aur web dono" },
  { cmd: "/task", hint: "Naya task, jaise: /task Ravi ko invoice bhejna" },
  { cmd: "/mail", hint: "Gmail draft (Approve ke baad), jaise: /mail ravi@example.com ko kal ki meeting ka reminder" },
  { cmd: "/event", hint: "Calendar event (Approve ke baad), jaise: /event kal 5 baje dentist 30 min" },
];

const KNOWN = QUICK_COMMANDS.map((c) => c.cmd);

/**
 * Text ke shuru mein command lagao. Pehle se koi quick command ho to use badal do,
 * baaki text waisa hi rahe. Jaise: applyCommand("/web aaj ki khabar", "/pdf") = "/pdf aaj ki khabar".
 */
export function applyCommand(text: string, cmd: string): string {
  const trimmed = text.replace(/^\s+/, "");
  const first = trimmed.split(/\s+/, 1)[0]?.toLowerCase() ?? "";
  const rest = KNOWN.includes(first) ? trimmed.slice(first.length).replace(/^\s+/, "") : trimmed;
  return rest ? `${cmd} ${rest}` : `${cmd} `;
}

/** Abhi text kis quick command se shuru ho raha hai (chip highlight ke liye). */
export function activeCommand(text: string): string | null {
  const first = text.trim().split(/\s+/, 1)[0]?.toLowerCase() ?? "";
  return KNOWN.includes(first) ? first : null;
}

export function CommandBar({
  text,
  disabled,
  onPick,
}: {
  text: string;
  disabled: boolean;
  onPick: (cmd: string) => void;
}) {
  const active = activeCommand(text);
  return (
    <div className="mx-auto mb-2 flex max-w-3xl gap-1.5 overflow-x-auto pb-0.5" role="toolbar" aria-label="Quick commands">
      {QUICK_COMMANDS.map((c) => (
        <button
          key={c.cmd}
          type="button"
          title={c.hint}
          aria-pressed={active === c.cmd}
          disabled={disabled}
          onClick={() => onPick(c.cmd)}
          className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium disabled:opacity-40 ${
            active === c.cmd
              ? "border-slate-900 bg-slate-900 text-white"
              : "border-slate-300 bg-white text-slate-700 hover:border-slate-500"
          }`}
        >
          {c.cmd}
        </button>
      ))}
    </div>
  );
}

/** Chuni hui command ka example (composer ke neeche chhoti line). */
export function commandHint(text: string): string | null {
  const active = activeCommand(text);
  return QUICK_COMMANDS.find((c) => c.cmd === active)?.hint ?? null;
}
