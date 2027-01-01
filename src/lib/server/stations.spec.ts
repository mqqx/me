import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { airOf, storeAir } from './air.ts';
import { openDb, type Db } from './db.ts';
import { snapshot } from './sources.ts';
import { fetchStations, nearest, type StationApis } from './stations.ts';

const at = (iso: string) => Date.parse(iso) / 1000;
const now = at('2026-12-25T12:30:00Z');
const BANGKOK = 1609350;
const KHON_KAEN = 1609776;
const PATTAYA = 1614295;
const NUREMBERG = 2861650;

const apis: StationApis = {
	thai: 'https://thai.example.com',
	german: 'https://german.example.com',
	archive: 'https://archive.example.com'
};

const pad = (n: number) => String(n).padStart(2, '0');
const hours = (day: string, from: number, to: number, value: number | null) =>
	Array.from({ length: to - from + 1 }, (_, i) => ({
		DATETIMEDATA: `${day} ${pad(from + i)}:00:00`,
		PM25: value
	}));

type World = {
	thaiStations?: unknown[];
	thai?: Record<string, unknown[]>;
	german?: Record<string, Record<string, unknown[]>>;
	archive?: Record<string, string>;
	down?: string;
};

const thaiStation = (stationID: string, lat: number, long: number, value = '20') => ({
	stationID,
	lat: String(lat),
	long: String(long),
	AQILast: { PM25: { value } }
});
const thaiStations = [
	thaiStation('bkp92t', 13.76415, 100.499077),
	thaiStation('far', 12.7, 101.17)
];

function world(world: World) {
	const asked: URL[] = [];
	const fetcher: typeof fetch = async (input) => {
		const url = new URL(String(input));
		asked.push(url);
		const q = url.searchParams;
		if (url.origin === world.down) return new Response('', { status: 503 });
		if (url.pathname === '/services/getNewAQI_JSON.php')
			return Response.json({ stations: world.thaiStations ?? thaiStations });
		if (url.pathname === '/forweb/getHistoryData.php') {
			const all = (world.thai?.[q.get('stationID')!] ?? []) as { DATETIMEDATA: string }[];
			const data = all.filter(({ DATETIMEDATA: d }) => d.slice(0, 10) >= q.get('sdate')!);
			return Response.json({ stations: [{ data }] });
		}
		if (url.pathname.endsWith('/stations/json'))
			return Response.json({
				data: {
					487: row('487', 11.0884, 49.4459),
					492: row('492', 11.0248, 49.4622),
					// Measures other things, but no PM2.5
					540: row('540', 11.0361, 49.4405)
				}
			});
		if (url.pathname.endsWith('/measures/json')) {
			const station = q.get('station');
			const data = station ? { [station]: world.german?.[station] ?? [] } : (world.german ?? {});
			return Response.json({ data });
		}
		if (url.origin === apis.archive && q.has('prefix')) {
			const keys = Object.keys(world.archive ?? {}).filter((k) => k.startsWith(q.get('prefix')!));
			return new Response(keys.map((key) => `<Key>${key}</Key>`).join(''));
		}
		const file = world.archive?.[url.pathname.slice(1)];
		return file ? new Response(gzipSync(file)) : new Response('', { status: 404 });
	};
	return { asked, fetcher };
}
const row = (id: string, lon: number, lat: number) => [
	id,
	'DEXX',
	'Name',
	'Town',
	'',
	'2006-11-01',
	null,
	String(lon),
	String(lat)
];

/** The page shows a city once its estimates are there */
function estimate(db: Db, city: number, timeZone = 'Asia/Bangkok') {
	storeAir(db, city, timeZone, [
		{ hour: at('2026-12-23T05:00:00Z'), value: 5 },
		{ hour: at('2026-12-24T05:00:00Z'), value: 5 },
		{ hour: at('2026-12-25T12:00:00Z'), value: 5 }
	]);
}

describe('nearest', () => {
	const city = { latitude: 13.75, longitude: 100.5 };
	// 0.009 degrees of latitude are 1 km
	const north = (km: number) => ({
		id: `${km} km`,
		latitude: 13.75 + km * 0.009,
		longitude: 100.5
	});
	it.each([
		['the four nearest around the centre', [6, 1, 4, 2, 3, 4.5], [1, 2, 3, 4]],
		['only one when it lies further out', [9, 8, 30], [8]],
		['none beyond 10 km', [11, 30], []]
	])('should pick %s', (_, all, picked) => {
		expect(nearest(city, all.map(north)).map((s) => s.id)).toEqual(picked.map((km) => `${km} km`));
	});
});

describe('fetchStations', () => {
	it('shouldPutMeasuredDaysInPlaceOfEstimates', async () => {
		const db = openDb(':memory:');
		estimate(db, BANGKOK);
		const { fetcher } = world({
			thai: { bkp92t: [...hours('2026-12-24', 0, 23, 30), ...hours('2026-12-25', 0, 18, 40)] }
		});
		await fetchStations(db, apis, now, fetcher);
		const air = airOf(db, BANGKOK, now);
		expect(air.days).toEqual([
			{ day: '2026-12-23', value: 5, source: 'model' },
			{ day: '2026-12-24', value: 30, source: 'station' },
			{ day: '2026-12-25', value: 40, source: 'station' }
		]);
		expect(air.now).toEqual({ hour: at('2026-12-25T11:00:00Z'), value: 40, source: 'station' });
		expect(air.measuredDays).toBe(1);
	});

	it('shouldAverageTheStationsOfACity', async () => {
		const db = openDb(':memory:');
		estimate(db, BANGKOK);
		const { fetcher } = world({
			thaiStations: [thaiStations[0], thaiStation('bkp61t', 13.756281, 100.514267)],
			thai: {
				// The second misses half the day, which must not make it count half
				bkp92t: hours('2026-12-24', 0, 23, 30),
				bkp61t: hours('2026-12-24', 6, 17, 10)
			}
		});
		await fetchStations(db, apis, now, fetcher);
		expect(airOf(db, BANGKOK, now).year).toBe(20);
	});

	it('shouldLeaveACityWithoutAStationNearby_toTheEstimates', async () => {
		const db = openDb(':memory:');
		estimate(db, PATTAYA);
		await fetchStations(db, apis, now, world({}).fetcher);
		expect(airOf(db, PATTAYA, now)).toMatchObject({
			now: { value: 5, source: 'model' },
			year: 5,
			measuredDays: 0,
			over: null
		});
	});

	it('shouldReadOlderDaysFromTheArchive_whereTheThaiServiceForgotThem', async () => {
		const db = openDb(':memory:');
		estimate(db, BANGKOK);
		const line = (hour: string, parameter: string, value: string) =>
			`225647,1,"Office, Bangkok-1","${hour}+07:00","13.76","100.49","${parameter}","µg/m³","${value}"`;
		const file = (day: string, value: string) =>
			[
				'"location_id","sensors_id","location","datetime","lat","lon","parameter","units","value"',
				...Array.from({ length: 12 }, (_, i) => line(`${day}T${pad(i + 6)}:00:00`, 'pm25', value)),
				line(`${day}T07:00:00`, 'pm10', '900'),
				line(`${day}T18:00:00`, 'pm25', '-1.0')
			].join('\n');
		const path = 'records/csv.gz/locationid=225647/year=2026/month=';
		const { fetcher, asked } = world({
			thai: { bkp92t: hours('2026-12-24', 0, 23, 30) },
			archive: {
				[`${path}03/location-225647-20260301.csv.gz`]: file('2026-03-01', '50.5'),
				[`${path}12/location-225647-20261224.csv.gz`]: file('2026-12-24', '99')
			}
		});
		await fetchStations(db, apis, now, fetcher);
		const days = airOf(db, BANGKOK, now).days.filter((day) => day.source === 'station');
		expect(days).toEqual([
			{ day: '2026-03-01', value: 50.5, source: 'station' },
			{ day: '2026-12-24', value: 30, source: 'station' }
		]);

		const before = asked.length;
		await fetchStations(db, apis, now + 3600, fetcher);
		const history = asked.slice(before).flatMap((url) => url.searchParams.get('sdate') ?? []);
		expect(history).toEqual(['2026-12-17']);
	});

	it('retries an empty German response and backfills from stations reporting earlier in the week', async () => {
		const db = openDb(':memory:');
		estimate(db, NUREMBERG, 'Europe/Berlin');
		const earlier = '2026-12-18 04:00:00';
		const measured = { [earlier]: [9, 2, 7, '', '1'], '2026-12-25 12:00:00': [9, 2, 12, '', '1'] };
		const source = world({ german: { 487: measured } });
		let outage = true;
		const fetcher: typeof fetch = async (input) => {
			const url = new URL(String(input));
			if (
				!url.searchParams.has('station') &&
				url.origin === apis.german &&
				(outage ||
					url.searchParams.get('date_from') !== '2026-12-18' ||
					url.searchParams.get('date_to') !== '2026-12-24' ||
					url.searchParams.get('time_from') !== '1' ||
					url.searchParams.get('time_to') !== '24')
			)
				return Response.json({ data: {} });
			return source.fetcher(input);
		};
		await fetchStations(db, apis, now, fetcher);
		expect(airOf(db, NUREMBERG, now).now?.source).not.toBe('station');
		outage = false;
		await fetchStations(db, apis, now + 3600, fetcher);
		expect(airOf(db, NUREMBERG, now + 3600).now?.source).toBe('station');
		expect(
			db.prepare('SELECT min(day) AS first FROM measured WHERE city = ?').get(NUREMBERG)
		).toEqual({ first: '2026-12-18' });
	});

	it('shouldReadTheGermanHoursAsWinterTime_fromStationsWithPm25Only', async () => {
		const db = openDb(':memory:');
		estimate(db, NUREMBERG, 'Europe/Berlin');
		const measured = { '2026-12-25 12:00:00': [9, 2, 7, '2026-12-25 13:00:00', '1'] };
		const { fetcher, asked } = world({ german: { 487: measured, 492: measured } });
		await fetchStations(db, apis, now, fetcher);
		expect(airOf(db, NUREMBERG, now).now).toEqual({
			hour: at('2026-12-25T11:00:00Z'),
			value: 7,
			source: 'station'
		});
		expect(asked.some((url) => url.searchParams.get('station') === '540')).toBe(false);
	});

	it('shouldKeepTheOtherCountryGoing_whenOneServiceIsDown', async () => {
		const db = openDb(':memory:');
		estimate(db, NUREMBERG, 'Europe/Berlin');
		const german = { 492: { '2026-12-25 12:00:00': [9, 2, 7, '', '1'] } };
		await fetchStations(db, apis, now, world({ german, down: apis.thai }).fetcher);
		expect(airOf(db, NUREMBERG, now).now?.value).toBe(7);
		const { failing } = db.prepare("SELECT failing FROM source WHERE name = 'stations'").get()!;
		expect(failing).toBe(1);

		await fetchStations(db, apis, now, world({ german }).fetcher);
		expect(snapshot(db, 'stations')?.failing).toBe(false);
	});
});

describe('the shares of days', () => {
	it('counts only daily averages strictly above 35', async () => {
		const db = openDb(':memory:');
		estimate(db, KHON_KAEN);
		const { fetcher } = world({
			thaiStations: [thaiStation('46t', 16.445329, 102.835251)],
			thai: { '46t': [...hours('2026-12-23', 0, 23, 35), ...hours('2026-12-24', 0, 23, 36)] }
		});
		await fetchStations(db, apis, now, fetcher);
		expect(airOf(db, KHON_KAEN, now).over).toEqual({ 15: 1, 25: 1, 35: 0.5 });
	});

	it('shouldCountOnlyWholeMeasuredDaysOfTheLastYear', async () => {
		const db = openDb(':memory:');
		estimate(db, KHON_KAEN);
		const { fetcher } = world({
			thaiStations: [thaiStation('46t', 16.445329, 102.835251)],
			thai: {
				'46t': [
					...hours('2025-12-20', 0, 23, 200),
					...hours('2026-12-20', 0, 23, 15),
					...hours('2026-12-21', 0, 23, 16),
					...hours('2026-12-22', 0, 23, 26),
					// Too few hours to speak for the day
					...hours('2026-12-23', 0, 7, 200),
					...hours('2026-12-24', 0, 23, 3),
					// Today is not over
					...hours('2026-12-25', 0, 18, 200)
				]
			}
		});
		await fetchStations(db, apis, now, fetcher);
		const air = airOf(db, KHON_KAEN, now);
		expect(air).toMatchObject({ year: 15, measuredDays: 4, over: { 15: 0.5, 25: 0.25 } });
		expect(air.days.find((d) => d.day === '2026-12-23')).toMatchObject({ source: 'model' });
	});

	it('shouldFallBackToTheEstimateForNow_whenTheStationsWentQuiet', async () => {
		const db = openDb(':memory:');
		estimate(db, BANGKOK);
		const thai = {
			bkp92t: [...hours('2026-12-24', 0, 23, 30), ...hours('2026-12-25', 0, 18, null)]
		};
		await fetchStations(db, apis, now, world({ thai }).fetcher);
		expect(airOf(db, BANGKOK, now).now).toMatchObject({ value: 5, source: 'model' });
	});
});
