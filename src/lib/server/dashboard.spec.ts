import { describe, expect, it } from 'vitest';
import type { Office, Rent } from './apps.ts';
import { todos } from './dashboard.ts';

const office: Office = {
	unpaid: { amount: 0, invoices: 0 },
	overdue: [],
	unbilled: { amount: 0, hours: 0 },
	month: { month: '2026-12', hours: 0, perDay: 0 }
};
const rent: Rent = {
	month: '2026-12',
	rent: null,
	late: [],
	toReview: 0,
	year: 2026,
	leftOver: 0
};

describe('todos', () => {
	it('shouldListWhatNeedsSomeone_invoicesFirst', () => {
		expect(
			todos(
				{ ...office, overdue: [{ id: 7, number: '900001', amount: 600, days: 12 }] },
				{ ...rent, late: [{ month: '2026-12', kind: 'missing', amount: 801 }], toReview: 2 }
			)
		).toEqual([
			{ kind: 'invoice', id: 7, number: '900001', amount: 600, days: 12 },
			{ kind: 'rent-missing', month: '2026-12', amount: 801 },
			{ kind: 'review', count: 2 }
		]);
	});

	it('shouldBeEmpty_whenBothAppsHaveNothing', () => {
		expect(todos(office, rent)).toEqual([]);
	});

	it('shouldNotClaimNothingIsToDo_whenAnAppNeverAnswered', () => {
		expect(todos(office, null)).toBeNull();
		expect(todos(null, rent)).toBeNull();
	});

	it('shouldStillListWhatIsKnown_whenTheOtherAppNeverAnswered', () => {
		expect(todos(null, { ...rent, toReview: 1 })).toEqual([{ kind: 'review', count: 1 }]);
	});
});
