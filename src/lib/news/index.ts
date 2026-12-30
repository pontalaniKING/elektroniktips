import { getCollection, type CollectionEntry } from 'astro:content';

export type NewsItem = CollectionEntry<'news'>;

export const NEWS_PATH = '/apple-nyheter/';
export const newsPath = (id: string) => `${NEWS_PATH}${id}/`;

/** Utkast visas bara i "astro dev" och i ett bygge med VISA_UTKAST=ja, aldrig i ett vanligt bygge. */
const showDrafts = import.meta.env.DEV || process.env.VISA_UTKAST === 'ja';

/** Alla sidor hämtar nyheter härifrån. Nyast först, vid samma dag avgör originalkällans datum. */
export async function visibleNews(): Promise<NewsItem[]> {
	const all = await getCollection('news', ({ data }) => data.status === 'published' || showDrafts);
	return all.sort(
		(a, b) =>
			+b.data.publishedAt - +a.data.publishedAt ||
			+b.data.sources[0].publishedAt - +a.data.sources[0].publishedAt ||
			a.data.title.localeCompare(b.data.title, 'sv'),
	);
}

export const leadOf = (news: NewsItem[]) => news.find((n) => n.data.featured) ?? news[0];
