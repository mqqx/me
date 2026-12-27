import { describe, expect, it } from 'vitest';
import { openDb } from './db.ts';
import { fetchApp, snapshot } from './sources.ts';

const config = { url: 'http://office:3000', token: 'dummy' };
const parse = (body: unknown) => body as { n: number };
const answering = (status: number, body: unknown = {}) =>
	(async () => Response.json(body, { status })) as unknown as typeof fetch;
const T1 = 1_000_000;
const T2 = 1_000_600;

describe('fetchApp', () => {
	it('shouldKeepTheAnswer', async () => {
		const db = openDb(':memory:');
		await fetchApp(db, 'office', config, parse, {}, T1, answering(200, { n: 1 }));
		expect(snapshot(db, 'office')).toEqual({ body: { n: 1 }, fetchedAt: T1, failing: false });
	});

	it('shouldKeepTheLastAnswerAndItsTime_whenTheAppIsDown', async () => {
		const db = openDb(':memory:');
		await fetchApp(db, 'office', config, parse, {}, T1, answering(200, { n: 1 }));
		await fetchApp(db, 'office', config, parse, {}, T2, answering(502));
		expect(snapshot(db, 'office')).toEqual({ body: { n: 1 }, fetchedAt: T1, failing: true });
	});

	it('shouldHaveNothing_whenTheAppNeverAnswered', async () => {
		const db = openDb(':memory:');
		await fetchApp(db, 'office', config, parse, {}, T1, answering(502));
		expect(snapshot(db, 'office')).toBeNull();
	});

	it('shouldSendTheTokenAndHeaders', async () => {
		let seen: RequestInit | undefined;
		const fetcher = (async (_: URL, init: RequestInit) => {
			seen = init;
			return Response.json({ n: 1 });
		}) as unknown as typeof fetch;
		await fetchApp(openDb(':memory:'), 'wealth', config, parse, { 'x-owner': 'a' }, T1, fetcher);
		expect(seen?.headers).toEqual({ authorization: 'Bearer dummy', 'x-owner': 'a' });
	});
});
