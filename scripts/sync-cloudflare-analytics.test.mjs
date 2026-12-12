import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fetchDay, syncAnalytics } from "./sync-cloudflare-analytics.mjs";

const env = { CF_API_TOKEN: "test-token", CF_ACCOUNT_ID: "test-account", CF_SITE_TAG: "test-site", CF_BACKFILL_DAYS: "30" };
const now = new Date("2026-11-17T04:23:00Z");
const config = { token: "test-token", account: "test-account", site: "test-site", hostname: "miro0o.github.io" };
const group = (countryName, count, visits = count) => ({ dimensions: { countryName }, count, sum: { visits } });
const response = (groups) => ({ ok: true, status: 200, json: async () => ({ data: { viewer: { accounts: [{ rumPageloadEventsAdaptiveGroups: groups }] } } }) });
const readMonth = async (root, month) => JSON.parse(await readFile(path.join(root, "data/analytics/web", `${month}.json`), "utf8"));

async function temporaryRoot(t) {
  const root = await mkdtemp(path.join(tmpdir(), "site-analytics-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

test("queries one complete UTC day, scoped to the hostname, excludes bots and preserves unknown locations", async () => {
  let request;
  const day = await fetchDay("2026-11-16", config, async (url, options) => {
    assert.equal(url, "https://api.cloudflare.com/client/v4/graphql");
    request = options;
    return response([group("US", 8, 3), group("US", 2, 1), group("XX", 4, 2), group("T1", 1, 1)]);
  });
  assert.deepEqual(day, { date: "2026-11-16", pageViews: 15, visits: 7, countries: [
    { code: "US", pageViews: 10, visits: 4 }, { code: "XX", pageViews: 5, visits: 3 }
  ] });
  const body = JSON.parse(request.body);
  assert.match(body.query, /requestHost: \$host/);
  assert.match(body.query, /bot: 0/);
  assert.equal(body.variables.start, "2026-11-16T00:00:00.000Z");
  assert.equal(body.variables.end, "2026-11-17T00:00:00.000Z");
  assert.equal(body.variables.host, "miro0o.github.io");
  assert.equal(request.headers.Authorization, "Bearer test-token");
  assert.ok(!request.body.includes("test-token"));
});

test("Web Analytics can query the exact hostname without requiring a site tag", async () => {
  let body;
  const day = await fetchDay("2026-11-16", { token: "test-token", account: "test-account", hostname: "miro0o.github.io" }, async (url, options) => {
    body = JSON.parse(options.body);
    return response([group("DK", 12, 4)]);
  });
  assert.equal(day.pageViews, 12);
  assert.match(body.query, /accounts\(filter: \{accountTag: \$account\}\)/);
  assert.match(body.query, /requestHost: \$host/);
  assert.match(body.query, /bot: 0/);
  assert.ok(!body.query.includes("$site"));
  assert.ok(!body.query.includes("siteTag:"));
  assert.ok(!Object.hasOwn(body.variables, "site"));
  assert.equal(body.variables.account, "test-account");
  assert.equal(body.variables.host, "miro0o.github.io");
});

test("hostname-only Web Analytics sync accepts account ID and token without a site tag", async (t) => {
  const root = await temporaryRoot(t);
  const result = await syncAnalytics({ root, env: {
    CF_API_TOKEN: "test-token", CF_ACCOUNT_ID: "test-account", CF_BACKFILL_DAYS: "1"
  }, now, fetchImpl: async () => response([group("US", 5)]) });
  assert.equal(result.pageViews, 5);
  const archive = await readMonth(root, "2026-11");
  assert.equal(archive.source.hostname, "miro0o.github.io");
  assert.deepEqual(archive.days[0].countries, [{ code: "US", pageViews: 5, visits: 5 }]);
});

test("overlapping refreshes replace dates without increasing historical totals", async (t) => {
  const root = await temporaryRoot(t);
  const first = await syncAnalytics({ root, env, now, fetchImpl: async () => response([group("DK", 10, 4)]) });
  assert.equal(first.archivedDays, 30);
  assert.equal(first.pageViews, 300);
  let calls = 0;
  const repeat = await syncAnalytics({ root, env: { ...env, CF_BACKFILL_DAYS: "7" }, now, fetchImpl: async () => {
    calls++;
    return response([group("DK", 10, 4)]);
  } });
  assert.equal(calls, 7);
  assert.equal(repeat.pageViews, 300);
  const revised = await syncAnalytics({ root, env: { ...env, CF_BACKFILL_DAYS: "7" }, now, fetchImpl: async () => response([group("DK", 12, 5)]) });
  assert.equal(revised.pageViews, 23 * 10 + 7 * 12);
  assert.deepEqual((await readMonth(root, "2026-11")).days.at(-1).countries, [{ code: "DK", pageViews: 12, visits: 5 }]);
  const months = (await readdir(path.join(root, "data/analytics/web"))).sort();
  assert.deepEqual(months, ["2026-10.json", "2026-11.json"]);
  const serialized = await readFile(path.join(root, "data/analytics/web/2026-11.json"), "utf8");
  assert.ok(!serialized.includes("test-token"));
  assert.ok(!serialized.includes("test-account"));
  assert.ok(!serialized.includes("test-site"));
});

test("a later run retains older days outside the refresh window and catches up missed days", async (t) => {
  const root = await temporaryRoot(t);
  await syncAnalytics({ root, env, now, fetchImpl: async () => response([group("US", 10)]) });
  const result = await syncAnalytics({ root, env: { ...env, CF_BACKFILL_DAYS: "1" }, now: new Date("2026-12-20T04:23:00Z"), fetchImpl: async () => response([group("DK", 2)]) });
  assert.equal(result.archivedDays, 60);
  assert.equal(result.pageViews, 360);
  const older = await readMonth(root, "2026-10");
  const current = await readMonth(root, "2026-12");
  assert.equal(older.days[0].date, "2026-10-18");
  assert.equal(current.days.at(-1).date, "2026-12-19");
  assert.deepEqual(current.days.at(-1).countries, [{ code: "DK", pageViews: 2, visits: 2 }]);
});

test("an API failure after successful responses leaves every existing file unchanged", async (t) => {
  const root = await temporaryRoot(t);
  await syncAnalytics({ root, env, now, fetchImpl: async () => response([group("CN", 5)]) });
  const files = ["data/analytics/web/2026-10.json", "data/analytics/web/2026-11.json"];
  const before = await Promise.all(files.map((file) => readFile(path.join(root, file), "utf8")));
  let calls = 0;
  await assert.rejects(syncAnalytics({ root, env, now, fetchImpl: async () => {
    if (++calls === 3) return { ok: true, status: 200, json: async () => ({ errors: [{ message: "permission denied" }] }) };
    return response([group("CN", 500)]);
  } }), /rejected the analytics query/);
  const after = await Promise.all(files.map((file) => readFile(path.join(root, file), "utf8")));
  assert.deepEqual(after, before);
});

test("an empty API result is a recorded zero day; unqueried days stay unknown", async (t) => {
  const root = await temporaryRoot(t);
  await syncAnalytics({ root, env: { ...env, CF_BACKFILL_DAYS: "1" }, now, fetchImpl: async () => response([]) });
  const archive = await readMonth(root, "2026-11");
  assert.deepEqual(archive.days, [{ date: "2026-11-16", pageViews: 0, visits: 0, countries: [] }]);
});

test("source changes are rejected before requesting data", async (t) => {
  const root = await temporaryRoot(t);
  await syncAnalytics({ root, env, now, fetchImpl: async () => response([group("US", 1)]) });
  let called = false;
  await assert.rejects(syncAnalytics({ root, env: { ...env, CF_SITE_TAG: "different-site" }, now, fetchImpl: async () => { called = true; return response([]); } }), /Archive source or format differs/);
  assert.equal(called, false);
});

test("invalid metrics, truncated responses and missing accounts do not become zero traffic", async () => {
  await assert.rejects(fetchDay("2026-11-16", config, async () => response([group("US", -1)])), /invalid metric/);
  await assert.rejects(fetchDay("2026-11-16", config, async () => response(Array.from({ length: 1000 }, () => group("US", 1)))), /truncated/);
  await assert.rejects(fetchDay("2026-11-16", config, async () => ({ ok: true, status: 200, json: async () => ({ data: { viewer: { accounts: [] } } }) })), /requested account/);
});

test("a successful archive run leaves website files untouched", async (t) => {
  const root = await temporaryRoot(t);
  const dataDirectory = path.join(root, "assets", "data");
  await mkdir(dataDirectory, { recursive: true });
  const snapshot = path.join(dataDirectory, "site-analytics.json");
  const original = JSON.stringify({ metric: "uniqueVisitors" });
  await writeFile(snapshot, original);
  await syncAnalytics({ root, env: { ...env, CF_BACKFILL_DAYS: "1" }, now, fetchImpl: async () => response([group("US", 5)]) });
  assert.equal(await readFile(snapshot, "utf8"), original);
  assert.deepEqual(await readdir(dataDirectory), ["site-analytics.json"]);
});
