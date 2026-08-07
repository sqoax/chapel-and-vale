import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import { calculateFund, getFund } from "../server/fund.js";

const config = {
  alpacaApiKey: "test-key",
  alpacaSecretKey: "test-secret",
  initialCapital: 500,
  inceptionDate: null,
  positions: [
    { symbol: "UBER", shares: 1.049718, entryPrice: 71.45 },
    { symbol: "META", shares: 0.126777, entryPrice: 591.59 },
  ],
};

test("fund accounting includes cash and every position", () => {
  const fund = calculateFund(config, { UBER: 72.61, META: 600 }, "2026-08-07T12:00:00.000Z");
  const composition = fund.cash + fund.positions.reduce((sum, position) => sum + position.marketValue, 0);
  const weights = fund.cashWeight + fund.positions.reduce((sum, position) => sum + position.weight, 0);
  assert.ok(Math.abs(composition - fund.nav) < 0.02);
  assert.ok(Math.abs(weights - 100) < 0.02);
  assert.deepEqual(fund.positions.map((position) => position.symbol), ["UBER", "META"]);
});

test("Alpaca credentials are attached only by the server", async () => {
  let headers;
  const fund = await getFund({
    env: {
      ALPACA_API_KEY: "test-key",
      ALPACA_SECRET_KEY: "test-secret",
      INITIAL_CAPITAL: "500",
      UBER_SHARES: "1.049718",
      UBER_ENTRY_PRICE: "71.45",
      META_SHARES: "0.126777",
      META_ENTRY_PRICE: "591.59",
    },
    fetchImpl: async (_url, options) => {
      headers = options.headers;
      return Response.json({ trades: { UBER: { p: 72.61 }, META: { p: 600 } } });
    },
    now: () => new Date("2026-08-07T12:00:00.000Z"),
  });
  assert.equal(headers["APCA-API-KEY-ID"], "test-key");
  assert.equal(headers["APCA-API-SECRET-KEY"], "test-secret");
  assert.ok(!JSON.stringify(fund).includes("test-secret"));
});

test("GitHub Pages artifact is static and contains no credentials", async () => {
  const html = await readFile(new URL("../dist/index.html", import.meta.url), "utf8");
  const assets = await readdir(new URL("../dist/assets/", import.meta.url));
  const javascript = await Promise.all(
    assets.filter((name) => name.endsWith(".js")).map((name) => readFile(new URL(`../dist/assets/${name}`, import.meta.url), "utf8")),
  );
  const output = `${html}\n${javascript.join("\n")}`;
  assert.match(html, /Chapel &amp; Vale/);
  assert.match(html, /chapelandvale\.com/);
  assert.doesNotMatch(output, /APCA-API-SECRET-KEY|ALPACA_SECRET_KEY|test-secret/);
});
