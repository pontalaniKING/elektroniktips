// Rena scheman (utan astro:content), så att Astro, valideringen och testerna delar dem.
import { z } from 'astro/zod';
import { defaultLocale, locales } from '../i18n/index.ts';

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

/** Filnamn och interna hänvisningar: små bokstäver, siffror och bindestreck. */
export const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

/** Kalenderdatum ÅÅÅÅ-MM-DD som faktiskt finns. */
export const day = z.iso.date();

export const webUrl = z.url({ protocol: /^https?$/ });

// En utgivare: tillverkare, myndighet, testlabb, redaktion, butik eller läcka.
export const source = z
	.object({
		publisher: z.string(),
		homepage: z.url(),
		type: z.enum(['official', 'manufacturer', 'authority', 'test_lab', 'media', 'retailer', 'leak']),
		feedUrl: z.url().optional(),
		notes: z.string().optional(),
	})
	.strict();

// En hänvisning från en uppgift eller ett betyg till ett dokument hos en utgivare.
export const citation = z
	.object({
		source: slug,
		title: z.string().min(1),
		url: webUrl,
		checkedAt: day,
		evidenceType: z.enum(['manufacturer', 'independent', 'authority']),
		method: z.string().min(1).optional(),
	})
	.strict();
