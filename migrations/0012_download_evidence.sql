-- Some startup events deliberately report only the hour. Use the first
-- session for ordering, and the first upload for network evidence. Both
-- indexes are sparse or on small observation tables. No identity is linked.
CREATE INDEX analytics_first_session
  ON analytics_events (distinct_id, occurred_at, event_id)
  WHERE source = 'desktop' AND event_name = 'app.session.started';
CREATE INDEX analytics_first_upload
  ON analytics_installation_sightings (installation_id, first_seen_at);
CREATE INDEX analytics_web_download_time
  ON analytics_web_sightings (occurred_at)
  WHERE event_name = 'download_clicked';

DROP VIEW analytics_download_installation_candidates;
CREATE VIEW analytics_download_installation_candidates AS
SELECT
  'shared_ip_within_24h' AS evidence,
  web.event_id AS download_event_id,
  web.occurred_at AS downloaded_at,
  web.visitor_id,
  web.referrer_host,
  web.country,
  web.city,
  web.network_name,
  i.identity_id AS installation_id,
  i.first_seen_at AS installation_first_seen_at,
  launch.event_id AS launch_event_id,
  launch.occurred_at AS launched_at,
  s.first_seen_at AS uploaded_at,
  CASE WHEN json_extract(d.properties_json, '$.asset_key') IN ('macArm64','macX64','windowsX64','linuxX64')
         AND json_extract(launch.properties_json, '$.platform') IS NOT NULL
         AND nullif(json_extract(d.properties_json, '$.release_tag'), '') IS NOT NULL
         AND nullif(json_extract(launch.properties_json, '$.appVersion'), '') IS NOT NULL
       THEN 'platform_release' ELSE 'incomplete' END AS compatibility
FROM analytics_web_sightings AS web
JOIN analytics_events AS d ON d.event_id = web.event_id AND d.source = 'website'
  AND d.event_name = 'download_clicked' AND d.occurred_at = web.occurred_at
JOIN analytics_installation_sightings AS s ON s.ip_address = web.ip_address
  AND s.day BETWEEN substr(web.occurred_at,1,10) AND date(web.occurred_at,'+1 day')
JOIN analytics_identities AS i ON i.identity_id = s.installation_id AND i.identity_type = 'desktop_installation'
JOIN analytics_events AS launch ON launch.event_id = (
  SELECT e.event_id FROM analytics_events e INDEXED BY analytics_first_session
  WHERE e.distinct_id = s.installation_id AND e.source = 'desktop' AND e.event_name = 'app.session.started'
  ORDER BY e.occurred_at, e.event_id LIMIT 1
)
WHERE web.event_name = 'download_clicked'
  AND coalesce(json_extract(d.properties_json,'$.request_kind'), '') <> 'prefetch'
  AND NOT EXISTS (SELECT 1 FROM analytics_deleted_installations WHERE installation_id = i.identity_id)
  AND s.first_seen_at = (SELECT min(first_seen_at) FROM analytics_installation_sightings
                         WHERE installation_id = s.installation_id)
  AND julianday(s.first_seen_at) BETWEEN julianday(web.occurred_at) AND julianday(web.occurred_at,'+1 day')
  AND julianday(launch.occurred_at) BETWEEN julianday(web.occurred_at) AND julianday(web.occurred_at,'+1 day')
  -- Allow a clock rounded to this hour, never a previously active identity.
  AND (julianday(i.first_seen_at) >= julianday(web.occurred_at)
       OR julianday(i.first_seen_at) = julianday(strftime('%Y-%m-%dT%H:00:00Z',web.occurred_at)))
  AND coalesce(CASE json_extract(d.properties_json,'$.asset_key')
    WHEN 'macArm64' THEN 'macos' WHEN 'macX64' THEN 'macos'
    WHEN 'windowsX64' THEN 'windows' WHEN 'linuxX64' THEN 'linux' END
    = json_extract(launch.properties_json,'$.platform'), 1)
  AND coalesce(ltrim(nullif(json_extract(d.properties_json,'$.release_tag'),''),'v')
    = nullif(json_extract(launch.properties_json,'$.appVersion'),''), 1);
