import { env } from "cloudflare:workers";
import {
  applyD1Migrations,
  createExecutionContext,
  waitOnExecutionContext,
} from "cloudflare:test";
import type { D1Migration } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { handleRequest } from "../src/index";

declare global {
  // Ambient namespace merging is required to type test-only Worker bindings.
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Cloudflare {
    interface Env {
      ALPACA_API_KEY: string;
      ALPACA_SECRET_KEY: string;
      TEST_MIGRATIONS: D1Migration[];
    }
  }
}

const ALPACA_BODY = {
  trades: {
    UBER: { p: 72.61 },
    META: { p: 600 },
    CRM: { p: 200 },
    SNAP: { p: 5.5 },
  },
};

const successFetch: typeof fetch = async (input, init) => {
  expect(String(input)).toContain("symbols=UBER,META,CRM,SNAP");
  const headers = new Headers(init?.headers);
  expect(headers.get("APCA-API-KEY-ID")).toBe("test-key");
  expect(headers.get("APCA-API-SECRET-KEY")).toBe("test-secret");
  return Response.json(ALPACA_BODY);
};

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
});

describe("Chapel & Vale fund Worker", () => {
  it("calculates the complete fund and persists one real observation per minute", async () => {
    const ctx = createExecutionContext();
    const response = await handleRequest(
      new Request("https://api.example.com/api/fund", {
        headers: { Origin: "https://chapelandvale.com" },
      }),
      env,
      ctx,
      successFetch,
      () => new Date("2026-08-07T12:00:15.000Z"),
    );
    await waitOnExecutionContext(ctx);

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("https://chapelandvale.com");

    const fund = await response.json<{
      nav: number;
      cash: number;
      cashWeight: number;
      positions: Array<{
        symbol: string;
        company: string;
        shares: number;
        entryPrice: number;
        currentPrice: number;
        costBasis: number;
        marketValue: number;
        unrealizedPL: number;
        unrealizedReturnPct: number;
        weight: number;
      }>;
    }>();
    expect(fund.positions.map((position) => position.symbol)).toEqual(["UBER", "META", "CRM", "SNAP"]);
    expect(fund.positions[2]).toMatchObject({
      symbol: "CRM",
      company: "Salesforce, Inc.",
      shares: 0.512019,
      entryPrice: 195.31,
      currentPrice: 200,
      costBasis: 100,
      marketValue: 102.4,
      unrealizedPL: 2.4,
      unrealizedReturnPct: 2.4,
      weight: expect.any(Number),
    });
    expect(fund.positions[3]).toMatchObject({
      symbol: "SNAP",
      company: "Snap Inc.",
      shares: 14.044943,
      entryPrice: 5.34,
      currentPrice: 5.5,
      costBasis: 75,
      marketValue: 77.25,
      unrealizedPL: 2.25,
      unrealizedReturnPct: 3,
      weight: 7.68,
    });
    expect(fund.cash).toBe(525);
    const composition = fund.cash + fund.positions.reduce((sum, position) => sum + position.marketValue, 0);
    const totalWeight = fund.cashWeight + fund.positions.reduce((sum, position) => sum + position.weight, 0);
    expect(composition).toBeCloseTo(fund.nav, 2);
    expect(totalWeight).toBeCloseTo(100, 1);

    const duplicateCtx = createExecutionContext();
    await handleRequest(
      new Request("https://api.example.com/api/fund"),
      env,
      duplicateCtx,
      successFetch,
      () => new Date("2026-08-07T12:00:45.000Z"),
    );
    await waitOnExecutionContext(duplicateCtx);

    const historyResponse = await handleRequest(
      new Request("https://api.example.com/api/history"),
      env,
      createExecutionContext(),
    );
    expect(await historyResponse.json()).toEqual([
      { timestamp: "2026-08-07T12:00:15.000Z", nav: fund.nav, returnPct: expect.any(Number) },
    ]);
  });

  it("excludes a mid-period capital contribution from linked performance", async () => {
    await env.DB.prepare(
      `INSERT INTO nav_observations
       (minute, timestamp, nav, return_pct, contributed_capital)
       VALUES (?1, ?2, ?3, ?4, ?5)`,
    )
      .bind(29_771_279, "2026-08-09T11:59:00.000Z", 510, 2, 500)
      .run();

    const currentEntryPrices = {
      UBER: 73.17718478 + 10 / 2.04985135,
      META: 591.75995116,
      CRM: 195.31,
      SNAP: 5.34,
    };
    const ctx = createExecutionContext();
    const response = await handleRequest(
      new Request("https://api.example.com/api/fund"),
      env,
      ctx,
      async () => Response.json({
        trades: {
          UBER: { p: currentEntryPrices.UBER },
          META: { p: currentEntryPrices.META },
          CRM: { p: currentEntryPrices.CRM },
          SNAP: { p: currentEntryPrices.SNAP },
        },
      }),
      () => new Date("2026-08-09T12:00:00.000Z"),
    );
    await waitOnExecutionContext(ctx);

    const fund = await response.json<{ initialCapital: number; nav: number; returnPct: number }>();
    expect(fund.initialCapital).toBe(1_000);
    expect(fund.nav).toBe(1_010);
    expect(fund.returnPct).toBe(2);

    const observation = await env.DB.prepare(
      "SELECT contributed_capital AS contributedCapital FROM nav_observations ORDER BY minute DESC LIMIT 1",
    ).first<{ contributedCapital: number }>();
    expect(observation?.contributedCapital).toBe(1_000);
  });

  it("does not grant CORS access to unrelated origins", async () => {
    const response = await handleRequest(
      new Request("https://api.example.com/api/history", {
        headers: { Origin: "https://unrelated.example" },
      }),
      env,
      createExecutionContext(),
    );
    expect(response.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });

  it("sanitizes Alpaca authentication, rate-limit, and malformed-response failures", async () => {
    for (const [status, expectedStatus] of [
      [401, 502],
      [429, 503],
    ] as const) {
      const response = await handleRequest(
        new Request("https://api.example.com/api/fund"),
        env,
        createExecutionContext(),
        async () => new Response("upstream detail", { status }),
      );
      expect(response.status).toBe(expectedStatus);
      expect(await response.text()).not.toContain("upstream detail");
      expect(response.headers.get("Cache-Control")).toBe("no-store");
    }

    const malformed = await handleRequest(
      new Request("https://api.example.com/api/fund"),
      env,
      createExecutionContext(),
      async () => Response.json({ trades: { UBER: { p: 72.61 } } }),
    );
    expect(malformed.status).toBe(502);
    const malformedBody = await malformed.text();
    expect(malformedBody).not.toContain("META");
    expect(malformedBody).not.toContain("CRM");
    expect(malformedBody).not.toContain("SNAP");
  });

  it("handles Alpaca timeouts and network failures without leaking details", async () => {
    const timeout = await handleRequest(
      new Request("https://api.example.com/api/fund"),
      env,
      createExecutionContext(),
      async () => {
        throw new DOMException("private timeout detail", "TimeoutError");
      },
    );
    expect(timeout.status).toBe(504);
    expect(await timeout.text()).not.toContain("private timeout detail");

    const network = await handleRequest(
      new Request("https://api.example.com/api/fund"),
      env,
      createExecutionContext(),
      async () => {
        throw new Error("private network detail");
      },
    );
    expect(network.status).toBe(502);
    expect(await network.text()).not.toContain("private network detail");
  });
});
