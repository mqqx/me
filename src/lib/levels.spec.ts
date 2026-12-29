import { describe, expect, it } from 'vitest';
import { colourOf, LEVELS, levelOf, scalePosition } from './levels.ts';

describe('levelOf', () => {
	it.each([
		[0, 'good'],
		[15.4, 'good'],
		[15.6, 'moderate'],
		[25.4, 'moderate'],
		[26, 'elevated'],
		[37.4, 'elevated'],
		[38, 'unhealthy'],
		[75, 'unhealthy'],
		[76, 'veryUnhealthy'],
		[600, 'veryUnhealthy']
	])('shouldPlace %s in %s', (value, key) => {
		expect(LEVELS[levelOf(value)].key).toBe(key);
	});
});

describe('colourOf', () => {
	it.each([
		[0, 'rgb(23 96 63)'],
		[15, 'rgb(243 225 60)'],
		[25, 'rgb(234 149 53)'],
		[37.5, 'rgb(184 37 47)'],
		// Halfway between dark green and green
		[2.5, 'rgb(42 125 76)'],
		[125, 'rgb(86 26 134)'],
		[600, 'rgb(86 26 134)']
	])('shouldGive %s its own shade', (value, colour) => {
		expect(colourOf(value)).toBe(colour);
	});
});

describe('scalePosition', () => {
	it.each([
		[0, 0],
		[125, 100],
		[600, 100]
	])('shouldPut %s at %s percent', (value, percent) => {
		expect(scalePosition(value)).toBe(percent);
	});
});
