import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);

async function render(path = "/") {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);
  return worker.fetch(
    new Request(`http://localhost${path}`, { headers: { accept: "text/html" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("server-renders the complete Chapel & Vale homepage", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
  const html = await response.text();
  assert.match(html, /<title>Chapel &amp; Vale \| Concentrated Public Equity Research<\/title>/i);
  assert.match(html, /Concentrated investment in/);
  assert.match(html, /Portfolio overview/);
  assert.match(html, /The whole portfolio/);
  assert.match(html, /Fewer decisions/);
  assert.match(html, /does not currently manage outside capital/);
  assert.doesNotMatch(html, /codex-preview|react-loading-skeleton|Your site is taking shape/i);
});

test("keeps credentials server-side and the client on sanitized API routes", async () => {
  const [client, fundRoute] = await Promise.all([
    readFile(new URL("app/components/FundExperience.tsx", root), "utf8"),
    readFile(new URL("app/api/fund/route.ts", root), "utf8"),
  ]);
  assert.match(client, /fetch\("\/api\/fund"/);
  assert.match(client, /fetch\("\/api\/history"/);
  assert.doesNotMatch(client, /ALPACA|APCA-API-KEY/);
  assert.match(fundRoute, /getFund/);
});
