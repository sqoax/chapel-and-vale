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
  },
};

const successFetch: typeof fetch = async (_input, init) => {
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
      positions: Array<{ symbol: string; marketValue: number; weight: number }>;
    }>();
    expect(fund.positions.map((position) => position.symbol)).toEqual(["UBER", "META"]);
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
    expect(await malformed.text()).not.toContain("META");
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
