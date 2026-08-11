const ALPACA_URL =
  "https://data.alpaca.markets/v2/stocks/trades/latest?symbols=UBER,META,CRM,SNAP&feed=iex";
const ALPACA_TIMEOUT_MS = 8_000;
const HISTORY_LIMIT = 10_080;

const COMPANY_NAMES: Record<string, string> = {
  UBER: "Uber Technologies, Inc.",
  META: "Meta Platforms, Inc.",
  CRM: "Salesforce, Inc.",
  SNAP: "Snap Inc.",
};

const ALLOWED_ORIGINS = new Set([
  "https://chapelandvale.com",
  "https://www.chapelandvale.com",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);

type WorkerBindings = Env & {
  ALPACA_API_KEY: string;
  ALPACA_SECRET_KEY: string;
};

type PositionConfig = {
  symbol: "UBER" | "META" | "CRM" | "SNAP";
  shares: number;
  entryPrice: number;
};

type FundConfig = {
  alpacaApiKey: string;
  alpacaSecretKey: string;
  initialCapital: number;
  inceptionDate: string | null;
  positions: PositionConfig[];
};

type FundPosition = PositionConfig & {
  company: string;
  currentPrice: number;
  costBasis: number;
  marketValue: number;
  unrealizedPL: number;
  unrealizedReturnPct: number;
  weight: number;
};

type Fund = {
  fund: string;
  initialCapital: number;
  nav: number;
  profitLoss: number;
  returnPct: number;
  cash: number;
  cashWeight: number;
  inceptionDate: string | null;
  positions: FundPosition[];
  priceSource: string;
  timestamp: string;
};

type HistoryRow = {
  timestamp: string;
  nav: number;
  returnPct: number;
};

type PerformanceObservation = HistoryRow & {
  contributedCapital: number;
};

type Fetcher = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

class PublicError extends Error {
  constructor(
    readonly status: number,
    readonly publicMessage: string,
    readonly category: string,
  ) {
    super(publicMessage);
  }
}

function positiveNumber(value: string, name: string): number {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) {
    throw new PublicError(503, "Market data service is not configured.", `invalid_${name.toLowerCase()}`);
  }
  return number;
}

function readConfig(env: WorkerBindings): FundConfig {
  const alpacaApiKey = env.ALPACA_API_KEY?.trim();
  const alpacaSecretKey = env.ALPACA_SECRET_KEY?.trim();
  if (!alpacaApiKey || !alpacaSecretKey) {
    throw new PublicError(503, "Market data service is not configured.", "missing_market_data_secret");
  }

  return {
    alpacaApiKey,
    alpacaSecretKey,
    initialCapital: positiveNumber(env.INITIAL_CAPITAL, "INITIAL_CAPITAL"),
    inceptionDate: env.INCEPTION_DATE.trim() || null,
    positions: [
      {
        symbol: "UBER",
        shares: positiveNumber(env.UBER_SHARES, "UBER_SHARES"),
        entryPrice: positiveNumber(env.UBER_ENTRY_PRICE, "UBER_ENTRY_PRICE"),
      },
      {
        symbol: "META",
        shares: positiveNumber(env.META_SHARES, "META_SHARES"),
        entryPrice: positiveNumber(env.META_ENTRY_PRICE, "META_ENTRY_PRICE"),
      },
      {
        symbol: "CRM",
        shares: positiveNumber(env.CRM_SHARES, "CRM_SHARES"),
        entryPrice: positiveNumber(env.CRM_ENTRY_PRICE, "CRM_ENTRY_PRICE"),
      },
      {
        symbol: "SNAP",
        shares: positiveNumber(env.SNAP_SHARES, "SNAP_SHARES"),
        entryPrice: positiveNumber(env.SNAP_ENTRY_PRICE, "SNAP_ENTRY_PRICE"),
      },
    ],
  };
}

function round(value: number, places: number): number {
  const factor = 10 ** places;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function calculateFund(
  config: FundConfig,
  prices: Record<string, number>,
  timestamp = new Date().toISOString(),
): Fund {
  const positions = config.positions.map((position) => {
    const currentPrice = prices[position.symbol];
    if (!Number.isFinite(currentPrice) || currentPrice <= 0) {
      throw new PublicError(
        502,
        "Market data response was incomplete. Please try again shortly.",
        "malformed_market_data",
      );
    }

    const costBasis = position.shares * position.entryPrice;
    const marketValue = position.shares * currentPrice;
    return {
      ...position,
      currentPrice,
      costBasis,
      marketValue,
      unrealizedPL: marketValue - costBasis,
    };
  });

  const totalCostBasis = positions.reduce((sum, position) => sum + position.costBasis, 0);
  const cash = round(config.initialCapital - totalCostBasis, 2);
  const valuedPositions = positions.map((position) => {
    const costBasis = round(position.costBasis, 2);
    const marketValue = round(position.marketValue, 2);
    return {
      ...position,
      costBasis,
      marketValue,
      unrealizedPL: round(marketValue - costBasis, 2),
    };
  });
  const nav = round(cash + valuedPositions.reduce((sum, position) => sum + position.marketValue, 0), 2);

  return {
    fund: "Chapel & Vale",
    initialCapital: round(config.initialCapital, 2),
    nav: round(nav, 2),
    profitLoss: round(nav - config.initialCapital, 2),
    returnPct: round((nav / config.initialCapital - 1) * 100, 3),
    cash,
    cashWeight: round((cash / nav) * 100, 2),
    inceptionDate: config.inceptionDate,
    positions: valuedPositions.map((position) => ({
      symbol: position.symbol,
      company: COMPANY_NAMES[position.symbol] ?? position.symbol,
      shares: position.shares,
      entryPrice: round(position.entryPrice, 2),
      currentPrice: round(position.currentPrice, 2),
      costBasis: position.costBasis,
      marketValue: position.marketValue,
      unrealizedPL: position.unrealizedPL,
      unrealizedReturnPct: round((position.unrealizedPL / position.costBasis) * 100, 2),
      weight: round((position.marketValue / nav) * 100, 2),
    })),
    priceSource: "Alpaca IEX",
    timestamp,
  };
}

export function calculateContributionAdjustedReturn(
  fund: Pick<Fund, "nav" | "initialCapital">,
  previous: PerformanceObservation | null,
): number {
  if (!previous) {
    return round((fund.nav / fund.initialCapital - 1) * 100, 3);
  }

  const capitalFlow = fund.initialCapital - previous.contributedCapital;
  const openingValueAfterFlow = previous.nav + capitalFlow;
  if (!Number.isFinite(openingValueAfterFlow) || openingValueAfterFlow <= 0) {
    throw new PublicError(500, "The fund data service is temporarily unavailable.", "invalid_capital_flow");
  }

  const linkedGrowth = (1 + previous.returnPct / 100) * (fund.nav / openingValueAfterFlow);
  return round((linkedGrowth - 1) * 100, 3);
}

async function fetchFund(
  env: WorkerBindings,
  fetchImpl: Fetcher,
  now: () => Date,
): Promise<Fund> {
  const config = readConfig(env);
  let response: Response;

  try {
    response = await fetchImpl(ALPACA_URL, {
      headers: {
        "APCA-API-KEY-ID": config.alpacaApiKey,
        "APCA-API-SECRET-KEY": config.alpacaSecretKey,
      },
      signal: AbortSignal.timeout(ALPACA_TIMEOUT_MS),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") {
      throw new PublicError(504, "Market data timed out. Please try again shortly.", "market_data_timeout");
    }
    throw new PublicError(502, "Could not connect to market data. Please try again shortly.", "market_data_network");
  }

  if (response.status === 401 || response.status === 403) {
    throw new PublicError(502, "Market data is temporarily unavailable.", "market_data_authentication");
  }
  if (response.status === 429) {
    throw new PublicError(503, "Market data is temporarily rate-limited. Please try again shortly.", "market_data_rate_limit");
  }
  if (!response.ok) {
    throw new PublicError(502, "Market data is temporarily unavailable.", "market_data_upstream");
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new PublicError(502, "Market data response was invalid. Please try again shortly.", "malformed_market_data");
  }

  const trades = isRecord(payload) && isRecord(payload.trades) ? payload.trades : null;
  const prices = Object.fromEntries(
    config.positions.map(({ symbol }) => {
      const trade = trades && isRecord(trades[symbol]) ? trades[symbol] : null;
      return [symbol, Number(trade?.p)];
    }),
  );

  return calculateFund(config, prices, now().toISOString());
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function recordObservation(db: D1Database, fund: Fund): Promise<void> {
  const minute = Math.floor(Date.parse(fund.timestamp) / 60_000);
  await db
    .prepare(
      `INSERT OR IGNORE INTO nav_observations
       (minute, timestamp, nav, return_pct, contributed_capital)
       VALUES (?1, ?2, ?3, ?4, ?5)`,
    )
    .bind(minute, fund.timestamp, fund.nav, fund.returnPct, fund.initialCapital)
    .run();
}

async function getLatestObservation(db: D1Database): Promise<PerformanceObservation | null> {
  return db
    .prepare(
      `SELECT timestamp, nav, return_pct AS returnPct,
              contributed_capital AS contributedCapital
       FROM nav_observations
       ORDER BY minute DESC
       LIMIT 1`,
    )
    .first<PerformanceObservation>();
}

async function getHistory(db: D1Database): Promise<HistoryRow[]> {
  const result = await db
    .prepare(
      `SELECT timestamp, nav, return_pct AS returnPct
       FROM (
         SELECT minute, timestamp, nav, return_pct
         FROM nav_observations
         ORDER BY minute DESC
         LIMIT ?1
       )
       ORDER BY minute ASC`,
    )
    .bind(HISTORY_LIMIT)
    .all<HistoryRow>();
  return result.results;
}

function corsHeaders(request: Request): Headers {
  const headers = new Headers({
    "Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
  });
  const origin = request.headers.get("Origin");
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Methods", "GET, OPTIONS");
    headers.set("Access-Control-Max-Age", "86400");
    headers.set("Vary", "Origin");
  }
  return headers;
}

function json(request: Request, body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: corsHeaders(request) });
}

function logFailure(message: string, category: string, path: string): void {
  console.error(JSON.stringify({ message, category, path }));
}

export async function handleRequest(
  request: Request,
  env: WorkerBindings,
  ctx: ExecutionContext,
  fetchImpl: Fetcher = fetch,
  now: () => Date = () => new Date(),
): Promise<Response> {
  const url = new URL(request.url);

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(request) });
  }

  if (request.method !== "GET") {
    return json(request, { error: "Method not allowed." }, 405);
  }

  try {
    if (url.pathname === "/api/fund") {
      const unadjustedFund = await fetchFund(env, fetchImpl, now);
      const fund = {
        ...unadjustedFund,
        returnPct: calculateContributionAdjustedReturn(
          unadjustedFund,
          await getLatestObservation(env.DB),
        ),
      };
      ctx.waitUntil(
        recordObservation(env.DB, fund).catch(() => {
          logFailure("NAV observation write failed", "history_write", url.pathname);
        }),
      );
      return json(request, fund);
    }

    if (url.pathname === "/api/history") {
      return json(request, await getHistory(env.DB));
    }

    return json(request, { error: "Not found." }, 404);
  } catch (error) {
    const publicError =
      error instanceof PublicError
        ? error
        : new PublicError(500, "The fund data service is temporarily unavailable.", "internal");
    logFailure("Request failed", publicError.category, url.pathname);
    return json(request, { error: publicError.publicMessage }, publicError.status);
  }
}

export default {
  async fetch(request, env, ctx): Promise<Response> {
    return handleRequest(request, env, ctx);
  },
} satisfies ExportedHandler<WorkerBindings>;
