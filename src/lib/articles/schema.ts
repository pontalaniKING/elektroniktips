import { z } from 'astro/zod';

const guideImage = z.string().regex(/^\/images\/guider\/[a-z0-9-]+\.(svg|avif|webp|jpg)$/);
const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

/** Sidhuvudet i src/content/articles/<adress>.md. Filnamnet blir adressen och ändras inte efter publicering. */
export const article = z
	.strictObject({
		/** Sidans h1. */
		title: z.string().min(10),
		seoTitle: z.string().min(10).max(65),
		/** Metabeskrivning. */
		description: z.string().min(70).max(160),
		/** Ingressen, ska besvara frågan direkt. */
		lead: z.string().min(40),
		status: z.enum(['draft', 'published']),
		/** Vem som godkänt publiceringen och när. Krävs för publicerade artiklar. */
		approval: z.string().min(1).optional(),
		publishedAt: z.coerce.date(),
		updatedAt: z.coerce.date(),
		/** Faktarutan högst upp. Får bara upprepa det som står och är belagt i brödtexten. */
		facts: z.array(z.strictObject({ label: z.string().min(1), value: z.string().min(1) })).min(2).max(6).optional(),
		/** Bild på översikten. Filen ska stå i src/config/site-images.json. */
		image: z.strictObject({ src: guideImage, small: guideImage.optional(), alt: z.string().min(10) }).optional(),
		/** Stor huvudartikel på översikten. Utan någon markerad visas den nyaste. */
		featured: z.boolean().default(false),
		category: z.enum(['mobiler']),
		related: z.array(slug).default([]),
		sources: z
			.array(
				z.strictObject({
					publisher: z.string().min(1),
					title: z.string().min(1),
					url: z.url({ protocol: /^https$/ }),
					checkedAt: z.coerce.date(),
					english: z.boolean().default(false),
				}),
			)
			.min(1),
	})
	.refine((a) => a.status !== 'published' || a.approval, { error: 'approval krävs för publicering', path: ['approval'] })
	.refine((a) => a.updatedAt >= a.publishedAt, { error: 'updatedAt kan inte vara före publishedAt', path: ['updatedAt'] });
