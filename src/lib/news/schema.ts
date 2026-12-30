import { z } from 'astro/zod';
import { certainties, newsTopics } from './labels';

const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
const keys = <T extends object>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];

/** Sidhuvudet i src/content/news/<adress>.md. Se README.md i samma mapp. */
export const newsItem = z
	.strictObject({
		title: z.string().min(10).max(110),
		seoTitle: z.string().min(10).max(65),
		description: z.string().min(70).max(160),
		lead: z.string().min(40),
		status: z.enum(['draft', 'published']),
		/** Vem som godkänt publiceringen och när. */
		approval: z.string().min(1).optional(),
		publishedAt: z.coerce.date(),
		updatedAt: z.coerce.date(),
		topic: z.enum(keys(newsTopics)),
		certainty: z.enum(keys(certainties)),
		/** Bara bilder i public/images/nyheter/ som står i src/config/site-images.json. */
		image: z
			.strictObject({
				src: z.string().regex(/^\/images\/nyheter\/[a-z0-9-]+\.(avif|webp|jpg)$/),
				alt: z.string().min(10),
				caption: z.string().min(5),
			})
			.optional(),
		/** Huvudnyhet. Den nyaste markerade visas störst. */
		featured: z.boolean().default(false),
		/** Guider på sajten som hjälper läsaren vidare. */
		guides: z.array(slug).default([]),
		/** Originalkällan först. */
		sources: z
			.array(
				z.strictObject({
					publisher: z.string().min(1),
					title: z.string().min(1),
					url: z.url({ protocol: /^https$/ }),
					publishedAt: z.coerce.date(),
					english: z.boolean().default(true),
				}),
			)
			.min(1),
	})
	.refine((n) => n.status !== 'published' || n.approval, { error: 'approval krävs för publicering', path: ['approval'] })
	.refine((n) => n.updatedAt >= n.publishedAt, { error: 'updatedAt kan inte vara före publishedAt', path: ['updatedAt'] });
