# me

One page with what matters today, at `me.hmmr.dev` behind Cloudflare Access, for one person: what needs
doing, net worth, open invoices and hours, this month's rent, the air in a few places, and prices.
English and German, picked like in the sibling apps.

SvelteKit 3 (Svelte 5) on Node, SQLite through the built-in `node:sqlite`, one container; the same
setup as [wealth](https://github.com/mqqx/wealth). Why something is built the way it is, is in
[docs/decisions.md](docs/decisions.md).

## Where the figures come from

| What             | Source                                                              | Asked every |
| ---------------- | ------------------------------------------------------------------- | ----------- |
| Net worth        | wealth, `/api/dashboard`                                            | 5 minutes   |
| Invoices, hours  | office, `/api/dashboard`                                            | 5 minutes   |
| Rent             | rent, `/api/dashboard`; the whole flat, not one owner's half        | 5 minutes   |
| PM2.5, measured  | Air4Thai and Umweltbundesamt ([D6](docs/decisions.md#d6))           | hour        |
| PM2.5, satellite | GISTDA, where no Thai station measured ([D7](docs/decisions.md#d7)) | hour        |
| PM2.5, estimated | Open-Meteo, where neither is there ([D2](docs/decisions.md#d2))     | hour        |
| Prices           | Yahoo Finance                                                       | 30 minutes  |

Cities are picked in the page ([D4](docs/decisions.md#d4)), prices in `src/lib/tickers.ts`; a new one fetches
its past by itself.
When a source doesn't answer, its card keeps the last figures and shows how old they are.

## Development

```bash
npm install
npm run dev          # real air and prices; no apps unless .env names them
npm test && npm run check && npm run lint
npm run e2e          # browser tests against the production build, everything else stood in for
```

## Release

```bash
ops/first-deploy.sh    # once
ops/release.sh 0.2.0   # checks, image, tag, deploy to /opt/me
```

Before the first deploy: a proxied DNS record `me.hmmr.dev` in Cloudflare, the hostname added to the
Access application that wealth, office and future share, and wealth, office and rent released with
their `/api/dashboard`.
