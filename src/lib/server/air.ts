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

/** Measured by stations, seen by satellites and scaled to the stations (D7), or a model's estimate (D2) */
export type AirSource = 'station' | 'satellite' | 'model';
type DayValue = { day: Day; value: number };
type AirDay = DayValue & { source: AirSource };
export type Air = {
	now: (Reading & { source: AirSource }) | null;
	/** The last 24 hours, oldest first */
	lastDay: number[];
	/** The average of the last 365 days: of those from stations and satellites, or else the model's */
	year: number | null;
	/** How many days the average and the shares are made of */
	measuredDays: number;
	satelliteDays: number;
	/** The share of those days above each limit, null where only the model knows the city */
	over: Record<(typeof LIMITS)[number], number> | null;
	/** Daily averages, oldest first; today's covers the hours so far */
	days: AirDay[];
};

const DAY = 86_400;
/** Some archived days only hold the hours of daylight; their average comes out the same (D6) */
const HOURS_FOR_A_DAY = 9;
/** What a satellite day is multiplied by where no station tells: they read too high by about a sixth (D7) */
const USUAL_SCALE = 0.84;
const DAYS_FOR_A_SCALE = 30;
/** Stations report an hour or two late */
const NOW_AT_MOST_OLD = 6 * 3600;

/** 53 weeks, the most the calendar shows */
const CALENDAR_DAYS = 371;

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
		.all(city, now, now - 380 * DAY) as DayValue[];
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
		.all(city, now, now - 380 * DAY, HOURS_FOR_A_DAY, today) as DayValue[];
	return { lastDay, days };
}

function satelliteOf(db: Db, city: number, now: number, today: Day, measured: DayValue[]) {
	const seen = db
		.prepare('SELECT day, value FROM satellite_day WHERE city = ? AND day <= ? AND day > ?')
		.all(city, today, addDays(today, -380)) as DayValue[];
	const byDay = new Map(seen.map(({ day, value }) => [day, value]));
	const shared = measured.filter(({ day }) => day < today && byDay.has(day));
	const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
	const scale =
		shared.length < DAYS_FOR_A_SCALE
			? USUAL_SCALE
			: sum(shared.map(({ value }) => value)) / sum(shared.map(({ day }) => byDay.get(day)!));
	const scaled = <T extends { value: number }>(list: T[]) =>
		list.map((one) => ({ ...one, value: one.value * scale }));
	const lastDay = db
		.prepare(
			'SELECT hour, value FROM satellite_hour WHERE city = ? AND hour <= ? AND hour > ? ORDER BY hour'
		)
		.all(city, now, now - DAY) as Reading[];
	return { lastDay: scaled(lastDay), days: scaled(seen) };
}

export function airOf(db: Db, city: number, now: number): Air {
	const zone = db.prepare('SELECT time_zone AS zone FROM city WHERE id = ?').get(city);
	if (!zone)
		return {
			now: null,
			lastDay: [],
			year: null,
			measuredDays: 0,
			satelliteDays: 0,
			over: null,
			days: []
		};
	const today = dayIn(String(zone.zone))(now);
	const model = estimatesOf(db, city, now);
	const station = measuredOf(db, city, now, today);
	const satellite = satelliteOf(db, city, now, today, station.days);

	const fresh = ({ lastDay }: { lastDay: Reading[] }) =>
		(lastDay.at(-1)?.hour ?? -Infinity) > now - NOW_AT_MOST_OLD;
	const [source, { lastDay }]: [AirSource, { lastDay: Reading[] }] = fresh(station)
		? ['station', station]
		: fresh(satellite)
			? ['satellite', satellite]
			: ['model', model];
	const current = lastDay.at(-1);

	const days = mergeDays(
		{ model: model.days, satellite: satellite.days, station: station.days },
		today
	);
	const counted = days.filter(
		({ day, source }) => source !== 'model' && day < today && day >= addDays(today, -365)
	);
	const measuredDays = counted.filter(({ source }) => source === 'station').length;
	const share = (limit: number) =>
		counted.filter(({ value }) => value > limit).length / counted.length;
	return {
		now: current ? { ...current, source } : null,
		lastDay: lastDay.map(({ value }) => value),
		year: counted.length ? average(counted.map(({ value }) => value)) : model.year,
		measuredDays,
		satelliteDays: counted.length - measuredDays,
		over: counted.length ? { 15: share(15), 25: share(25), 35: share(35) } : null,
		days
	};
}

/** The best source of each day. The model is asked last, so without it a new city's past is still on the way */
function mergeDays(of: Record<AirSource, DayValue[]>, today: Day): AirDay[] {
	if (!of.model.length) return [];
	const days = new Map<Day, AirDay>();
	for (const source of ['model', 'satellite', 'station'] as const)
		for (const { day, value } of of[source]) days.set(day, { day, value, source });
	return [...days.values()]
		.filter(({ day }) => day > addDays(today, -CALENDAR_DAYS))
		.sort((a, b) => (a.day < b.day ? -1 : 1));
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
