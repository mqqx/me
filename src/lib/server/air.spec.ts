import { describe, expect, it, vi } from 'vitest';
import { airOf, fetchAir, parseAir, storeAir } from './air.ts';
import { addCity, cities } from './cities.ts';
import { openDb } from './db.ts';

const at = (iso: string) => Date.parse(iso) / 1000;
const BANGKOK = 'Asia/Bangkok';
const CITY = 1609350;

const answer = (hours: [string, number | null][]) => ({
	hourly: { time: hours.map(([iso]) => at(iso)), pm2_5: hours.map(([, value]) => value) }
});

describe('parseAir', () => {
	it('shouldGiveOnePlacePerAnswer_withoutTheHoursThatHaveNoValue', () => {
		const places = parseAir(
			[
				answer([
					['2026-12-26T01:00:00Z', 20],
					['2026-12-26T02:00:00Z', null]
				]),
				answer([['2026-12-26T01:00:00Z', 8]])
			],
			2
		);
		expect(places).toEqual([
			[{ hour: at('2026-12-26T01:00:00Z'), value: 20 }],
			[{ hour: at('2026-12-26T01:00:00Z'), value: 8 }]
		]);
	});

	it.each([[{}], [[]], [{ error: true, reason: 'x' }]])('shouldRefuse %j', (body) => {
		expect(() => parseAir(body, 2)).toThrow();
	});
});

describe('airOf', () => {
	it('shouldAverageEachDay_onThePlacesOwnClock', () => {
		const db = openDb(':memory:');
		// 16:00 UTC is still the 25th in Bangkok, 17:00 UTC already the 26th
		storeAir(db, CITY, BANGKOK, [
			{ hour: at('2026-12-25T15:00:00Z'), value: 10 },
			{ hour: at('2026-12-25T16:00:00Z'), value: 20 },
			{ hour: at('2026-12-25T17:00:00Z'), value: 40 }
		]);
		expect(airOf(db, CITY, at('2026-12-25T18:00:00Z')).days).toEqual([
			{ day: '2026-12-25', value: 15, source: 'model' },
			{ day: '2026-12-26', value: 40, source: 'model' }
		]);
	});

	it('shouldTakeTheLatestHourAsNow_andLeaveOutTheForecast', () => {
		const db = openDb(':memory:');
		storeAir(db, CITY, BANGKOK, [
			{ hour: at('2026-12-25T10:00:00Z'), value: 10 },
			{ hour: at('2026-12-25T11:00:00Z'), value: 30 },
			{ hour: at('2026-12-25T12:00:00Z'), value: 99 }
		]);
		const air = airOf(db, CITY, at('2026-12-25T11:30:00Z'));
		expect(air.now).toEqual({ hour: at('2026-12-25T11:00:00Z'), value: 30, source: 'model' });
		expect(air.lastDay).toEqual([10, 30]);
		expect(air.days).toEqual([{ day: '2026-12-25', value: 20, source: 'model' }]);
	});

	it('shouldReplaceAnHour_whenItIsFetchedAgain', () => {
		const db = openDb(':memory:');
		const hour = at('2026-12-25T10:00:00Z');
		storeAir(db, CITY, BANGKOK, [{ hour, value: 10 }]);
		storeAir(db, CITY, BANGKOK, [{ hour, value: 12 }]);
		expect(airOf(db, CITY, hour).now?.value).toBe(12);
	});

	it('shouldAverageTheLast365Days_withoutWhatIsOlder', () => {
		const db = openDb(':memory:');
		const now = at('2026-12-25T10:00:00Z');
		storeAir(db, CITY, BANGKOK, [
			{ hour: now - 366 * 86_400, value: 900 },
			{ hour: now - 364 * 86_400, value: 10 },
			{ hour: now - 5 * 86_400, value: 20 },
			{ hour: now, value: 60 },
			{ hour: now + 3600, value: 900 }
		]);
		expect(airOf(db, CITY, now).year).toBe(30);
	});

	it('shouldBeEmpty_whenNothingWasFetched', () => {
		expect(airOf(openDb(':memory:'), CITY, at('2026-12-25T10:00:00Z'))).toEqual({
			now: null,
			lastDay: [],
			year: null,
			measuredDays: 0,
			satelliteDays: 0,
			over: null,
			days: []
		});
	});
});

describe('fetchAir', () => {
	const now = at('2026-12-25T10:30:00Z');
	const api = () =>
		vi.fn<typeof fetch>(async (url) => {
			const count = new URL(String(url)).searchParams.get('latitude')!.split(',').length;
			const one = answer([['2026-12-25T10:00:00Z', 5]]);
			return new Response(JSON.stringify(count === 1 ? one : Array(count).fill(one)));
		});
	const asked = (fetcher: ReturnType<typeof api>) =>
		fetcher.mock.calls.map(([url]) => {
			const { latitude, start_date } = Object.fromEntries(new URL(String(url)).searchParams);
			return [latitude.split(',').length, start_date];
		});

	it('shouldAskTheWholeYearOnlyForACityWithoutAPast', async () => {
		const db = openDb(':memory:');
		await fetchAir(db, 'https://air.example.com', now, api());
		addCity(db, {
			id: 1153671,
			name: { en: 'Chiang Mai', de: 'Chiang Mai' },
			latitude: 18.79,
			longitude: 98.98,
			timeZone: BANGKOK
		});
		const fetcher = api();
		await fetchAir(db, 'https://air.example.com', now, fetcher);
		expect(asked(fetcher)).toEqual([
			[5, '2026-12-18'],
			[1, '2025-12-10']
		]);
		expect(airOf(db, 1153671, now).now?.value).toBe(5);
	});

	it('shouldAskNothing_whenThereAreNoCities', async () => {
		const db = openDb(':memory:');
		db.exec('DELETE FROM city');
		const fetcher = api();
		await fetchAir(db, 'https://air.example.com', now, fetcher);
		expect(fetcher).not.toHaveBeenCalled();
		expect(cities(db)).toEqual([]);
	});

	it('shouldDropTheAnswer_whenTheCityWasRemovedMeanwhile', () => {
		const db = openDb(':memory:');
		storeAir(db, 42, BANGKOK, [{ hour: now, value: 5 }]);
		expect(airOf(db, 42, now).now).toBeNull();
	});
});
