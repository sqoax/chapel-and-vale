# Chapel & Vale — Read This First

These instructions apply to the entire repository. Read them before inspecting or changing portfolio data.

## Source of truth and scope

- Treat `main` and `origin/main` as the source of truth. Check `git status -sb`, fetch `origin/main`, and confirm the branch is current before editing.
- The live portfolio backend is the Cloudflare Worker in `worker-api/`.
- `server/` is the old local proof of concept. Do not update it for production portfolio changes unless the user explicitly asks for POC work.
- The production frontend is the Vite/React site in `src/`, deployed through GitHub Pages with the custom domain declared in `public/CNAME`.
- Do not replace the GitHub Pages frontend, custom domain, Cloudflare Worker, D1 history, or Alpaca/IEX pricing architecture during routine portfolio updates.

## Where live portfolio data is configured

- `worker-api/wrangler.jsonc`
  - `INITIAL_CAPITAL` is total contributed capital, not current NAV.
  - Each holding has `<SYMBOL>_SHARES` and `<SYMBOL>_ENTRY_PRICE` variables.
  - These are non-secret production Worker variables and are the live portfolio configuration.
- `worker-api/src/index.ts`
  - `ALPACA_URL` lists every symbol whose latest IEX trade must be requested.
  - `COMPANY_NAMES` maps symbols to display names.
  - `PositionConfig["symbol"]` is the typed symbol union.
  - `readConfig()` builds the positions array from Worker variables.
  - `calculateFund()` generically calculates cash, market value, weights, unrealized results, and NAV for every configured position.
- `worker-api/src/worker-configuration.d.ts` is generated. Never edit it by hand; regenerate it with `npm run types --prefix worker-api` after changing `wrangler.jsonc`.
- `worker-api/test/index.spec.ts` contains the live-backend portfolio fixtures and accounting/security regression tests.
- `src/components/FundExperience.tsx` renders holdings and the holdings count from `fund.positions`; adding a normal position should not require hardcoded frontend data.

## Accounting invariants

- Cash must remain derived as:

  `total contributed capital - sum(shares × average entry price)`

- NAV must remain derived as cash plus every holding's live market value.
- Purchases and sales are transfers between cash and securities. Do not change `INITIAL_CAPITAL` unless there was an external contribution or withdrawal.
- Never count a deposit as profit.
- Preserve `calculateContributionAdjustedReturn()` and the D1 `contributed_capital` history. Do not delete, reset, backfill, or rewrite genuine historical observations merely because capital or positions changed.
- A position change with no external cash flow must keep total contributed capital unchanged.
- Never hardcode current market prices. All current prices must come from Alpaca's latest-trade endpoint using the IEX feed.

## Adding a new position

For a new symbol, update the live Worker consistently:

1. Add the symbol to `ALPACA_URL` in `worker-api/src/index.ts`.
2. Add its official company name to `COMPANY_NAMES`.
3. Add the symbol to the `PositionConfig` symbol union.
4. Add the position to `readConfig()` using `<SYMBOL>_SHARES` and `<SYMBOL>_ENTRY_PRICE`.
5. Add both variables to `worker-api/wrangler.jsonc`.
6. Run `npm run types --prefix worker-api` to regenerate Worker bindings.
7. Update the Worker test Alpaca fixture and expected symbol list.
8. Add or update assertions covering company name, shares, entry price, cost basis, derived cash, market value, weight, unrealized P/L, unrealized return, and NAV composition.
9. Keep the malformed-market-data test valid for all configured symbols.

The frontend should then display the new holding and increment the holdings count automatically from the API array.

## Adjusting an existing position

- Update the holding's total shares and weighted-average entry price in `worker-api/wrangler.jsonc`.
- Use the post-transaction totals supplied by the user when available.
- If totals must be calculated, use:

  `new average = (old shares × old average + purchased shares × purchase price) ÷ new total shares`

- Confirm the implied cost basis and derived cash before editing.
- Regenerate Worker types and update affected test expectations.
- Do not add the purchase price as a static current price.

## Capital contributions

- Update `INITIAL_CAPITAL` only when the user reports an external contribution or withdrawal.
- Keep pre-contribution D1 observations on their original contributed-capital basis.
- Verify with a regression test that adding the cash flow to NAV does not create a performance jump.
- If a schema change is necessary, add a new numbered migration in `worker-api/migrations/`; never alter an already-applied migration.

## Required validation

Run all of the following before publishing:

```bash
npm run lint
npm test
npm test --prefix worker-api
npm run check --prefix worker-api
git diff --check
```

`npm run check --prefix worker-api` verifies generated types, TypeScript, and a Wrangler deployment dry-run.

## Publishing and production verification

- Commit and push only when the user requests it. Stage only the intended files.
- A push to `main` validates and deploys the GitHub Pages frontend, but it does not deploy the Cloudflare Worker.
- When the user asks for the live site to be updated, deploy the Worker separately with `npm run deploy --prefix worker-api` after tests pass. Apply any pending D1 migration before deploying code that depends on it.
- Do not replace or expose the encrypted `ALPACA_API_KEY` or `ALPACA_SECRET_KEY` secrets. Normal portfolio variables are deployed from `worker-api/wrangler.jsonc`.
- After deployment, call the production `/api/fund` endpoint and verify:
  - total contributed capital;
  - exact share counts and displayed average costs;
  - all expected symbols and company names;
  - `priceSource` remains `Alpaca IEX`;
  - derived cash and holdings count;
  - NAV composition and contribution-adjusted return behavior.
- Confirm GitHub validation and Pages deployment succeed and that `https://chapelandvale.com` still responds on the custom domain.

## Handoff summary

Report the exact portfolio/configuration changes, derived cash, validation results, commit hash, push/deployment status, and any Cloudflare or environment action still required from the user.
