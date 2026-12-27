import { addDays, type Day } from './days.ts';

/** The weeks up to and including the day's own, Monday first; the last one ends on the day */
export function weeksUntil(day: Day, count: number): Day[][] {
	const weekday = (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
	const monday = addDays(day, -weekday - (count - 1) * 7);
	return Array.from({ length: count }, (_, week) =>
		Array.from({ length: 7 }, (_, i) => addDays(monday, week * 7 + i)).filter((d) => d <= day)
	);
}
