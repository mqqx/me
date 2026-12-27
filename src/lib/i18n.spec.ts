import { describe, expect, it } from 'vitest';
import { formats, pickLocale } from './i18n.ts';

describe('pickLocale', () => {
	it.each([
		[undefined, null, 'en'],
		[undefined, 'de-DE,de;q=0.9,en;q=0.8', 'de'],
		[undefined, 'en-US,en;q=0.9,de;q=0.8', 'en'],
		[undefined, 'th,de;q=0.8', 'en'],
		['en', 'de-DE', 'en'],
		['de', 'en-US', 'de'],
		['fr', 'de-DE', 'de']
	])('shouldPick for cookie %s and browser %s: %s', (cookie, header, expected) => {
		expect(pickLocale(cookie, header)).toBe(expected);
	});
});

describe('formats', () => {
	it.each([
		[30, '1 min. ago'],
		[59 * 60, '59 min. ago'],
		[3 * 3600, '3 hr. ago'],
		[30 * 3600, 'yesterday'],
		[72 * 3600, '3 days ago']
	])('shouldSayHowLongAgo: %s s', (seconds, expected) => {
		expect(formats('en').ago(seconds)).toBe(expected);
	});
});
