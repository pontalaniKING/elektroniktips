import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { author, source } from './lib/schemas';

const authors = defineCollection({
	loader: glob({ base: './src/content/authors', pattern: '**/*.json' }),
	schema: author,
});

const sources = defineCollection({
	loader: glob({ base: './src/content/sources', pattern: '**/*.json' }),
	schema: source,
});

export const collections = { authors, sources };
