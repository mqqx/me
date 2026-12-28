import { AIR_API, CITY_API } from '$app/env/private';
import { fetchAir } from '#lib/server/air.ts';
import { db } from '#lib/server/app.ts';
import { addCity, findCity, orderCities, removeCity, searchCities } from '#lib/server/cities.ts';
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

const isId = (value: unknown): value is number => Number.isSafeInteger(value);

export const GET: RequestHandler = async ({ url, locals }) => {
	try {
		return json(await searchCities(CITY_API, url.searchParams.get('name') ?? '', locals.locale));
	} catch (e) {
		console.error('city search:', e);
		error(502);
	}
};

export const POST: RequestHandler = async ({ request }) => {
	const { id } = await request.json();
	if (!isId(id)) error(400);
	try {
		addCity(db(), await findCity(CITY_API, id));
	} catch (e) {
		console.error('city search:', e);
		error(502);
	}
	// Not awaited: a year of hours takes a while, and the page shows that it is on its way
	void fetchAir(db(), AIR_API, Math.floor(Date.now() / 1000));
	return new Response(null, { status: 204 });
};

export const PUT: RequestHandler = async ({ request }) => {
	const { ids } = await request.json();
	if (!Array.isArray(ids) || !ids.every(isId)) error(400);
	orderCities(db(), ids);
	return new Response(null, { status: 204 });
};

export const DELETE: RequestHandler = async ({ request }) => {
	const { id } = await request.json();
	if (!isId(id)) error(400);
	removeCity(db(), id);
	return new Response(null, { status: 204 });
};
