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
  "/scient/",
  "/mobile/",
  "/privacy/",
  "/terms/",
  "/legal/",
  "/support/",
  "/guides/",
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
  checkDiscovery(index, (file) => readFileSync("dist" + file, "utf8"));
  const xml = sitemap(index, (path) => readFileSync("dist" + path + "index.html", "utf8"));
  writeFileSync("dist/sitemap.xml", xml);
  console.log("Verified sitemap entries:", xml.match(/<loc>/g).length);
}

// Verify what a reader without JavaScript can reach. Fail before deploying a
// broken example link or a homepage with a stale product identity.
function checkDiscovery(index, read) {
  const published = new Set([...marketing, ...index.pages.map((p) => p.url)]);
  const links = new Set();
  let identity;
  function visit(node) {
    const attrs = Object.fromEntries((node.attrs ?? []).map((a) => [a.name, a.value]));
    if (node.tagName === "script" && attrs.type === "application/ld+json")
      identity = JSON.parse(node.childNodes[0].value);
    if (node.tagName === "a" || node.tagName === "img") {
      const href = attrs.href ?? attrs.src;
      if (
        href?.startsWith("/docs/") ||
        href?.startsWith("/guides/") ||
        href?.startsWith("/scient/") ||
        href?.startsWith("/about/")
      ) {
        const [path, anchor] = href.split("#");
        if (!published.has(path)) throw new Error("Missing destination: " + href);
        if (anchor && !read(path + "index.html").includes('id="' + anchor + '"'))
          throw new Error("Missing anchor: " + href);
        links.add(path);
      }
      if (href?.startsWith("/examples/")) read(href);
    }
    for (const child of node.childNodes ?? []) visit(child);
  }
  visit(parse(read("/index.html")));
  const graph = identity?.["@graph"];
  const app = graph?.find((item) => item["@type"] === "SoftwareApplication");
  const org = graph?.find((item) => item["@type"] === "Organization");
  if (
    app?.name !== "Scient" ||
    org?.name !== "ScientFactory" ||
    !org["@id"] ||
    app.publisher?.["@id"] !== org["@id"] ||
    !graph.some((item) => item["@type"] === "WebSite" && item.url === origin + "/")
  )
    throw new Error("Missing Scient product or publisher identity");
  const guides = marketing.filter((p) => p.startsWith("/guides/"));
  for (const path of guides) {
    if (!links.has(path)) throw new Error("Guide not linked from home: " + path);
  }
  for (const path of ["/scient/", "/about/", ...guides]) {
    if (!links.has(path)) throw new Error("Missing product link: " + path);
    visit(parse(read(path + "index.html")));
  }
  for (const match of read("/llms.txt").matchAll(/\(https:\/\/scientfactory\.com([^#)]+)/g)) {
    if (!published.has(match[1]) && match[1] !== "/docs/index.json")
      throw new Error("Unknown overview link: " + match[1]);
  }
}
