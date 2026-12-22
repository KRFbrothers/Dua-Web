import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { applyRunEvent, type UiMessage } from "../hooks/useChat";
import { Markdown } from "../components/Markdown";
import { SourceChips } from "../components/SourceChips";

describe("applyRunEvent", () => {
  it("builds the assistant message from events", () => {
    let m: UiMessage = { id: "1", role: "assistant", content: "", streaming: true };
    m = applyRunEvent(m, { type: "token", text: "Nam" });
    m = applyRunEvent(m, { type: "token", text: "aste" });
    m = applyRunEvent(m, { type: "sources", sources: [{ kind: "pdf", filename: "a.pdf", page: 1 }] });
    m = applyRunEvent(m, { type: "done", threadId: "t" });
    expect(m).toEqual({
      id: "1",
      role: "assistant",
      content: "Namaste",
      sources: [{ kind: "pdf", filename: "a.pdf", page: 1 }],
      streaming: false,
    });
  });

  it("stores the error and stops streaming", () => {
    const m = applyRunEvent({ id: "1", role: "assistant", content: "", streaming: true }, { type: "error", message: "x" });
    expect(m).toMatchObject({ error: "x", streaming: false });
  });
});

describe("Markdown safety", () => {
  it("does not render raw HTML or javascript: links", () => {
    const html = renderToStaticMarkup(
      <Markdown text={'<img src=x onerror="alert(1)"> <script>alert(2)</script> [click](javascript:alert(3)) **bold**'} />,
    );
    expect(html).not.toContain("<script");
    expect(html).not.toContain("onerror");
    expect(html).not.toContain("javascript:");
    expect(html).toContain("<strong>bold</strong>");
  });

  it("opens normal links in a new tab safely", () => {
    const html = renderToStaticMarkup(<Markdown text="[site](https://example.com)" />);
    expect(html).toContain('href="https://example.com"');
    expect(html).toContain('rel="noopener noreferrer nofollow"');
  });
});

describe("SourceChips", () => {
  it("links web sources and labels PDF pages", () => {
    const html = renderToStaticMarkup(
      <SourceChips
        sources={[
          { kind: "pdf", filename: "notes.pdf", page: 3 },
          { kind: "web", title: "News", url: "https://news.example" },
          { kind: "web", url: "javascript:alert(1)" },
        ]}
      />,
    );
    expect(html).toContain("notes.pdf · p.3");
    expect(html).toContain('href="https://news.example"');
    expect(html).not.toContain("javascript:");
  });
});
