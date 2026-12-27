import type { Day } from '#lib/days.ts';

/** What the other apps send from /api/dashboard. Amounts are euros, months are YYYY-MM */

export type Wealth = { days: { day: Day; netWorth: number }[] };

export type Office = {
	unpaid: { amount: number; invoices: number };
	overdue: { id: number; number: string; amount: number; days: number }[];
	unbilled: { amount: number; hours: number };
	month: { month: string; hours: number; perDay: number };
};

export type Rent = {
	month: string;
	rent: { amount: number; arrivedOn: Day } | null;
	late: { month: string; kind: 'missing' | 'short'; amount: number }[];
	toReview: number;
	year: number;
	leftOver: number;
};

/** Refuses an answer that lacks a part the page reads, so an old or changed app shows as failing */
const having =
	<T extends object>(...parts: (keyof T & string)[]) =>
	(body: unknown): T => {
		const missing = parts.filter((part) => (body as T | null)?.[part] === undefined);
		if (missing.length) throw new Error(`answer lacks ${missing.join(', ')}`);
		return body as T;
	};

export const parseWealth = having<Wealth>('days');
export const parseOffice = having<Office>('unpaid', 'overdue', 'unbilled', 'month');
export const parseRent = having<Rent>('month', 'rent', 'late', 'toReview', 'year', 'leftOver');
