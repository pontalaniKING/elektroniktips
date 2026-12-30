import rss from '@astrojs/rss';
import type { APIRoute } from 'astro';
import { SITE_NAME } from '../consts';
import { newsPath, visibleNews } from '../lib/news';

export const GET: APIRoute = async ({ site }) =>
	rss({
		title: `${SITE_NAME}: Apple-nyheter`,
		description: 'Apple-nyheter på svenska med länk till originalkällan.',
		site: site!,
		items: (await visibleNews()).map((n) => ({
			title: n.data.title,
			description: n.data.description,
			pubDate: n.data.publishedAt,
			link: newsPath(n.id),
		})),
		customData: '<language>sv-se</language>',
	});
