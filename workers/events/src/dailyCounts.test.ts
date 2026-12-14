import { expect, it } from "vitest";
import { testDatabase } from "./sqlite.testSupport";

it("maintains daily desktop counts through backfill, retries, edits and deletion", () => {
  const insert = `INSERT OR IGNORE INTO analytics_events(event_id,source,identity_type,distinct_id,consent_level,privacy_level,occurred_at,event_name,properties_json)
 VALUES (?, 'desktop','desktop_installation','install-a','product','product','2026-11-01T01:00:00.000Z','scient.operation.completed',?)`;
  const props = JSON.stringify({
    contractRevision: "11",
    buildChannel: "beta",
    operationKind: "latex-build",
    ignored: "unrelated",
  });
  const store = testDatabase(undefined, {
    "0011_daily_counts.sql": (db) => db.prepare(insert).run("a", props),
  });
  const db = store.sqlite;
  const rows = () =>
    db.prepare("SELECT * FROM analytics_desktop_daily ORDER BY day,installation_id").all();
  try {
    expect(rows()).toMatchObject([{ day: "2026-11-01", installation_id: "install-a", n: 1 }]);
    expect(JSON.stringify(rows())).not.toContain("unrelated");
    db.prepare(insert).run("a", props);
    db.prepare(insert).run("b", props);
    expect(rows()).toMatchObject([{ n: 2 }]);
    db.exec(
      "UPDATE analytics_events SET distinct_id='install-b', consent_level='essential', occurred_at='2026-11-02T00:00:00.000Z' WHERE event_id='a'",
    );
    expect(rows()).toMatchObject([
      { n: 1 },
      { day: "2026-11-02", installation_id: "install-b", consent_level: "essential", n: 1 },
    ]);
    db.exec("UPDATE analytics_events SET source='website' WHERE event_id='a'");
    db.prepare(insert).run("c", "bad-json");
    expect(rows()).toHaveLength(2);
    db.exec("BEGIN; DELETE FROM analytics_events; ROLLBACK");
    expect(rows()).toHaveLength(2);
    db.exec("DELETE FROM analytics_events WHERE distinct_id='install-a'");
    expect(rows()).toEqual([]);
  } finally {
    store.close();
  }
});
