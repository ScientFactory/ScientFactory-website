// FILE: seo.test.ts
// Purpose: Keep crawler discovery files aligned with the public marketing routes.
// Layer: Marketing tests
// Depends on: static files in public/

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { sitemap as generate } from "../scripts/sitemap.mjs";

const publicDirectory = new URL("../public/", import.meta.url);
const robots = readFileSync(new URL("robots.txt", publicDirectory), "utf8");
const render = (path: string) =>
  '<link rel="canonical" href="https://scientfactory.com' + path + '">';
const stable = { url: "/docs/getting-started/", channel: "stable" };
const index = { channel: "stable", pages: [stable, { channel: "preview", url: "/docs/next/" }] };
const sitemap = generate(index, render);

const publicURLs = [
  "https://scientfactory.com/",
  "https://scientfactory.com/about/",
  "https://scientfactory.com/scient/",
  "https://scientfactory.com/mobile/",
  "https://scientfactory.com/docs/getting-started/",
  "https://scientfactory.com/privacy/",
  "https://scientfactory.com/terms/",
  "https://scientfactory.com/legal/",
  "https://scientfactory.com/support/",
  "https://scientfactory.com/guides/",
  "https://scientfactory.com/guides/literature-review/",
  "https://scientfactory.com/guides/scientific-writing/",
  "https://scientfactory.com/guides/data-analysis/",
] as const;

describe("search discovery files", () => {
  it("redirects retired download URLs to the About download section", () => {
    const redirects = readFileSync(new URL("_redirects", publicDirectory), "utf8");
    expect(redirects).toContain("/download /about/#downloads 301");
    expect(redirects).toContain("/download/ /about/#downloads 301");
  });

  it("redirects the Docs landing page to Getting started", () => {
    const redirects = readFileSync(new URL("_redirects", publicDirectory), "utf8");
    expect(redirects).toContain("/docs /docs/getting-started/ 301");
    expect(redirects).toContain("/docs/ /docs/getting-started/ 301");
    expect(sitemap).not.toContain("<loc>https://scientfactory.com/docs/</loc>");
  });

  it("allows crawling and advertises the canonical sitemap", () => {
    expect(robots).toBe(
      "User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: https://scientfactory.com/sitemap.xml\n",
    );
  });

  it("publishes every canonical marketing route exactly once", () => {
    for (const url of publicURLs) {
      expect(
        sitemap.match(new RegExp(`<loc>${url.replaceAll("/", "\\/")}</loc>`, "g")),
      ).toHaveLength(1);
    }

    expect(sitemap.match(/<url>/g)).toHaveLength(publicURLs.length);
    expect(sitemap).not.toContain("/404");
    expect(sitemap).not.toContain("/download/");
  });

  it("rejects missing or ambiguous canonicals, noindex, redirects and duplicates", () => {
    for (const extra of [
      '<meta name="robots" content="noindex,follow">',
      '<meta http-equiv="refresh" content="0">',
      render("/"),
    ]) {
      expect(() => generate(index, (path: string) => render(path) + extra)).toThrow();
    }
    expect(() => generate(index, () => "")).toThrow();
    expect(() => generate({ ...index, pages: [stable, stable] }, render)).toThrow();
    expect(generate({ ...index, channel: "preview" }, render)).not.toContain("/docs/");
  });
});
