/** Calendar days as `YYYY-MM-DD`, the form they are stored in. Arithmetic is in UTC. */
export type Day = string;

/** Today on the host's clock (Europe/Berlin), not in UTC: an entry made at 00:30 is today's. */
export function today(now = new Date()): Day {
	const parts = new Intl.DateTimeFormat('en-CA', {
		timeZone: 'Europe/Berlin',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).format(now);
	return parts;
}

export function addDays(day: Day, days: number): Day {
	const date = new Date(`${day}T00:00:00Z`);
	date.setUTCDate(date.getUTCDate() + days);
	return date.toISOString().slice(0, 10);
}
