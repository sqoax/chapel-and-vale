# Chapel & Vale

The public Chapel & Vale website, deployed as a static frontend through GitHub
Pages at `chapelandvale.com`.

## Architecture

```text
GitHub repository
  → GitHub Actions
  → static Vite build
  → GitHub Pages / chapelandvale.com

Cloudflare Worker market-data service
  → Alpaca IEX
  → fund accounting
  → contribution-adjusted performance accounting
  → persistent D1 NAV observations and capital bases
  → sanitized /api/fund and /api/history
  → browser
```

GitHub Pages cannot run the market-data service. The production frontend does
not contain Alpaca credentials; it receives sanitized public fund data from the
Worker URL configured as `VITE_FUND_API_URL`.

## Frontend development

Requirements: Node.js 22.13 or newer.

```bash
npm install
npm run dev
```

Vite prints the local frontend URL, normally `http://localhost:5173`.

## Local market-data service

Copy `.env.example` to `.env.local`, fill in the Alpaca credentials, and run:

```bash
npm run dev:api
```

Keep that command running alongside `npm run dev`. Vite proxies local `/api`
requests to `http://localhost:8787`.

## Production market data

The production API is in `worker-api/`. Alpaca credentials are encrypted
Cloudflare Worker secrets, while D1 stores at most one genuine NAV observation
per minute. The Worker exposes:

- `GET /api/fund`
- `GET /api/history`

Run `npm ci --prefix worker-api` and `npm test --prefix worker-api` for local
Worker tests. Deployment uses `npm run deploy --prefix worker-api`. Secrets are
set interactively with Wrangler and must never be placed in this repository.
Apply pending D1 migrations before deploying a Worker version that depends on
them: `npx wrangler d1 migrations apply chapel-vale-fund-history --remote --config worker-api/wrangler.jsonc`.

## Deployment

Every push to `main` runs lint, tests, a production build, and GitHub Pages
deployment. The custom domain is configured in the repository's Pages settings;
`public/CNAME` is retained as a portable declaration for static-hosting tools.
The Pages build receives the public API URL from the repository variable
`VITE_FUND_API_URL`; it is not a credential.

Useful commands:

- `npm run build` — create the static Pages artifact in `dist/`
- `npm test` — build and run accounting/security checks
- `npm run lint` — run static checks
