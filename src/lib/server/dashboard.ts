import { today } from '#lib/days.ts';
import { TICKERS } from '#lib/tickers.ts';
import { airOf } from './air.ts';
import type { Office, Rent, Wealth } from './apps.ts';
import { cities } from './cities.ts';
import type { Db } from './db.ts';
import { priceOf } from './prices.ts';
import { snapshot, type SourceName } from './sources.ts';

export type Todo =
	| { kind: 'invoice'; id: number; number: string; amount: number; days: number }
	| { kind: 'rent-missing' | 'rent-short'; month: string; amount: number }
	| { kind: 'review'; count: number };

/** What needs someone; null when nothing is known to, but an app never answered */
export function todos(office: Office | null, rent: Rent | null): Todo[] | null {
	const list: Todo[] = [
		...(office?.overdue ?? []).map((invoice) => ({ kind: 'invoice' as const, ...invoice })),
		...(rent?.late ?? []).map(({ month, kind, amount }) => ({
			kind: `rent-${kind}` as const,
			month,
			amount
		})),
		...(rent?.toReview ? [{ kind: 'review' as const, count: rent.toReview }] : [])
	];
	return list.length || (office && rent) ? list : null;
}

export function dashboard(db: Db, now: number) {
	const wealth = snapshot<Wealth>(db, 'wealth');
	const office = snapshot<Office>(db, 'office');
	const rent = snapshot<Rent>(db, 'rent');
	/** When the figures shown are from, only while their source doesn't answer */
	const staleSince = (name: SourceName) => {
		const last = snapshot(db, name);
		return last?.failing ? last.fetchedAt : null;
	};
	const discoveryOk = snapshot(db, 'stations')?.failing === false;
	const assigned = db.prepare('SELECT 1 FROM city_station WHERE city = ? LIMIT 1');
	const day = today(new Date(now * 1000));
	return {
		now,
		todos: todos(office?.body ?? null, rent?.body ?? null),
		worth: wealth?.body.days ?? [],
		office: office?.body ?? null,
		rent: rent?.body ?? null,
		air: cities(db).map(({ id, name, timeZone }) => ({
			id,
			name,
			noStationFound:
				discoveryOk && ['Europe/Berlin', 'Asia/Bangkok'].includes(timeZone) && !assigned.get(id),
			...airOf(db, id, now)
		})),
		prices: TICKERS.map((ticker) => ({ ...ticker, price: priceOf(db, ticker.symbol, day) })),
		stale: {
			wealth: staleSince('wealth'),
			office: staleSince('office'),
			rent: staleSince('rent'),
			air: staleSince('stations') ?? staleSince('satellite') ?? staleSince('air'),
			prices: staleSince('prices')
		}
	};
}

export type Dashboard = ReturnType<typeof dashboard>;
export type CityAir = Dashboard['air'][number];
