import { useEffect, useState } from "react";
import type { ApprovalRequired, Decision } from "../api/types";
import { expiryHint, kindLabel, minutesLeft, outcomeText, type ApprovalState } from "../hooks/approval";

/** Har 30 second mein "abhi" ka time (expiry ki line taaza rahe). */
function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

interface Props {
  approval: ApprovalRequired;
  state: ApprovalState;
  /** true = koi aur run chal raha hai (buttons band). */
  busy: boolean;
  onDecide: (decision: Decision) => void;
  /** Sirf test ke liye: fixed time. */
  now?: number;
}

/**
 * /mail ya /event ka inline card. Preview plain text hai (koi HTML nahi), isliye XSS-safe.
 * Approve = Gmail draft / Calendar event banta hai. Reject = kuch nahi banta.
 */
export function ApprovalCard({ approval, state, busy, onDecide, now: fixedNow }: Props) {
  const tickNow = useNow();
  const now = fixedNow ?? tickNow;
  const expired = minutesLeft(approval.expires_at, now) === 0;
  const open = state.phase === "pending" || state.phase === "deciding";
  const showButtons = open && !expired;
  const disabled = busy || state.phase === "deciding";

  return (
    <div
      role="group"
      aria-label="Approval chahiye"
      className="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950"
    >
      <p className="font-medium">{kindLabel(approval.kind)}: approval chahiye</p>
      <p className="mt-1 whitespace-pre-wrap break-words text-amber-900">{approval.preview}</p>

      {open && <p className="mt-2 text-xs text-amber-700">{expiryHint(approval.expires_at, now)}</p>}

      {showButtons && (
        <>
          {state.note && (
            <p role="alert" className="mt-2 text-xs text-red-700">
              {state.note}
            </p>
          )}
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={disabled}
              onClick={() => onDecide("approve")}
              className="h-10 flex-1 rounded-xl bg-emerald-700 px-4 text-sm font-medium text-white disabled:opacity-50"
            >
              {state.phase === "deciding" && state.decision === "approve" ? "Bhej rahe hain..." : "Approve"}
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onDecide("reject")}
              className="h-10 flex-1 rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 disabled:opacity-50"
            >
              {state.phase === "deciding" && state.decision === "reject" ? "Bhej rahe hain..." : "Reject"}
            </button>
          </div>
        </>
      )}

      {!open && (
        <p role="status" className="mt-2 text-xs font-medium text-amber-800">
          {outcomeText(state)}
        </p>
      )}
    </div>
  );
}
