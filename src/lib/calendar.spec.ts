import { describe, expect, it } from 'vitest';
import { weeksUntil } from './calendar.ts';

describe('weeksUntil', () => {
	it('shouldEndWithTheWeekOfTheDay_fromMondayOn', () => {
		// 2026-12-30 is a Wednesday
		const weeks = weeksUntil('2026-12-30', 53);
		expect(weeks).toHaveLength(53);
		expect(weeks[52]).toEqual(['2026-12-28', '2026-12-29', '2026-12-30']);
		expect(weeks[51]).toHaveLength(7);
		expect(weeks[0][0]).toBe('2025-12-29');
	});

	it('shouldGiveAFullLastWeek_onASunday', () => {
		expect(weeksUntil('2026-12-27', 2)[1]).toHaveLength(7);
	});
});
