import { describe, expect, it } from 'vitest';
import { airOf, storeAir } from './air.ts';
import { openDb, type Db } from './db.ts';
import { fetchSatellite } from './satellite.ts';
import { snapshot } from './sources.ts';

const at = (iso: string) => Date.parse(iso) / 1000;
/** 19:30 in Thailand */
const now = at('2026-12-25T12:30:00Z');
const DAY = 86_400;
const BANGKOK = 1609350;
const PATTAYA = 1614295;
const NUREMBERG = 2861650;
const API = 'https://satellite.example.com';

const isoDay = (seconds: number) => new Date(seconds * 1000).toISOString().slice(0, 10);

/** Answers like GISTDA: a calendar month up to the day asked, but only up to yesterday or today */
function world({ value = () => 20, down = false, outside = false }: World = {}) {
	const asked: URL[] = [];
	const fetcher: typeof fetch = async (input) => {
		const url = new URL(String(input));
		asked.push(url);
		if (down) return new Response('<!doctype html><html></html>');
		if (url.pathname === '/rest/getPm25byLocation')
			return Response.json({ data: { loc: outside ? { tb_tn: '-' } : { tb_idn: 200408 } } });
		if (url.pathname === '/rest/getPM25byTambon24hrs')
			return Response.json({
				graphHistory24hrs: [
					[30, '2026-12-25T18:00:00.000Z'],
					[40, '2026-12-25T19:00:00.000Z']
				]
			});
		const until = new Date(`${url.searchParams.get('dt1')}T00:00:00Z`);
		const from = new Date(until);
		from.setUTCMonth(from.getUTCMonth() - 1);
		const lines = ['\ufeffจังหวัด, อำเภอ, ตำบล, PM2.5, วันที่'];
		for (let t = from.getTime() / 1000; t <= until.getTime() / 1000; t += DAY)
			lines.push(`ชลบุรี,บางละมุง,นาเกลือ,${value(isoDay(t))},${isoDay(t)}`);
		return new Response(lines.join('\n'));
	};
	return { asked, fetcher };
}
type World = { value?: (day: string) => number; down?: boolean; outside?: boolean };

function estimate(db: Db, city: number) {
	storeAir(
		db,
		city,
		'Asia/Bangkok',
		Array.from({ length: 380 }, (_, i) => ({ hour: now - i * DAY, value: 5 }))
	);
}

function measure(db: Db, city: number, days: string[], value: number) {
	db.prepare("INSERT INTO city_station VALUES (?, 'x', 13.7, 100.5)").run(city);
	const insert = db.prepare("INSERT INTO measured VALUES (?, 'x', ?, ?, ?)");
	for (const day of days)
		for (let hour = 0; hour < 12; hour++)
			insert.run(city, at(`${day}T00:00:00Z`) + hour * 3600, day, value);
}
const daysBefore = (count: number) =>
	Array.from({ length: count }, (_, i) => isoDay(now - (i + 1) * DAY));

describe('fetchSatellite', () => {
	it('shouldFillTheWholeYearOfACityWithoutAStation_andCountIt', async () => {
		const db = openDb(':memory:');
		estimate(db, PATTAYA);
		await fetchSatellite(db, API, now, world().fetcher);
		const air = airOf(db, PATTAYA, now);
		// GISTDA reads too high, by about a sixth where no station tells
		expect(air.year).toBeCloseTo(20 * 0.84);
		expect(air).toMatchObject({ measuredDays: 0, satelliteDays: 365, over: { 15: 1, 25: 0 } });
		expect(air.days.filter(({ source }) => source !== 'satellite')).toEqual([]);
	});

	it('shouldReadTheHoursOnThaiTime_forTheCurrentValue', async () => {
		const db = openDb(':memory:');
		estimate(db, PATTAYA);
		await fetchSatellite(db, API, now, world().fetcher);
		const { now: current } = airOf(db, PATTAYA, now);
		expect(current).toMatchObject({ hour: at('2026-12-25T12:00:00Z'), source: 'satellite' });
		expect(current?.value).toBeCloseTo(40 * 0.84);
	});

	it('shouldOnlyFillTheGapsOfAStation_scaledToWhatItMeasured', async () => {
		const db = openDb(':memory:');
		estimate(db, BANGKOK);
		measure(db, BANGKOK, daysBefore(40), 10);
		await fetchSatellite(db, API, now, world().fetcher);
		const air = airOf(db, BANGKOK, now);
		expect(air).toMatchObject({ measuredDays: 40, satelliteDays: 325 });
		expect(air.days.find(({ day }) => day === '2026-12-24')).toEqual({
			day: '2026-12-24',
			value: 10,
			source: 'station'
		});
		const filled = air.days.find(({ day }) => day === '2026-03-01');
		expect(filled?.source).toBe('satellite');
		expect(filled?.value).toBeCloseTo(10);
	});

	it('shouldNotTrustAFewSharedDaysForTheScale', async () => {
		const db = openDb(':memory:');
		estimate(db, BANGKOK);
		measure(db, BANGKOK, daysBefore(29), 1);
		await fetchSatellite(db, API, now, world().fetcher);
		const filled = airOf(db, BANGKOK, now).days.find(({ day }) => day === '2026-03-01');
		expect(filled?.value).toBeCloseTo(20 * 0.84);
	});

	it('shouldAskOnlyForTheLastMonth_onceTheYearIsThere', async () => {
		const db = openDb(':memory:');
		await fetchSatellite(db, API, now, world().fetcher);
		const later = world({ value: () => 40 });
		await fetchSatellite(db, API, now + 3600, later.fetcher);
		const months = later.asked.filter((url) => url.searchParams.has('dt1'));
		expect(new Set(months.map((url) => url.searchParams.get('dt1')))).toEqual(
			new Set(['2026-12-25'])
		);
		expect(later.asked.some((url) => url.pathname.endsWith('Location'))).toBe(false);
	});

	it('shouldFillWhatWasMissed_afterALongPause', async () => {
		const db = openDb(':memory:');
		await fetchSatellite(db, API, now - 90 * DAY, world().fetcher);
		await fetchSatellite(db, API, now, world().fetcher);
		estimate(db, PATTAYA);
		expect(airOf(db, PATTAYA, now).satelliteDays).toBe(365);
	});

	it('shouldAskNothingForACityOutsideThailand', async () => {
		const db = openDb(':memory:');
		db.exec(`DELETE FROM city WHERE id <> ${NUREMBERG}`);
		const { asked, fetcher } = world();
		await fetchSatellite(db, API, now, fetcher);
		expect(asked).toEqual([]);
	});

	it('shouldLeaveAPlaceGistdaDoesNotKnow_toTheEstimates', async () => {
		const db = openDb(':memory:');
		estimate(db, PATTAYA);
		await fetchSatellite(db, API, now, world({ outside: true }).fetcher);
		expect(airOf(db, PATTAYA, now)).toMatchObject({ satelliteDays: 0, over: null, year: 5 });
		expect(snapshot(db, 'satellite')?.failing).toBe(false);
	});

	it('shouldKeepWhatIsThere_whenTheServiceSendsAWebPageInstead', async () => {
		const db = openDb(':memory:');
		estimate(db, PATTAYA);
		await fetchSatellite(db, API, now, world().fetcher);
		await fetchSatellite(db, API, now + 3600, world({ down: true }).fetcher);
		expect(snapshot(db, 'satellite')?.failing).toBe(true);
		expect(airOf(db, PATTAYA, now).satelliteDays).toBe(365);
	});
});
