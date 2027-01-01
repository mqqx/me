import type { LevelKey } from './levels.ts';

export const LOCALES = ['en', 'de'] as const;
export type Locale = (typeof LOCALES)[number];

const isLocale = (value: unknown): value is Locale =>
	(LOCALES as readonly unknown[]).includes(value);

/** The language picked with the switch (a cookie), else German for a German browser, else English */
export function pickLocale(saved: string | undefined, acceptLanguage: string | null): Locale {
	if (isLocale(saved)) return saved;
	const first = acceptLanguage?.split(',')[0]?.trim().toLowerCase() ?? '';
	return first === 'de' || first.startsWith('de-') ? 'de' : 'en';
}

const en = {
	title: 'Me',
	/** The switch names the language it switches to, in that language */
	otherLanguage: 'DE',
	switchLanguage: 'Auf Deutsch umschalten',
	hideAmounts: 'Hide amounts',
	showAmounts: 'Show amounts',
	nothingToDo: 'Nothing to do',
	noData: 'No data yet',
	staleHint: 'No answer since then, last known figures',
	overdue: (number: string, days: number): string =>
		`Invoice ${number} is ${days} ${days === 1 ? 'day' : 'days'} overdue`,
	rentMissing: (month: string): string => `${month} rent has not arrived`,
	rentShort: (month: string): string => `${month} rent is short`,
	review: (n: number): string =>
		n === 1 ? '1 rent entry to review' : `${n} rent entries to review`,
	netWorth: 'Net worth',
	netWorthChart: 'Net worth over the last year',
	days30: '30 days',
	year1: '1 year',
	unpaid: 'Unpaid',
	invoices: (n: number): string => (n === 1 ? '1 invoice' : `${n} invoices`),
	unbilled: 'Unbilled',
	perDay: (hours: string): string => `${hours} h a day`,
	rentOf: (month: string): string => `${month} rent`,
	arrived: (day: string): string => `arrived ${day}`,
	expected: (day: string): string => `expected by ${day}`,
	leftOver: (year: number): string => `Left over in ${year}`,
	leftOverHint: 'after all costs',
	air: 'Air quality',
	airUnit: 'PM2.5 in µg/m³',
	airDaily: 'daily average, last 12 months',
	airChart: (place: string): string => `Daily PM2.5 in ${place}`,
	airEstimated: 'Estimated by CAMS, not counted',
	airMeasuredBy: 'Measured by PCD Thailand and Umweltbundesamt, gaps filled by GISTDA’s satellites',
	airYear: 'Average of the last 365 days. WHO guideline for a year: 5',
	airOver: (limit: number): string =>
		`Share of days above ${limit}${limit === 15 ? ', the WHO guideline for a single day' : ''}`,
	airShares: 'share of days above it',
	airMeasuredDays: (n: number): string => (n === 1 ? '1 day measured' : `${n} days measured`),
	airSatelliteDays: (n: number): string => `${n} by satellite`,
	airSatellite: 'satellite',
	airSatelliteOnly: 'By satellite',
	airModelOnly: 'Estimated',
	airNoStation: 'no nearby station found',
	airUnavailable: 'station data unavailable',
	airFetching: 'Fetching the past year…',
	allCities: 'Show all cities',
	oneCity: 'Show one city',
	editCities: 'Edit cities',
	doneEditing: 'Done',
	noCities: 'No cities yet. Add one with the pencil.',
	moveCity: (city: string): string => `Move ${city}`,
	removeCity: (city: string): string => `Remove ${city}`,
	addCity: 'Add city',
	cityName: 'Name of the city',
	cityListed: 'already in the list',
	noCityFound: 'No city found',
	searchDown: 'The search does not answer',
	notSaved: 'Not saved, try again later',
	levels: {
		good: 'Good',
		moderate: 'Moderate',
		elevated: 'Elevated',
		unhealthy: 'Unhealthy',
		veryUnhealthy: 'Very unhealthy'
	} satisfies Record<LevelKey, string>,
	prices: 'Prices',
	now: 'Now',
	day1: '1 day'
};

const de: typeof en = {
	title: 'Me',
	otherLanguage: 'EN',
	switchLanguage: 'Switch to English',
	hideAmounts: 'Beträge verbergen',
	showAmounts: 'Beträge zeigen',
	nothingToDo: 'Nichts zu tun',
	noData: 'Noch keine Daten',
	staleHint: 'Seitdem keine Antwort, letzte bekannte Zahlen',
	overdue: (number, days) =>
		`Rechnung ${number} ist ${days} ${days === 1 ? 'Tag' : 'Tage'} überfällig`,
	rentMissing: (month) => `Miete für ${month} fehlt`,
	rentShort: (month) => `Miete für ${month} ist zu niedrig`,
	review: (n) => (n === 1 ? '1 Mietbuchung zu prüfen' : `${n} Mietbuchungen zu prüfen`),
	netWorth: 'Vermögen',
	netWorthChart: 'Vermögen im letzten Jahr',
	days30: '30 Tage',
	year1: '1 Jahr',
	unpaid: 'Unbezahlt',
	invoices: (n) => (n === 1 ? '1 Rechnung' : `${n} Rechnungen`),
	unbilled: 'Abzurechnen',
	perDay: (hours) => `${hours} h am Tag`,
	rentOf: (month) => `Miete ${month}`,
	arrived: (day) => `da seit ${day}`,
	expected: (day) => `erwartet bis ${day}`,
	leftOver: (year) => `Übrig ${year}`,
	leftOverHint: 'nach allen Kosten',
	air: 'Luftqualität',
	airUnit: 'PM2,5 in µg/m³',
	airDaily: 'Tagesmittel, letzte 12 Monate',
	airChart: (place) => `PM2,5 pro Tag in ${place}`,
	airEstimated: 'Geschätzt von CAMS, zählt nicht mit',
	airMeasuredBy:
		'Gemessen von PCD Thailand und Umweltbundesamt, Lücken gefüllt von GISTDAs Satelliten',
	airYear: 'Mittel der letzten 365 Tage. WHO-Richtwert für ein Jahr: 5',
	airOver: (limit) =>
		`Anteil der Tage über ${limit}${limit === 15 ? ', dem WHO-Richtwert für einen Tag' : ''}`,
	airShares: 'Anteil der Tage darüber',
	airMeasuredDays: (n) => (n === 1 ? '1 Tag gemessen' : `${n} Tage gemessen`),
	airSatelliteDays: (n) => `${n} per Satellit`,
	airSatellite: 'Satellit',
	airSatelliteOnly: 'Per Satellit',
	airModelOnly: 'Geschätzt',
	airNoStation: 'keine Station in der Nähe gefunden',
	airUnavailable: 'keine Stationsdaten verfügbar',
	airFetching: 'Das letzte Jahr wird geholt …',
	allCities: 'Alle Städte zeigen',
	oneCity: 'Eine Stadt zeigen',
	editCities: 'Städte bearbeiten',
	doneEditing: 'Fertig',
	noCities: 'Noch keine Städte. Mit dem Stift eine hinzufügen.',
	moveCity: (city) => `${city} verschieben`,
	removeCity: (city) => `${city} entfernen`,
	addCity: 'Stadt hinzufügen',
	cityName: 'Name der Stadt',
	cityListed: 'schon in der Liste',
	noCityFound: 'Keine Stadt gefunden',
	searchDown: 'Die Suche antwortet nicht',
	notSaved: 'Nicht gespeichert, bitte später noch einmal versuchen',
	levels: {
		good: 'Gut',
		moderate: 'Mäßig',
		elevated: 'Erhöht',
		unhealthy: 'Ungesund',
		veryUnhealthy: 'Sehr ungesund'
	},
	prices: 'Kurse',
	now: 'Jetzt',
	day1: '1 Tag'
};

export const messages: Record<Locale, typeof en> = { en, de };

const number = (digits: number, options: Intl.NumberFormatOptions = {}) =>
	new Intl.NumberFormat('de-DE', {
		minimumFractionDigits: digits,
		maximumFractionDigits: digits,
		...options
	});
const euro = number(0, { style: 'currency', currency: 'EUR' });
const euroChange = number(0, { style: 'currency', currency: 'EUR', signDisplay: 'exceptZero' });
const share = number(0, { style: 'percent' });
const change = number(1, { style: 'percent', signDisplay: 'exceptZero' });

/** Numbers the German way in both languages, like the other apps; dates in the page's language */
export function formats(locale: Locale) {
	const tag = locale === 'de' ? 'de-DE' : 'en-GB';
	const date = (options: Intl.DateTimeFormatOptions) => {
		const format = new Intl.DateTimeFormat(tag, { ...options, timeZone: 'UTC' });
		return (day: string) =>
			format.format(new Date(`${day.length === 7 ? `${day}-01` : day}T00:00:00Z`));
	};
	const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' });
	return {
		euro: (value: number) => euro.format(value),
		euroChange: (value: number) => euroChange.format(value),
		change: (value: number) => change.format(value),
		share: (value: number) => share.format(value),
		number: (value: number, digits = 0) => number(digits).format(value),
		/** At most one decimal: 45 or 45,5 */
		hours: (value: number) => number(0, { maximumFractionDigits: 1 }).format(value),
		date: date({ day: 'numeric', month: 'short', year: 'numeric' }),
		dayMonth: date({ day: 'numeric', month: 'short' }),
		month: date({ month: 'long' }),
		monthShort: date({ month: 'short' }),
		ago: (seconds: number) => {
			if (seconds < 3600) return relative.format(-Math.max(1, Math.floor(seconds / 60)), 'minute');
			if (seconds < 86_400) return relative.format(-Math.floor(seconds / 3600), 'hour');
			return relative.format(-Math.floor(seconds / 86_400), 'day');
		}
	};
}

export type Formats = ReturnType<typeof formats>;
