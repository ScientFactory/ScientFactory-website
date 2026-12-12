-- Exact counts of retained desktop records. Share one projection between the
-- backfill and subsequent changes. Only group by the three event properties
-- needed here. The source timestamps use canonical UTC ISO format.
CREATE VIEW analytics_desktop_count_keys AS
SELECT rowid AS event_row, substr(occurred_at, 1, 10) AS day, distinct_id AS installation_id,
  event_name, consent_level,
  CASE WHEN json_valid(properties_json) THEN json_object(
    'contractRevision', CAST(json_extract(properties_json, '$.contractRevision') AS INTEGER),
    'buildChannel', json_extract(properties_json, '$.buildChannel'),
    'operationKind', CASE WHEN event_name = 'scient.operation.completed'
      THEN json_extract(properties_json, '$.operationKind') END
  ) ELSE '{}' END AS dimensions
FROM analytics_events
WHERE source = 'desktop' AND identity_type = 'desktop_installation';

CREATE TABLE analytics_desktop_daily (
  day TEXT NOT NULL,
  installation_id TEXT NOT NULL,
  event_name TEXT NOT NULL,
  consent_level TEXT NOT NULL,
  dimensions TEXT NOT NULL,
  n INTEGER NOT NULL CHECK (n > 0),
  PRIMARY KEY (day, installation_id, event_name, consent_level, dimensions)
) WITHOUT ROWID;

INSERT INTO analytics_desktop_daily
SELECT day, installation_id, event_name, consent_level, dimensions, count(*)
FROM analytics_desktop_count_keys GROUP BY 1, 2, 3, 4, 5;

CREATE TRIGGER analytics_desktop_daily_insert
AFTER INSERT ON analytics_events
WHEN NEW.source = 'desktop' AND NEW.identity_type = 'desktop_installation'
BEGIN
  INSERT INTO analytics_desktop_daily
  SELECT day, installation_id, event_name, consent_level, dimensions, 1
  FROM analytics_desktop_count_keys WHERE event_row = NEW.rowid
  ON CONFLICT(day, installation_id, event_name, consent_level, dimensions)
  DO UPDATE SET n = n + 1;
END;

CREATE TRIGGER analytics_desktop_daily_delete
BEFORE DELETE ON analytics_events
WHEN OLD.source = 'desktop' AND OLD.identity_type = 'desktop_installation'
BEGIN
  DELETE FROM analytics_desktop_daily
  WHERE n = 1 AND (day, installation_id, event_name, consent_level, dimensions) = (
    SELECT day, installation_id, event_name, consent_level, dimensions
    FROM analytics_desktop_count_keys WHERE event_row = OLD.rowid
  );
  UPDATE analytics_desktop_daily SET n = n - 1
  WHERE (day, installation_id, event_name, consent_level, dimensions) = (
    SELECT day, installation_id, event_name, consent_level, dimensions
    FROM analytics_desktop_count_keys WHERE event_row = OLD.rowid
  );
END;

CREATE TRIGGER analytics_desktop_daily_before_update
BEFORE UPDATE OF source, identity_type, occurred_at, distinct_id, event_name, consent_level, properties_json ON analytics_events
WHEN OLD.source = 'desktop' AND OLD.identity_type = 'desktop_installation'
BEGIN
  DELETE FROM analytics_desktop_daily
  WHERE n = 1 AND (day, installation_id, event_name, consent_level, dimensions) = (
    SELECT day, installation_id, event_name, consent_level, dimensions
    FROM analytics_desktop_count_keys WHERE event_row = OLD.rowid
  );
  UPDATE analytics_desktop_daily SET n = n - 1
  WHERE (day, installation_id, event_name, consent_level, dimensions) = (
    SELECT day, installation_id, event_name, consent_level, dimensions
    FROM analytics_desktop_count_keys WHERE event_row = OLD.rowid
  );
END;

CREATE TRIGGER analytics_desktop_daily_after_update
AFTER UPDATE OF source, identity_type, occurred_at, distinct_id, event_name, consent_level, properties_json ON analytics_events
WHEN NEW.source = 'desktop' AND NEW.identity_type = 'desktop_installation'
BEGIN
  INSERT INTO analytics_desktop_daily
  SELECT day, installation_id, event_name, consent_level, dimensions, 1
  FROM analytics_desktop_count_keys WHERE event_row = NEW.rowid
  ON CONFLICT(day, installation_id, event_name, consent_level, dimensions)
  DO UPDATE SET n = n + 1;
END;
