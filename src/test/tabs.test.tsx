import { afterEach, describe, expect, it, vi } from "vitest";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("../config", () => ({
  config: { apiBaseUrl: "https://api.test", googleClientId: "cid", devApiKey: "" },
  configProblems: () => [],
}));

import { BriefTab } from "../components/BriefTab";
import { DocsTab } from "../components/DocsTab";
import type { BriefToday, DocumentOut } from "../api/types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const today: BriefToday = {
  enabled: true,
  email_mode: "subject",
  scheduler_ready: true,
  brief: {
    day: "2026-12-23",
    text: "**Aaj** 2 meeting hain.\n\n<script>alert(1)</script>",
    created_at: "2026-12-23T01:30:00Z",
    mail_count: 4,
    event_count: 2,
    email_mode: "subject",
    used_llm: true,
  },
};

const briefProps = { loading: false, error: null, running: false, note: null, onRun: () => {}, onRefresh: () => {} };

describe("BriefTab", () => {
  it("renders the brief as safe markdown with counts", () => {
    const html = renderToStaticMarkup(<BriefTab data={today} {...briefProps} />);
    expect(html).toContain("<strong>Aaj</strong>");
    expect(html).not.toContain("<script");
    expect(html).toContain("4 mail · 2 event");
    expect(html).toContain("Dobara banao");
  });

  it("shows the reason when the brief is off", () => {
    const html = renderToStaticMarkup(<BriefTab data={{ enabled: false, reason: "Google connect nahi hai." }} {...briefProps} />);
    expect(html).toContain("Morning brief band hai. Google connect nahi hai.");
    expect(html).not.toContain("Dobara banao");
  });

  it("offers 'Abhi banao' when no brief yet and disables while running", () => {
    const html = renderToStaticMarkup(<BriefTab data={{ enabled: true, brief: null }} {...briefProps} />);
    expect(html).toContain("Abhi banao");
    const busy = renderToStaticMarkup(<BriefTab data={today} {...briefProps} running />);
    expect(busy).toContain("Ban raha hai...");
  });
});

const uploadDoc: DocumentOut = {
  id: "u1", filename: "notes.pdf", status: "ready", page_count: 3, chunk_count: 9, size_bytes: 2048, source: "upload",
};
const driveDoc: DocumentOut = {
  id: "d1", filename: "drive.pdf", status: "no_text", page_count: 1, chunk_count: 0, size_bytes: 4096,
  source: "drive", drive_link: "https://drive.google.com/file/d/abc/view",
};

function docsProps(over: Partial<Parameters<typeof DocsTab>[0]> = {}): Parameters<typeof DocsTab>[0] {
  return {
    status: { enabled: true },
    docs: [uploadDoc, driveDoc],
    drive: { enabled: true, ok: true, folder_name: "KRFbrothers", pdfs_in_folder: 1 },
    loading: false, error: null, uploading: false, uploadMsg: null, deletingId: null,
    syncing: false, sync: null, syncError: null,
    onRefresh: () => {}, onUpload: () => {}, onDelete: () => {}, onSync: () => {},
    ...over,
  };
}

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

describe("DocsTab", () => {
  it("disables delete for Drive PDFs only", () => {
    const el = mount(<DocsTab {...docsProps()} />);
    const up = el.querySelector<HTMLButtonElement>('button[aria-label="notes.pdf hatao"]')!;
    const dr = el.querySelector<HTMLButtonElement>('button[aria-label="drive.pdf hatao"]')!;
    expect(up.disabled).toBe(false);
    expect(dr.disabled).toBe(true);
    expect(el.textContent).toContain("Folder \"KRFbrothers\" · 1 PDF");
    expect(el.querySelector('a[href="https://drive.google.com/file/d/abc/view"]')).not.toBeNull();
  });

  it("asks before deleting and only then calls onDelete", () => {
    const onDelete = vi.fn();
    const confirmDelete = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
    const el = mount(<DocsTab {...docsProps({ onDelete, confirmDelete })} />);
    const btn = el.querySelector<HTMLButtonElement>('button[aria-label="notes.pdf hatao"]')!;
    act(() => btn.click());
    expect(onDelete).not.toHaveBeenCalled();
    act(() => btn.click());
    expect(onDelete).toHaveBeenCalledWith(uploadDoc);
  });

  it("does not render an unsafe drive link", () => {
    const bad = { ...driveDoc, drive_link: "javascript:alert(1)" };
    const html = renderToStaticMarkup(<DocsTab {...docsProps({ docs: [bad] })} />);
    expect(html).not.toContain("javascript:");
  });

  it("shows live sync progress and disables the button while syncing", () => {
    const el = mount(
      <DocsTab
        {...docsProps({
          syncing: true,
          sync: {
            round: 2, folderName: "KRFbrothers", totalInFolder: 12, remaining: 3, finished: false,
            totals: { added: 9, updated: 0, renamed: 0, removed: 0, failed: 0, skipped: 0 }, notes: [],
          },
        })}
      />,
    );
    expect(el.textContent).toContain("Round 2 chal raha... Nayi 9");
    expect(el.textContent).toContain("abhi baaki 3");
    const syncBtn = Array.from(el.querySelectorAll("button")).find((b) => b.textContent?.includes("Sync ho raha"))!;
    expect(syncBtn.disabled).toBe(true);
  });

  it("shows the reason when PDFs are off", () => {
    const html = renderToStaticMarkup(<DocsTab {...docsProps({ status: { enabled: false, reason: "Supabase set nahi." } })} />);
    expect(html).toContain("PDF feature band hai. Supabase set nahi.");
    expect(html).not.toContain("PDF upload");
  });
});
