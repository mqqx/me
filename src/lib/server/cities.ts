import { transaction, type Db } from './db.ts';

/** id is the place's GeoNames number, which Open-Meteo's search uses too (D4) */
export type City = {
	id: number;
	name: { en: string; de: string };
	latitude: number;
	longitude: number;
	timeZone: string;
};

export type CityHit = { id: number; name: string; region: string };

export function cities(db: Db): City[] {
	const rows = db
		.prepare(
			'SELECT id, name_en, name_de, latitude, longitude, time_zone FROM city ORDER BY position'
		)
		.all() as {
		id: number;
		name_en: string;
		name_de: string;
		latitude: number;
		longitude: number;
		time_zone: string;
	}[];
	return rows.map(({ id, name_en, name_de, latitude, longitude, time_zone }) => ({
		id,
		name: { en: name_en, de: name_de },
		latitude,
		longitude,
		timeZone: time_zone
	}));
}

export function addCity(db: Db, city: City) {
	db.prepare(
		`INSERT INTO city (id, name_en, name_de, latitude, longitude, time_zone, position)
		 VALUES (?, ?, ?, ?, ?, ?, (SELECT coalesce(max(position), 0) + 1 FROM city))
		 ON CONFLICT (id) DO NOTHING`
	).run(city.id, city.name.en, city.name.de, city.latitude, city.longitude, city.timeZone);
}

export function removeCity(db: Db, id: number) {
	db.prepare('DELETE FROM city WHERE id = ?').run(id);
}

/** Cities the order doesn't name, added in another tab meanwhile, stay behind the others */
export function orderCities(db: Db, ids: number[]) {
	const all = cities(db).map((city) => city.id);
	const named = ids.filter((id) => all.includes(id));
	const move = db.prepare('UPDATE city SET position = ? WHERE id = ?');
	transaction(db, () => {
		[...new Set([...named, ...all])].forEach((id, i) => move.run(i + 1, id));
	});
}

async function ask(url: URL, fetcher: typeof fetch) {
	const response = await fetcher(url, { signal: AbortSignal.timeout(10_000) });
	if (!response.ok) throw new Error(`City search answered ${response.status}`);
	return response.json();
}

type Found = {
	id: number;
	name: string;
	admin1?: string;
	country?: string;
	feature_code?: string;
};

export async function searchCities(
	api: string,
	name: string,
	language: string,
	fetcher: typeof fetch = fetch
): Promise<CityHit[]> {
	const url = new URL('/v1/search', api);
	url.search = new URLSearchParams({ name, language, count: '10' }).toString();
	const { results = [] } = (await ask(url, fetcher)) as { results?: Found[] };
	return (
		results
			// GeoNames' codes for populated places; the rest are airports, hills and the like
			.filter((found) => found.feature_code?.startsWith('PPL'))
			.slice(0, 6)
			.map(({ id, name, admin1, country }) => ({
				id,
				name,
				region: [admin1, country].filter(Boolean).join(', ')
			}))
	);
}

type Details = { name?: string; latitude?: number; longitude?: number; timezone?: string };

export async function findCity(
	api: string,
	id: number,
	fetcher: typeof fetch = fetch
): Promise<City> {
	const [en, de] = (await Promise.all(
		['en', 'de'].map((language) => {
			const url = new URL('/v1/get', api);
			url.search = new URLSearchParams({ id: String(id), language }).toString();
			return ask(url, fetcher);
		})
	)) as Details[];
	const { name, latitude, longitude, timezone: timeZone } = en;
	if (!name || !de.name || latitude === undefined || longitude === undefined || !timeZone)
		throw new Error(`City search knows no city ${id}`);
	return { id, name: { en: name, de: de.name }, latitude, longitude, timeZone };
}
