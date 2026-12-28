import { db } from '#lib/server/app.ts';
import { dashboard } from '#lib/server/dashboard.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => ({
	locale: locals.locale,
	hidden: locals.hidden,
	allCities: locals.allCities,
	...dashboard(db(), Math.floor(Date.now() / 1000))
});
