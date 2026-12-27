import { PLACES, type PlaceId } from '#lib/places.ts';
import type { Day } from '#lib/days.ts';
import { transaction, type Db } from './db.ts';
import { failed, succeeded } from './sources.ts';

/** Hours in seconds since 1970, values in µg/m³ */
export type Reading = { hour: number; value: number };

type Answer = { hourly?: { time?: number[]; pm2_5?: (number | null)[] } };

export function parseAir(body: unknown, places: number): Reading[][] {
	const answers = (Array.isArray(body) ? body : [body]) as Answer[];
	if (answers.length !== places) throw new Error('Open-Meteo sent no air quality');
	return answers.map(({ hourly }) => {
		const { time, pm2_5 } = hourly ?? {};
		if (!time || !pm2_5) throw new Error('Open-Meteo sent no air quality');
		return time.flatMap((hour, i) => {
			const value = pm2_5[i];
			return typeof value === 'number' ? [{ hour, value }] : [];
		});
	});
}

export function storeAir(db: Db, place: PlaceId, timeZone: string, readings: Reading[]) {
	// en-CA writes a date as YYYY-MM-DD
	const dayAt = new Intl.DateTimeFormat('en-CA', {
		timeZone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	});
	const insert = db.prepare(
		`INSERT INTO air (place, hour, day, value) VALUES (?, ?, ?, ?)
		 ON CONFLICT (place, hour) DO UPDATE SET value = excluded.value`
	);
	transaction(db, () => {
		for (const { hour, value } of readings)
			insert.run(place, hour, dayAt.format(hour * 1000), value);
	});
}

export type Air = {
	now: Reading | null;
	/** The last 24 hours, oldest first */
	lastDay: number[];
	/** Daily averages, oldest first; today's covers the hours so far */
	days: { day: Day; value: number }[];
};

export function airOf(db: Db, place: PlaceId, now: number): Air {
	const lastDay = db
		.prepare('SELECT hour, value FROM air WHERE place = ? AND hour <= ? AND hour > ? ORDER BY hour')
		.all(place, now, now - 24 * 3600) as Reading[];
	const days = db
		.prepare(
			`SELECT day, avg(value) AS value FROM air
			 WHERE place = ? AND hour <= ? AND hour > ? GROUP BY day ORDER BY day`
		)
		.all(place, now, now - 380 * 86_400) as Air['days'];
	return {
		now: lastDay.length ? { ...lastDay[lastDay.length - 1] } : null,
		lastDay: lastDay.map((r) => r.value),
		days: days.map((d) => ({ ...d }))
	};
}

/** The last days, or the whole last year while a place has no history yet (D2) */
export async function fetchAir(db: Db, api: string, now: number, fetcher: typeof fetch = fetch) {
	const known = db.prepare('SELECT 1 FROM air WHERE place = ? LIMIT 1');
	const complete = PLACES.every((place) => known.get(place.id));
	const day = (seconds: number) => new Date(seconds * 1000).toISOString().slice(0, 10);
	const url = new URL('/v1/air-quality', api);
	url.search = new URLSearchParams({
		latitude: PLACES.map((p) => p.latitude).join(),
		longitude: PLACES.map((p) => p.longitude).join(),
		hourly: 'pm2_5',
		timeformat: 'unixtime',
		start_date: day(now - (complete ? 7 : 380) * 86_400),
		end_date: day(now)
	}).toString();
	try {
		const response = await fetcher(url, { signal: AbortSignal.timeout(60_000) });
		if (!response.ok) throw new Error(`Open-Meteo answered ${response.status}`);
		const readings = parseAir(await response.json(), PLACES.length);
		PLACES.forEach((place, i) => storeAir(db, place.id, place.timeZone, readings[i]));
		succeeded(db, 'air', now);
	} catch (e) {
		failed(db, 'air', e);
	}
}
