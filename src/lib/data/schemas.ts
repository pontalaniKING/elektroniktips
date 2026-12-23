// Den centrala datamodellen. Alla scheman är strikta: okända fält (till exempel ett
// eget betyg i en recension eller affiliateuppgifter på en produkt) stoppar bygget.
import { z } from 'astro/zod';
import { citation, day, localized, slug, webUrl } from '../schemas.ts';

const text = z.string().trim().min(1);
const status = z.enum(['draft', 'published']);
/** Publicering kräver en namngiven godkännare (en skribent). Kontrolleras i validate.ts. */
const publication = { status, approvedBy: slug.optional() };

export const brand = z.object({ name: text, website: webUrl.optional() }).strict();

export const category = z
	.object({
		name: text,
		ersVersion: z.enum(['ERS-1.0']).optional(),
		/** Vilka specifikationer som får anges, i visningsordning. */
		specTemplate: z.array(z.object({ key: slug, label: text, unit: text.optional() }).strict()),
	})
	.strict();

export const specification = z
	.object({
		key: slug,
		/** null betyder "Uppgift saknas". */
		value: z.union([text, z.number(), z.boolean()]).nullable(),
		citations: z.array(citation).default([]),
	})
	.strict();

export const product = z
	.object({
		...localized,
		...publication,
		name: text,
		/** Modellnamnet utan varumärke. Ger adressen <varumärke>-<modell>. */
		model: text,
		brand: slug,
		category: slug,
		/** Krävs när publicerade fakta ändras: vad som ändrades och varför. */
		revisionNote: text.optional(),
		specifications: z.array(specification).default([]),
		variants: z
			.array(z.object({ id: slug, name: text, specifications: z.array(specification).default([]) }).strict())
			.default([]),
		image: z
			.object({
				// Filen ligger i src/product-images/ och byggs bara för publicerade produkter.
				src: z.string().regex(/^\/media\/produkter\/[a-z0-9-]+\.(png|jpe?g|webp|avif)$/),
				alt: text,
				/**
				 * Underlaget för att få använda bilden. Publicering kräver att det är ifyllt,
				 * se validate.ts. Allt här hamnar i det publika repot: spara inga brev eller avtal.
				 */
				rights: z
					.object({
						holder: text,
						basis: text,
						type: z.enum(['licens', 'tillstand', 'egen']).optional(),
						/** Sidan där bilden hämtades. */
						sourceUrl: webUrl.optional(),
						/** Sidan med licensvillkoren. */
						termsUrl: webUrl.optional(),
						/** Hänvisning till ett skriftligt tillstånd som sparas utanför repot. */
						reference: text.optional(),
						/** Den person (en skribent) som har kontrollerat rätten, och när. */
						verifiedBy: slug.optional(),
						verifiedAt: day.optional(),
						/** Angivelse som villkoren kräver, till exempel fotograf eller källa. */
						credit: text.optional(),
						/** Får bilden beskäras eller ändras? */
						allowCrop: z.boolean().optional(),
					})
					.strict(),
			})
			.strict()
			.optional(),
	})
	.strict();

/** En verifiering av ett pris. Ändras aldrig: ett nytt pris eller en ny kontroll är en ny fil. */
export const price = z
	.object({
		product: slug,
		variant: slug.optional(),
		amount: z.number().positive(),
		currency: z.literal('SEK'),
		retailer: text,
		market: z.literal('SE'),
		url: webUrl,
		verifiedAt: day,
	})
	.strict();

const evidence = z.discriminatedUnion('type', [
	z.object({ type: z.literal('manufacturer'), citation }).strict(),
	z.object({ type: z.literal('independent'), citation }).strict(),
	z
		.object({
			type: z.literal('own_test'),
			reference: text,
			tester: slug,
			period: text,
			method: text,
			measurements: z.array(z.object({ label: text, value: text }).strict()).default([]),
		})
		.strict(),
]);

const assessed = { status: z.literal('assessed'), score: z.number(), motivation: text, evidence: z.array(evidence) };
const notEvaluated = z.object({ status: z.literal('not_evaluated'), reason: text }).strict();
const areaWith = <T extends z.ZodRawShape>(extra: T) =>
	z.discriminatedUnion('status', [z.object({ ...assessed, ...extra }).strict(), notEvaluated]);

const areaAssessment = areaWith({});
/** `motivation` gäller kvaliteten, `updatePromise` uppdateringsperioden. */
const softwareAssessment = areaWith({ updatePromise: text });
const PRICE_CLASSES = ['under-3000', '3000-5999', '6000-9999', 'from-10000'] as const;
/** Redaktionell kontroll av en konkurrents prisklass. Konkurrentens pris sparas inte. */
const competitor = z
	.object({
		name: text,
		priceClass: z.enum(PRICE_CLASSES),
		verifiedBy: slug,
		verifiedAt: day,
		sourceUrl: webUrl.optional(),
	})
	.strict();
const valueAssessment = areaWith({ priceClass: z.enum(PRICE_CLASSES), competitors: z.array(competitor).min(2) });

export const assessment = z
	.object({
		...publication,
		product: slug,
		ratingVersion: z.literal('ERS-1.0'),
		/** Marknaden som betyget jämförts med på bedömningsdagen. */
		market: z.literal('SE'),
		testingType: z.enum(['full', 'partial', 'research']),
		reviewDate: day,
		lastVerified: day,
		author: slug,
		confidence: z.object({ level: z.enum(['High', 'Medium', 'Low']), reason: text }).strict(),
		areas: z
			.object({
				camera: areaAssessment,
				battery: areaAssessment,
				display: areaAssessment,
				performance: areaAssessment,
				software: softwareAssessment,
				build: areaAssessment,
				usability: areaAssessment,
				value: valueAssessment,
			})
			.strict(),
		total: z.number().optional(),
		/** Filen i prices/ som prisvärdheten bygger på, till exempel "produkt/2026-01-01-butik". */
		priceRef: z.string().optional(),
	})
	.strict();

const versionedKind = z.enum(['products', 'reviews', 'comparisons', 'guides']);

/** En godkänd version av en publicerad produkt eller text. Skapas av "npm run lock". */
export const revision = z
	.object({
		kind: versionedKind,
		item: slug,
		revision: z.number().int().positive(),
		recordedAt: day,
		approvedBy: slug,
		note: text,
		facts: z.record(z.string(), z.unknown()),
	})
	.strict();

/** Avpublicering. Den avpublicerade filen ändras inte. */
export const withdrawal = z
	.object({
		kind: z.enum([...versionedKind.options, 'assessments', 'prices']),
		/** Filnamnet utan ändelse, för bedömningar "produkt/ÅÅÅÅ-MM-DD", för priser med "-butik" sist. */
		item: z.string().regex(/^[a-z0-9-]+(\/\d{4}-\d{2}-\d{2}(-[a-z0-9-]+)?)?$/),
		date: day,
		approvedBy: slug,
		reason: text,
	})
	.strict();

// Redaktionellt innehåll. Hänvisar till produkter – fakta och betyg skrivs aldrig in här.
const editorial = {
	...localized,
	...publication,
	title: text,
	description: text,
	author: slug,
	/** Krävs när publicerat innehåll ändras. */
	revisionNote: text.optional(),
	publishedAt: day.optional(),
	updatedAt: day.optional(),
};

export const review = z
	.object({
		...editorial,
		product: slug,
		verdict: text,
		pros: z.array(text).min(1),
		cons: z.array(text).min(1),
		bestFor: z.array(text).min(1),
		notFor: z.array(text).min(1),
	})
	.strict();

export const comparison = z
	.object({ ...editorial, products: z.array(slug).min(2).max(4) })
	.strict();

export const guide = z
	.object({
		...editorial,
		category: slug,
		picks: z.array(z.object({ product: slug, reason: text }).strict()).min(1),
	})
	.strict();
