import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { airOf, storeAir } from './air.ts';
import { addCity, cities, findCity, orderCities, removeCity, searchCities } from './cities.ts';
import { openDb } from './db.ts';

const API = 'https://geo.example.com';
const BANGKOK = 1609350;
const NUREMBERG = 2861650;
const chiangMai = {
	id: 1153671,
	name: { en: 'Chiang Mai', de: 'Chiang Mai' },
	latitude: 18.79,
	longitude: 98.98,
	timeZone: 'Asia/Bangkok'
};
const names = (db: ReturnType<typeof openDb>) => cities(db).map((city) => city.name.en);
const answering = (body: unknown, status = 200) =>
	vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }));

describe('cities', () => {
	it('shouldStartWithTheFiveFirstCities', () => {
		expect(names(openDb(':memory:'))).toEqual([
			'Bangkok',
			'Khon Kaen',
			'Hua Hin',
			'Pattaya',
			'Nuremberg'
		]);
	});

	it('shouldPutANewCityLast_andOnlyOnce', () => {
		const db = openDb(':memory:');
		addCity(db, chiangMai);
		addCity(db, chiangMai);
		expect(names(db).slice(4)).toEqual(['Nuremberg', 'Chiang Mai']);
		expect(cities(db).at(-1)).toEqual(chiangMai);
	});

	it('shouldForgetItsAir_whenACityIsRemoved', () => {
		const db = openDb(':memory:');
		storeAir(db, BANGKOK, 'Asia/Bangkok', [{ hour: 3600, value: 10 }]);
		removeCity(db, BANGKOK);
		expect(names(db)).not.toContain('Bangkok');
		expect(airOf(db, BANGKOK, 3600).now).toBeNull();
	});

	it('shouldKeepTheNewOrder_andPutCitiesItDoesNotNameLast', () => {
		const db = openDb(':memory:');
		const [bangkok, khonKaen, huaHin, pattaya, nuremberg] = cities(db).map((city) => city.id);
		// Another tab added or removed one meanwhile
		orderCities(db, [nuremberg, 42, bangkok, pattaya, khonKaen]);
		expect(cities(db).map((city) => city.id)).toEqual([
			nuremberg,
			bangkok,
			pattaya,
			khonKaen,
			huaHin
		]);
	});

	it('shouldKeepTheAirAlreadyFetched_whenAnOlderDatabaseIsOpened', () => {
		const path = join(mkdtempSync(join(tmpdir(), 'me-')), 'me.db');
		const old = new DatabaseSync(path);
		old.exec(`
			CREATE TABLE air (place TEXT NOT NULL, hour INTEGER NOT NULL, day TEXT NOT NULL, value REAL NOT NULL,
				PRIMARY KEY (place, hour)) WITHOUT ROWID;
			CREATE TABLE price (symbol TEXT NOT NULL, day TEXT NOT NULL, close REAL NOT NULL, PRIMARY KEY (symbol, day)) WITHOUT ROWID;
			CREATE TABLE source (name TEXT PRIMARY KEY, body TEXT, fetched_at INTEGER, failing INTEGER NOT NULL DEFAULT 0);
			INSERT INTO air VALUES ('nuremberg', 3600, '1970-01-01', 7);
			PRAGMA user_version = 1;`);
		old.close();
		expect(airOf(openDb(path), NUREMBERG, 3600).now).toMatchObject({ hour: 3600, value: 7 });
	});
});

describe('searchCities', () => {
	it('shouldGiveTownsOnly_withWhereTheyAre', async () => {
		const fetcher = answering({
			results: [
				{ id: 1, name: 'Hua Hin', admin1: 'Prachuap', country: 'Thailand', feature_code: 'PPL' },
				{ id: 2, name: 'Hua Hin Airport', country: 'Thailand', feature_code: 'AIRP' },
				{ id: 3, name: 'Hua Hin', country: 'Laos', feature_code: 'PPLA2' }
			]
		});
		expect(await searchCities(API, 'hua hin', 'de', fetcher)).toEqual([
			{ id: 1, name: 'Hua Hin', region: 'Prachuap, Thailand' },
			{ id: 3, name: 'Hua Hin', region: 'Laos' }
		]);
		const asked = new URL(String(fetcher.mock.calls[0][0]));
		expect(asked.searchParams.get('name')).toBe('hua hin');
		expect(asked.searchParams.get('language')).toBe('de');
	});

	it('shouldBeEmpty_whenNothingFits', async () => {
		expect(await searchCities(API, 'xqzzt', 'en', answering({}))).toEqual([]);
	});

	it('shouldFail_whenTheSearchIsDown', async () => {
		await expect(searchCities(API, 'hua hin', 'en', answering({}, 503))).rejects.toThrow('503');
	});
});

describe('findCity', () => {
	it('shouldKnowTheNameInBothLanguages', async () => {
		const fetcher = vi.fn<typeof fetch>(async (url) => {
			const german = new URL(String(url)).searchParams.get('language') === 'de';
			return new Response(
				JSON.stringify({
					id: NUREMBERG,
					name: german ? 'Nürnberg' : 'Nuremberg',
					latitude: 49.45,
					longitude: 11.08,
					timezone: 'Europe/Berlin'
				})
			);
		});
		expect(await findCity(API, NUREMBERG, fetcher)).toEqual({
			id: NUREMBERG,
			name: { en: 'Nuremberg', de: 'Nürnberg' },
			latitude: 49.45,
			longitude: 11.08,
			timeZone: 'Europe/Berlin'
		});
	});

	it('shouldFail_whenTheAnswerIsNoCity', async () => {
		await expect(findCity(API, 5, answering({ id: 5 }))).rejects.toThrow();
	});
});
