/**
 * The US EPA's PM2.5 steps (µg/m³, daily average, 2024), which most air quality apps use. The two
 * steps above "unhealthy" share a colour.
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
