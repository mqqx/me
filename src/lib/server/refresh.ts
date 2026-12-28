import {
	AIR_API,
	AIR_ARCHIVE,
	GERMAN_AIR_API,
	OFFICE_TOKEN,
	OFFICE_URL,
	OWNER,
	PRICE_API,
	RENT_TOKEN,
	RENT_URL,
	SATELLITE_API,
	THAI_AIR_API,
	WEALTH_TOKEN,
	WEALTH_URL
} from '$app/env/private';
import { fetchAir } from './air.ts';
import { db } from './app.ts';
import { parseOffice, parseRent, parseWealth } from './apps.ts';
import { fetchPrices } from './prices.ts';
import { fetchSatellite } from './satellite.ts';
import { fetchApp } from './sources.ts';
import { fetchStations } from './stations.ts';

const MINUTE = 60_000;
const now = () => Math.floor(Date.now() / 1000);

async function refreshApps() {
	const tasks = [];
	if (WEALTH_URL && WEALTH_TOKEN && OWNER) {
		const config = { url: WEALTH_URL, token: WEALTH_TOKEN };
		tasks.push(fetchApp(db(), 'wealth', config, parseWealth, { 'x-owner': OWNER }, now()));
	}
	if (OFFICE_URL && OFFICE_TOKEN) {
		const config = { url: OFFICE_URL, token: OFFICE_TOKEN };
		tasks.push(fetchApp(db(), 'office', config, parseOffice, {}, now()));
	}
	if (RENT_URL && RENT_TOKEN) {
		const config = { url: RENT_URL, token: RENT_TOKEN };
		tasks.push(fetchApp(db(), 'rent', config, parseRent, {}, now()));
	}
	await Promise.all(tasks);
}

/** Estimates last: a new city shows up with them, and by then all that is better is there */
export async function refreshAir() {
	const stations = { thai: THAI_AIR_API, german: GERMAN_AIR_API, archive: AIR_ARCHIVE };
	await Promise.all([
		fetchStations(db(), stations, now()),
		fetchSatellite(db(), SATELLITE_API, now())
	]);
	await fetchAir(db(), AIR_API, now());
}

function every(minutes: number, task: () => Promise<void>) {
	const run = () => task().catch((e) => console.error('refresh failed:', e));
	run();
	setInterval(run, minutes * MINUTE).unref();
}

/** The page only reads the database, so a slow source never keeps it waiting (D1) */
export function startRefreshing() {
	every(5, refreshApps);
	every(30, () => fetchPrices(db(), PRICE_API, now()));
	every(60, refreshAir);
}
