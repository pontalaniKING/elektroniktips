import rss from '@astrojs/rss';
import type { APIRoute } from 'astro';
import { SITE_NAME } from '../consts';

// Adressen behålls, men inget nyhetsflöde är lanserat. Länka inte hit förrän nyheter läggs
// till i items (Phase 3), och byt då titel och beskrivning.
export const GET: APIRoute = ({ site }) =>
	rss({
		title: `${SITE_NAME} (nyhetsflödet är inte startat)`,
		description: 'Det finns inga nyheter här ännu. Flödet fylls när nyhetsdelen lanseras.',
		site: site!,
		items: [],
		customData: '<language>sv-se</language>',
	});
