/**
 * PM2.5 in µg/m³ as a daily average: the WHO's guideline for a day (15) and its interim targets (25, 37.5, 75) (D5)
 */
export const LEVELS = [
	{ key: 'good', to: 15 },
	{ key: 'moderate', to: 25 },
	{ key: 'elevated', to: 37 },
	{ key: 'unhealthy', to: 75 },
	{ key: 'veryUnhealthy', to: null }
] as const;

export type LevelKey = (typeof LEVELS)[number]['key'];

/** Judged on the rounded value, so the colour always fits the number shown */
export function levelOf(value: number): number {
	const shown = Math.round(value);
	return LEVELS.findIndex((level) => level.to === null || shown <= level.to);
}

/** Yellow, orange, red and dark red at the WHO's steps, the others spread between them */
const SHADES: [number, [number, number, number]][] = [
	[0, [23, 96, 63]],
	[5, [60, 154, 88]],
	[10, [147, 195, 83]],
	[15, [243, 225, 60]],
	[20, [241, 191, 48]],
	[25, [234, 149, 53]],
	[31, [217, 96, 47]],
	[37.5, [184, 37, 47]],
	[75, [140, 26, 75]],
	[125, [86, 26, 134]]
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

/** The figures under that bar: where each level ends */
export const SCALE_STEPS = [0, ...LEVELS.flatMap(({ to }) => to ?? [])];

export const SCALE = `linear-gradient(90deg, ${SHADES.map(([from]) => colourOf(from)).join(', ')})`;

/** What the shares of days are counted above, in µg/m³. 15 is the WHO's guideline for a single day */
export const LIMITS = [15, 25, 35] as const;
