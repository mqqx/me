import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/**
 * Schema history. Each entry runs once, in order, tracked by `PRAGMA user_version`;
 * never edit a migration that has shipped — append a new one.
 */
const MIGRATIONS = [
	`
	-- PM2.5 in µg/m³ per hour (seconds since 1970). day is that hour's calendar day at the place
	CREATE TABLE air (
		place TEXT NOT NULL,
		hour INTEGER NOT NULL,
		day TEXT NOT NULL,
		value REAL NOT NULL,
		PRIMARY KEY (place, hour)
	) WITHOUT ROWID;

	CREATE TABLE price (
		symbol TEXT NOT NULL,
		day TEXT NOT NULL,
		close REAL NOT NULL,
		PRIMARY KEY (symbol, day)
	) WITHOUT ROWID;

	-- When each source last answered (fetched_at) and whether the latest try failed. body is the
	-- last answer of another app, shown until it answers again (D1)
	CREATE TABLE source (
		name TEXT PRIMARY KEY,
		body TEXT,
		fetched_at INTEGER,
		failing INTEGER NOT NULL DEFAULT 0 CHECK (failing IN (0, 1))
	);
	`
];

export type Db = DatabaseSync;

export function openDb(path: string): Db {
	const db = new DatabaseSync(path);
	db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
	migrate(db);
	return db;
}

function migrate(db: Db) {
	const { user_version } = db.prepare('PRAGMA user_version').get() as { user_version: number };
	for (let version = user_version; version < MIGRATIONS.length; version++)
		transaction(db, () => {
			db.exec(MIGRATIONS[version]);
			db.exec(`PRAGMA user_version = ${version + 1}`);
		});
}

export function transaction(db: Db, work: () => void) {
	db.exec('BEGIN');
	try {
		work();
		db.exec('COMMIT');
	} catch (e) {
		db.exec('ROLLBACK');
		throw e;
	}
}

let instance: Db | undefined;

export function getDb(dataDir: string): Db {
	if (!instance) {
		mkdirSync(dataDir, { recursive: true });
		instance = openDb(join(dataDir, 'me.db'));
	}
	return instance;
}
