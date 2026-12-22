import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../config", () => ({
  config: { apiBaseUrl: "https://api.test", googleClientId: "cid", devApiKey: "" },
  configProblems: () => [],
}));

import {
  MAX_UPLOAD_BYTES,
  deleteDoc,
  formatBytes,
  getDriveStatus,
  listDocs,
  runDriveSync,
  syncLine,
  uploadDoc,
  validatePdf,
  type SyncProgress,
} from "../api/docs";
import { getTodayBrief, runMorningBrief } from "../api/brief";
import { saveSession } from "../auth/session";
import type { DriveSyncResponse } from "../api/types";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  saveSession("jwt", 60);
});

function round(p: Partial<DriveSyncResponse>): DriveSyncResponse {
  return {
    folder_name: "KRFbrothers", total_in_folder: 12, added: 0, updated: 0, renamed: 0, unchanged: 0,
    removed: 0, failed: 0, skipped: 0, remaining: 0, items: [], ...p,
  };
}

describe("validatePdf", () => {
  it("accepts a normal PDF", () => {
    expect(validatePdf({ name: "a.pdf", size: 1000, type: "application/pdf" })).toBeNull();
    expect(validatePdf({ name: "B.PDF", size: 1000, type: "" })).toBeNull();
  });
  it("rejects empty, too big and non-PDF files", () => {
    expect(validatePdf({ name: "a.pdf", size: 0, type: "application/pdf" })).toContain("khaali");
    expect(validatePdf({ name: "a.pdf", size: MAX_UPLOAD_BYTES + 1, type: "application/pdf" })).toContain("20 MB");
    expect(validatePdf({ name: "a.pdf", size: MAX_UPLOAD_BYTES, type: "application/pdf" })).toBeNull();
    expect(validatePdf({ name: "photo.jpg", size: 10, type: "image/jpeg" })).toContain("Sirf PDF");
  });
});

describe("docs API", () => {
  it("lists docs with the bearer token", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ documents: [] }));
    await listDocs();
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.test/v1/docs");
    expect(new Headers(init.headers).get("Authorization")).toBe("Bearer jwt");
  });

  it("uploads multipart with field 'file' and no manual Content-Type", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ document: { id: "d1", filename: "a.pdf", status: "ready" }, duplicate: false }));
    const file = new File(["%PDF-1.4 hello"], "a.pdf", { type: "application/pdf" });
    const res = await uploadDoc(file);
    expect(res.document.id).toBe("d1");
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.test/v1/docs/upload");
    expect(init.method).toBe("POST");
    expect(init.body).toBeInstanceOf(FormData);
    expect((init.body as FormData).get("file")).toBeInstanceOf(File);
    expect(new Headers(init.headers).get("Content-Type")).toBeNull();
  });

  it("does not call the server for a file that fails the client check", async () => {
    const big = { name: "big.pdf", size: MAX_UPLOAD_BYTES + 1, type: "application/pdf" } as File;
    await expect(uploadDoc(big)).rejects.toMatchObject({ status: 400 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("deletes with DELETE and an encoded id, 204 ok", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await deleteDoc("a/b");
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.test/v1/docs/a%2Fb");
    expect(init.method).toBe("DELETE");
  });

  it("surfaces the server's 400 for a Drive PDF delete", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ detail: "Ye PDF Google Drive se aayi hai." }, 400));
    await expect(deleteDoc("d1")).rejects.toMatchObject({ status: 400, message: "Ye PDF Google Drive se aayi hai." });
  });

  it("reads drive status", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ enabled: true, ok: true, folder_name: "KRFbrothers", pdfs_in_folder: 3 }));
    await expect(getDriveStatus()).resolves.toMatchObject({ ok: true, pdfs_in_folder: 3 });
    expect(fetchMock.mock.calls[0]![0]).toBe("https://api.test/v1/docs/drive/status");
  });
});

describe("runDriveSync", () => {
  it("loops while remaining > 0 and sums totals", async () => {
    const once = vi
      .fn()
      .mockResolvedValueOnce(round({ added: 5, remaining: 6 }))
      .mockResolvedValueOnce(round({ added: 4, updated: 1, remaining: 1, items: [{ name: "x.pdf", action: "added", note: "text nahi mila" }] }))
      .mockResolvedValueOnce(round({ added: 1, removed: 2, remaining: 0 }));
    const seen: SyncProgress[] = [];
    const last = await runDriveSync((p) => seen.push(p), { syncOnce: once });
    expect(once).toHaveBeenCalledTimes(3);
    expect(seen.map((p) => p.remaining)).toEqual([6, 1, 0]);
    expect(seen.map((p) => p.finished)).toEqual([false, false, true]);
    expect(last.stopReason).toBe("done");
    expect(last.totals).toMatchObject({ added: 10, updated: 1, removed: 2 });
    expect(last.notes).toHaveLength(1);
    expect(syncLine(last)).toContain("Ho gaya. Nayi 10, badli 1");
  });

  it("stops when a round makes no progress (files that always fail or skip)", async () => {
    const once = vi
      .fn()
      .mockResolvedValueOnce(round({ added: 2, failed: 3, remaining: 3 }))
      .mockResolvedValue(round({ failed: 3, remaining: 3 }));
    const last = await runDriveSync(() => {}, { syncOnce: once });
    expect(once).toHaveBeenCalledTimes(2);
    expect(last.stopReason).toBe("no_progress");
    expect(syncLine(last)).toContain("Ruk gaya");
    expect(syncLine(last)).toContain("abhi baaki 3");
  });

  it("stops after maxRounds", async () => {
    const once = vi.fn().mockResolvedValue(round({ added: 5, remaining: 50 }));
    const last = await runDriveSync(() => {}, { syncOnce: once, maxRounds: 3 });
    expect(once).toHaveBeenCalledTimes(3);
    expect(last.stopReason).toBe("max_rounds");
  });

  it("propagates a 409 (sync already running) as an error", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ detail: "Drive sync pehle se chal raha hai." }, 409));
    await expect(runDriveSync(() => {})).rejects.toMatchObject({ status: 409 });
    expect(fetchMock.mock.calls[0]![0]).toBe("https://api.test/v1/docs/drive/sync");
    expect(fetchMock.mock.calls[0]![1].method).toBe("POST");
  });
});

describe("brief API", () => {
  it("reads today's brief", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ enabled: true, brief: null }));
    await expect(getTodayBrief()).resolves.toMatchObject({ enabled: true });
    expect(fetchMock.mock.calls[0]![0]).toBe("https://api.test/v1/briefs/today");
  });

  it("regenerates with force=true via POST", async () => {
    fetchMock.mockImplementation(async () => jsonResponse({ brief: { day: "2026-12-23", text: "x" }, cached: false }));
    await runMorningBrief(true);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.test/v1/jobs/morning-brief?force=true");
    expect(init.method).toBe("POST");
    await runMorningBrief(false);
    expect(fetchMock.mock.calls[1]![0]).toBe("https://api.test/v1/jobs/morning-brief?force=false");
  });
});

describe("formatBytes", () => {
  it("formats sizes", () => {
    expect(formatBytes(500)).toBe("500 B");
    expect(formatBytes(2048)).toBe("2 KB");
    expect(formatBytes(3 * 1024 * 1024)).toBe("3.0 MB");
  });
});
