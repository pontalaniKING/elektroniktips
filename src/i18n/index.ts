// Svenska är standardspråk utan prefix. Engelska är förberett men inget publiceras.
export const locales = ['sv', 'en'] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = 'sv';

export const localeMeta: Record<Locale, { htmlLang: string; ogLocale: string; dateFormat: string }> = {
	sv: { htmlLang: 'sv', ogLocale: 'sv_SE', dateFormat: 'sv-SE' },
	en: { htmlLang: 'en', ogLocale: 'en_GB', dateFormat: 'en-GB' },
};

export function formatDate(date: Date, locale: Locale = defaultLocale) {
	return date.toLocaleDateString(localeMeta[locale].dateFormat, {
		year: 'numeric',
		month: 'long',
		day: 'numeric',
		timeZone: 'UTC',
	});
}
