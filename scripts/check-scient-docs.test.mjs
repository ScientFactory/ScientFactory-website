import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { checkDocs } from "./check-scient-docs.mjs";
import { hashMarkdown } from "./sync-scient-docs.mjs";

it("checks rendered anchors and the raw copy independently", () => {
  const dir = mkdtempSync(join(tmpdir(), "scient-rendered-"));
  try {
    const raw = "# Test";
    const page = {
      slug: "test",
      url: "/docs/test/",
      rawUrl: "/docs/raw/test.md",
      sha256: hashMarkdown(raw),
    };
    mkdirSync(join(dir, "test"));
    mkdirSync(join(dir, "raw"));
    writeFileSync(join(dir, "index.json"), JSON.stringify({ pages: [page] }));
    writeFileSync(join(dir, "raw/test.md"), raw);
    const render = (target) =>
      writeFileSync(
        join(dir, "test/index.html"),
        `<article><h1 id="test">Test</h1><a href="${target}">Link</a></article>`,
      );
    render("/docs/test/#test");
    expect(checkDocs(dir)).toBe(1);
    render("#missing");
    expect(() => checkDocs(dir)).toThrow("#missing");
    render("/docs/absent/");
    expect(() => checkDocs(dir)).toThrow("/docs/absent/");
    render(page.rawUrl);
    writeFileSync(join(dir, "raw/test.md"), "Old text");
    expect(() => checkDocs(dir)).toThrow("raw Markdown mismatch");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
