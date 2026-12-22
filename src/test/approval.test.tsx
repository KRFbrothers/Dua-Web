import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("../config", () => ({
  config: { apiBaseUrl: "https://api.test", googleClientId: "cid", devApiKey: "" },
  configProblems: () => [],
}));

const api = vi.hoisted(() => ({
  createThread: vi.fn(),
  getMessages: vi.fn(),
  streamRun: vi.fn(),
  resumeRun: vi.fn(),
}));
vi.mock("../api/threads", () => api);

import { ApiError } from "../api/client";
import type { ApprovalRequired, RunEvent } from "../api/types";
import { applyRunEvent, useChat, type UiMessage } from "../hooks/useChat";
import {
  CLOSED_BY_NEW_MESSAGE,
  closeOpenApprovals,
  createDecisionLock,
  expiryHint,
  kindLabel,
  minutesLeft,
  outcomeText,
} from "../hooks/approval";
import { ApprovalCard } from "../components/ApprovalCard";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOW = Date.parse("2026-12-23T10:00:00Z");
const approval: ApprovalRequired = {
  action_id: "abcdefghij0123456789",
  kind: "gmail_draft",
  preview: "Gmail DRAFT banega (mail bheja NAHI jaayega):\nTo: ravi@example.com",
  expires_at: "2026-12-23T10:12:00Z",
};

describe("approval helpers", () => {
  it("counts minutes left and handles missing or past expiry", () => {
    expect(minutesLeft(approval.expires_at, NOW)).toBe(12);
    expect(minutesLeft("2026-12-23T09:59:00Z", NOW)).toBe(0);
    expect(minutesLeft(null, NOW)).toBeNull();
    expect(minutesLeft("not a date", NOW)).toBeNull();
    expect(expiryHint(approval.expires_at, NOW)).toContain("12 min");
    expect(expiryHint(undefined, NOW)).toContain("15 minute");
    expect(expiryHint("2026-12-23T09:00:00Z", NOW)).toContain("Time khatam");
  });

  it("labels kinds and outcomes", () => {
    expect(kindLabel("gmail_draft")).toBe("Gmail draft");
    expect(kindLabel("calendar_event")).toBe("Calendar event");
    expect(outcomeText({ phase: "done", decision: "approve", result: "done" })).toContain("Ho gaya");
    expect(outcomeText({ phase: "done", decision: "reject", result: "rejected" })).toContain("Kuch nahi bana");
    expect(outcomeText({ phase: "done", result: "expired" })).toContain("Time khatam");
    expect(outcomeText({ phase: "closed", note: "Pehle hi ho chuka." })).toBe("Pehle hi ho chuka.");
  });

  it("closes only pending approvals when a new message goes", () => {
    const msgs: UiMessage[] = [
      { id: "1", role: "assistant", content: "", approval, approvalState: { phase: "pending" } },
      { id: "2", role: "assistant", content: "", approval, approvalState: { phase: "done", result: "done" } },
    ];
    const out = closeOpenApprovals(msgs);
    expect(out[0]?.approvalState).toEqual({ phase: "closed", note: CLOSED_BY_NEW_MESSAGE });
    expect(out[1]).toBe(msgs[1]);
  });

  it("lock lets only one request per action through", () => {
    const lock = createDecisionLock();
    expect(lock.tryLock("a")).toBe(true);
    expect(lock.tryLock("a")).toBe(false);
    expect(lock.tryLock("b")).toBe(true);
    lock.release("a");
    expect(lock.tryLock("a")).toBe(true);
  });

  it("approval_required event opens a pending card", () => {
    const m = applyRunEvent({ id: "1", role: "assistant", content: "", streaming: true }, { type: "approval_required", approval });
    expect(m.approval).toEqual(approval);
    expect(m.approvalState).toEqual({ phase: "pending" });
  });
});

describe("ApprovalCard (static)", () => {
  const render = (props: Partial<Parameters<typeof ApprovalCard>[0]> = {}) =>
    renderToStaticMarkup(
      <ApprovalCard approval={approval} state={{ phase: "pending" }} busy={false} onDecide={() => {}} now={NOW} {...props} />,
    );

  it("shows preview, expiry hint and both buttons", () => {
    const html = render();
    expect(html).toContain("Gmail draft: approval chahiye");
    expect(html).toContain("To: ravi@example.com");
    expect(html).toContain("Lagbhag 12 min bache");
    expect(html).toContain(">Approve<");
    expect(html).toContain(">Reject<");
  });

  it("renders preview as plain text (no HTML)", () => {
    const html = render({ approval: { ...approval, preview: '<img src=x onerror="alert(1)"><script>x</script>' } });
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;script&gt;");
  });

  it("disables both buttons while deciding", () => {
    const html = render({ state: { phase: "deciding", decision: "approve" } });
    expect(html).toContain("Bhej rahe hain...");
    expect(html.match(/disabled=""/g)?.length).toBe(2);
  });

  it("hides buttons after expiry and after a decision", () => {
    expect(render({ now: Date.parse("2026-12-23T10:30:00Z") })).not.toContain(">Approve<");
    const done = render({ state: { phase: "done", decision: "approve", result: "done" } });
    expect(done).not.toContain(">Approve<");
    expect(done).toContain("Approve kiya. Ho gaya.");
  });
});

// --- DOM tests (click + hook) ---

let root: Root | null = null;
let container: HTMLDivElement | null = null;
function mount(node: ReactNode) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(node));
  return container;
}
afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
});

function button(el: HTMLElement, name: string): HTMLButtonElement {
  const b = Array.from(el.querySelectorAll("button")).find((x) => x.textContent === name);
  if (!b) throw new Error(`button ${name} nahi mila`);
  return b;
}

describe("ApprovalCard (click)", () => {
  it("calls onDecide with the right decision", () => {
    const onDecide = vi.fn();
    const el = mount(<ApprovalCard approval={approval} state={{ phase: "pending" }} busy={false} onDecide={onDecide} now={NOW} />);
    act(() => button(el, "Reject").click());
    expect(onDecide).toHaveBeenCalledWith("reject");
  });

  it("does nothing while another run is busy", () => {
    const onDecide = vi.fn();
    const el = mount(<ApprovalCard approval={approval} state={{ phase: "pending" }} busy onDecide={onDecide} now={NOW} />);
    act(() => button(el, "Approve").click());
    expect(onDecide).not.toHaveBeenCalled();
  });
});

describe("useChat decide()", () => {
  const hook: { current: ReturnType<typeof useChat> } = { current: null! };
  function Harness() {
    const [id, setId] = useState<string | null>(null);
    hook.current = useChat({ threadId: id, onThreadCreated: setId, onRunFinished: () => {} });
    return null;
  }

  beforeEach(() => {
    Object.values(api).forEach((fn) => fn.mockReset());
    api.createThread.mockResolvedValue({ thread_id: "t1" });
    api.getMessages.mockResolvedValue({ thread_id: "t1", messages: [] });
    api.streamRun.mockImplementation(async (_t: string, _m: string, onEvent: (e: RunEvent) => void) => {
      onEvent({ type: "approval_required", approval });
      onEvent({ type: "done", threadId: "t1", status: "awaiting_approval" });
    });
  });

  async function startWithCard(): Promise<string> {
    mount(<Harness />);
    await act(async () => {
      await hook.current.send("/mail ravi@example.com ko reminder");
    });
    const card = hook.current.messages.find((m) => m.approval);
    expect(card?.approvalState?.phase).toBe("pending");
    return card!.id;
  }
  const cardOf = (id: string) => hook.current.messages.find((m) => m.id === id)!;

  it("sends one resume even on a double click, then shows the result", async () => {
    const id = await startWithCard();
    let finish!: () => void;
    api.resumeRun.mockImplementation(
      (_t: string, _a: string, _d: string, onEvent: (e: RunEvent) => void) =>
        new Promise<void>((resolve) => {
          finish = () => {
            onEvent({ type: "token", text: "Draft ban gaya. Gmail > Drafts dekho." });
            onEvent({ type: "done", threadId: "t1", status: "done" });
            resolve();
          };
        }),
    );

    await act(async () => {
      void hook.current.decide(id, "approve");
      void hook.current.decide(id, "approve");
    });
    // Render ke baad bhi teesra click kuch na kare.
    await act(async () => {
      void hook.current.decide(id, "reject");
    });
    expect(api.resumeRun).toHaveBeenCalledTimes(1);
    expect(api.resumeRun).toHaveBeenCalledWith("t1", approval.action_id, "approve", expect.any(Function), expect.any(AbortSignal));
    expect(cardOf(id).approvalState).toEqual({ phase: "deciding", decision: "approve" });
    expect(hook.current.sending).toBe(true);

    await act(async () => finish());
    expect(cardOf(id).approvalState).toEqual({ phase: "done", decision: "approve", result: "done" });
    expect(hook.current.messages.at(-1)).toMatchObject({ role: "assistant", content: "Draft ban gaya. Gmail > Drafts dekho.", streaming: false });
    expect(hook.current.sending).toBe(false);
  });

  it("409 closes the card with the server message and adds no empty bubble", async () => {
    const id = await startWithCard();
    const before = hook.current.messages.length;
    api.resumeRun.mockRejectedValue(new ApiError(409, "Ye approval ab khula nahi hai."));
    await act(async () => {
      await hook.current.decide(id, "approve");
    });
    expect(cardOf(id).approvalState).toMatchObject({ phase: "closed", note: "Ye approval ab khula nahi hai." });
    expect(hook.current.messages.length).toBe(before);
  });

  it("503 (write band) closes the card gracefully", async () => {
    const id = await startWithCard();
    api.resumeRun.mockRejectedValue(new ApiError(503, "Write band hai."));
    await act(async () => {
      await hook.current.decide(id, "reject");
    });
    expect(cardOf(id).approvalState?.phase).toBe("closed");
    expect(cardOf(id).approvalState?.note).toContain("GOOGLE_WRITE_ENABLED");
  });

  it("network failure keeps the card open so you can try again", async () => {
    const id = await startWithCard();
    api.resumeRun.mockRejectedValueOnce(new ApiError(0, "Server tak nahi pahunch paye."));
    await act(async () => {
      await hook.current.decide(id, "approve");
    });
    expect(cardOf(id).approvalState).toEqual({ phase: "pending", note: "Server tak nahi pahunch paye." });

    api.resumeRun.mockImplementationOnce(async (_t: string, _a: string, _d: string, onEvent: (e: RunEvent) => void) => {
      onEvent({ type: "done", threadId: "t1", status: "done" });
    });
    await act(async () => {
      await hook.current.decide(id, "approve");
    });
    expect(api.resumeRun).toHaveBeenCalledTimes(2);
    expect(cardOf(id).approvalState).toMatchObject({ phase: "done", result: "done" });
  });

  it("a new message closes the open card", async () => {
    const id = await startWithCard();
    api.streamRun.mockImplementation(async (_t: string, _m: string, onEvent: (e: RunEvent) => void) => {
      onEvent({ type: "token", text: "Theek hai." });
      onEvent({ type: "done", threadId: "t1" });
    });
    await act(async () => {
      await hook.current.send("rehne do");
    });
    expect(cardOf(id).approvalState).toEqual({ phase: "closed", note: CLOSED_BY_NEW_MESSAGE });
    await act(async () => {
      await hook.current.decide(id, "approve");
    });
    expect(api.resumeRun).not.toHaveBeenCalled();
  });
});
