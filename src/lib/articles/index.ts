import { getCollection } from 'astro:content';

/** Artiklar skrivs av redaktionen som helhet, inga personnamn anges. */
export const ARTICLE_AUTHOR = 'Elektroniktips Redaktion';

export const articleCategories = {
	mobiler: { label: 'Mobiler', href: '/produkter/mobiler/' },
} as const;

export const articlePath = (id: string) => `/guider/${id}/`;

/** Alla sidor hämtar artiklar härifrån, så att utkast aldrig kommer med. Nyast först, sedan titel. */
export async function publishedArticles() {
	const all = await getCollection('articles', ({ data }) => data.status === 'published');
	return all.sort((a, b) => +b.data.publishedAt - +a.data.publishedAt || a.data.title.localeCompare(b.data.title, 'sv'));
}
