import { reference } from 'astro:content';
import { z } from 'astro/zod';
import { defaultLocale, locales } from '../i18n';

// Fält som allt redaktionellt innehåll delar. translationKey kopplar ihop språkversioner.
export const localized = {
	locale: z.enum(locales).default(defaultLocale),
	translationKey: z.string().optional(),
};

export const author = z
	.object({
		...localized,
		name: z.string(),
		role: z.string(),
		expertise: z.array(z.string()).default([]),
		bio: z.string(),
		profileUrl: z.url().optional(),
	})
	.strict();

// En utgivare: tillverkare, myndighet, redaktion eller läcka.
export const source = z
	.object({
		publisher: z.string(),
		homepage: z.url(),
		type: z.enum(['official', 'media', 'leak']),
		feedUrl: z.url().optional(),
		notes: z.string().optional(),
	})
	.strict();

// En hänvisning från en sida till ett dokument hos en utgivare.
export const citation = z
	.object({
		source: reference('sources'),
		title: z.string(),
		url: z.url(),
		checkedAt: z.coerce.date(),
	})
	.strict();
