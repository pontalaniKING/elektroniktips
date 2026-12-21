// Körs i läsarens webbläsare. Hämtar värdena från Workern och fyller i de tomma platserna.
// Vid minsta fel står "Visas inte" kvar. All text sätts som text, aldrig som HTML.
import { stockholmDate } from './ers/price.ts';
import type { GatedValues } from './price-gate.ts';

export const HIDDEN = 'Visas inte';
export const TIMEOUT_MS = 5000;
const GROUPS = { independent: 'Oberoende test', manufacturer: 'Tillverkaren', authority: 'Myndighet' } as const;
const SLOTS = ['price', 'total', 'value'] as const;

const date = (day: string) =>
	new Intl.DateTimeFormat('sv-SE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
		new Date(`${day}T00:00:00Z`),
	);
const score = (value: number) => value.toLocaleString('sv-SE', { minimumFractionDigits: 1 });

export function reset(root: ParentNode) {
	for (const name of SLOTS) {
		const slot = root.querySelector(`[data-gated="${name}"]`);
		if (slot) slot.textContent = HIDDEN;
		const detail = root.querySelector<HTMLElement>(`[data-detail="${name}"]`);
		if (detail) {
			detail.replaceChildren();
			detail.hidden = true;
		}
	}
}

/** Fyller i allt eller inget. Kastar om något ser fel ut, innan sidan har ändrats. */
export function show(root: ParentNode, doc: Document, values: GatedValues, today: string) {
	const { price, value, total } = values;
	if (!(today <= price.validThrough)) throw new Error('Priset har gått ut.');
	if (!price.variant || !price.retailer || !price.verifiedAt || !(price.amount > 0)) throw new Error('Ofullständigt pris.');

	const element = (tag: string, ...children: (Node | string)[]) => {
		const node = doc.createElement(tag);
		node.append(...children);
		return node;
	};
	const link = (address: string, text: string) => {
		const url = new URL(address);
		if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('Otillåten länk.');
		const node = element('a', text) as HTMLAnchorElement;
		node.href = url.href;
		node.rel = 'nofollow noopener';
		return node;
	};

	const texts: Partial<Record<(typeof SLOTS)[number], string>> = {
		price: `${price.amount.toLocaleString('sv-SE')} kr för ${price.variant}`,
	};
	const details: Partial<Record<(typeof SLOTS)[number], Node[]>> = {
		price: [element('p', 'Hos ', link(price.url, price.retailer), `. Priset kontrollerat ${date(price.verifiedAt)}.`)],
	};
	if (total) texts.total = `${score(total.score)} (${total.label})`;
	if (value) {
		texts.value = score(value.score);
		details.value = [
			element('p', value.motivation),
			element(
				'ul',
				...value.sources.map((s) =>
					element('li', `${GROUPS[s.group]}: `, link(s.url, `${s.publisher}, ${s.title}`), `. Kontrollerad ${date(s.checkedAt)}.`),
				),
				...value.tests.map((t) => element('li', `Eget test ${t.reference}: ${t.tester}, ${t.period}. ${t.method}`)),
			),
		];
	}

	for (const name of SLOTS) {
		const slot = root.querySelector(`[data-gated="${name}"]`);
		if (slot && texts[name]) slot.textContent = texts[name];
		const detail = root.querySelector<HTMLElement>(`[data-detail="${name}"]`);
		if (detail && details[name]) {
			detail.replaceChildren(...details[name]);
			detail.hidden = false;
		}
	}
}

/** Hämtar och visar. Sidan töms först, så att inget gammalt ligger kvar under tiden. */
export function createLoader(root: ParentNode, doc: Document, slug: string, request: typeof fetch = fetch) {
	let latest = 0;
	const clear = () => {
		latest++; // ett svar som är på väg får inte längre användas
		reset(root);
	};
	const load = async () => {
		clear();
		const mine = latest;
		try {
			const response = await request(`/api/varden/${encodeURIComponent(slug)}`, {
				cache: 'no-store',
				signal: AbortSignal.timeout(TIMEOUT_MS),
			});
			if (!response.ok) return;
			const { values } = (await response.json()) as { values: GatedValues | null };
			if (mine !== latest || !values) return;
			show(root, doc, values, stockholmDate(new Date()));
		} catch {
			if (mine === latest) reset(root);
		}
	};
	return { load, clear };
}

export function start(doc: Document, win: Window) {
	const root = doc.querySelector<HTMLElement>('[data-product]');
	if (!root || !root.querySelector('[data-gated]')) return;
	const { load, clear } = createLoader(root, doc, root.dataset.product!);
	// En flik som varit dold eller hämtas ur bakåtminnet ska fråga igen.
	win.addEventListener('pagehide', clear);
	win.addEventListener('pageshow', (event) => event.persisted && load());
	doc.addEventListener('visibilitychange', () => doc.visibilityState === 'visible' && load());
	load();
}
