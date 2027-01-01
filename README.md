# me

A personal dashboard: one page with what matters today. What needs doing, net worth, open invoices,
this month's rent, the air in a few cities, and prices.

![The dashboard with warnings, net worth, invoices, rent, air quality and prices](docs/screenshots/dashboard.webp)

All figures in this picture are made up.

## What it does

- **Puts what needs someone first:** an overdue invoice or a missing rent is at the top, one click from
  where it is dealt with.
- **Shows a year of PM2.5 per city**, and how many days were above 15, 25 and 35 µg/m³.
- **Prefers measured air over estimates:** official stations first, satellites where there is none, a
  model only after that, and estimates are marked as such.
- **Keeps working when a source doesn't:** the card shows the last figures and how old they are.
- **Hides the amounts** with one click. English and German, light and dark.

![Daily PM2.5 over a year for Bangkok, Phuket, Munich and Nuremberg](docs/screenshots/air-quality.webp)

## Where the figures come from

| What             | Source                                                              | Asked every |
| ---------------- | ------------------------------------------------------------------- | ----------- |
| Net worth        | `wealth`, a private app                                             | 5 minutes   |
| Invoices, hours  | [office](https://github.com/mqqx/office)                            | 5 minutes   |
| Rent             | `rent`, a private app                                               | 5 minutes   |
| PM2.5, measured  | Air4Thai and Umweltbundesamt ([D6](docs/decisions.md#d6))           | hour        |
| PM2.5, satellite | GISTDA, where no Thai station measured ([D7](docs/decisions.md#d7)) | hour        |
| PM2.5, estimated | Open-Meteo, where neither is there ([D2](docs/decisions.md#d2))     | hour        |
| Prices           | Yahoo Finance                                                       | 30 minutes  |

Cities are picked in the page ([D4](docs/decisions.md#d4)), prices in `src/lib/tickers.ts`; a new one
fetches its past by itself. An app without an address in `.env` is left out.

## Built with

SvelteKit (Svelte 5), TypeScript, and SQLite through Node's built-in `node:sqlite`. One container, for one
person: Cloudflare Access asks for the sign-in, and the app itself checks that it is the owner.
Why it is built the way it is: [docs/decisions.md](docs/decisions.md).

## Run it

```bash
npm install
npm run dev   # real air and prices; the other apps only if .env names them
```

```bash
npm run lint && npm run check && npm test
npm run e2e   # browser tests against the production build, every source stood in for
```

## Hosting

`ops/` releases to my own server and needs a private repo, so it won't run elsewhere: `ops/first-deploy.sh`
once, then `ops/release.sh X.Y.Z`. Before the first deploy it needs a proxied DNS record, its hostname in the
Access application that wealth, office and future share, and those apps released with their `/api/dashboard`.

## License

[MIT](LICENSE)
