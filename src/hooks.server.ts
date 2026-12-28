import { building, dev } from '$app/env';
import { CF_ACCESS_AUD, CF_ACCESS_TEAM_DOMAIN, OWNER } from '$app/env/private';
import { pickLocale } from '#lib/i18n.ts';
import { cloudflareAccessVerifier } from '#lib/server/auth.ts';
import { startRefreshing } from '#lib/server/refresh.ts';
import { error } from '@sveltejs/kit';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';

const verify =
	CF_ACCESS_TEAM_DOMAIN && CF_ACCESS_AUD
		? cloudflareAccessVerifier(CF_ACCESS_TEAM_DOMAIN, CF_ACCESS_AUD)
		: null;

export const init: ServerInit = () => {
	if ((!verify || !OWNER) && !dev) {
		// Fail closed: without Access and an owner there is nobody the app could let in
		console.error(
			'CF_ACCESS_TEAM_DOMAIN, CF_ACCESS_AUD and OWNER are not all set; every request will be refused'
		);
	}
	if (!building) startRefreshing();
};

export const handle: Handle = async ({ event, resolve }) => {
	if (event.url.pathname === '/healthz') return new Response('ok');

	const locale = pickLocale(
		event.cookies.get('locale'),
		event.request.headers.get('accept-language')
	);
	event.locals.locale = locale;
	event.locals.hidden = event.cookies.get('hidden') === '1';
	event.locals.allCities = event.cookies.get('all-cities') === '1';

	if (!dev) {
		const token =
			event.request.headers.get('cf-access-jwt-assertion') ?? event.cookies.get('CF_Authorization');
		const email = verify ? await verify(token) : null;
		// Access already lets nobody else in; checked here too, since the page shows one person's money
		if (!email || !OWNER || email.toLowerCase() !== OWNER.toLowerCase())
			error(403, locale === 'de' ? 'Kein Zugriff' : 'No access');
	}

	const response = await resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%me.lang%', locale)
	});
	response.headers.set('x-content-type-options', 'nosniff');
	response.headers.set('referrer-policy', 'same-origin');
	response.headers.set('cache-control', 'private, no-store');
	return response;
};
