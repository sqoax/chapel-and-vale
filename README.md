# Chapel & Vale

The public-facing Chapel & Vale website and local live portfolio tracker.

## Run locally

Requirements: Node.js 22.13 or newer.

```bash
npm install
cp .env.example .env.local
# Add Alpaca credentials to .env.local
npm run dev
```

The development server prints its exact local URL. It is usually
`http://localhost:3000`; if that port is already occupied it will use the next
available port.

## Architecture

```text
React homepage
  → /api/fund and /api/history
  → server-side fund accounting
  → Alpaca IEX latest trades API
```

Alpaca credentials never enter client code or API responses. Current holdings
are configured locally while the project awaits a timestamped transaction
ledger. Performance history is honest but session-only and resets when the
development server restarts.

## Commands

- `npm run dev` — start the local site
- `npm run build` — create a production build
- `npm test` — build and run homepage/security contract checks
- `npm run lint` — run static checks

## Planned data work

The next phase should add a durable transaction ledger and persistent NAV
observations. That will unlock truthful 1D, 1W, 1M, YTD, and ALL performance
periods without retroactively changing earlier results when a new position is
added.

## Deployment and custom domain

The project is configured for Sites deployment through `.openai/hosting.json`.
Production Alpaca credentials belong in the Sites environment-variable store;
they must never be committed to GitHub.

After publishing a version, attach `chapelandvale.com` and/or
`www.chapelandvale.com` in Sites. Sites will provide the exact DNS records to
add at the domain registrar. SSL is issued automatically after those records
validate.

Every push and pull request to GitHub runs the build, tests, and lint checks in
`.github/workflows/ci.yml`.
