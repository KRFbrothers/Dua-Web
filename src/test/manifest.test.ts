import { describe, expect, it } from "vitest";
import manifestRaw from "../../public/manifest.webmanifest?raw";
import headersRaw from "../../public/_headers?raw";
import vercelRaw from "../../vercel.json?raw";
import indexHtml from "../../index.html?raw";

// public/ ki saari files (sirf naam chahiye, content nahi).
const publicFiles = Object.keys(import.meta.glob("../../public/*", { query: "?url", import: "default" })).map((k) =>
  k.replace("../../public/", ""),
);

describe("PWA manifest and deploy config", () => {
  it("manifest has what Add to Home Screen needs", () => {
    const m = JSON.parse(manifestRaw) as {
      name: string; start_url: string; display: string; icons: { src: string; sizes: string }[];
    };
    expect(m.name).toBeTruthy();
    expect(m.start_url).toBe("/");
    expect(m.display).toBe("standalone");
    const sizes = m.icons.map((i) => i.sizes);
    expect(sizes).toContain("192x192");
    expect(sizes).toContain("512x512");
    for (const icon of m.icons) expect(publicFiles).toContain(icon.src.replace(/^\//, ""));
  });

  it("index.html links the manifest and apple icon", () => {
    expect(indexHtml).toContain('rel="manifest" href="/manifest.webmanifest"');
    expect(publicFiles).toContain("apple-touch-icon.png");
  });

  it("vercel.json rewrites to index.html (SPA fallback)", () => {
    const v = JSON.parse(vercelRaw) as { rewrites: unknown; outputDirectory: string };
    expect(v.rewrites).toEqual([{ source: "/(.*)", destination: "/index.html" }]);
    expect(v.outputDirectory).toBe("dist");
  });

  it("Cloudflare: no root 404.html (that would turn off SPA fallback) and asset cache rule", () => {
    expect(publicFiles).not.toContain("404.html");
    expect(headersRaw).toContain("/assets/*");
  });
});
