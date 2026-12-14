import { readFileSync, writeFileSync, globSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parse } from "parse5";

const origin = "https://scientfactory.com";

// Deliberately publish only marketing routes and the pinned stable help manifest.
// A new public route needs an explicit decision before it becomes discoverable.
export const marketing = [
  "/",
  "/about/",
  "/mobile/",
  "/privacy/",
  "/terms/",
  "/legal/",
  "/support/",
  "/guides/literature-review/",
  "/guides/scientific-writing/",
  "/guides/data-analysis/",
];

export function sitemap(index, read) {
  const paths = [...marketing];
  if (index.channel === "stable") {
    for (const page of index.pages) {
      if (page.channel !== "stable") continue;
      if (!/^\/docs\/[a-z0-9-]+\/$/.test(page.url)) throw new Error("Unexpected help URL");
      paths.push(page.url);
    }
  }
  if (paths.length !== new Set(paths).size) throw new Error("Duplicate sitemap entry");
  const entries = paths.map((path) => {
    const doc = parse(read(path));
    const canonical = [];
    function check(node) {
      const attrs = Object.fromEntries((node.attrs ?? []).map((a) => [a.name, a.value]));
      if (node.tagName === "link" && attrs.rel === "canonical") canonical.push(attrs.href);
      if (
        node.tagName === "meta" &&
        (attrs["http-equiv"]?.toLowerCase() === "refresh" ||
          (/^(robots|googlebot)$/i.test(attrs.name) && /\b(noindex|none)\b/i.test(attrs.content)))
      ) {
        throw new Error("Redirect or noindex in sitemap: " + path);
      }
      for (const child of node.childNodes ?? []) check(child);
    }
    check(doc);
    if (canonical.length !== 1 || canonical[0] !== origin + path)
      throw new Error("Wrong canonical: " + path);
    return "  <url><loc>" + origin + path + "</loc></url>";
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries,
    "</urlset>",
    "",
  ].join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const index = JSON.parse(readFileSync("dist/docs/index.json", "utf8"));
  for (const file of globSync("**/index.html", { cwd: "dist" })) {
    const path = "/" + file.slice(0, -"index.html".length);
    if (!path.startsWith("/docs/") && path !== "/download/" && !marketing.includes(path))
      throw new Error("Classify new route in sitemap: " + path);
  }
  const xml = sitemap(index, (path) => readFileSync("dist" + path + "index.html", "utf8"));
  writeFileSync("dist/sitemap.xml", xml);
  console.log("Verified sitemap entries:", xml.match(/<loc>/g).length);
}
