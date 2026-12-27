/** The places whose air is shown, in this order */
export const PLACES = [
	{
		id: 'bangkok',
		name: { en: 'Bangkok', de: 'Bangkok' },
		latitude: 13.7563,
		longitude: 100.5018,
		timeZone: 'Asia/Bangkok'
	},
	{
		id: 'khon-kaen',
		name: { en: 'Khon Kaen', de: 'Khon Kaen' },
		latitude: 16.4467,
		longitude: 102.833,
		timeZone: 'Asia/Bangkok'
	},
	{
		id: 'hua-hin',
		name: { en: 'Hua Hin', de: 'Hua Hin' },
		latitude: 12.5684,
		longitude: 99.9577,
		timeZone: 'Asia/Bangkok'
	},
	{
		id: 'pattaya',
		name: { en: 'Pattaya', de: 'Pattaya' },
		latitude: 12.9236,
		longitude: 100.8825,
		timeZone: 'Asia/Bangkok'
	},
	{
		id: 'nuremberg',
		name: { en: 'Nuremberg', de: 'Nürnberg' },
		latitude: 49.4521,
		longitude: 11.0767,
		timeZone: 'Europe/Berlin'
	}
] as const;

export type Place = (typeof PLACES)[number];
export type PlaceId = Place['id'];
