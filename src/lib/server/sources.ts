import type { Db } from './db.ts';

/** Where the figures come from: the other apps, and the public sources */
export type SourceName = 'wealth' | 'office' | 'rent' | 'air' | 'stations' | 'satellite' | 'prices';

export type Status = { fetchedAt: number; failing: boolean };

export function succeeded(db: Db, name: SourceName, now: number, body: unknown = null) {
	db.prepare(
		`INSERT INTO source (name, body, fetched_at, failing) VALUES (?, ?, ?, 0)
		 ON CONFLICT (name) DO UPDATE SET body = excluded.body, fetched_at = excluded.fetched_at, failing = 0`
	).run(name, JSON.stringify(body), now);
}

export function failed(db: Db, name: SourceName, reason: unknown) {
	console.error(`${name}: ${reason instanceof Error ? reason.message : reason}`);
	db.prepare(
		`INSERT INTO source (name, failing) VALUES (?, 1)
		 ON CONFLICT (name) DO UPDATE SET failing = 1`
	).run(name);
}

/** The last answer and when it came; null while there never was one */
export function snapshot<T>(db: Db, name: SourceName): ({ body: T } & Status) | null {
	const row = db
		.prepare('SELECT body, fetched_at AS fetchedAt, failing FROM source WHERE name = ?')
		.get(name) as { body: string; fetchedAt: number | null; failing: number } | undefined;
	if (!row?.fetchedAt) return null;
	return { body: JSON.parse(row.body) as T, fetchedAt: row.fetchedAt, failing: row.failing === 1 };
}

export type AppConfig = { url: string; token: string };

/** Asks one of the other apps for its /api/dashboard, container to container (D1) */
export async function fetchApp(
	db: Db,
	name: SourceName,
	config: AppConfig,
	parse: (body: unknown) => unknown,
	headers: Record<string, string>,
	now: number,
	fetcher: typeof fetch = fetch
) {
	try {
		const response = await fetcher(new URL('/api/dashboard', config.url), {
			headers: { authorization: `Bearer ${config.token}`, ...headers },
			signal: AbortSignal.timeout(10_000)
		});
		if (!response.ok) throw new Error(`answered ${response.status}`);
		succeeded(db, name, now, parse(await response.json()));
	} catch (e) {
		failed(db, name, e);
	}
}
