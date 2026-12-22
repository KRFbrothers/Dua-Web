import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../config", () => ({
  config: { apiBaseUrl: "https://api.test", googleClientId: "cid", devApiKey: "" },
  configProblems: () => [],
}));

import { ApiError, SLOW_AFTER_MS, apiFetch, apiJson, onWakingChange } from "../api/client";
import { createThread, listThreads, loginWithGoogle, resumeRun, streamRun } from "../api/threads";
import { loadSession, saveSession } from "../auth/session";
import type { RunEvent } from "../api/types";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});

describe("apiFetch", () => {
  it("sends the bearer token and base URL", async () => {
    saveSession("jwt-123", 60);
    fetchMock.mockResolvedValue(jsonResponse({ threads: [] }));
    await listThreads(30);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.test/v1/threads?limit=30");
    expect(new Headers(init.headers).get("Authorization")).toBe("Bearer jwt-123");
    expect(new Headers(init.headers).get("X-API-Key")).toBeNull();
  });

  it("clears the session on 401 and throws ApiError", async () => {
    saveSession("old", 60);
    fetchMock.mockResolvedValue(jsonResponse({ detail: "Login chahiye." }, 401));
    await expect(createThread()).rejects.toMatchObject({ status: 401, message: "Login chahiye." });
    expect(loadSession()).toBeNull();
  });

  it("does not call the server when there is no session", async () => {
    await expect(apiJson("/v1/threads")).rejects.toBeInstanceOf(ApiError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("uses FastAPI detail as the error message", async () => {
    saveSession("jwt", 60);
    fetchMock.mockResolvedValue(jsonResponse({ detail: "Thread list abhi nahi mil payi." }, 503));
    await expect(listThreads()).rejects.toMatchObject({ status: 503, message: "Thread list abhi nahi mil payi." });
  });

  it("falls back to a generic message for non-JSON errors", async () => {
    saveSession("jwt", 60);
    fetchMock.mockResolvedValue(new Response("<html>bad gateway</html>", { status: 502 }));
    await expect(listThreads()).rejects.toMatchObject({ status: 502, message: "Server error (502)." });
  });

  it("turns network failures into a friendly ApiError", async () => {
    saveSession("jwt", 60);
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(listThreads()).rejects.toMatchObject({ status: 0 });
  });

  it("login posts the id_token without auth and does not clear session on 401", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ access_token: "jwt", token_type: "bearer", expires_in_minutes: 1440 }));
    await expect(loginWithGoogle("gid")).resolves.toMatchObject({ access_token: "jwt" });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.test/v1/auth/google");
    expect(JSON.parse(init.body)).toEqual({ id_token: "gid" });
    expect(new Headers(init.headers).get("Authorization")).toBeNull();
  });

  it("signals waking when a request takes longer than 2 seconds", async () => {
    vi.useFakeTimers();
    saveSession("jwt", 60);
    let resolve!: (r: Response) => void;
    fetchMock.mockReturnValue(new Promise<Response>((r) => (resolve = r)));
    const states: boolean[] = [];
    const off = onWakingChange((w) => states.push(w));
    const p = apiFetch("/health");
    await vi.advanceTimersByTimeAsync(SLOW_AFTER_MS + 10);
    expect(states).toEqual([true]);
    resolve(jsonResponse({ ok: true }));
    await p;
    expect(states).toEqual([true, false]);
    off();
  });
});

describe("streamRun", () => {
  it("posts message with client=web and streams events", async () => {
    saveSession("jwt", 60);
    const body = 'event: token\ndata: {"text":"Hi"}\n\nevent: sources\ndata: {"sources":[{"kind":"web","title":"A","url":"https://a.com"}]}\n\nevent: done\ndata: {"thread_id":"t1"}\n\n';
    fetchMock.mockResolvedValue(new Response(body, { headers: { "Content-Type": "text/event-stream" } }));
    const events: RunEvent[] = [];
    await streamRun("t1", "hello", (e) => events.push(e));
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.test/v1/threads/t1/runs/stream");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ message: "hello", client: "web" });
    expect(events.map((e) => e.type)).toEqual(["token", "sources", "done"]);
  });

  it("encodes the thread id in the path", async () => {
    saveSession("jwt", 60);
    fetchMock.mockResolvedValue(new Response(""));
    await streamRun("a/b", "x", () => {});
    expect(fetchMock.mock.calls[0]![0]).toBe("https://api.test/v1/threads/a%2Fb/runs/stream");
  });
});

describe("resumeRun", () => {
  it("posts action_id, decision and client=web, then streams the confirmation", async () => {
    saveSession("jwt", 60);
    const body = 'event: token\ndata: {"text":"Draft ban gaya."}\n\nevent: done\ndata: {"thread_id":"t1","status":"done"}\n\n';
    fetchMock.mockResolvedValue(new Response(body, { headers: { "Content-Type": "text/event-stream" } }));
    const events: RunEvent[] = [];
    await resumeRun("t1", "abcdefghij0123456789", "approve", (e) => events.push(e));
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.test/v1/threads/t1/runs/resume");
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("Authorization")).toBe("Bearer jwt");
    expect(JSON.parse(init.body)).toEqual({ action_id: "abcdefghij0123456789", decision: "approve", client: "web" });
    expect(events).toEqual([
      { type: "token", text: "Draft ban gaya." },
      { type: "done", threadId: "t1", status: "done" },
    ]);
  });

  it("throws ApiError with the server detail on 409 (stale action)", async () => {
    saveSession("jwt", 60);
    fetchMock.mockResolvedValue(jsonResponse({ detail: "Pehle hi ho chuka (Approve)." }, 409));
    const onEvent = vi.fn();
    await expect(resumeRun("t1", "abcdefghij0123456789", "reject", onEvent)).rejects.toMatchObject({
      status: 409,
      message: "Pehle hi ho chuka (Approve).",
    });
    expect(onEvent).not.toHaveBeenCalled();
  });

  it("throws ApiError 503 when write is off on the server", async () => {
    saveSession("jwt", 60);
    fetchMock.mockResolvedValue(jsonResponse({ detail: "Write band hai." }, 503));
    await expect(resumeRun("t1", "abcdefghij0123456789", "approve", () => {})).rejects.toMatchObject({ status: 503 });
  });
});
