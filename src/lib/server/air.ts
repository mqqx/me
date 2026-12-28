import type { Day } from '#lib/days.ts';
import { cities, type City } from './cities.ts';
import { transaction, type Db } from './db.ts';
import { failed, succeeded } from './sources.ts';

/** Hours in seconds since 1970, values in µg/m³ */
export type Reading = { hour: number; value: number };

type Answer = { hourly?: { time?: number[]; pm2_5?: (number | null)[] } };

export function parseAir(body: unknown, count: number): Reading[][] {
	const answers = (Array.isArray(body) ? body : [body]) as Answer[];
	if (answers.length !== count) throw new Error('Open-Meteo sent no air quality');
	return answers.map(({ hourly }) => {
		const { time, pm2_5 } = hourly ?? {};
		if (!time || !pm2_5) throw new Error('Open-Meteo sent no air quality');
		return time.flatMap((hour, i) => {
			const value = pm2_5[i];
			return typeof value === 'number' ? [{ hour, value }] : [];
		});
	});
}

export function storeAir(db: Db, city: number, timeZone: string, readings: Reading[]) {
	// en-CA writes a date as YYYY-MM-DD
	const dayAt = new Intl.DateTimeFormat('en-CA', {
		timeZone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	});
	const insert = db.prepare(
		`INSERT INTO city_air (city, hour, day, value) VALUES (?, ?, ?, ?)
		 ON CONFLICT (city, hour) DO UPDATE SET value = excluded.value`
	);
	transaction(db, () => {
		// Removed in the page while its air was on the way
		if (!db.prepare('SELECT 1 FROM city WHERE id = ?').get(city)) return;
		for (const { hour, value } of readings)
			insert.run(city, hour, dayAt.format(hour * 1000), value);
	});
}

export type Air = {
	now: Reading | null;
	/** The last 24 hours, oldest first */
	lastDay: number[];
	/** The average of the last 365 days: what is usual there */
	year: number | null;
	/** Daily averages, oldest first; today's covers the hours so far */
	days: { day: Day; value: number }[];
};

export function airOf(db: Db, city: number, now: number): Air {
	const lastDay = db
		.prepare(
			'SELECT hour, value FROM city_air WHERE city = ? AND hour <= ? AND hour > ? ORDER BY hour'
		)
		.all(city, now, now - 24 * 3600) as Reading[];
	const days = db
		.prepare(
			`SELECT day, avg(value) AS value FROM city_air
			 WHERE city = ? AND hour <= ? AND hour > ? GROUP BY day ORDER BY day`
		)
		.all(city, now, now - 380 * 86_400) as Air['days'];
	const { year } = db
		.prepare('SELECT avg(value) AS year FROM city_air WHERE city = ? AND hour <= ? AND hour > ?')
		.get(city, now, now - 365 * 86_400) as { year: number | null };
	return {
		now: lastDay.length ? { ...lastDay[lastDay.length - 1] } : null,
		lastDay: lastDay.map((r) => r.value),
		year,
		days: days.map((d) => ({ ...d }))
	};
}

async function fetchDays(
	db: Db,
	api: string,
	list: City[],
	count: number,
	now: number,
	fetcher: typeof fetch
) {
	if (!list.length) return;
	const day = (seconds: number) => new Date(seconds * 1000).toISOString().slice(0, 10);
	const url = new URL('/v1/air-quality', api);
	url.search = new URLSearchParams({
		latitude: list.map((city) => city.latitude).join(),
		longitude: list.map((city) => city.longitude).join(),
		hourly: 'pm2_5',
		timeformat: 'unixtime',
		start_date: day(now - count * 86_400),
		end_date: day(now)
	}).toString();
	const response = await fetcher(url, { signal: AbortSignal.timeout(60_000) });
	if (!response.ok) throw new Error(`Open-Meteo answered ${response.status}`);
	const readings = parseAir(await response.json(), list.length);
	list.forEach((city, i) => storeAir(db, city.id, city.timeZone, readings[i]));
}

/** The last days of every city, or the whole last year of one that has no past yet (D2) */
export async function fetchAir(db: Db, api: string, now: number, fetcher: typeof fetch = fetch) {
	const known = db.prepare('SELECT 1 FROM city_air WHERE city = ? LIMIT 1');
	const all = cities(db);
	const isKnown = (city: City) => known.get(city.id) !== undefined;
	try {
		await fetchDays(db, api, all.filter(isKnown), 7, now, fetcher);
		const added = all.filter((city) => !isKnown(city));
		await fetchDays(db, api, added, 380, now, fetcher);
		succeeded(db, 'air', now);
	} catch (e) {
		failed(db, 'air', e);
	}
}
