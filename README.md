# Chapel & Vale

The public Chapel & Vale website, deployed as a static frontend through GitHub
Pages at `chapelandvale.com`.

## Architecture

```text
GitHub repository
  → GitHub Actions
  → static Vite build
  → GitHub Pages / chapelandvale.com

Optional market-data service
  → Alpaca IEX
  → fund accounting
  → sanitized /api/fund and /api/history
  → browser
```

GitHub Pages cannot run the market-data service. The production frontend does
not contain Alpaca credentials and deliberately shows live reporting as paused
until a secure API URL is configured.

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

## Production market data later

Deploy the `server/` directory to a small server-side runtime such as a
Cloudflare Worker, Fly.io service, Render service, or equivalent. It needs:

- the Alpaca credentials as encrypted runtime secrets;
- the existing `GET /api/fund` and `GET /api/history` routes;
- HTTPS and CORS restricted to `chapelandvale.com`;
- `VITE_FUND_API_URL` set during the Pages build to that service's public URL.

No database is required for the first live-data restoration. Persistent
performance periods will later need a transaction ledger and durable NAV
observations.

## Deployment

Every push to `main` runs lint, tests, a production build, and GitHub Pages
deployment. The custom domain is configured in the repository's Pages settings;
`public/CNAME` is retained as a portable declaration for static-hosting tools.

Useful commands:

- `npm run build` — create the static Pages artifact in `dist/`
- `npm test` — build and run accounting/security checks
- `npm run lint` — run static checks
