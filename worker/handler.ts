// Lämnar ut pris och prisberoende betyg för en produkt. Varje tveksamhet ger "inga värden".
// Sidan själv är statisk och påverkas inte om den här koden fallerar eller når sin kvot.
import { priceStatus, stockholmDate } from '../src/lib/ers/price.ts';
import type { GatedValues } from '../src/lib/price-gate.ts';

export interface Env {
	/** Värden kan bara visas när variabeln är exakt "true". Saknad eller annat betyder stängt. */
	SHOW_VALUES?: unknown;
	/** Nödstopp. Alla värden döljs så länge variabeln har ett innehåll, vilket det än är. */
	HIDE_VALUES?: unknown;
	/** Bara för lokal testning (.dev.vars): "true" tillåter även datorns egna adresser. */
	LOCAL_TEST?: unknown;
	ASSETS?: { fetch(request: Request): Promise<Response> };
}

/** De enda publika adresser som får visa värden. Ingen workers.dev-adress hör dit. */
export const ALLOWED_HOSTS = new Set(['elektroniktips.com', 'www.elektroniktips.com']);
/** Gäller bara med LOCAL_TEST. Inställningen kan aldrig öppna en publik adress. */
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);

const API = /^\/api\/varden\/([a-z0-9]+(?:-[a-z0-9]+)*)$/;

/** Inget får sparas, av webbläsaren eller på vägen. Ingen ETag och inget Last-Modified sätts. */
const HEADERS = {
	'content-type': 'application/json; charset=utf-8',
	'cache-control': 'no-store',
	'cdn-cache-control': 'no-store',
	'x-content-type-options': 'nosniff',
	'x-robots-tag': 'noindex',
};

const filled = (value: unknown) => typeof value === 'string' && value.trim() !== '';
const webLink = (value: unknown) => typeof value === 'string' && /^https?:\/\/[^\s]+$/i.test(value);

/** Värdespärren. Allt måste stämma för att den ska vara öppen; vid minsta tvekan är den stängd. */
export function isOpen(env: Env, hostname: string): boolean {
	try {
		if (env.SHOW_VALUES !== 'true') return false;
		const stop = env.HIDE_VALUES;
		if (stop !== undefined && stop !== null && String(stop).trim() !== '') return false;
		return ALLOWED_HOSTS.has(hostname) || (env.LOCAL_TEST === 'true' && LOCAL_HOSTS.has(hostname));
	} catch {
		return false;
	}
}

/** Null betyder "visa ingenting". Datumet prövas här vid varje anrop, inte bara vid bygget. */
export function valuesFor(data: unknown, slug: string, today: string): GatedValues | null {
	try {
		const file = data as { version?: unknown; products?: Record<string, GatedValues> };
		if (file.version !== 1 || !file.products || !Object.hasOwn(file.products, slug)) return null;
		const { price, value, total } = file.products[slug];
		if (priceStatus(price.verifiedAt, today).state !== 'current' || !(today <= price.validThrough)) return null;
		if (!(price.amount > 0) || price.currency !== 'SEK') return null;
		if (![price.variant, price.retailer].every(filled) || !webLink(price.url)) return null;
		if (value && !value.sources.every((source) => webLink(source.url))) return null;
		return { price, value, total };
	} catch {
		return null;
	}
}

export async function handle(request: Request, env: Env, data: unknown, now = new Date()): Promise<Response> {
	let url: URL;
	try {
		url = new URL(request.url);
	} catch {
		return new Response(null, { status: 400, headers: { 'cache-control': 'no-store' } });
	}
	if (!url.pathname.startsWith('/api/')) {
		// Allt annat är statiska filer.
		try {
			if (env.ASSETS) return await env.ASSETS.fetch(request);
		} catch {
			return new Response(null, { status: 503, headers: { 'cache-control': 'no-store' } });
		}
		return new Response(null, { status: 404, headers: { 'cache-control': 'no-store' } });
	}

	// Adressen tas ur anropets URL, aldrig ur rubriker som X-Forwarded-Host.
	const open = isOpen(env, url.hostname);
	// Statusen säger bara om spärren är öppen. Den beror inte på produkten eller datafilen.
	const headers = { ...HEADERS, 'x-varden-sparr': open ? 'oppen' : 'stangd' };

	const slug = API.exec(url.pathname)?.[1];
	if (!slug) return new Response('{"values":null}', { status: 404, headers });
	if (request.method !== 'GET' && request.method !== 'HEAD') {
		return new Response('{"values":null}', { status: 405, headers: { ...headers, allow: 'GET, HEAD' } });
	}

	let body = '{"values":null}';
	try {
		if (open) {
			body = JSON.stringify({ values: valuesFor(data, slug, stockholmDate(now)) });
		}
	} catch {
		body = '{"values":null}';
	}
	// Villkorade huvuden läses aldrig: svaret blir alltid ett nytt 200, aldrig 304.
	return new Response(request.method === 'HEAD' ? null : body, { status: 200, headers });
}
