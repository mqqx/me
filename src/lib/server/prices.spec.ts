import { describe, expect, it } from 'vitest';
import { openDb } from './db.ts';
import { parseYahooChart, priceOf, storeQuotes } from './prices.ts';

const at = (iso: string) => Date.parse(iso) / 1000;

describe('parseYahooChart', () => {
	it('shouldGiveAClosePerDay_endingWithTheLatestTrade', () => {
		const quotes = parseYahooChart({
			chart: {
				result: [
					{
						meta: {
							gmtoffset: 3600,
							regularMarketPrice: 103,
							regularMarketTime: at('2026-12-23T15:00:00Z')
						},
						timestamp: [
							at('2026-12-21T08:00:00Z'),
							at('2026-12-22T08:00:00Z'),
							at('2026-12-23T08:00:00Z')
						],
						indicators: { quote: [{ close: [100, null, 101] }] }
					}
				]
			}
		});
		expect(quotes).toEqual([
			{ day: '2026-12-21', close: 100 },
			{ day: '2026-12-23', close: 103 }
		]);
	});

	it('shouldPassOnWhatYahooSays_whenThereIsNoChart', () => {
		expect(() =>
			parseYahooChart({ chart: { result: null, error: { description: 'No data found' } } })
		).toThrow('No data found');
	});
});

describe('priceOf', () => {
	it('shouldCompareWithThePreviousClose_andTheOneAYearAgo', () => {
		const db = openDb(':memory:');
		storeQuotes(db, 'X', [
			// A Sunday a year back has no close: the one before it counts
			{ day: '2025-12-26', close: 80 },
			{ day: '2025-12-29', close: 90 },
			{ day: '2026-12-23', close: 100 },
			{ day: '2026-12-24', close: 110 }
		]);
		const price = priceOf(db, 'X', '2026-12-28');
		expect(price?.now).toBe(110);
		expect(price?.day).toBeCloseTo(0.1);
		expect(price?.year).toBeCloseTo(110 / 80 - 1);
	});

	it('shouldHaveNoYearChange_whenThereIsNoCloseThatOld', () => {
		const db = openDb(':memory:');
		storeQuotes(db, 'X', [{ day: '2026-12-24', close: 110 }]);
		expect(priceOf(db, 'X', '2026-12-28')).toMatchObject({ now: 110, day: null, year: null });
	});

	it('shouldBeNull_whenNothingWasFetched', () => {
		expect(priceOf(openDb(':memory:'), 'X', '2026-12-28')).toBeNull();
	});
});
