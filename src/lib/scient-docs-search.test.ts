import { expect, it } from "vitest";
import manifest from "../../docs/scient-docs-manifest.json";
import { indexPages, searchPages } from "./scient-docs-search";

const pages = indexPages(
  manifest.pages.map((page) => ({ ...page, url: "/docs/" + page.slug + "/" })),
);

it.each([
  ["connectors", "extensions"],
  ["agent access", "extensions"],
  ["schedule task", "project-settings"],
  ["gate script", "project-settings"],
  ["zotero", "sources"],
  ["overleaf", "overleaf"],
  ["api keys", "accounts"],
  ["mobile notifications", "mobile-notifications"],
  ["study", "getting-started"],
])("finds %s without the full index", (query, slug) => {
  expect(searchPages(pages, query)[0]?.url).toBe(`/docs/${slug}/`);
});

it("matches full text across fields, ignoring accents and hyphens", () => {
  const index = indexPages(
    [{ title: "Résumé", summary: "A guide", url: "/example" }],
    new Map([["/example", "full-text query"]]),
  );
  expect(searchPages(index, "resume full text")).toHaveLength(1);
  expect(searchPages(index, "resume unknown")).toHaveLength(0);
  expect(searchPages(index, " ")).toHaveLength(0);
});

it("ranks an exact command above scattered matches in a title and body", () => {
  const index = indexPages(
    [
      { title: "Accounts", summary: "Sign in", url: "/accounts" },
      { title: "Secrets", summary: "Use a password manager", url: "/secrets" },
    ],
    new Map([
      ["/accounts", "Open the list of accounts"],
      ["/secrets", "Run op account list"],
    ]),
  );
  expect(searchPages(index, "op account list")[0]?.url).toBe("/secrets");
});
