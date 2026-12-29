import { afterEach, expect, it } from "vitest";
import { testDatabase } from "./sqlite.testSupport";

const stores: ReturnType<typeof testDatabase>[] = [];
afterEach(() => {
  for (const store of stores.splice(0)) store.close();
});

function fixture() {
  const store = testDatabase();
  stores.push(store);
  const db = store.sqlite;
  db.exec(`
    INSERT INTO analytics_identities (identity_id,identity_type,canonical_id,consent_level,first_seen_at,last_seen_at)
      VALUES ('app','desktop_installation','app','product','2026-12-10T23:00:00.000Z','2026-12-11T00:02:00.000Z');
    INSERT INTO analytics_events (event_id,source,event_name,occurred_at,distinct_id,privacy_level,properties_json) VALUES
      ('get','website','download_clicked','2026-12-10T23:58:00.000Z','web','product','{"asset_key":"windowsX64","release_tag":"v0.6.9"}'),
      ('launch','desktop','app.session.started','2026-12-11T00:01:00.000Z','app','product','{"platform":"windows","appVersion":"0.6.9"}');
    INSERT INTO analytics_web_sightings(event_id,event_name,occurred_at,visitor_id,ip_address)
      VALUES ('get','download_clicked','2026-12-10T23:58:00.000Z','web','192.0.2.1');
    INSERT INTO analytics_installation_sightings(installation_id,day,ip_address,first_seen_at,last_seen_at)
      VALUES ('app','2026-12-11','192.0.2.1','2026-12-11T00:02:00.000Z','2026-12-11T00:02:00.000Z');
  `);
  const sql =
    "SELECT * FROM analytics_download_installation_candidates WHERE download_event_id='get'";
  return {
    db,
    query: () => db.prepare(sql).all(),
    plan: JSON.stringify(db.prepare("EXPLAIN QUERY PLAN " + sql).all()),
  };
}

it("uses an indexed first session across midnight without changing the rounded identity clock", () => {
  const { db, query, plan } = fixture();
  expect(query()).toMatchObject([
    {
      installation_first_seen_at: "2026-12-10T23:00:00.000Z",
      launched_at: "2026-12-11T00:01:00.000Z",
      compatibility: "platform_release",
    },
  ]);
  expect(plan).toContain("analytics_first_session");
  expect(plan).toContain("analytics_first_upload");
  db.exec("UPDATE analytics_events SET properties_json='{}' WHERE event_id='get'");
  expect(query()).toMatchObject([{ compatibility: "incomplete" }]);
});

it.each([
  "UPDATE analytics_events SET occurred_at='2026-12-11T23:58:00.001Z' WHERE event_id='launch'",
  "UPDATE analytics_events SET properties_json='{\"platform\":\"linux\"}' WHERE event_id='launch'",
  "UPDATE analytics_events SET properties_json='{\"appVersion\":\"0.6.9-beta.1\"}' WHERE event_id='launch'",
  "UPDATE analytics_events SET properties_json='{\"request_kind\":\"prefetch\"}' WHERE event_id='get'",
  "UPDATE analytics_identities SET first_seen_at='2026-12-10T23:57:00.000Z'",
  "INSERT INTO analytics_events(event_id,source,event_name,occurred_at,distinct_id,privacy_level,properties_json) VALUES ('earlier','desktop','app.session.started','2026-12-10T23:57:00.000Z','app','product','{}')",
  "INSERT INTO analytics_installation_sightings(installation_id,day,ip_address,first_seen_at,last_seen_at) VALUES ('app','2026-12-11','192.0.2.2','2026-12-11T00:01:59.000Z','2026-12-11T00:02:00.000Z')",
  "INSERT INTO analytics_deleted_installations VALUES ('app','x','request','now')",
])("rejects contradictory or expired evidence · %s", (sql) => {
  const { db, query } = fixture();
  db.exec(sql);
  expect(query()).toEqual([]);
});
