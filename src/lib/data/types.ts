import type { z } from 'astro/zod';
import type { author, source } from '../schemas.ts';
import type * as schemas from './schemas.ts';

export interface Catalog {
	authors: Map<string, z.infer<typeof author>>;
	sources: Map<string, z.infer<typeof source>>;
	brands: Map<string, z.infer<typeof schemas.brand>>;
	categories: Map<string, z.infer<typeof schemas.category>>;
	products: Map<string, z.infer<typeof schemas.product>>;
	/** Nyckel: "samling/namn/001". */
	history: Map<string, z.infer<typeof schemas.revision>>;
	withdrawals: Map<string, z.infer<typeof schemas.withdrawal>>;
	/** SHA-256 för de bildfiler som produkterna hänvisar till och som finns. */
	images: Map<string, string>;
	/** Måtten på de bildfiler som är giltiga WebP. */
	imageSizes: Map<string, { width: number; height: number }>;
	/** Nyckel: "produkt/ÅÅÅÅ-MM-DD-butik". */
	prices: Map<string, z.infer<typeof schemas.price>>;
	/** Nyckel: "produkt/ÅÅÅÅ-MM-DD". */
	assessments: Map<string, z.infer<typeof schemas.assessment>>;
	reviews: Map<string, z.infer<typeof schemas.review> & { body?: string }>;
	comparisons: Map<string, z.infer<typeof schemas.comparison> & { body?: string }>;
	guides: Map<string, z.infer<typeof schemas.guide> & { body?: string }>;
}

export type CollectionName = Exclude<keyof Catalog, 'images' | 'imageSizes'>;
export type VersionedKind = 'products' | 'reviews' | 'comparisons' | 'guides';
export type WithdrawalKind = VersionedKind | 'assessments' | 'prices';
export type AssessmentRecord = z.infer<typeof schemas.assessment>;
