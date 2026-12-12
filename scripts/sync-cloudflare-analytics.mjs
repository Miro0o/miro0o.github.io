import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DAY = 86400000;
const ENDPOINT = "https://api.cloudflare.com/client/v4/graphql";
const QUERY = `query SitePageViews($account: String!, $site: String!, $host: String!, $start: Time!, $end: Time!) {
  viewer {
    accounts(filter: {accountTag: $account}) {
      rumPageloadEventsAdaptiveGroups(
        limit: 1000
        filter: {siteTag: $site, requestHost: $host, bot: 0, datetime_geq: $start, datetime_lt: $end}
      ) {
        count
        sum { visits }
        dimensions { countryName }
      }
    }
  }
}`;

// A Web Analytics site tag is optional when the exact hostname is known.
const HOST_QUERY = QUERY.replace("$site: String!, ", "").replace("siteTag: $site, ", "");

const iso = (date) => date.toISOString().slice(0, 10);
const midnight = (date) => new Date(`${iso(date)}T00:00:00Z`);
const dateAt = (day) => new Date(`${day}T00:00:00Z`);
const validDate = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && !Number.isNaN(dateAt(value).valueOf()) && iso(dateAt(value)) === value;
const metric = (value) => {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER) {
    throw new Error("Cloudflare returned an invalid metric; the archive was not changed.");
  }
  return Math.round(value);
};

async function queryCloudflare(query, variables, config, fetchImpl) {
  let response;
  for (let attempt = 0; attempt < 3; attempt++) {
    response = await fetchImpl(ENDPOINT, {
      method: "POST",
      headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(30000)
    });
    if (response.status !== 429 && response.status < 500) break;
    if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
  }
  if (!response.ok) throw new Error(`Cloudflare API HTTP ${response.status}; the archive was not changed.`);
  const payload = await response.json();
  if (payload.errors?.length || payload.success === false) {
    throw new Error("Cloudflare rejected the analytics query. Check Analytics:Read permissions, the configured account ID, site tag, hostname, and the dataset retention window. The archive was not changed.");
  }
  return payload;
}

export async function fetchDay(date, config, fetchImpl = fetch) {
  const start = dateAt(date);
  const end = new Date(start.valueOf() + DAY);
  const payload = await queryCloudflare(config.site ? QUERY : HOST_QUERY, {
    account: config.account, ...(config.site ? { site: config.site } : {}), host: config.hostname,
    start: start.toISOString(), end: end.toISOString()
  }, config, fetchImpl);
  const accounts = payload.data?.viewer?.accounts;
  if (!Array.isArray(accounts) || accounts.length !== 1) {
    throw new Error("Cloudflare did not return the requested account; the archive was not changed.");
  }
  const groups = accounts[0].rumPageloadEventsAdaptiveGroups;
  if (!Array.isArray(groups) || groups.length >= 1000) {
    throw new Error("Cloudflare returned missing or truncated country data; the archive was not changed.");
  }
  const countries = new Map();
  for (const group of groups) {
    const raw = group.dimensions?.countryName;
    if (typeof raw !== "string") throw new Error("Cloudflare returned a missing country dimension; the archive was not changed.");
    const code = /^[A-Z]{2}$/.test(raw) ? raw : "XX";
    const row = countries.get(code) || { code, pageViews: 0, visits: 0 };
    row.pageViews += metric(group.count);
    row.visits += metric(group.sum?.visits);
    countries.set(code, row);
  }
  const rows = [...countries.values()].sort((a, b) => a.code.localeCompare(b.code));
  return { date, pageViews: rows.reduce((sum, row) => sum + row.pageViews, 0), visits: rows.reduce((sum, row) => sum + row.visits, 0), countries: rows };
}

async function readArchives(directory, source, today) {
  let files;
  try { files = await readdir(directory); }
  catch (error) { if (error.code === "ENOENT") return new Map(); throw error; }
  const days = new Map();
  for (const filename of files.filter((file) => /^\d{4}-\d{2}\.json$/.test(file)).sort()) {
    const archive = JSON.parse(await readFile(path.join(directory, filename), "utf8"));
    if (archive.schemaVersion !== 1 || JSON.stringify(archive.source) !== JSON.stringify(source) || !Array.isArray(archive.days)) {
      throw new Error("Archive source or format differs from the current configuration. Use a separate archive for a different site.");
    }
    for (const day of archive.days) {
      if (!validDate(day.date) || !filename.startsWith(day.date.slice(0, 7)) || day.date >= today || days.has(day.date) || !Array.isArray(day.countries)) {
        throw new Error(`Invalid or duplicate archived day in ${filename}.`);
      }
      metric(day.pageViews);
      metric(day.visits);
      const codes = new Set();
      for (const row of day.countries) {
        if (!/^[A-Z]{2}$/.test(row.code) || codes.has(row.code)) throw new Error(`Invalid archived country in ${filename}.`);
        codes.add(row.code);
        metric(row.pageViews);
        metric(row.visits);
      }
      const visits = day.countries.reduce((sum, row) => sum + row.visits, 0);
      if (day.countries.reduce((sum, row) => sum + row.pageViews, 0) !== day.pageViews
        || visits !== day.visits) {
        throw new Error(`Country totals do not match daily totals in ${filename}.`);
      }
      days.set(day.date, day);
    }
  }
  return days;
}

async function writeJSON(filename, value) {
  const content = JSON.stringify(value, null, 2) + "\n";
  try { if (await readFile(filename, "utf8") === content) return; }
  catch (error) { if (error.code !== "ENOENT") throw error; }
  await mkdir(path.dirname(filename), { recursive: true });
  const temporary = `${filename}.${process.pid}.tmp`;
  await writeFile(temporary, content);
  await rename(temporary, filename);
}

export async function syncAnalytics({ root = fileURLToPath(new URL("..", import.meta.url)), env = process.env, now = new Date(), fetchImpl = fetch } = {}) {
  const token = env.CF_API_TOKEN?.trim();
  if (!token) throw new Error("Missing CF_API_TOKEN. Configure it as a GitHub Actions secret.");
  const account = env.CF_ACCOUNT_ID?.trim();
  if (!account) throw new Error("Missing CF_ACCOUNT_ID. Configure it as a GitHub Actions variable or secret.");
  const hostname = (env.CF_ANALYTICS_HOSTNAME || "miro0o.github.io").trim().toLowerCase();
  if (!/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(hostname)) throw new Error("CF_ANALYTICS_HOSTNAME must be a bare hostname.");
  const lookback = Number(env.CF_BACKFILL_DAYS || 7);
  if (!Number.isInteger(lookback) || lookback < 1 || lookback > 30) throw new Error("CF_BACKFILL_DAYS must be between 1 and 30.");

  const site = env.CF_SITE_TAG?.trim();
  const config = { hostname, token, account, site };
  const source = {
    provider: "cloudflare-web-analytics", hostname, excludeBots: true,
    siteHash: createHash("sha256").update(site ? `${account}:${site}` : `${account}:host:${hostname}`).digest("hex").slice(0, 16)
  };
  const directory = path.join(root, "data", "analytics", "web");
  const today = midnight(now);
  const days = await readArchives(directory, source, iso(today));
  const requested = [];
  const windowDays = days.size ? 30 : lookback;
  for (let offset = windowDays; offset >= 1; offset--) {
    const date = iso(new Date(today.valueOf() - offset * DAY));
    if (offset <= lookback || !days.has(date)) requested.push(date);
  }

  // Fetch every requested day successfully before writing any month.
  for (const date of requested) days.set(date, await fetchDay(date, config, fetchImpl));
  const touchedMonths = new Set(requested.map((date) => date.slice(0, 7)));
  const allDays = [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
  for (const month of touchedMonths) {
    await writeJSON(path.join(directory, `${month}.json`), {
      schemaVersion: 1, source, days: allDays.filter((day) => day.date.startsWith(month))
    });
  }
  return {
    fetchedDays: requested.length,
    archivedDays: allDays.length,
    pageViews: allDays.reduce((total, day) => total + day.pageViews, 0)
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const result = await syncAnalytics();
    console.log(`Refreshed ${result.fetchedDays} complete UTC days. Archive: ${result.archivedDays} days, ${result.pageViews} page views.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
