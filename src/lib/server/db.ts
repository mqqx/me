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
	`,
	`
	-- The cities whose air is shown. id is GeoNames' (D4)
	CREATE TABLE city (
		id INTEGER PRIMARY KEY,
		name_en TEXT NOT NULL,
		name_de TEXT NOT NULL,
		latitude REAL NOT NULL,
		longitude REAL NOT NULL,
		time_zone TEXT NOT NULL,
		position INTEGER NOT NULL
	);
	INSERT INTO city VALUES
		(1609350, 'Bangkok', 'Bangkok', 13.7563, 100.5018, 'Asia/Bangkok', 1),
		(1609776, 'Khon Kaen', 'Khon Kaen', 16.4467, 102.833, 'Asia/Bangkok', 2),
		(1153269, 'Hua Hin', 'Hua Hin', 12.5684, 99.9577, 'Asia/Bangkok', 3),
		(1614295, 'Pattaya', 'Pattaya', 12.9236, 100.8825, 'Asia/Bangkok', 4),
		(2861650, 'Nuremberg', 'Nürnberg', 49.4521, 11.0767, 'Europe/Berlin', 5);

	-- PM2.5 in µg/m³ per hour (seconds since 1970). day is that hour's calendar day in the city
	CREATE TABLE city_air (
		city INTEGER NOT NULL REFERENCES city (id) ON DELETE CASCADE,
		hour INTEGER NOT NULL,
		day TEXT NOT NULL,
		value REAL NOT NULL,
		PRIMARY KEY (city, hour)
	) WITHOUT ROWID;
	INSERT INTO city_air
		SELECT city.id, hour, day, value FROM air
		JOIN city ON lower(replace(city.name_en, ' ', '-')) = air.place;
	DROP TABLE air;
	`,
	`
	-- The official stations near a city (D6); a city without one is only estimated, in city_air
	CREATE TABLE city_station (
		city INTEGER NOT NULL REFERENCES city (id) ON DELETE CASCADE,
		station TEXT NOT NULL,
		latitude REAL NOT NULL,
		longitude REAL NOT NULL,
		PRIMARY KEY (city, station)
	) WITHOUT ROWID;

	-- What they measured: PM2.5 in µg/m³ per hour, like city_air
	CREATE TABLE measured (
		city INTEGER NOT NULL,
		station TEXT NOT NULL,
		hour INTEGER NOT NULL,
		day TEXT NOT NULL,
		value REAL NOT NULL,
		PRIMARY KEY (city, station, hour),
		FOREIGN KEY (city, station) REFERENCES city_station (city, station) ON DELETE CASCADE
	) WITHOUT ROWID;
	`,
	`
	-- The subdistrict GISTDA knows a Thai city by
	CREATE TABLE satellite_area (
		city INTEGER PRIMARY KEY REFERENCES city (id) ON DELETE CASCADE,
		area TEXT NOT NULL
	);

	-- PM2.5 in µg/m³ as GISTDA gives it, not yet scaled to the stations
	CREATE TABLE satellite_day (
		city INTEGER NOT NULL REFERENCES city (id) ON DELETE CASCADE,
		day TEXT NOT NULL,
		value REAL NOT NULL,
		PRIMARY KEY (city, day)
	) WITHOUT ROWID;
	CREATE TABLE satellite_hour (
		city INTEGER NOT NULL REFERENCES city (id) ON DELETE CASCADE,
		hour INTEGER NOT NULL,
		value REAL NOT NULL,
		PRIMARY KEY (city, hour)
	) WITHOUT ROWID;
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
