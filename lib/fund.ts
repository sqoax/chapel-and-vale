export const ALPACA_URL =
  "https://data.alpaca.markets/v2/stocks/trades/latest?symbols=UBER,META&feed=iex";

const COMPANY_NAMES: Record<string, string> = {
  UBER: "Uber Technologies, Inc.",
  META: "Meta Platforms, Inc.",
};

type PositionConfig = { symbol: string; shares: number; entryPrice: number };

type FundConfig = {
  alpacaApiKey: string;
  alpacaSecretKey: string;
  initialCapital: number;
  inceptionDate: string | null;
  positions: PositionConfig[];
};

export type Observation = { timestamp: string; nav: number; returnPct: number };

const history: Observation[] = [];
const HISTORY_INTERVAL_MS = 60_000;

function positiveNumber(value: string | undefined, name: string) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) {
    throw new Error(`The server is missing a valid ${name} configuration value.`);
  }
  return number;
}

export function readConfig(env = process.env): FundConfig {
  const alpacaApiKey = env.ALPACA_API_KEY?.trim();
  const alpacaSecretKey = env.ALPACA_SECRET_KEY?.trim();
  if (!alpacaApiKey || !alpacaSecretKey) {
    throw new Error("The server is not configured for market data.");
  }

  return {
    alpacaApiKey,
    alpacaSecretKey,
    initialCapital: positiveNumber(env.INITIAL_CAPITAL, "INITIAL_CAPITAL"),
    inceptionDate: env.INCEPTION_DATE?.trim() || null,
    positions: [
      { symbol: "UBER", shares: positiveNumber(env.UBER_SHARES, "UBER_SHARES"), entryPrice: positiveNumber(env.UBER_ENTRY_PRICE, "UBER_ENTRY_PRICE") },
      { symbol: "META", shares: positiveNumber(env.META_SHARES, "META_SHARES"), entryPrice: positiveNumber(env.META_ENTRY_PRICE, "META_ENTRY_PRICE") },
    ],
  };
}

function round(value: number, places: number) {
  const factor = 10 ** places;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function calculateFund(config: FundConfig, prices: Record<string, number>, timestamp = new Date().toISOString()) {
  const positions = config.positions.map((position) => {
    const currentPrice = prices[position.symbol];
    if (!Number.isFinite(currentPrice) || currentPrice <= 0) {
      throw new Error(`Market data did not include a usable ${position.symbol} price.`);
    }
    const costBasis = position.shares * position.entryPrice;
    const marketValue = position.shares * currentPrice;
    const unrealizedPL = marketValue - costBasis;
    return { ...position, currentPrice, costBasis, marketValue, unrealizedPL };
  });

  const totalCostBasis = positions.reduce((sum, position) => sum + position.costBasis, 0);
  const cash = config.initialCapital - totalCostBasis;
  const totalMarketValue = positions.reduce((sum, position) => sum + position.marketValue, 0);
  const nav = cash + totalMarketValue;

  return {
    fund: "Chapel & Vale",
    initialCapital: round(config.initialCapital, 2),
    nav: round(nav, 2),
    profitLoss: round(nav - config.initialCapital, 2),
    returnPct: round((nav / config.initialCapital - 1) * 100, 3),
    cash: round(cash, 2),
    cashWeight: round((cash / nav) * 100, 2),
    inceptionDate: config.inceptionDate,
    positions: positions.map((position) => ({
      symbol: position.symbol,
      company: COMPANY_NAMES[position.symbol] || position.symbol,
      shares: position.shares,
      entryPrice: round(position.entryPrice, 2),
      currentPrice: round(position.currentPrice, 2),
      costBasis: round(position.costBasis, 2),
      marketValue: round(position.marketValue, 2),
      unrealizedPL: round(position.unrealizedPL, 2),
      unrealizedReturnPct: round((position.unrealizedPL / position.costBasis) * 100, 2),
      weight: round((position.marketValue / nav) * 100, 2),
    })),
    priceSource: "Alpaca IEX",
    timestamp,
  };
}

export async function getFund() {
  const config = readConfig();
  let response: Response;
  try {
    response = await fetch(ALPACA_URL, {
      headers: {
        "APCA-API-KEY-ID": config.alpacaApiKey,
        "APCA-API-SECRET-KEY": config.alpacaSecretKey,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    throw new Error("Could not connect to market data. Please try again shortly.");
  }

  if (!response.ok) {
    if (response.status === 429) throw new Error("Market data is temporarily rate-limited. Please try again shortly.");
    throw new Error("Market data is temporarily unavailable.");
  }

  const data = await response.json() as { trades?: Record<string, { p?: number }> };
  const prices = Object.fromEntries(config.positions.map(({ symbol }) => [symbol, Number(data.trades?.[symbol]?.p)]));
  const fund = calculateFund(config, prices);
  const last = history.at(-1);
  if (!last || Date.parse(fund.timestamp) - Date.parse(last.timestamp) >= HISTORY_INTERVAL_MS) {
    history.push({ timestamp: fund.timestamp, nav: fund.nav, returnPct: fund.returnPct });
  }
  return fund;
}

export function getHistory() {
  return history.slice();
}
