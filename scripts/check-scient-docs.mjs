import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parse } from "parse5";
import { hashMarkdown } from "./sync-scient-docs.mjs";

// Check the HTML Astro actually emitted. Heading slugs depend on the renderer.
export function checkDocs(root) {
  const read = (path) => readFileSync(resolve(root, path), "utf8");
  const index = JSON.parse(read("index.json"));
  const errors = [];
  const anchors = new Map();
  const links = [];

  for (const page of index.pages) {
    const ids = new Set();
    anchors.set(page.url, ids);
    const raw = read(`raw/${page.slug}.md`);
    if (hashMarkdown(raw) !== page.sha256) errors.push(`${page.slug}: raw Markdown mismatch`);
    const document = parse(read(`${page.slug}/index.html`));
    let headings = 0;
    function visit(node, article = false) {
      const inside = article || node.tagName === "article";
      if (inside && node.tagName === "h1") headings++;
      for (const { name, value } of node.attrs ?? []) {
        if (name === "id") ids.add(value);
        if (
          node.tagName === "a" &&
          name === "href" &&
          (value.startsWith("#") || value.startsWith("/docs/"))
        ) {
          links.push([page.url, value]);
        }
      }
      for (const child of node.childNodes ?? []) visit(child, inside);
    }
    visit(document);
    if (headings !== 1) errors.push(`${page.slug}: expected one article H1, got ${headings}`);
  }
  for (const [from, target] of links) {
    const { pathname, hash } = new URL(target, "https://scientfactory.com" + from);
    if (pathname.startsWith("/docs/raw/")) {
      if (index.pages.some((page) => page.rawUrl === pathname)) continue;
    }
    const ids = anchors.get(pathname);
    if (!ids || (hash && !ids.has(decodeURIComponent(hash.slice(1))))) {
      errors.push(`${from} → ${target}`);
    }
  }
  if (errors.length) throw new Error(errors.join("\n"));
  return index.pages.length;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  console.log(`Verified ${checkDocs("dist/docs")} rendered Help pages and their raw Markdown.`);
}
