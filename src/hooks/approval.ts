/**
 * Approve/Reject card ki chhoti, pure helpers (UI ke bina test ho sakti hain).
 *
 * Card ki 4 haalat:
 * - pending:  buttons dikh rahe hain, faisla baaki
 * - deciding: Approve/Reject bheja ja raha hai, buttons band
 * - done:     server ne jawab de diya (result = done ka status)
 * - closed:   ab kuch nahi ho sakta (naya message aaya, 409, write band, ya time khatam)
 */

import type { Decision } from "../api/types";

export type ApprovalPhase = "pending" | "deciding" | "done" | "closed";

export interface ApprovalState {
  phase: ApprovalPhase;
  decision?: Decision;
  /** Resume ke `done` event ka status: done / rejected / expired / failed / ... */
  result?: string;
  /** Card par dikhne wali chhoti line (error ya wajah). */
  note?: string;
}

/** Backend default (blueprint): approval 15 minute tak khula rehta hai. */
export const APPROVAL_TTL_MINUTES = 15;

export const CLOSED_BY_NEW_MESSAGE = "Naya message aaya, isliye ye approval band ho gaya. Kuch nahi bana.";

export function kindLabel(kind: string | undefined): string {
  if (kind === "gmail_draft") return "Gmail draft";
  if (kind === "calendar_event") return "Calendar event";
  return "Action";
}

/**
 * Kitne minute bache. null = server ne expires_at nahi bheja ya samajh nahi aaya.
 * 0 = time khatam.
 */
export function minutesLeft(expiresAt: string | null | undefined, now: number): number | null {
  if (!expiresAt) return null;
  const end = Date.parse(expiresAt);
  if (Number.isNaN(end)) return null;
  const ms = end - now;
  if (ms <= 0) return 0;
  return Math.ceil(ms / 60_000);
}

/** Expiry ki line: "Lagbhag 12 min bache" ya generic 15 min wali. */
export function expiryHint(expiresAt: string | null | undefined, now: number): string {
  const left = minutesLeft(expiresAt, now);
  if (left === null) return `Ye ${APPROVAL_TTL_MINUTES} minute tak hi khula rehta hai.`;
  if (left === 0) return "Time khatam ho gaya. Dobara command bhejo.";
  if (left === 1) return "1 minute se kam bacha hai.";
  return `Lagbhag ${left} min bache (${APPROVAL_TTL_MINUTES} min ki limit).`;
}

/** Server ke aakhri status ko seedhi line mein badlo. */
export function outcomeText(state: ApprovalState): string {
  if (state.note) return state.note;
  switch (state.result) {
    case "done":
      return "Approve kiya. Ho gaya.";
    case "rejected":
      return "Reject kiya. Kuch nahi bana.";
    case "expired":
      return "Time khatam ho chuka tha. Kuch nahi bana.";
    case "failed":
      return "Google par nahi ban paya. Upar wala message dekho.";
    case undefined:
      return state.decision === "reject" ? "Reject bhej diya." : "Approve bhej diya.";
    default:
      return `Status: ${state.result}`;
  }
}

/** Naya message jaate hi backend purane khule approvals band kar deta hai; UI bhi wahi kare. */
export function closeOpenApprovals<T extends { approvalState?: ApprovalState }>(messages: T[]): T[] {
  return messages.map((m) =>
    m.approvalState?.phase === "pending"
      ? { ...m, approvalState: { phase: "closed" as const, note: CLOSED_BY_NEW_MESSAGE } }
      : m,
  );
}

/**
 * Double-click lock. React state agle render tak update nahi hota, isliye do tez click
 * dono "pending" dekh sakte hain. Ye Set turant (synchronously) rok deta hai.
 */
export function createDecisionLock() {
  const busy = new Set<string>();
  return {
    tryLock(actionId: string): boolean {
      if (busy.has(actionId)) return false;
      busy.add(actionId);
      return true;
    },
    release(actionId: string): void {
      busy.delete(actionId);
    },
    isLocked(actionId: string): boolean {
      return busy.has(actionId);
    },
  };
}
