/**
 * Stands in for everything the app asks: wealth, office and rent, Open-Meteo and Yahoo. All figures
 * are made up; dates follow the day of the run.
 */
import { createServer } from 'node:http';
import { SOURCES_PORT, USER } from './env.ts';

const DAY = 86_400;
const now = Math.floor(Date.now() / 1000);
const day = (seconds: number) => new Date(seconds * 1000).toISOString().slice(0, 10);
const month = day(now).slice(0, 7);

let seed = 7;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** From one value to the other with some ups and downs, ending exactly on the last */
function walk(count: number, from: number, to: number, noise: number) {
	let off = 0;
	return Array.from({ length: count }, (_, i) => {
		const part = i / (count - 1);
		off = off * 0.9 + (random() - 0.5) * noise;
		return from + (to - from) * part + off * from * (1 - part ** 3);
	});
}

const wealth = {
	days: walk(366, 228_400, 248_300, 0.012).map((netWorth, i) => ({
		day: day(now - (365 - i) * DAY),
		netWorth: Math.round(netWorth)
	}))
};

const quiet = process.env.SCENARIO === 'quiet';
const office = {
	unpaid: quiet ? { amount: 3900, invoices: 2 } : { amount: 6300, invoices: 3 },
	overdue: quiet ? [] : [{ id: 14, number: '900014', amount: 2400, days: 12 }],
	unbilled: { amount: 4050, hours: 45 },
	month: { month, hours: 112, perDay: 5.9 }
};
const rent = {
	month,
	rent: quiet ? { amount: 1180, arrivedOn: `${month}-09` } : null,
	late: quiet ? [] : [{ month, kind: 'missing', amount: 1180 }],
	toReview: quiet ? 0 : 2,
	year: Number(month.slice(0, 4)),
	leftOver: 5240
};

/** By the city's latitude: usual value, height of the smoke season around March, and the latest */
const CLIMATE: Record<string, [number, number, number]> = {
	'13.7563': [14, 40, 38],
	'16.4467': [16, 48, 47],
	'12.5684': [9, 22, 14],
	'12.9236': [10, 24, 17],
	'49.4521': [7, 6, 8],
	'18.79': [15, 70, 31]
};
function air(latitude: string, from: string, to: string) {
	const [base, peak, latest] = CLIMATE[latitude];
	const time: number[] = [];
	const pm2_5: number[] = [];
	for (let hour = Date.parse(from) / 1000; hour < Date.parse(to) / 1000 + DAY; hour += 3600) {
		const date = new Date(hour * 1000);
		const yearDay = (hour - Date.UTC(date.getUTCFullYear(), 0, 1) / 1000) / DAY;
		const season = peak * 2.2 * Math.exp(-(((yearDay - 75) / 28) ** 2));
		const recent = now - hour < DAY;
		time.push(hour);
		pm2_5.push(
			hour > now - 3600 ? latest : (recent ? latest : base + season) * (0.7 + random() * 0.6)
		);
	}
	return { hourly: { time, pm2_5 } };
}

const CHARTS: Record<string, [number, number]> = {
	'BTC-USD': [81_200, 90_450],
	'EURUSD=X': [1.1, 1.12],
	'EURTHB=X': [37.1, 37.82],
	'SXRV.DE': [1042, 1184.6],
	'^NDX': [26_400, 25_150]
};
function chart(symbol: string) {
	const [from, to] = CHARTS[symbol];
	const close = walk(380, from, to, 0.03);
	return {
		chart: {
			result: [
				{
					meta: { regularMarketPrice: to, regularMarketTime: now },
					timestamp: close.map((_, i) => now - (379 - i) * DAY),
					indicators: { quote: [{ close }] }
				}
			]
		}
	};
}

const TOWNS = [
	{ id: 1153671, name: 'Chiang Mai', admin1: 'Chiang Mai', latitude: 18.79, longitude: 98.98 },
	{ id: 1609350, name: 'Bangkok', admin1: 'Bangkok', latitude: 13.75, longitude: 100.5 }
].map((town) => ({
	...town,
	country: 'Thailand',
	feature_code: 'PPLA',
	timezone: 'Asia/Bangkok'
}));

const APPS: Record<string, unknown> = { wealth, office, rent };

createServer((request, response) => {
	const send = (body: unknown, status = 200) =>
		response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
	const url = new URL(request.url ?? '/', 'http://localhost');
	if (url.pathname === '/v1/air-quality') {
		const { start_date, end_date, latitude } = Object.fromEntries(url.searchParams);
		const places = latitude.split(',').map((one) => air(one, start_date, end_date));
		return send(places.length === 1 ? places[0] : places);
	}
	if (url.pathname === '/v1/search') {
		const name = url.searchParams.get('name')!.toLowerCase();
		if (name === 'out of order') return send({}, 503);
		const results = TOWNS.filter((town) => town.name.toLowerCase().startsWith(name));
		return send(results.length ? { results } : {});
	}
	if (url.pathname === '/v1/get')
		return send(TOWNS.find((town) => String(town.id) === url.searchParams.get('id')) ?? {});
	if (url.pathname.startsWith('/v8/finance/chart/'))
		return send(chart(decodeURIComponent(url.pathname.split('/').at(-1)!)));
	if (url.pathname === '/api/dashboard') {
		const app = request.headers.authorization?.replace('Bearer e2e-', '') ?? '';
		if (app === 'wealth' && request.headers['x-owner'] !== USER) return send({}, 400);
		if (APPS[app]) return send(APPS[app]);
	}
	send({}, 404);
}).listen(SOURCES_PORT);
