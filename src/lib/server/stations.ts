import { gunzipSync } from 'node:zlib';
import { dayIn, type Reading } from './air.ts';
import { cities, type City } from './cities.ts';
import { transaction, type Db } from './db.ts';
import { failed, succeeded } from './sources.ts';
import { THAI_ARCHIVE } from './thai-archive.ts';

type Point = { latitude: number; longitude: number };
export type Station = Point & { id: string };
export type StationApis = { thai: string; german: string; archive: string };

const HOUR = 3600;
const DAY = 24 * HOUR;
const PAST_DAYS = 380;
/** The Thai service forgets what is older than about three months */
const THAI_MEMORY_DAYS = 95;

const KM_PER_DEGREE = 111.2;
function kilometres(a: Point, b: Point) {
	const north = (a.latitude - b.latitude) * KM_PER_DEGREE;
	const east = (a.longitude - b.longitude) * KM_PER_DEGREE * Math.cos((a.latitude * Math.PI) / 180);
	return Math.hypot(north, east);
}

/** Up to four around the centre, so one busy road doesn't speak for the city, else the next one out */
export function nearest(city: Point, stations: Station[]): Station[] {
	const near = stations
		.map((station) => ({ station, km: kilometres(city, station) }))
		.filter(({ km }) => km <= 10)
		.sort((a, b) => a.km - b.km);
	const central = near.filter(({ km }) => km <= 5).slice(0, 4);
	return (central.length ? central : near.slice(0, 1)).map(({ station }) => station);
}

type Ask = (url: string, params?: Record<string, string>) => Promise<Response>;
type Network = {
	timeZone: string;
	/** Those that measure PM2.5 */
	stations: (now: number) => Promise<Station[]>;
	readings: (station: Station, from: number, now: number) => Promise<Reading[]>;
};

const dayAt = (seconds: number, offsetHours: number) =>
	new Date((seconds + offsetHours * HOUR) * 1000).toISOString().slice(0, 10);

type ThaiList = {
	stations: {
		stationID: string;
		lat: string;
		long: string;
		AQILast?: { PM25?: { value: string } };
	}[];
};
type ThaiHistory = { stations: { data: { DATETIMEDATA: string; PM25: number | null }[] }[] };

function thai(api: string, archive: string, ask: Ask): Network {
	const recent = async (station: Station, from: number, now: number) => {
		const response = await ask(`${api}/forweb/getHistoryData.php`, {
			stationID: station.id,
			param: 'PM25',
			type: 'hr',
			sdate: dayAt(from, 7),
			edate: dayAt(now, 7),
			stime: '00',
			etime: '23'
		});
		const { stations } = (await response.json()) as ThaiHistory;
		return stations[0].data.flatMap(({ DATETIMEDATA, PM25 }) =>
			PM25 !== null && PM25 >= 0
				? [{ hour: Date.parse(`${DATETIMEDATA.replace(' ', 'T')}+07:00`) / 1000, value: PM25 }]
				: []
		);
	};
	return {
		timeZone: 'Asia/Bangkok',
		stations: async () => {
			const response = await ask(`${api}/services/getNewAQI_JSON.php`);
			const { stations } = (await response.json()) as ThaiList;
			return stations
				.filter(({ AQILast }) => Number(AQILast?.PM25?.value ?? -1) >= 0)
				.map(({ stationID, lat, long }) => ({
					id: stationID,
					latitude: Number(lat),
					longitude: Number(long)
				}));
		},
		readings: async (station, from, now) => {
			const start = Math.max(from, now - THAI_MEMORY_DAYS * DAY);
			const measured = await recent(station, start, now);
			if (start === from) return measured;
			const remembered = Math.min(now, ...measured.map(({ hour }) => hour));
			const older = await archived(archive, station, from, remembered, ask);
			return [...older, ...measured];
		}
	};
}

/** OpenAQ keeps one packed CSV file per station and day */
async function archived(api: string, station: Station, from: number, until: number, ask: Ask) {
	const [id] =
		THAI_ARCHIVE.find(
			([, latitude, longitude]) => kilometres(station, { latitude, longitude }) < 0.2
		) ?? [];
	if (id === undefined) return [];
	const years = new Set([from, until].map((seconds) => dayAt(seconds, 7).slice(0, 4)));
	const [first, last] = [from, until].map((seconds) => dayAt(seconds, 7).replaceAll('-', ''));
	const files: string[] = [];
	for (const year of years) {
		const list = await ask(api, {
			'list-type': '2',
			prefix: `records/csv.gz/locationid=${id}/year=${year}/`
		});
		for (const [, key, day] of (await list.text()).matchAll(
			/<Key>([^<]+-(\d{8})\.csv\.gz)<\/Key>/g
		))
			if (day >= first && day <= last) files.push(key);
	}
	const readings: Reading[] = [];
	const next = files.values();
	const read = async () => {
		for (const key of next) {
			const response = await ask(`${api}/${key}`);
			const csv = gunzipSync(await response.arrayBuffer()).toString();
			for (const [, time, value] of csv.matchAll(
				/"(\d{4}-\d\d-\d\dT[\d:]+\+07:00)",[^\n]*,"pm25",[^\n]*,"([\d.]+)"/g
			)) {
				const hour = Date.parse(time) / 1000;
				if (hour >= from && hour < until) readings.push({ hour, value: Number(value) });
			}
		}
	};
	await Promise.all(Array.from({ length: 12 }, read));
	return readings;
}

type GermanStations = { data: Record<string, (string | null)[]> };
type GermanMeasures = {
	data: Record<string, Record<string, [number, number, number | null]> | []>;
};

function german(api: string, ask: Ask): Network {
	const measures = async (range: Record<string, string>) => {
		const response = await ask(`${api}/api/air-data/v4/measures/json`, {
			// PM2.5, as hourly averages
			component: '9',
			scope: '2',
			...range
		});
		return ((await response.json()) as GermanMeasures).data;
	};
	return {
		timeZone: 'Europe/Berlin',
		stations: async (now) => {
			// UBA can lag by a day or more. A single missing hour used to hide every German station.
			const week = {
				date_from: dayAt(now - 7 * DAY, 1),
				date_to: dayAt(now - DAY, 1),
				time_from: '1',
				time_to: '24'
			};
			const measuring = await measures(week);
			const response = await ask(`${api}/api/air-data/v4/stations/json`, {
				use: 'measure',
				...week,
				lang: 'en'
			});
			const { data } = (await response.json()) as GermanStations;
			const ids = Object.keys(measuring).filter(
				(id) =>
					data[id] &&
					Object.values(measuring[id]).some(([, , value]) => value !== null && value >= 0)
			);
			if (!ids.length) throw new Error('UBA returned no reporting PM2.5 stations');
			return ids.map((id) => ({
				id,
				longitude: Number(data[id][7]),
				latitude: Number(data[id][8])
			}));
		},
		readings: async (station, from, now) => {
			const data = await measures({
				date_from: dayAt(from, 1),
				date_to: dayAt(now, 1),
				station: station.id,
				time_from: '1',
				time_to: '24'
			});
			// Winter time all year: the hour skipped in March is there, the one doubled in October is not
			return Object.entries(data[station.id] ?? {}).flatMap(([time, [, , value]]) =>
				value !== null && value >= 0
					? [{ hour: Date.parse(`${time.replace(' ', 'T')}+01:00`) / 1000, value }]
					: []
			);
		}
	};
}

function stationsOf(db: Db, city: City) {
	return db
		.prepare('SELECT station AS id, latitude, longitude FROM city_station WHERE city = ?')
		.all(city.id) as Station[];
}

function choose(db: Db, city: City, stations: Station[]) {
	const insert = db.prepare(
		`INSERT INTO city_station (city, station, latitude, longitude)
		 SELECT id, ?, ?, ? FROM city WHERE id = ? ON CONFLICT DO NOTHING`
	);
	for (const { id, latitude, longitude } of nearest(city, stations))
		insert.run(id, latitude, longitude, city.id);
}

function store(db: Db, city: City, station: Station, readings: Reading[]) {
	const day = dayIn(city.timeZone);
	const insert = db.prepare(
		`INSERT INTO measured (city, station, hour, day, value)
		 SELECT city, station, ?, ?, ? FROM city_station WHERE city = ? AND station = ?
		 ON CONFLICT (city, station, hour) DO UPDATE SET value = excluded.value`
	);
	transaction(db, () => {
		for (const { hour, value } of readings) insert.run(hour, day(hour), value, city.id, station.id);
	});
}

async function refresh(db: Db, network: Network, now: number) {
	const own = cities(db).filter((city) => city.timeZone === network.timeZone);
	const unassigned = own.filter((city) => !stationsOf(db, city).length);
	if (unassigned.length) {
		const stations = await network.stations(now);
		for (const city of unassigned) choose(db, city, stations);
	}
	const latest = db.prepare(
		'SELECT max(hour) AS hour FROM measured WHERE city = ? AND station = ?'
	);
	for (const city of own)
		for (const station of stationsOf(db, city)) {
			const { hour } = latest.get(city.id, station.id) as { hour: number | null };
			// A week back, since the agencies correct and fill in for some days
			const from = hour === null ? now - PAST_DAYS * DAY : hour - 7 * DAY;
			store(db, city, station, await network.readings(station, from, now));
		}
}

/** What official stations measured near each city, and the whole last year for a new one (D6) */
export async function fetchStations(
	db: Db,
	apis: StationApis,
	now: number,
	fetcher: typeof fetch = fetch
) {
	const ask: Ask = async (address, params = {}) => {
		const url = new URL(address);
		url.search = new URLSearchParams(params).toString();
		const response = await fetcher(url, { signal: AbortSignal.timeout(60_000) });
		if (!response.ok) throw new Error(`${url.host} answered ${response.status}`);
		return response;
	};
	const networks = [thai(apis.thai, apis.archive, ask), german(apis.german, ask)];
	const results = await Promise.allSettled(networks.map((network) => refresh(db, network, now)));
	const broken = results.filter((result) => result.status === 'rejected');
	if (!broken.length) return succeeded(db, 'stations', now);
	for (const { reason } of broken) failed(db, 'stations', reason);
}
