import { describe, expect, it } from 'vitest';
import { colourOf, LEVELS, levelOf, scalePosition } from './levels.ts';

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

describe('colourOf', () => {
	it.each([
		[0, 'rgb(23 96 63)'],
		[9, 'rgb(147 195 83)'],
		// Halfway between dark green and green
		[2.25, 'rgb(42 125 76)'],
		[225, 'rgb(86 26 134)'],
		[600, 'rgb(86 26 134)']
	])('shouldGive %s its own shade', (value, colour) => {
		expect(colourOf(value)).toBe(colour);
	});
});

describe('scalePosition', () => {
	it.each([
		[0, 0],
		[225, 100],
		[600, 100]
	])('shouldPut %s at %s percent', (value, percent) => {
		expect(scalePosition(value)).toBe(percent);
	});
});
