import { getCollection, type CollectionEntry } from 'astro:content';
import { articlePath, publishedArticles } from '../articles';
import { topicOf } from '../articles/topics';
import { newsPath, visibleNews } from '../news';

export type BuyingGuide = CollectionEntry<'kopguider'>;
export type Category = BuyingGuide['data']['category'];

export const kinds = { kopguide: 'Köpguide', jamforelse: 'Jämförelse' } as const;
export const categoryLabels: Record<Category, string> = {
	mobiler: 'Mobiler',
	datorer: 'Datorer',
	'smarta-hem': 'Smarta hemmet',
	laddare: 'Laddare',
	powerbanks: 'Powerbanks',
	mobiltillbehor: 'Mobiltillbehör',
};
export const categoryPath = (category: Category) => `/produkter/${category}/`;
export const buyingPath = (id: string) => `/produkter/kopguider/${id}/`;

/** Utkast visas bara i "astro dev" och i ett bygge med VISA_UTKAST=ja, aldrig i ett vanligt bygge. */
const showDrafts = import.meta.env.DEV || process.env.VISA_UTKAST === 'ja';

/** Alla sidor hämtar köpguider härifrån, så att utkast aldrig kommer med. */
export async function visibleBuyingGuides(category?: Category): Promise<BuyingGuide[]> {
	const all = await getCollection('kopguider', ({ data }) => data.status === 'published' || showDrafts);
	const order = Object.keys(categoryLabels);
	return all
		.filter((g) => !category || g.data.category === category)
		.sort((a, b) => order.indexOf(a.data.category) - order.indexOf(b.data.category) || a.data.title.localeCompare(b.data.title, 'sv'));
}

/** En rad i en redaktionell lista, oavsett om det är en köpguide, en hjälpguide eller en nyhet. */
export interface Story {
	href: string;
	label: string;
	title: string;
	text: string;
	image?: string;
	/** Visas när bild saknas, se Stories.astro. */
	fallback?: string;
	date: Date;
}

export const buyingStory = ({ id, data }: BuyingGuide): Story => ({
	href: buyingPath(id),
	label: `${kinds[data.kind]} · ${categoryLabels[data.category]}`,
	title: data.title,
	text: data.description,
	image: data.image?.src,
	fallback: `/images/kategorier/${data.category}.svg`,
	date: data.updatedAt,
});

/** Guider under /guider/ i den ordning de anges. Ett id som inte är publicerat stoppar bygget. */
export async function guideStories(ids: string[]): Promise<Story[]> {
	const all = await publishedArticles();
	return ids.map((id) => {
		const found = all.find((a) => a.id === id);
		if (!found) throw new Error(`Guiden ${id} finns inte eller är inte publicerad.`);
		return { href: articlePath(id), label: `Guide · ${topicOf(id)?.label}`, title: found.data.title, text: found.data.description, image: found.data.image?.src, date: found.data.updatedAt };
	});
}

/** Nyheter i den ordning de anges. En nyhet som inte är synlig hoppas över. */
export async function newsStories(ids: string[]): Promise<Story[]> {
	const all = await visibleNews();
	return ids.flatMap((id) =>
		all.filter((n) => n.id === id).map(({ data }) => ({ href: newsPath(id), label: 'Apple-nyhet', title: data.title, text: data.description, image: data.image?.src, date: data.publishedAt })),
	);
}
