import { defineEnvVars } from '@sveltejs/kit/env';

const optional = (value: string | undefined) => (value ? value : undefined);

const app = (name: string) => ({
	url: {
		description: `Where ${name} answers inside the host, e.g. http://${name}:3000; unset turns it off`,
		schema: optional
	},
	token: { description: `${name}'s ME_TOKEN, sent as a bearer token`, schema: optional }
});
const [wealth, office, rent] = ['wealth', 'office', 'rent'].map(app);

export const variables = defineEnvVars({
	DATA_DIR: {
		description: 'Directory for the SQLite database',
		schema: (value) => value || './data'
	},
	CF_ACCESS_TEAM_DOMAIN: {
		description: 'Cloudflare Access team domain, e.g. example.cloudflareaccess.com',
		schema: optional
	},
	CF_ACCESS_AUD: {
		description: 'Application Audience (AUD) tag of the Cloudflare Access application',
		schema: optional
	},
	OWNER: {
		description:
			'The one Access email that may open the page, and whose net worth it asks wealth for',
		schema: optional
	},
	WEALTH_URL: wealth.url,
	WEALTH_TOKEN: wealth.token,
	OFFICE_URL: office.url,
	OFFICE_TOKEN: office.token,
	RENT_URL: rent.url,
	RENT_TOKEN: rent.token,
	AIR_API: {
		description: 'Where Open-Meteo answers; the e2e run puts a stand-in here',
		schema: (value) => value || 'https://air-quality-api.open-meteo.com'
	},
	THAI_AIR_API: {
		description: "Where Thailand's stations answer (Air4Thai); the e2e run puts a stand-in here",
		schema: (value) => value || 'https://air4thai.com'
	},
	GERMAN_AIR_API: {
		description: "Where Germany's stations answer (UBA); the e2e run puts a stand-in here",
		schema: (value) => value || 'https://luftdaten.umweltbundesamt.de'
	},
	SATELLITE_API: {
		description: 'Where GISTDA answers for Thailand; the e2e run puts a stand-in here',
		schema: (value) => value || 'https://pm25.gistda.or.th'
	},
	AIR_ARCHIVE: {
		description: "Where OpenAQ's public archive lies; the e2e run puts a stand-in here",
		schema: (value) => value || 'https://openaq-data-archive.s3.amazonaws.com'
	},
	CITY_API: {
		description: 'Where Open-Meteo finds cities by name; the e2e run puts a stand-in here',
		schema: (value) => value || 'https://geocoding-api.open-meteo.com'
	},
	PRICE_API: {
		description: 'Where Yahoo Finance answers; the e2e run puts a stand-in here',
		schema: (value) => value || 'https://query1.finance.yahoo.com'
	}
});
