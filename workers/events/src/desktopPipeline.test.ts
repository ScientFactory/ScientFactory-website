/// <reference types="node" />
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, it, vi } from "vitest";
import worker from "./index";
import { testDatabase } from "./sqlite.testSupport";

// Opt-in cross-repository qualification, not an implicit sibling-checkout dependency.
// Build the exact desktop candidate first; all traffic below stays on loopback/mock.
const desktopRoot = process.env.SCIENT_ANALYTICS_DESKTOP_ROOT;
it.skipIf(!desktopRoot)(
  "qualifies the built desktop worker through the gateway and real ledger",
  async () => {
    const root = resolve(desktopRoot!);
    const { createAnalyticsRuntime } = await import(
      /* @vite-ignore */ pathToFileURL(join(root, "packages/scient-analytics/src/runtime.ts")).href
    );
    const fixture = mkdtempSync(join(tmpdir(), "scient-pipeline-proof-"));
    const store = testDatabase();
    const uploads: { token: string; body: string }[] = [];
    const env = {
      ANALYTICS_DB: store.database,
      DESKTOP_INGESTION_ENABLED: "true",
      IDENTITY_ANALYTICS_ENABLED: "true",
      ANALYTICS_INGESTION_RATE_LIMITER: { limit: async () => ({ success: true }) },
    };
    const server = createServer((request, response) => {
      void (async () => {
        const chunks: Buffer[] = [];
        for await (const chunk of request) chunks.push(Buffer.from(chunk));
        const body = Buffer.concat(chunks).toString("utf8");
        const token = String(request.headers["x-scient-installation-token"] ?? "");
        if (request.url === "/v1/events") uploads.push({ token, body });
        const result = await worker.fetch!(
          new Request(`http://127.0.0.1${request.url}`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-Scient-Installation-Token": token },
            body,
          }) as Request<unknown, IncomingRequestCfProperties>,
          env,
        );
        response.writeHead(result.status, { "Content-Type": "application/json" });
        response.end(await result.text());
      })().catch(() => {
        response.writeHead(500);
        response.end();
      });
    });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("No fixture port");
    const endpoint = `http://127.0.0.1:${address.port}/v1/events`;
    const options = {
      enabled: true,
      outboxPath: join(fixture, "outbox.sqlite"),
      endpoint,
      workerUrl: pathToFileURL(join(root, "apps/server/dist/analytics-worker.mjs")),
      appVersion: "0.6.8",
      buildChannel: "development",
    };
    const runtime = createAnalyticsRuntime(options);
    const originalFetch = globalThis.fetch;
    try {
      runtime.record("provider.turn.sent", {
        provider: "codex",
        model: "/private/PRIVATE-MODEL",
        prompt: "PRIVATE-CONTENT",
      });
      for (const provider of ["scient", "omp", "muse", "acpRegistry"]) {
        runtime.record("provider.turn.sent", { provider, prompt: "PRIVATE-CONTENT" });
        runtime.record("provider.installation.observed", { provider, installed: true });
      }
      runtime.record("scient.operation.completed", {
        operationKind: "pdf-export",
        durationMs: 1234,
      });
      runtime.record("provider.lifecycle.completed", {
        provider: "codex",
        action: "install",
        source: "scient_managed",
      });
      runtime.record("scient.operation.skipped", {
        operationKind: "source-import",
        trigger: "user",
        title: "PRIVATE-SOURCE",
      });
      runtime.record("provider.turn.usage", {
        provider: "codex",
        model: "/private/PRIVATE-MODEL",
        terminalStatus: "completed",
        usageStatus: "complete",
        inputTokens: 12345,
        outputTokens: 678,
        cachedInputTokens: 200,
        createdBy: "user",
        creationSource: "web",
        scheduled: false,
        subagent: false,
      });
      runtime.record("feature.viewed", { feature: "latex-visual", path: "PRIVATE-DOCUMENT" });
      const ownerId = "a".repeat(64);
      runtime.record("server.boot.heartbeat", { threadCount: 84, projectCount: 6 });
      runtime.record("install.owner_observed", {
        ownerSource: "openai",
        ownerId,
        observedBy: "server",
      });
      runtime.record("install.owner_observed", {
        ownerSource: "openai",
        ownerId: "user-PRIVATE-ACCOUNT",
        observedBy: "server",
      });
      runtime.record("client.turn.requested", {
        surface: "desktop",
        clientOs: "macOS",
        clientBrowser: "https://PRIVATE-BROWSER.example",
      });
      runtime.record("feature.used", {
        feature: "checkpoint.rollback",
        variant: "with_files",
        surface: "desktop",
      });
      runtime.record("mcp.tool.invoked", {
        tool: "delegate_task",
        callerProvider: "codex",
        outcome: "ok",
        durationMs: 40,
        prompt: "PRIVATE-CONTENT",
      });
      runtime.record("mcp.delegated_task.finished", {
        status: "completed",
        callerProvider: "codex",
        targetProvider: "claudeAgent",
        durationSeconds: 90,
        parentRef: "0123456789abcdef",
        taskRef: "1234567890abcdef",
      });
      for (const outcome of ["started", "completed", "failed"] as const) {
        runtime.record(`scient.operation.${outcome}`, {
          operationKind: "latex-visual-edit",
          trigger: "user",
          durationMs: 1234,
          failureClass: "unknown",
          source: "PRIVATE-CONTENT",
          documentId: "/Users/someone/PRIVATE-DOCUMENT.tex",
          revision: "C:\\Users\\someone\\PRIVATE-REVISION",
          error: "PRIVATE-ERROR",
        });
      }
      // Like T3, events and fields without a Scient normalizer arrive as recorded.
      runtime.record("provider.request.completed", {
        provider: "codex",
        serviceTier: "fast",
        inputTokens: 900,
        prompt: "PRIVATE-CONTENT",
      });
      runtime.record("feature.used", { feature: "overleaf.sync", outcome: "ok", durationMs: 900 });
      runtime.record("install.account_observed", {
        provider: "codex",
        email: "synthetic@scient.test",
        plan: "Pro",
      });
      runtime.record("install.profile_observed", {
        workKinds: "scientific",
        field: "biology",
        role: "researcher",
      });
      runtime.record("install.owner_observed", {
        ownerSource: "device",
        ownerId: "b".repeat(64),
        observedBy: "server",
      });
      runtime.record("work.observed", {
        signal: "dictation",
        step: "accepted",
        edit: "minor",
        clientOs: "Windows",
        engineClass: "local-whisper",
        clips: 2,
        mixedTyping: true,
        transcript: "PRIVATE-DETAIL",
        audioBase64: "PRIVATE-DETAIL",
        deviceName: "PRIVATE-DETAIL",
      });
      runtime.record("work.observed", {
        signal: "experience",
        step: "switch_ready",
        elapsedMs: 410,
        route: "linked",
      });
      runtime.record("work.observed", {
        signal: "checkpoint",
        completed: 1,
        cancelled: 0,
        failed: 0,
        interrupted: 0,
      });
      runtime.record("work.observed", {
        signal: "speech",
        step: "inference",
        backend: "cpu",
        modelSize: "medium",
        loadMs: 94,
        inferenceMs: 820,
        modelId: "PRIVATE-MODEL",
      });
      runtime.record("work.observed", {
        signal: "machine",
        step: "sample",
        memoryTier: "le16",
        load: "busy",
        available: "low",
        machineName: "PRIVATE-DEVICE",
      });
      runtime.record("work.observed", {
        signal: "terminal",
        localOrdinal: 1,
        runRef: "0123456789abcdef",
        workOrigin: "direct",
        result: "completed",
        children: 2,
        pending: 1,
        unsuccessful: 0,
        firstProgressMs: 575,
        internalNote: "PRIVATE-DETAIL",
      });
      runtime.record("work.observed", {
        signal: "drained",
        runRef: "0123456789abcdef",
        pending: 0,
        unsuccessful: 1,
        elapsedMs: 1200,
      });
      runtime.record("work.observed", {
        signal: "event_loop_stall",
        delayMaxMs: 5200,
        rssMb: 512,
        databaseMb: 3072,
      });
      runtime.record("mcp.turn.summary", {
        tools: ["scient_compute_run"],
        toolCalls: [2],
        toolFailures: [1],
        toolRecovered: [1],
        calls: 2,
        failures: 1,
        recoveredFailures: 1,
      });
      expect(await runtime.flush()).toBe(37);
      // The current runtime records one delivery diagnostic after a successful upload.
      expect(await runtime.flush()).toBe(1);
      expect(
        store.sqlite
          .prepare("SELECT count(*) AS n FROM analytics_events WHERE event_name='app.diagnostics'")
          .get()!.n,
      ).toBe(1);
      expect(await runtime.pendingCount()).toBe(0);
      expect(store.sqlite.prepare("SELECT count(*) AS n FROM analytics_events").get()!.n).toBe(38);
      for (const upload of uploads) expect(upload.body).not.toContain("PRIVATE");
      expect(
        JSON.parse(
          String(
            store.sqlite
              .prepare(
                "SELECT properties_json FROM analytics_events WHERE event_name = 'provider.request.completed'",
              )
              .get()!.properties_json,
          ),
        ),
      ).toMatchObject({ provider: "codex", serviceTier: "fast", inputTokens: 900 });
      expect(
        store.sqlite.prepare("SELECT email FROM analytics_installation_accounts").get()!.email,
      ).toBe("synthetic@scient.test");
      expect(
        store.sqlite.prepare("SELECT count(*) AS n FROM analytics_installation_profiles").get()!.n,
      ).toBe(1);
      expect(
        store.sqlite.prepare("SELECT count(*) AS n FROM analytics_installation_devices").get()!.n,
      ).toBe(1);
      // Parsed JSON is untyped, as the exported PostHog batch was before.
      const stored: { batch: any[] } = {
        batch: store.sqlite
          .prepare(
            `SELECT event_name AS event, properties_json FROM analytics_events
             WHERE event_name NOT IN ('install.account_observed', 'install.profile_observed')
               AND privacy_level <> 'diagnostic'`,
          )
          .all()
          .map((row) => ({
            event: String(row.event),
            properties: JSON.parse(String(row.properties_json)),
          })),
      };
      expect(
        stored.batch.find((event: { event: string }) => event.event === "install.owner_observed")
          .properties,
      ).toMatchObject({ ownerSource: "openai", ownerId, observedBy: "server" });
      expect(
        stored.batch.find((event: { event: string }) => event.event === "provider.turn.usage")
          .properties,
      ).toMatchObject({ createdBy: "user", creationSource: "web", scheduled: false });
      expect(
        stored.batch.find((row) => row.event === "mcp.delegated_task.finished").properties,
      ).toMatchObject({
        parentRef: "0123456789abcdef",
        taskRef: "1234567890abcdef",
      });
      const work = stored.batch
        .filter((row) => row.event === "work.observed")
        .map((row) => row.properties);
      expect(work).toHaveLength(8);
      expect(work).toContainEqual(
        expect.objectContaining({
          signal: "checkpoint",
          completed: 1,
          cancelled: 0,
        }),
      );
      expect(work).toContainEqual(
        expect.objectContaining({
          signal: "speech",
          backend: "cpu",
          inferenceMs: 820,
        }),
      );
      expect(work).toContainEqual(
        expect.objectContaining({
          signal: "machine",
          memoryTier: "le16",
          available: "low",
        }),
      );
      expect(work).toContainEqual(
        expect.objectContaining({
          signal: "dictation",
          step: "accepted",
          edit: "minor",
          clips: 2,
          clientOs: "Windows",
        }),
      );
      expect(work).toContainEqual(
        expect.objectContaining({
          signal: "experience",
          step: "switch_ready",
          route: "linked",
          elapsedMs: 410,
        }),
      );
      expect(work).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            signal: "terminal",
            localOrdinal: 1,
            runRef: "0123456789abcdef",
            pending: 1,
            firstProgressMs: 575,
          }),
          expect.objectContaining({
            signal: "drained",
            runRef: "0123456789abcdef",
            unsuccessful: 1,
          }),
          expect.objectContaining({
            signal: "event_loop_stall",
            delayMaxMs: 5200,
            databaseMb: 3072,
          }),
        ]),
      );
      expect(JSON.stringify(work)).not.toContain("PRIVATE");
      expect(
        stored.batch.find((row) => row.event === "mcp.turn.summary").properties.toolRecovered,
      ).toEqual([1]);
      for (const provider of ["scient", "omp", "muse", "acpRegistry"]) {
        const events = stored.batch.filter(
          (event: { properties: { provider?: string } }) => event.properties.provider === provider,
        );
        expect(events.map((event: { event: string }) => event.event).sort()).toEqual([
          "provider.installation.observed",
          "provider.turn.sent",
        ]);
        expect(events[0].properties.contractRevision).toBe("12");
      }
      expect(
        stored.batch.find((event: { event: string }) => event.event === "feature.viewed")
          .properties,
      ).toMatchObject({ feature: "latex-visual", contractRevision: "12" });
      const visualOutcomes = stored.batch.filter(
        (event: { properties: { operationKind?: string } }) =>
          event.properties.operationKind === "latex-visual-edit",
      );
      expect(visualOutcomes).toHaveLength(3);
      for (const event of visualOutcomes)
        expect(event.properties).toMatchObject({
          trigger: "user",
          durationBucket: "1-5s",
          failureClass: "unknown",
          contractRevision: "12",
        });
      expect(
        stored.batch.find((event: { event: string }) => event.event === "provider.turn.usage")
          .properties,
      ).toMatchObject({
        provider: "codex",
        modelKey: "other",
        usageStatus: "complete",
        inputTokens: 12345,
        outputTokens: 678,
        cachedInputTokens: 200,
      });
      expect(
        stored.batch.find(
          (event: { event: string }) => event.event === "provider.lifecycle.completed",
        ).properties,
      ).toMatchObject({ runtimeSource: "scient_managed" });
      expect(
        store.sqlite
          .prepare(
            "SELECT source FROM analytics_events WHERE event_name='provider.lifecycle.completed'",
          )
          .get()!.source,
      ).toBe("desktop");
      expect(
        stored.batch.find((event: { event: string }) => event.event === "scient.operation.skipped")
          .properties,
      ).toMatchObject({ operationKind: "source-import", trigger: "user" });
      // Desktop now resolves availability at startup instead of changing consent in place.
      await runtime.close();
      const disabled = createAnalyticsRuntime({ ...options, enabled: false });
      expect(disabled.record("project.opened")).toBe(false);
      expect(await disabled.flush()).toBe(0);
      await disabled.close();
      // Exercise the gateway's deletion API against this test installation only.
      const installation = store.sqlite
        .prepare("SELECT distinct_id FROM analytics_events LIMIT 1")
        .get()!.distinct_id;
      const deletion = await originalFetch(new URL("/v1/installations/delete", endpoint), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Scient-Installation-Token": uploads[0]!.token,
        },
        body: JSON.stringify({ schema_version: 1, installation_id: installation }),
      });
      expect(deletion.status).toBe(202);
      expect(store.sqlite.prepare("SELECT count(*) AS n FROM analytics_events").get()!.n).toBe(0);
      expect(
        store.sqlite.prepare("SELECT posthog_state FROM analytics_deletion_requests").get()!
          .posthog_state,
      ).toBe("completed");
      // An acknowledged deletion must resist delayed uploads with the old credential.
      const replay = await originalFetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Scient-Installation-Token": uploads[0]!.token,
        },
        body: uploads[0]!.body,
      });
      expect(replay.status).toBe(403);
      await replay.body?.cancel();
    } finally {
      await runtime.close();
      server.closeAllConnections();
      await new Promise<void>((done) => server.close(() => done()));
      store.close();
      rmSync(fixture, { recursive: true, force: true });
      vi.unstubAllGlobals();
    }
  },
  15_000,
);
