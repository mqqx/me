import { addDays, type Day } from '#lib/days.ts';
import type { LIMITS } from '#lib/levels.ts';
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

/** The calendar day of an hour on the place's own clock */
export function dayIn(timeZone: string): (hour: number) => Day {
	// en-CA writes a date as YYYY-MM-DD
	const format = new Intl.DateTimeFormat('en-CA', {
		timeZone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	});
	return (hour) => format.format(hour * 1000);
}

export function storeAir(db: Db, city: number, timeZone: string, readings: Reading[]) {
	const day = dayIn(timeZone);
	const insert = db.prepare(
		`INSERT INTO city_air (city, hour, day, value) VALUES (?, ?, ?, ?)
		 ON CONFLICT (city, hour) DO UPDATE SET value = excluded.value`
	);
	transaction(db, () => {
		// Removed in the page while its air was on the way
		if (!db.prepare('SELECT 1 FROM city WHERE id = ?').get(city)) return;
		for (const { hour, value } of readings) insert.run(city, hour, day(hour), value);
	});
}

type AirDay = { day: Day; value: number; estimated: boolean };
export type Air = {
	now: (Reading & { estimated: boolean }) | null;
	/** The last 24 hours, oldest first */
	lastDay: number[];
	/** The average of the last 365 days: of the measured ones, or the estimates without a station */
	year: number | null;
	/** How many measured days the average and the shares are made of */
	measuredDays: number;
	/** The share of measured days above each limit, null without a station */
	over: Record<(typeof LIMITS)[number], number> | null;
	/** Daily averages, oldest first; today's covers the hours so far */
	days: AirDay[];
};

const DAY = 86_400;
/** Some archived days only hold the hours of daylight; their average comes out the same (D6) */
const HOURS_FOR_A_DAY = 9;
/** Stations report an hour or two late */
const NOW_AT_MOST_OLD = 6 * 3600;

const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

function estimatesOf(db: Db, city: number, now: number) {
	const lastDay = db
		.prepare(
			'SELECT hour, value FROM city_air WHERE city = ? AND hour <= ? AND hour > ? ORDER BY hour'
		)
		.all(city, now, now - DAY) as Reading[];
	const days = db
		.prepare(
			`SELECT day, avg(value) AS value FROM city_air
			 WHERE city = ? AND hour <= ? AND hour > ? GROUP BY day ORDER BY day`
		)
		.all(city, now, now - 380 * DAY) as { day: Day; value: number }[];
	const { year } = db
		.prepare('SELECT avg(value) AS year FROM city_air WHERE city = ? AND hour <= ? AND hour > ?')
		.get(city, now, now - 365 * DAY) as { year: number | null };
	return { lastDay, days, year };
}

function measuredOf(db: Db, city: number, now: number, today: Day) {
	const lastDay = db
		.prepare(
			`SELECT hour, avg(value) AS value FROM measured
			 WHERE city = ? AND hour <= ? AND hour > ? GROUP BY hour ORDER BY hour`
		)
		.all(city, now, now - DAY) as Reading[];
	// Each station's day first, so one with missing hours still counts as much as the others
	const days = db
		.prepare(
			`SELECT day, avg(value) AS value FROM (
				SELECT day, avg(value) AS value FROM measured
				WHERE city = ? AND hour <= ? AND hour > ?
				GROUP BY station, day HAVING count(*) >= ? OR day = ?
			) GROUP BY day ORDER BY day`
		)
		.all(city, now, now - 380 * DAY, HOURS_FOR_A_DAY, today) as { day: Day; value: number }[];
	return { lastDay, days };
}

export function airOf(db: Db, city: number, now: number): Air {
	const zone = db.prepare('SELECT time_zone AS zone FROM city WHERE id = ?').get(city);
	if (!zone) return { now: null, lastDay: [], year: null, measuredDays: 0, over: null, days: [] };
	const today = dayIn(String(zone.zone))(now);
	const estimates = estimatesOf(db, city, now);
	const measured = measuredOf(db, city, now, today);

	const latest = measured.lastDay.at(-1);
	const isMeasured = latest !== undefined && latest.hour > now - NOW_AT_MOST_OLD;
	const { lastDay } = isMeasured ? measured : estimates;
	const current = lastDay.at(-1);

	const byDay = new Map(measured.days.map(({ day, value }) => [day, value]));
	const whole = measured.days
		.filter(({ day }) => day < today && day >= addDays(today, -365))
		.map(({ value }) => value);
	const share = (limit: number) => whole.filter((value) => value > limit).length / whole.length;
	return {
		now: current ? { ...current, estimated: !isMeasured } : null,
		lastDay: lastDay.map(({ value }) => value),
		year: whole.length ? average(whole) : estimates.year,
		measuredDays: whole.length,
		over: whole.length ? { 15: share(15), 25: share(25) } : null,
		days: mergeDays(estimates.days, byDay)
	};
}

/** A new city's estimates come last, so until they are there its past is still on the way */
function mergeDays(estimates: { day: Day; value: number }[], measured: Map<Day, number>): AirDay[] {
	if (!estimates.length) return [];
	const days = new Map(estimates.map(({ day, value }) => [day, { day, value, estimated: true }]));
	for (const [day, value] of measured) days.set(day, { day, value, estimated: false });
	return [...days.values()].sort((a, b) => (a.day < b.day ? -1 : 1));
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
