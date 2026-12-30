import { z } from 'astro/zod';

const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
const image = z.string().regex(/^\/images\/guider\/[a-z0-9-]+\.(avif|webp|jpg)$/);

/** Sidhuvudet i src/content/kopguider/<adress>.md. Filnamnet blir adressen och ändras inte efter publicering. */
export const buyingGuide = z
	.strictObject({
		/** Sidans h1. */
		title: z.string().min(10).max(90),
		seoTitle: z.string().min(10).max(65),
		description: z.string().min(70).max(160),
		/** Ingressen, ska besvara frågan direkt. */
		lead: z.string().min(40),
		status: z.enum(['draft', 'published']),
		/** Vem som godkänt publiceringen och när. Krävs för publicerade köpguider. */
		approval: z.string().min(1).optional(),
		publishedAt: z.coerce.date(),
		updatedAt: z.coerce.date(),
		category: z.enum(['mobiler', 'datorer', 'smarta-hem', 'laddare', 'powerbanks', 'mobiltillbehor']),
		kind: z.enum(['kopguide', 'jamforelse']),
		image: z.strictObject({ src: image, alt: z.string().min(10) }).optional(),
		/** Får bara upprepa det som står i brödtexten. */
		facts: z.array(z.strictObject({ label: z.string().min(1), value: z.string().min(1) })).min(2).max(5),
		/** Guider under /guider/ som visas efter texten. */
		guides: z.array(slug).default([]),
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
	.refine((g) => g.status !== 'published' || g.approval, { error: 'approval krävs för publicering', path: ['approval'] })
	.refine((g) => g.updatedAt >= g.publishedAt, { error: 'updatedAt kan inte vara före publishedAt', path: ['updatedAt'] });
