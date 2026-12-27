import { describe, expect, it } from 'vitest';
import { airOf, parseAir, storeAir } from './air.ts';
import { openDb } from './db.ts';

const at = (iso: string) => Date.parse(iso) / 1000;
const BANGKOK = 'Asia/Bangkok';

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
		storeAir(db, 'bangkok', BANGKOK, [
			{ hour: at('2026-12-25T15:00:00Z'), value: 10 },
			{ hour: at('2026-12-25T16:00:00Z'), value: 20 },
			{ hour: at('2026-12-25T17:00:00Z'), value: 40 }
		]);
		expect(airOf(db, 'bangkok', at('2026-12-25T18:00:00Z')).days).toEqual([
			{ day: '2026-12-25', value: 15 },
			{ day: '2026-12-26', value: 40 }
		]);
	});

	it('shouldTakeTheLatestHourAsNow_andLeaveOutTheForecast', () => {
		const db = openDb(':memory:');
		storeAir(db, 'bangkok', BANGKOK, [
			{ hour: at('2026-12-25T10:00:00Z'), value: 10 },
			{ hour: at('2026-12-25T11:00:00Z'), value: 30 },
			{ hour: at('2026-12-25T12:00:00Z'), value: 99 }
		]);
		const air = airOf(db, 'bangkok', at('2026-12-25T11:30:00Z'));
		expect(air.now).toEqual({ hour: at('2026-12-25T11:00:00Z'), value: 30 });
		expect(air.lastDay).toEqual([10, 30]);
		expect(air.days).toEqual([{ day: '2026-12-25', value: 20 }]);
	});

	it('shouldReplaceAnHour_whenItIsFetchedAgain', () => {
		const db = openDb(':memory:');
		const hour = at('2026-12-25T10:00:00Z');
		storeAir(db, 'bangkok', BANGKOK, [{ hour, value: 10 }]);
		storeAir(db, 'bangkok', BANGKOK, [{ hour, value: 12 }]);
		expect(airOf(db, 'bangkok', hour).now?.value).toBe(12);
	});

	it('shouldBeEmpty_whenNothingWasFetched', () => {
		expect(airOf(openDb(':memory:'), 'bangkok', at('2026-12-25T10:00:00Z'))).toEqual({
			now: null,
			lastDay: [],
			days: []
		});
	});
});
