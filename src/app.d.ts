import type { Locale } from '#lib/i18n.ts';

declare global {
	/** The released version (X.Y.Z), or "dev" outside a release build */
	const __APP_VERSION__: string;
	/** Short commit hash of the release, empty outside a release build */
	const __APP_REVISION__: string;

	namespace App {
		interface Locals {
			locale: Locale;
			/** Whether amounts are hidden, remembered in a cookie */
			hidden: boolean;
			/** Whether the air of all cities is shown at once, remembered in a cookie */
			allCities: boolean;
		}
	}
}

export {};
