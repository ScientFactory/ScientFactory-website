import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { onRequestGet, onRequestHead } from "./[asset]";

const releaseFixture = {
  tag_name: "v0.5.7",
  name: "Scient v0.5.7",
  html_url: "https://github.com/ScientFactory/scient-desktop/releases/tag/v0.5.7",
  published_at: "2026-07-20T00:00:00Z",
  prerelease: false,
  assets: [
    {
      name: "Scient-0.5.7-arm64.dmg",
      browser_download_url:
        "https://github.com/ScientFactory/scient-desktop/releases/download/v0.5.7/Scient-0.5.7-arm64.dmg",
      content_type: "application/x-apple-diskimage",
      size: 125_000_000,
    },
  ],
};

const handoffFixture = {
  schemaVersion: 1,
  product: "Scient",
  version: "0.5.7",
  tag: "v0.5.7",
  source: {
    repository: "ScientFactory/scient-desktop-next",
    commit: "a".repeat(40),
    tree: "b".repeat(40),
  },
  assets: [
    {
      name: "Scient-0.5.7-arm64.dmg",
      size: 125_000_000,
      sha256: "c".repeat(64),
    },
    { name: "Scient-0.5.7-x64.dmg", size: 129_000_000, sha256: "d".repeat(64) },
    { name: "Scient-0.5.7-x64.exe", size: 98_000_000, sha256: "e".repeat(64) },
    {
      name: "Scient-0.5.7-x86_64.AppImage",
      size: 112_000_000,
      sha256: "f".repeat(64),
    },
  ],
};

function handoffResponse(value: unknown = handoffFixture): Response {
  return Response.json(value, {
    headers: { "Last-Modified": "Mon, 20 Jul 2026 00:00:00 GMT" },
  });
}

function createDatabase(run = vi.fn().mockResolvedValue({ success: true })) {
  const bind = vi.fn((..._values: unknown[]) => ({ run }));
  const prepare = vi.fn(() => ({ bind }));
  const batch = vi.fn(async (statements: ReadonlyArray<{ run?: () => Promise<unknown> }>) => {
    await Promise.all(statements.map((statement) => statement.run?.()));
    return [];
  });
  return { database: { prepare, batch } as unknown as D1Database, prepare, bind, run, batch };
}

function createContext(
  asset = "macArm64",
  database = createDatabase().database,
): Parameters<typeof onRequestGet>[0] & { waitUntil: ReturnType<typeof vi.fn> } {
  return {
    request: new Request(`https://scientfactory.com/api/download/${asset}`),
    env: { DOWNLOAD_DB: database },
    params: { asset },
    data: undefined,
    functionPath: "api/download/[asset]",
    next: vi.fn(),
    waitUntil: vi.fn(),
    passThroughOnException: vi.fn(),
  } as unknown as Parameters<typeof onRequestGet>[0] & { waitUntil: ReturnType<typeof vi.fn> };
}

async function flushWaitUntil(context: ReturnType<typeof createContext>): Promise<void> {
  await Promise.all(context.waitUntil.mock.calls.map(([promise]) => promise));
}

beforeEach(() => {
  vi.stubGlobal("caches", {
    default: {
      match: vi.fn().mockResolvedValue(undefined),
      put: vi.fn().mockResolvedValue(undefined),
      delete: vi.fn().mockResolvedValue(true),
    },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("tracked download redirect", () => {
  it("records a click and redirects to the official installer", async () => {
    const db = createDatabase();
    const context = createContext("macArm64", db.database);
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(handoffResponse()));

    const response = await onRequestGet(context);

    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe(releaseFixture.assets[0]?.browser_download_url);
    expect(context.waitUntil).toHaveBeenCalledTimes(2);
    await flushWaitUntil(context);
    expect(db.bind).toHaveBeenCalledWith(
      expect.any(String),
      "download_clicked",
      "product",
      expect.any(String),
      expect.stringMatching(/^web-event:/),
      JSON.stringify({
        page_path: "/download",
        asset_key: "macArm64",
        request_kind: "unknown",
        release_tag: "v0.5.7",
        asset_name: "Scient-0.5.7-arm64.dmg",
        destination_host: "github.com",
        destination_path:
          "/ScientFactory/scient-desktop/releases/download/v0.5.7/Scient-0.5.7-arm64.dmg",
      }),
      "event",
      expect.stringMatching(/^web-event:/),
      null,
      "essential",
    );
  });

  it("records the page and the visit's source that the site's download link carries", async () => {
    const db = createDatabase();
    const context = createContext("macArm64", db.database);
    (context as { request: Request }).request = new Request(
      "https://scientfactory.com/api/download/macArm64?page=/docs/install&referrer_host=news.ycombinator.com&utm_source=hn&utm_campaign=launch&landing_path=/",
    );
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(handoffResponse()));

    const response = await onRequestGet(context);

    expect(response.headers.get("Location")).toBe(releaseFixture.assets[0]?.browser_download_url);
    await flushWaitUntil(context);
    const click = db.bind.mock.calls.find((call) => call[1] === "download_clicked");
    expect(JSON.parse(String(click?.[5]))).toMatchObject({
      request_kind: "site_context",
      page_path: "/docs/install",
      referrer_host: "news.ycombinator.com",
      utm_source: "hn",
      utm_campaign: "launch",
      landing_path: "/",
    });
  });

  it("names the other site when its own link starts the download", async () => {
    const db = createDatabase();
    const context = createContext("macArm64", db.database);
    (context as { request: Request }).request = new Request(
      "https://scientfactory.com/api/download/macArm64",
      {
        headers: {
          Referer: "https://www.reddit.com/r/science/comments/abc",
          "Sec-Fetch-User": "?1",
        },
      },
    );
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(handoffResponse()));

    await onRequestGet(context);
    await flushWaitUntil(context);
    const click = db.bind.mock.calls.find((call) => call[1] === "download_clicked");
    expect(JSON.parse(String(click?.[5]))).toMatchObject({
      page_path: "/download",
      request_kind: "external",
      referrer_host: "reddit.com",
    });
  });

  it.each([
    ["?page=/docs&landing_path=/", "same-origin", "", "site_activation"],
    ["?page=/docs&landing_path=/", "cross-site", "", "site_context"],
    ["?page=/docs&landing_path=/", "same-origin", "prefetch;prerender", "prefetch"],
    ["", "none", "", "navigation"],
  ])("classifies %s %s %s without retaining fetch headers", async (query, site, purpose, kind) => {
    const db = createDatabase();
    const context = createContext("macArm64", db.database);
    (context as { request: Request }).request = new Request(
      "https://scientfactory.com/api/download/macArm64" + query,
      {
        headers: {
          "Sec-Fetch-User": "?1",
          "Sec-Fetch-Site": site,
          "Sec-Purpose": purpose,
          "User-Agent": "private-agent",
        },
      },
    );
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(handoffResponse()));
    const response = await onRequestGet(context);
    await flushWaitUntil(context);
    expect(response.status).toBe(302);
    const properties = String(
      db.bind.mock.calls.find((call) => call[1] === "download_clicked")?.[5],
    );
    expect(JSON.parse(properties)).toMatchObject({ request_kind: kind });
    expect(properties).not.toMatch(/private-agent|Sec-Fetch|same-origin|cross-site|prerender/);
  });

  it("does not let a database failure block a valid redirect", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const db = createDatabase(vi.fn().mockRejectedValue(new Error("database unavailable")));
    const context = createContext("macArm64", db.database);
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(handoffResponse()));

    const response = await onRequestGet(context);

    expect(response.status).toBe(302);
    await flushWaitUntil(context);
  });

  it("sends a visitor to the release page and records why when resolution fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const db = createDatabase();
    const context = createContext("macArm64", db.database);
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 429 })),
    );

    const response = await onRequestGet(context);

    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe(
      "https://github.com/ScientFactory/scient-desktop/releases/latest",
    );
    await flushWaitUntil(context);
    const failure = db.bind.mock.calls.find((call) => call[1] === "download_failed");
    expect(failure?.[2]).toBe("diagnostic");
    expect(JSON.parse(String(failure?.[5]))).toEqual({
      page_path: "/download",
      asset_key: "macArm64",
      request_kind: "unknown",
      failure_stage: "release_fetch",
      failure_reason: "upstream_unavailable",
      upstream_status: 429,
      upstream_elapsed_ms: expect.any(Number),
      upstream_attempts: 1,
      fallback: "release_page",
    });
  });

  it("redirects to ScientFactory's mirrored installer when the mirror is current", async () => {
    const db = createDatabase();
    const context = createContext("linuxX64", db.database);
    const pointer = JSON.stringify({
      schemaVersion: 1,
      handoff: handoffFixture,
      publishedAt: null,
      mirroredAt: new Date().toISOString(),
      checkedAt: new Date().toISOString(),
    });
    Object.assign(context.env, {
      DESKTOP_DOWNLOADS: { get: async () => ({ size: pointer.length, text: async () => pointer }) },
    });
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);

    const response = await onRequestGet(context);

    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe(
      "https://downloads.scientfactory.com/scient-desktop/v0.5.7/Scient-0.5.7-x86_64.AppImage",
    );
    expect(fetchMock).not.toHaveBeenCalled();
    await flushWaitUntil(context);
    const click = db.bind.mock.calls.find((call) => call[1] === "download_clicked");
    expect(JSON.parse(String(click?.[5]))).toMatchObject({
      destination_host: "downloads.scientfactory.com",
      destination_path: "/scient-desktop/v0.5.7/Scient-0.5.7-x86_64.AppImage",
    });
  });

  it("rejects unknown asset keys before contacting GitHub", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);

    const response = await onRequestGet(createContext("unknown"));

    expect(response.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("supports an untracked HEAD verification", async () => {
    const context = createContext();
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(handoffResponse()));

    const response = await onRequestHead(context);

    expect(response.status).toBe(302);
    expect(context.waitUntil).toHaveBeenCalledTimes(1);
  });

  it("accepts a final-repository source in a transitional handoff", async () => {
    const context = createContext();
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(
        handoffResponse({
          ...handoffFixture,
          source: { ...handoffFixture.source, repository: "ScientFactory/scient-desktop" },
        }),
      ),
    );

    const response = await onRequestHead(context);

    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe(releaseFixture.assets[0]?.browser_download_url);
    expect(context.waitUntil).toHaveBeenCalledTimes(1);
  });
});
