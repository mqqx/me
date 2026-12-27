import { addDays, type Day } from '#lib/days.ts';
import { TICKERS } from '#lib/tickers.ts';
import { transaction, type Db } from './db.ts';
import { failed, succeeded } from './sources.ts';

export type Quote = { day: Day; close: number };

type Chart = {
	chart?: {
		error?: { description?: string } | null;
		result?:
			| {
					meta: {
						gmtoffset?: number;
						regularMarketPrice?: number;
						regularMarketTime?: number;
					};
					timestamp?: number[];
					indicators?: { quote?: { close?: (number | null)[] }[] };
			  }[]
			| null;
	};
};

export function parseYahooChart(body: unknown): Quote[] {
	const chart = (body as Chart)?.chart;
	const result = chart?.result?.[0];
	if (!result) throw new Error(chart?.error?.description ?? 'Yahoo sent no chart');
	const { gmtoffset = 0, regularMarketPrice, regularMarketTime } = result.meta;
	// The exchange's own calendar day, not UTC's
	const dayOf = (seconds: number) =>
		new Date((seconds + gmtoffset) * 1000).toISOString().slice(0, 10);
	const closes = result.indicators?.quote?.[0]?.close ?? [];
	const quotes = new Map<Day, number>();
	(result.timestamp ?? []).forEach((time, i) => {
		const close = closes[i];
		if (typeof close === 'number') quotes.set(dayOf(time), close);
	});
	// The latest trade of a day that is still open
	if (regularMarketPrice && regularMarketTime)
		quotes.set(dayOf(regularMarketTime), regularMarketPrice);
	return [...quotes].map(([day, close]) => ({ day, close }));
}

export function storeQuotes(db: Db, symbol: string, quotes: Quote[]) {
	const insert = db.prepare(
		`INSERT INTO price (symbol, day, close) VALUES (?, ?, ?)
		 ON CONFLICT (symbol, day) DO UPDATE SET close = excluded.close`
	);
	transaction(db, () => {
		for (const { day, close } of quotes) insert.run(symbol, day, close);
	});
}

export type Price = {
	now: number;
	/** Change against the close before, as a fraction; null without one */
	day: number | null;
	/** Change against the last close at least 365 days old */
	year: number | null;
	/** The closes of the last year, oldest first */
	line: number[];
};

export function priceOf(db: Db, symbol: string, today: Day): Price | null {
	const quotes = db
		.prepare('SELECT day, close FROM price WHERE symbol = ? AND day <= ? ORDER BY day')
		.all(symbol, today) as Quote[];
	if (!quotes.length) return null;
	const yearAgo = addDays(today, -365);
	const now = quotes[quotes.length - 1].close;
	const change = (then: Quote | undefined) => (then ? now / then.close - 1 : null);
	return {
		now,
		day: change(quotes[quotes.length - 2]),
		year: change(quotes.findLast((q) => q.day <= yearAgo)),
		line: quotes.filter((q) => q.day >= yearAgo).map((q) => q.close)
	};
}

/** The last month, or two years for a symbol that has no history yet (D3) */
export async function fetchPrices(db: Db, api: string, now: number, fetcher: typeof fetch = fetch) {
	const known = db.prepare('SELECT 1 FROM price WHERE symbol = ? LIMIT 1');
	const fetchOne = async (symbol: string) => {
		const url = new URL(`/v8/finance/chart/${encodeURIComponent(symbol)}`, api);
		url.search = new URLSearchParams({
			range: known.get(symbol) ? '1mo' : '2y',
			interval: '1d'
		}).toString();
		const response = await fetcher(url, {
			// Yahoo answers 429 to requests without a browser-like agent
			headers: { 'user-agent': 'Mozilla/5.0 (compatible)' },
			signal: AbortSignal.timeout(15_000)
		});
		if (!response.ok) throw new Error(`Yahoo answered ${response.status} for ${symbol}`);
		storeQuotes(db, symbol, parseYahooChart(await response.json()));
	};
	const results = await Promise.allSettled(TICKERS.map((t) => fetchOne(t.symbol)));
	const failure = results.find((r) => r.status === 'rejected');
	if (failure) failed(db, 'prices', failure.reason);
	else succeeded(db, 'prices', now);
}
