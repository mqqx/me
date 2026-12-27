import { describe, expect, it } from 'vitest';
import { ticks } from './scale.ts';

describe('ticks', () => {
	it.each([
		[228_000, 248_300, [220_000, 230_000, 240_000, 250_000]],
		[0, 10, [0, 5, 10]],
		[-300, 900, [-500, 0, 500, 1000]],
		[1000, 1000, [1000, 1001]]
	])('shouldCover %s to %s in round steps', (min, max, expected) => {
		expect(ticks(min, max)).toEqual(expected);
	});
});
