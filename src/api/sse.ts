/**
 * SSE (Server-Sent Events) parser.
 *
 * Server ek hi response mein thoda thoda text bhejta hai:
 *
 *   event: token
 *   data: {"text": "Nam"}
 *   <khaali line>
 *
 * Network chunks kahin bhi toot sakte hain (line ke beech, "\r\n" ke beech),
 * isliye ye parser text jodta rehta hai aur sirf poore events lautata hai.
 * Spec: https://html.spec.whatwg.org/multipage/server-sent-events.html
 */

import type { RunEvent, Source, ApprovalRequired } from "./types";

export interface RawSseEvent {
  event: string;
  data: string;
}

export class SseParser {
  private buffer = "";
  private eventName = "";
  private dataLines: string[] = [];
  private sawCR = false;

  /** Naya text chunk do, poore hue events wapas lo. */
  feed(chunk: string): RawSseEvent[] {
    const out: RawSseEvent[] = [];
    let text = chunk;
    // Pichhla chunk "\r" par khatam hua tha aur ye "\n" se shuru: wo ek hi line-end hai.
    if (this.sawCR && text.startsWith("\n")) text = text.slice(1);
    this.sawCR = text.endsWith("\r");
    this.buffer += text;

    const lines = this.buffer.split(/\r\n|\r|\n/);
    // Aakhri tukda adhoori line ho sakti hai, use rakh lo.
    this.buffer = lines.pop() ?? "";
    for (const line of lines) this.handleLine(line, out);
    return out;
  }

  /** Stream khatam: bacha hua event (bina aakhri khaali line ke) bhi bhej do. */
  flush(): RawSseEvent[] {
    const out: RawSseEvent[] = [];
    if (this.buffer) {
      this.handleLine(this.buffer, out);
      this.buffer = "";
    }
    this.dispatch(out);
    return out;
  }

  private handleLine(line: string, out: RawSseEvent[]): void {
    if (line === "") {
      this.dispatch(out);
      return;
    }
    if (line.startsWith(":")) return; // comment / keep-alive
    const colon = line.indexOf(":");
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? "" : line.slice(colon + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    if (field === "event") this.eventName = value;
    else if (field === "data") this.dataLines.push(value);
    // id / retry ki yahan zaroorat nahi.
  }

  private dispatch(out: RawSseEvent[]): void {
    if (this.dataLines.length > 0) {
      out.push({ event: this.eventName || "message", data: this.dataLines.join("\n") });
    }
    this.eventName = "";
    this.dataLines = [];
  }
}

function asObject(data: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(data);
    return value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** Raw event ko typed RunEvent banao. Anjaan ya toota event = null (chhod do). */
export function toRunEvent(raw: RawSseEvent): RunEvent | null {
  const obj = asObject(raw.data);
  if (!obj) return null;
  switch (raw.event) {
    case "token":
      return typeof obj.text === "string" ? { type: "token", text: obj.text } : null;
    case "sources":
      return Array.isArray(obj.sources)
        ? {
            type: "sources",
            sources: obj.sources.filter(
              (s): s is Source => !!s && typeof s === "object" && typeof (s as Source).kind === "string",
            ),
          }
        : null;
    case "approval_required":
      return typeof obj.action_id === "string"
        ? { type: "approval_required", approval: obj as unknown as ApprovalRequired }
        : null;
    case "error":
      return {
        type: "error",
        message: typeof obj.message === "string" ? obj.message : "Kuch galat ho gaya.",
      };
    case "done":
      return {
        type: "done",
        threadId: typeof obj.thread_id === "string" ? obj.thread_id : undefined,
        status: typeof obj.status === "string" ? obj.status : undefined,
      };
    default:
      return null;
  }
}

/** Response body padho aur har event par `onEvent` chalao. */
export async function readSseStream(
  body: ReadableStream<Uint8Array>,
  onEvent: (event: RunEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const parser = new SseParser();
  const emit = (raws: RawSseEvent[]) => {
    for (const raw of raws) {
      const ev = toRunEvent(raw);
      if (ev) onEvent(ev);
    }
  };
  try {
    for (;;) {
      if (signal?.aborted) break;
      const { done, value } = await reader.read();
      if (done) break;
      emit(parser.feed(decoder.decode(value, { stream: true })));
    }
    emit(parser.feed(decoder.decode()));
    emit(parser.flush());
  } finally {
    reader.releaseLock();
  }
}
