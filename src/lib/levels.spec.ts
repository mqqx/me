import { describe, expect, it } from 'vitest';
import { LEVELS, levelOf } from './levels.ts';

describe('levelOf', () => {
	it.each([
		[0, 'good'],
		[9.4, 'good'],
		[9.6, 'moderate'],
		[35.4, 'moderate'],
		[36, 'elevated'],
		[55.4, 'elevated'],
		[56, 'unhealthy'],
		[125, 'unhealthy'],
		[126, 'veryUnhealthy'],
		[600, 'veryUnhealthy']
	])('shouldPlace %s in %s', (value, key) => {
		expect(LEVELS[levelOf(value)].key).toBe(key);
	});
});
