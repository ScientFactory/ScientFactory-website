// A visit is local to one tab. Never add an identifier or copy arbitrary
// stored fields into a download URL.
export interface VisitSource {
  readonly referrer_host?: string;
  readonly utm_source?: string;
  readonly utm_medium?: string;
  readonly utm_campaign?: string;
  readonly landing_path: string;
}
const key = "scientfactory:visit-source:v2";
const maxIdle = 30 * 60 * 1000;
const site = (host: string) => host.toLowerCase().replace(/^www\./, "");

function source(page: URL, referrer: string): VisitSource {
  const result: Record<string, string> = {};
  for (const name of ["utm_source", "utm_medium", "utm_campaign"]) {
    const value = page.searchParams.get(name)?.trim();
    if (value && /^[\p{L}\p{N} ._+\-|:]{1,100}$/u.test(value)) result[name] = value;
  }
  try {
    const host = referrer && new URL(referrer).hostname;
    if (host && site(host) !== site(page.hostname)) result.referrer_host = host;
  } catch {
    // Omit unreadable referrers.
  }
  return { ...result, landing_path: page.pathname };
}

function readVisit(page: URL, now: number, referrer: string): VisitSource | undefined {
  try {
    const stored = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (!stored || !Number.isFinite(stored.at) || stored.at > now) return;
    // An internal navigation after a long read continues the original visit.
    if (
      now - stored.at >= maxIdle &&
      (!referrer || site(new URL(referrer).hostname) !== site(page.hostname))
    )
      return;
    const { landing_path, referrer_host } = stored.visit;
    if (typeof landing_path !== "string" || !landing_path.startsWith("/")) return;
    const landing = new URL(landing_path, page);
    if (landing.origin !== page.origin || landing.search || landing.hash) return;
    for (const name of ["utm_source", "utm_medium", "utm_campaign"]) {
      if (typeof stored.visit[name] === "string")
        landing.searchParams.set(name, stored.visit[name]);
    }
    return source(landing, typeof referrer_host === "string" ? "https://" + referrer_host : "");
  } catch {
    return;
  }
}

export function visitForPage(
  page: URL,
  referrer: string,
  navigation: string | undefined,
  now = Date.now(),
) {
  const earlier = readVisit(page, now, referrer);
  const arrival = source(page, referrer);
  const repeated = navigation === "reload" || navigation === "back_forward";
  const isLandingPage =
    !earlier ||
    (!repeated &&
      !!(
        arrival.referrer_host ||
        arrival.utm_source ||
        arrival.utm_medium ||
        arrival.utm_campaign
      ));
  const visit = isLandingPage ? arrival : earlier;
  try {
    sessionStorage.setItem(key, JSON.stringify({ at: now, visit }));
  } catch {
    // A hardened browser can still tag downloads on this page.
  }
  return { visit, isLandingPage };
}

export function tagDownload(destination: URL, page: URL, visit: VisitSource) {
  if (destination.origin !== page.origin || !destination.pathname.startsWith("/api/download/"))
    return;
  destination.searchParams.set("page", page.pathname);
  for (const key of [
    "referrer_host",
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "landing_path",
  ] as const) {
    const value = visit[key];
    if (value) destination.searchParams.set(key, value);
    else destination.searchParams.delete(key);
  }
  return destination.href;
}
