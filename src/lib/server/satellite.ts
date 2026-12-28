import { addDays, type Day } from '#lib/days.ts';
import { dayIn, type Reading } from './air.ts';
import { cities, type City } from './cities.ts';
import { transaction, type Db } from './db.ts';
import { failed, succeeded } from './sources.ts';

const THAILAND = 'Asia/Bangkok';
const PAST_DAYS = 380;
/** An answer goes back one calendar month, which in February is no longer than this */
const DAYS_PER_ANSWER = 28;

type Place = { data: { loc: { tb_idn?: number } } };
type LastHours = { graphHistory24hrs: [value: number | null, time: string][] };
type DayValue = { day: Day; value: number };
type Ask = (path: string, params: Record<string, string>) => Promise<Response>;

async function areaOf(db: Db, city: City, ask: Ask): Promise<string | null> {
	const known = db.prepare('SELECT area FROM satellite_area WHERE city = ?').get(city.id);
	if (known) return String(known.area);
	const response = await ask('getPm25byLocation', {
		lat: String(city.latitude),
		lng: String(city.longitude)
	});
	const { tb_idn } = ((await response.json()) as Place).data.loc;
	return tb_idn ? String(tb_idn) : null;
}

async function daysUntil(area: string, day: Day, ask: Ask): Promise<DayValue[]> {
	const response = await ask('getPM25by1mTambonAsCSV', { dt1: day, id: area });
	const lines = (await response.text()).matchAll(/,([\d.]+),(\d{4}-\d\d-\d\d)\s*$/gm);
	const days = Array.from(lines, ([, value, day]) => ({ day, value: Number(value) }));
	if (!days.length) throw new Error(`GISTDA sent no days for ${area}`);
	return days;
}

async function lastHours(area: string, ask: Ask): Promise<Reading[]> {
	const response = await ask('getPM25byTambon24hrs', { tb_idn: area });
	const { graphHistory24hrs } = (await response.json()) as LastHours;
	// Marked as UTC, but it is the time in Thailand
	return graphHistory24hrs.flatMap(([value, time]) =>
		value === null ? [] : [{ hour: Date.parse(time.replace('Z', '+07:00')) / 1000, value }]
	);
}

function store(db: Db, city: City, area: string, days: DayValue[], hours: Reading[]) {
	const insertDay = db.prepare(
		`INSERT INTO satellite_day (city, day, value) VALUES (?, ?, ?)
		 ON CONFLICT (city, day) DO UPDATE SET value = excluded.value`
	);
	const insertHour = db.prepare(
		`INSERT INTO satellite_hour (city, hour, value) VALUES (?, ?, ?)
		 ON CONFLICT (city, hour) DO UPDATE SET value = excluded.value`
	);
	transaction(db, () => {
		// Removed in the page while its air was on the way
		if (!db.prepare('SELECT 1 FROM city WHERE id = ?').get(city.id)) return;
		db.prepare('INSERT INTO satellite_area VALUES (?, ?) ON CONFLICT DO NOTHING').run(
			city.id,
			area
		);
		for (const { day, value } of days) insertDay.run(city.id, day, value);
		for (const { hour, value } of hours) insertHour.run(city.id, hour, value);
	});
}

async function refresh(db: Db, city: City, today: Day, ask: Ask) {
	const area = await areaOf(db, city, ask);
	if (area === null) return;
	const { latest } = db
		.prepare('SELECT max(day) AS latest FROM satellite_day WHERE city = ?')
		.get(city.id) as { latest: Day | null };
	const from = latest ?? addDays(today, -PAST_DAYS);
	const ends = [today];
	while (addDays(ends.at(-1)!, -DAYS_PER_ANSWER) > from)
		ends.push(addDays(ends.at(-1)!, -DAYS_PER_ANSWER));
	const [hours, ...months] = await Promise.all([
		lastHours(area, ask),
		...ends.map((day) => daysUntil(area, day, ask))
	]);
	store(db, city, area, months.flat(), hours);
}

/** What GISTDA's satellites saw over each Thai city, and the whole last year for a new one (D7) */
export async function fetchSatellite(
	db: Db,
	api: string,
	now: number,
	fetcher: typeof fetch = fetch
) {
	const ask: Ask = async (path, params) => {
		const url = new URL(`/rest/${path}`, api);
		url.search = new URLSearchParams(params).toString();
		const response = await fetcher(url, { signal: AbortSignal.timeout(60_000) });
		if (!response.ok) throw new Error(`${url.host} answered ${response.status}`);
		return response;
	};
	const today = dayIn(THAILAND)(now);
	try {
		for (const city of cities(db))
			if (city.timeZone === THAILAND) await refresh(db, city, today, ask);
		succeeded(db, 'satellite', now);
	} catch (e) {
		failed(db, 'satellite', e);
	}
}
