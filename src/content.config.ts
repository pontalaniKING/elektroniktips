import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { article } from './lib/articles/schema';
import { buyingGuide } from './lib/buying/schema';
import { newsItem } from './lib/news/schema';
import * as data from './lib/data/schemas';
import { author, source } from './lib/schemas';

// Sidor ska läsa produktdata via src/lib/data/published.ts, som tar bort utkast.
const json = (name: string) => glob({ base: `./src/content/${name}`, pattern: '**/*.json' });
const mdx = (name: string) => glob({ base: `./src/content/${name}`, pattern: '**/*.mdx' });

export const collections = {
	// Hjälpartiklar under /guider/. Fristående från produktdata och ERS. Läses via lib/articles.
	articles: defineCollection({ loader: glob({ base: './src/content/articles', pattern: '[a-z0-9]*.md' }), schema: article }),
	// Apple-nyheter under /apple-nyheter/. Skilda från guiderna. Läses via lib/news.
	news: defineCollection({ loader: glob({ base: './src/content/news', pattern: '[a-z0-9]*.md' }), schema: newsItem }),
	// Köpguider och jämförelser av produkttyper under /produkter/kopguider/. Inga produkter, priser eller betyg. Läses via lib/buying.
	kopguider: defineCollection({ loader: glob({ base: './src/content/kopguider', pattern: '[a-z0-9]*.md' }), schema: buyingGuide }),
	authors: defineCollection({ loader: json('authors'), schema: author }),
	sources: defineCollection({ loader: json('sources'), schema: source }),
	brands: defineCollection({ loader: json('brands'), schema: data.brand }),
	categories: defineCollection({ loader: json('categories'), schema: data.category }),
	products: defineCollection({ loader: json('products'), schema: data.product }),
	prices: defineCollection({ loader: json('prices'), schema: data.price }),
	assessments: defineCollection({ loader: json('assessments'), schema: data.assessment }),
	reviews: defineCollection({ loader: mdx('reviews'), schema: data.review }),
	comparisons: defineCollection({ loader: mdx('comparisons'), schema: data.comparison }),
	guides: defineCollection({ loader: mdx('guides'), schema: data.guide }),
};
