-- Keep each scheduled retention lookup independent of total event volume.
CREATE INDEX analytics_events_by_distinct ON analytics_events (distinct_id);
CREATE INDEX analytics_events_receipt_jd ON analytics_events (julianday(received_at));

-- Same predicate and expression as analyticsPeople.ts. An invalid timestamp
-- cannot expire the other clock or prevent a valid old clock from expiring.
CREATE INDEX analytics_events_diagnostic_expiry ON analytics_events (
  min(coalesce(julianday(occurred_at), 1e99),
      coalesce(julianday(received_at), 1e99))
) WHERE (privacy_level = 'diagnostic' OR event_name LIKE '%.failed'
  OR event_name = 'download_failed' OR CASE WHEN json_valid(properties_json)
  THEN COALESCE(json_extract(properties_json, '$.outcome') IN ('error', 'failed'), 0) ELSE 0 END);
