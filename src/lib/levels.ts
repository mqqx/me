/**
 * The US EPA's PM2.5 steps (µg/m³, daily average, 2024), which most air quality apps use.
 */
export const LEVELS = [
	{ key: 'good', from: 0, to: 9 },
	{ key: 'moderate', from: 10, to: 35 },
	{ key: 'elevated', from: 36, to: 55 },
	{ key: 'unhealthy', from: 56, to: 125 },
	{ key: 'veryUnhealthy', from: 126, to: null }
] as const;

export type LevelKey = (typeof LEVELS)[number]['key'];

/** Judged on the rounded value, so the colour always fits the number shown */
export function levelOf(value: number): number {
	const shown = Math.round(value);
	return LEVELS.findIndex((level) => level.to === null || shown <= level.to);
}

/** The shade at each step of the same index (0, 50, 100, 150, 200, 300) and halfway between them */
const SHADES: [number, [number, number, number]][] = [
	[0, [23, 96, 63]],
	[4.5, [60, 154, 88]],
	[9, [147, 195, 83]],
	[22, [243, 225, 60]],
	[35.5, [241, 191, 48]],
	[45.5, [234, 149, 53]],
	[55.5, [217, 96, 47]],
	[90, [184, 37, 47]],
	[125.5, [140, 26, 75]],
	[225, [86, 26, 134]]
];

/** Which two shades a value lies between, and how far from the first to the second */
function between(value: number) {
	const next = SHADES.findIndex(([from]) => from > value);
	if (next < 0) return { at: SHADES.length - 2, part: 1 };
	const [from, to] = [SHADES[next - 1][0], SHADES[next][0]];
	return { at: next - 1, part: (value - from) / (to - from) };
}

export function colourOf(value: number): string {
	const { at, part } = between(value);
	const [, from] = SHADES[at];
	const [, to] = SHADES[at + 1];
	return `rgb(${from.map((n, i) => Math.round(n + (to[i] - n) * part)).join(' ')})`;
}

/** Where a value stands on the bar that explains the shades, in percent */
export function scalePosition(value: number): number {
	const { at, part } = between(value);
	return ((at + part) / (SHADES.length - 1)) * 100;
}

export const SCALE = `linear-gradient(90deg, ${SHADES.map(([from]) => colourOf(from)).join(', ')})`;

/** What the shares of days are counted above, in µg/m³. 15 is the WHO's guideline for a single day */
export const LIMITS = [15, 25] as const;
