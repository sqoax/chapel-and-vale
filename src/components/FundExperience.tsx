import { useCallback, useEffect, useMemo, useState } from "react";

type Position = {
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
};

type Fund = {
  fund: string;
  initialCapital: number;
  nav: number;
  profitLoss: number;
  returnPct: number;
  cash: number;
  cashWeight: number;
  positions: Position[];
  priceSource: string;
  timestamp: string;
  inceptionDate: string | null;
};

type Observation = { timestamp: string; nav: number; returnPct: number };

const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
});

const compactMoney = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

const CHART_WIDTH = 1000;
const CHART_HEIGHT = 360;
const CHART_PAD = { top: 26, right: 26, bottom: 42, left: 62 } as const;

const configuredApiUrl = import.meta.env.VITE_FUND_API_URL?.replace(/\/$/, "");
const apiBaseUrl = configuredApiUrl || (import.meta.env.DEV ? "" : null);

function signed(value: number, suffix = "") {
  return `${value >= 0 ? "+" : "−"}${Math.abs(value).toFixed(2)}${suffix}`;
}

function HistoryChart({ history, unavailable }: { history: Observation[]; unavailable: boolean }) {
  const chart = useMemo(() => {
    if (!history.length) return null;
    const values = history.map((point) => point.returnPct);
    let min = Math.min(...values, 0);
    let max = Math.max(...values, 0);
    const spread = Math.max(max - min, 0.5);
    min -= spread * 0.25;
    max += spread * 0.25;
    const x = (index: number) =>
      CHART_PAD.left + (history.length === 1 ? (CHART_WIDTH - CHART_PAD.left - CHART_PAD.right) / 2 : index * (CHART_WIDTH - CHART_PAD.left - CHART_PAD.right) / (history.length - 1));
    const y = (value: number) =>
      CHART_PAD.top + ((max - value) / (max - min)) * (CHART_HEIGHT - CHART_PAD.top - CHART_PAD.bottom);
    const points = history.map((point, index) => `${x(index)},${y(point.returnPct)}`).join(" ");
    const ticks = Array.from({ length: 5 }, (_, index) => max - (index * (max - min)) / 4);
    return { min, max, x, y, points, ticks };
  }, [history]);

  if (!chart) {
    return (
      <div className="chart-empty">
        <span>{unavailable ? "Live history will return with the secure data service" : "Awaiting the first live observation"}</span>
        <div />
      </div>
    );
  }

  const latest = history.at(-1)!;
  const startLabel = new Date(history[0].timestamp).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const endLabel = new Date(latest.timestamp).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

  return (
    <div className="chart-wrap">
      <svg className="history-chart" viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`} role="img" aria-label={`Fund return chart. Latest session return ${latest.returnPct.toFixed(2)} percent.`}>
        {chart.ticks.map((tick) => (
          <g key={tick}>
            <line x1={CHART_PAD.left} x2={CHART_WIDTH - CHART_PAD.right} y1={chart.y(tick)} y2={chart.y(tick)} className="grid-line" />
            <text x={CHART_PAD.left - 14} y={chart.y(tick) + 4} textAnchor="end" className="axis-label">{tick.toFixed(1)}%</text>
          </g>
        ))}
        {chart.min <= 0 && chart.max >= 0 && (
          <line x1={CHART_PAD.left} x2={CHART_WIDTH - CHART_PAD.right} y1={chart.y(0)} y2={chart.y(0)} className="zero-line" />
        )}
        {history.length > 1 ? (
          <polyline points={chart.points} className="return-line" />
        ) : (
          <circle cx={chart.x(0)} cy={chart.y(latest.returnPct)} r="5" className="return-dot" />
        )}
        <circle cx={chart.x(history.length - 1)} cy={chart.y(latest.returnPct)} r="4.5" className="return-dot" />
        <text x={CHART_PAD.left} y={CHART_HEIGHT - 12} className="axis-label">{startLabel}</text>
        <text x={CHART_WIDTH - CHART_PAD.right} y={CHART_HEIGHT - 12} textAnchor="end" className="axis-label">{endLabel}</text>
      </svg>
    </div>
  );
}

export function FundExperience() {
  const [fund, setFund] = useState<Fund | null>(null);
  const [history, setHistory] = useState<Observation[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    if (apiBaseUrl === null) {
      setError("Live reporting is paused while the secure market-data service is being connected.");
      return;
    }
    setRefreshing(true);
    try {
      const fundResponse = await fetch(`${apiBaseUrl}/api/fund`, { cache: "no-store" });
      const fundBody = await fundResponse.json() as Fund & { error?: string };
      if (!fundResponse.ok) throw new Error(fundBody.error || "Live portfolio data is temporarily unavailable.");
      setFund(fundBody);
      const historyResponse = await fetch(`${apiBaseUrl}/api/history`, { cache: "no-store" });
      const historyBody = await historyResponse.json() as Observation[];
      if (historyResponse.ok) setHistory(historyBody);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Live portfolio data is temporarily unavailable.");
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(() => void refresh(), 0);
    const timer = window.setInterval(() => void refresh(), 30_000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
    };
  }, [refresh]);

  const allocation = fund ? [
    ...fund.positions.map((position) => ({ label: position.symbol, weight: position.weight })),
    { label: "Cash", weight: fund.cashWeight },
  ] : [];

  return (
    <>
      <section className="fund-section section-shell" aria-labelledby="fund-overview-title">
        <div className="section-bar">
          <p className="eyebrow" id="fund-overview-title">Portfolio overview</p>
          <div className="live-status">
            <span className={error ? "status-dot error" : "status-dot"} />
            {error ? "Data connection interrupted" : fund ? `As of ${new Date(fund.timestamp).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}` : "Connecting to market data"}
          </div>
        </div>

        {error && !fund ? (
          <div className="data-error" role="status">
            <div>
              <span>Live data unavailable</span>
              <p>{error}</p>
            </div>
            {apiBaseUrl !== null && <button type="button" onClick={() => void refresh()} disabled={refreshing}>Try again</button>}
          </div>
        ) : (
          <div className="metrics-row" aria-live="polite">
            <div className="metric primary-metric">
              <span>Current NAV</span>
              <strong>{fund ? money.format(fund.nav) : "—"}</strong>
              <small>{fund ? `${signed(fund.profitLoss)} since inception` : "Live fund value"}</small>
            </div>
            <div className="metric">
              <span>Since inception</span>
              <strong className={fund && fund.returnPct < 0 ? "negative" : ""}>{fund ? signed(fund.returnPct, "%") : "—"}</strong>
              <small>Contribution-adjusted portfolio return</small>
            </div>
            <div className="metric">
              <span>Cash</span>
              <strong>{fund ? `${fund.cashWeight.toFixed(1)}%` : "—"}</strong>
              <small>{fund ? money.format(fund.cash) : "Uninvested capital"}</small>
            </div>
            <div className="metric">
              <span>Holdings</span>
              <strong>{fund ? String(fund.positions.length) : "—"}</strong>
              <small>Public equities</small>
            </div>
            <div className="metric">
              <span>Record begins</span>
              <strong className="date-value">{fund?.inceptionDate ? new Date(fund.inceptionDate).toLocaleDateString([], { month: "short", year: "numeric" }) : "—"}</strong>
              <small>Durable ledger forthcoming</small>
            </div>
          </div>
        )}
      </section>

      <section className="performance section-shell" id="performance">
        <div className="performance-heading">
          <div>
            <p className="eyebrow">Performance</p>
            <h2>The whole portfolio,<br />measured honestly.</h2>
          </div>
          <p>
            Fund return includes cash and every security held at each point in
            time and excludes the effect of external capital contributions. The
            chart contains only genuine observations stored by the secure
            reporting service; no historical results have been fabricated.
          </p>
        </div>
        <div className="chart-panel">
          <div className="chart-topline">
            <div>
              <span>Chapel &amp; Vale</span>
              <strong>{history.length ? signed(history.at(-1)!.returnPct, "%") : "—"}</strong>
            </div>
            <div className="timeframes" aria-label="Performance period availability">
              <button className="active" type="button">Live history</button>
              {['1D', '1W', '1M', 'YTD', 'ALL'].map((period) => <button key={period} type="button" disabled title="Additional period controls will arrive with the durable transaction ledger">{period}</button>)}
            </div>
          </div>
          <HistoryChart history={history} unavailable={Boolean(error)} />
          <div className="chart-caption">
            <span><i className="legend-line" /> Chapel &amp; Vale total fund return</span>
            <span>{history.length} live observation{history.length === 1 ? "" : "s"} · Source: {fund?.priceSource ?? "Alpaca IEX"}</span>
          </div>
        </div>
      </section>

      <section className="portfolio section-shell" id="portfolio">
        <div className="portfolio-heading">
          <div>
            <p className="eyebrow">Current portfolio</p>
            <h2>Deliberate by design.</h2>
          </div>
          <p>
            A concentrated portfolio of public businesses, complemented by a
            meaningful cash reserve when selectivity demands patience.
          </p>
        </div>

        <div className="allocation" aria-label="Portfolio allocation">
          {allocation.map((item, index) => (
            <div key={item.label} className={`allocation-slice slice-${index + 1}`} style={{ width: `${item.weight}%` }} title={`${item.label}: ${item.weight.toFixed(1)}%`} />
          ))}
        </div>
        <div className="allocation-key">
          {allocation.map((item, index) => <span key={item.label}><i className={`key-${index + 1}`} />{item.label} {item.weight.toFixed(1)}%</span>)}
        </div>

        <div className="holdings-table-wrap">
          <table className="holdings-table">
            <thead>
              <tr>
                <th>Company</th><th>Weight</th><th>Current price</th><th>Average cost</th><th>Market value</th><th>Unrealized P/L</th>
              </tr>
            </thead>
            <tbody>
              {fund?.positions.map((position) => (
                <tr key={position.symbol}>
                  <td data-label="Company"><strong>{position.symbol}</strong><span>{position.company}</span></td>
                  <td data-label="Weight">{position.weight.toFixed(2)}%</td>
                  <td data-label="Current price">{money.format(position.currentPrice)}</td>
                  <td data-label="Average cost">{money.format(position.entryPrice)}</td>
                  <td data-label="Market value">{money.format(position.marketValue)}</td>
                  <td data-label="Unrealized P/L" className={position.unrealizedPL < 0 ? "negative" : "positive"}><strong>{signed(position.unrealizedReturnPct, "%")}</strong><span>{signed(position.unrealizedPL)}</span></td>
                </tr>
              )) ?? (
                <tr className="loading-row"><td colSpan={6}>{error ? "Live holdings will return when the secure market-data service is connected." : "Connecting to live holdings…"}</td></tr>
              )}
              {fund && (
                <tr className="cash-row">
                  <td data-label="Company"><strong>CASH</strong><span>Uninvested capital</span></td>
                  <td data-label="Weight">{fund.cashWeight.toFixed(2)}%</td>
                  <td data-label="Current price">—</td><td data-label="Average cost">—</td>
                  <td data-label="Market value">{money.format(fund.cash)}</td><td data-label="Unrealized P/L">—</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="portfolio-note">
          <span>Contributed capital {fund ? compactMoney.format(fund.initialCapital) : "$1,000"}</span>
          <span>Prices reflect the latest available IEX trade and may be delayed.</span>
        </div>
      </section>
    </>
  );
}
