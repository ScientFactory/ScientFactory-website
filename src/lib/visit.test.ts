import { expect, it, beforeEach, afterEach, vi } from "vitest";
import { visitForPage, tagDownload } from "./visit";

const home = new URL(
  "https://scientfactory.com/?utm_source=reddit&utm_campaign=demo&private=value",
);
const docs = new URL("https://scientfactory.com/docs/");
beforeEach(() => {
  const store = new Map();
  vi.stubGlobal("sessionStorage", {
    getItem: store.get.bind(store),
    setItem: store.set.bind(store),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
});
it("carries an arrival to the download, drops stale fields and does not count reloads twice", () => {
  const ref = "https://www.reddit.com/post?secret=value";
  const first = visitForPage(home, ref, "navigate", 0);
  expect(first.isLandingPage).toBe(true);
  expect(visitForPage(home, ref, "reload", 1).isLandingPage).toBe(false);
  const next = visitForPage(docs, home.href, "navigate", 2);
  expect(next).toEqual({ ...first, isLandingPage: false });
  const link = tagDownload(
    new URL("/api/download/macX64?utm_medium=stale", docs),
    docs,
    next.visit,
  )!;
  expect(Object.fromEntries(new URL(link).searchParams)).toEqual({
    landing_path: "/",
    page: "/docs/",
    referrer_host: "www.reddit.com",
    utm_source: "reddit",
    utm_campaign: "demo",
  });
  expect(
    tagDownload(new URL("https://other.example/api/download/x"), docs, next.visit),
  ).toBeUndefined();
  expect(visitForPage(docs, "https://google.com/", "navigate", 3).visit).toEqual({
    landing_path: "/docs/",
    referrer_host: "google.com",
  });
  expect(visitForPage(docs, "", "navigate", 3 + 30 * 60 * 1000)).toEqual({
    visit: { landing_path: "/docs/" },
    isLandingPage: true,
  });
});
it("works without storage and ignores invalid labels", () => {
  vi.stubGlobal("sessionStorage", undefined);
  expect(
    visitForPage(
      new URL("?utm_source=me@example.com", docs),
      "https://www.scientfactory.com/",
      "navigate",
    ).visit,
  ).toEqual({ landing_path: "/docs/" });
});

it("keeps the original source across an internal navigation after a long read", () => {
  const first = visitForPage(docs, "https://reddit.com/", "navigate", 1);
  const next = visitForPage(new URL("/", docs), docs.href, "navigate", 31 * 60 * 1000);
  expect(next).toEqual({ ...first, isLandingPage: false });
});
