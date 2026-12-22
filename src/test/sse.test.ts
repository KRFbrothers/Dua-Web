import { describe, expect, it } from "vitest";
import { SseParser, readSseStream, toRunEvent } from "../api/sse";
import type { RunEvent } from "../api/types";

function streamOf(chunks: string[]): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const c of chunks) controller.enqueue(enc.encode(c));
      controller.close();
    },
  });
}

describe("SseParser", () => {
  it("parses a complete event", () => {
    const p = new SseParser();
    expect(p.feed('event: token\ndata: {"text":"Hi"}\n\n')).toEqual([
      { event: "token", data: '{"text":"Hi"}' },
    ]);
  });

  it("joins events split across arbitrary chunk boundaries", () => {
    const p = new SseParser();
    const full = 'event: token\ndata: {"text":"Nam"}\n\nevent: token\ndata: {"text":"aste"}\n\nevent: done\ndata: {"thread_id":"t1"}\n\n';
    const out = [];
    for (let i = 0; i < full.length; i += 3) out.push(...p.feed(full.slice(i, i + 3)));
    out.push(...p.flush());
    expect(out.map((e) => e.event)).toEqual(["token", "token", "done"]);
    expect(out[1]!.data).toBe('{"text":"aste"}');
  });

  it("handles CRLF line endings, including CR and LF in different chunks", () => {
    const p = new SseParser();
    const a = p.feed('event: token\r\ndata: {"text":"a"}\r');
    const b = p.feed("\n\r\n");
    expect([...a, ...b]).toEqual([{ event: "token", data: '{"text":"a"}' }]);
  });

  it("joins multi-line data with newline and ignores comments", () => {
    const p = new SseParser();
    expect(p.feed(": keep-alive\ndata: line1\ndata: line2\n\n")).toEqual([
      { event: "message", data: "line1\nline2" },
    ]);
  });

  it("flush emits a trailing event without the final blank line", () => {
    const p = new SseParser();
    expect(p.feed('event: done\ndata: {"thread_id":"x"}')).toEqual([]);
    expect(p.flush()).toEqual([{ event: "done", data: '{"thread_id":"x"}' }]);
  });

  it("does not split on newlines inside JSON strings (they arrive escaped)", () => {
    const p = new SseParser();
    const [ev] = p.feed('event: token\ndata: {"text":"a\\nb"}\n\n');
    expect(toRunEvent(ev!)).toEqual({ type: "token", text: "a\nb" });
  });
});

describe("toRunEvent", () => {
  it("maps backend events", () => {
    expect(toRunEvent({ event: "sources", data: '{"sources":[{"kind":"pdf","filename":"a.pdf","page":2,"score":0.8},{"kind":"web","title":"T","url":"https://x.com"}]}' })).toEqual({
      type: "sources",
      sources: [
        { kind: "pdf", filename: "a.pdf", page: 2, score: 0.8 },
        { kind: "web", title: "T", url: "https://x.com" },
      ],
    });
    expect(toRunEvent({ event: "error", data: '{"message":"oops"}' })).toEqual({ type: "error", message: "oops" });
    expect(toRunEvent({ event: "done", data: '{"thread_id":"t","status":"awaiting_approval"}' })).toEqual({
      type: "done",
      threadId: "t",
      status: "awaiting_approval",
    });
    expect(
      toRunEvent({
        event: "approval_required",
        data: '{"action_id":"abcdefghij0123456789","kind":"gmail_draft","preview":"To: x","expires_at":"2026-12-23T00:00:00Z"}',
      }),
    ).toMatchObject({ type: "approval_required", approval: { action_id: "abcdefghij0123456789", kind: "gmail_draft" } });
  });

  it("ignores unknown events and broken JSON", () => {
    expect(toRunEvent({ event: "tool_start", data: "{}" })).toBeNull();
    expect(toRunEvent({ event: "token", data: "not json" })).toBeNull();
    expect(toRunEvent({ event: "token", data: '{"text":5}' })).toBeNull();
  });
});

describe("readSseStream", () => {
  it("decodes multi-byte UTF-8 split across chunks", async () => {
    const bytes = new TextEncoder().encode('event: token\ndata: {"text":"नमस्ते 👋"}\n\nevent: done\ndata: {"thread_id":"t"}\n\n');
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        for (let i = 0; i < bytes.length; i += 5) c.enqueue(bytes.slice(i, i + 5));
        c.close();
      },
    });
    const events: RunEvent[] = [];
    await readSseStream(stream, (e) => events.push(e));
    expect(events).toEqual([
      { type: "token", text: "नमस्ते 👋" },
      { type: "done", threadId: "t", status: undefined },
    ]);
  });

  it("emits events in order for a full run", async () => {
    const events: RunEvent[] = [];
    await readSseStream(
      streamOf([
        'event: token\ndata: {"text":"A"}\n\nevent: tok',
        'en\ndata: {"text":"B"}\n\nevent: sources\ndata: {"sources":[]}\n\n',
        'event: done\ndata: {"thread_id":"t"}\n\n',
      ]),
      (e) => events.push(e),
    );
    expect(events.map((e) => e.type)).toEqual(["token", "token", "sources", "done"]);
  });
});
