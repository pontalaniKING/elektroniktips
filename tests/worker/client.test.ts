import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLoader, HIDDEN, show } from '../../src/lib/gated-client.ts';
import { stockholmDate } from '../../src/lib/ers/price.ts';
import type { GatedValues } from '../../src/lib/price-gate.ts';

// En mycket liten ersättare för sidan, så att inget extra beroende behövs.
class Node_ {
	children: (Node_ | string)[] = [];
	hidden = false;
	href = '';
	rel = '';
	tag: string;
	constructor(tag: string) {
		this.tag = tag;
	}
	append(...c: (Node_ | string)[]) {
		this.children.push(...c);
	}
	replaceChildren(...c: (Node_ | string)[]) {
		this.children = c;
	}
	set textContent(text: string) {
		this.children = [text];
	}
	get textContent(): string {
		return this.children.map((c) => (typeof c === 'string' ? c : c.textContent)).join('');
	}
	all(): Node_[] {
		return [this, ...this.children.flatMap((c) => (typeof c === 'string' ? [] : c.all()))];
	}
}
function page() {
	const slots = new Map<string, Node_>();
	for (const name of ['price', 'total', 'value']) {
		const slot = new Node_('span');
		slot.textContent = HIDDEN;
		const detail = new Node_('div');
		detail.hidden = true;
		slots.set(`[data-gated="${name}"]`, slot);
		slots.set(`[data-detail="${name}"]`, detail);
	}
	const root = { querySelector: (s: string) => slots.get(s) ?? null } as unknown as ParentNode;
	const doc = { createElement: (tag: string) => new Node_(tag) } as unknown as Document;
	const get = (s: string) => slots.get(s)!;
	const untouched = () =>
		['price', 'total', 'value'].every(
			(n) => get(`[data-gated="${n}"]`).textContent === HIDDEN && get(`[data-detail="${n}"]`).textContent === '',
		);
	return { root, doc, get, untouched };
}

const values = (): GatedValues => ({
	price: {
		amount: 5437, currency: 'SEK', variant: '128 GB', retailer: 'Fiktiva Butiken',
		url: 'https://butik.localhost/x', verifiedAt: stockholmDate(new Date()), validThrough: '2099-01-01',
	},
	value: {
		score: 6, motivation: 'Fiktiv motivering', tests: [],
		sources: [{ group: 'independent', publisher: 'Fiktiva Labbet', title: 'Test', url: 'https://labb.localhost/t', checkedAt: '2026-10-01' }],
	},
	total: { score: 7.7, label: 'Bra' },
});
const answer = (body: unknown, status = 200) => (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;

test('värdena fylls i med variant, butik, länk, datum och källor', async () => {
	const p = page();
	await createLoader(p.root, p.doc, 'telefon', answer({ values: values() })).load();
	assert.match(p.get('[data-gated="price"]').textContent, /437 kr för 128 GB/);
	assert.match(p.get('[data-detail="price"]').textContent, /Fiktiva Butiken.*kontrollerat/);
	assert.equal(p.get('[data-gated="total"]').textContent, '7,7 (Bra)');
	assert.equal(p.get('[data-gated="value"]').textContent, '6,0');
	const links = p.get('[data-detail="value"]').all().filter((n) => n.tag === 'a');
	assert.deepEqual(links.map((a) => [a.href, a.rel]), [['https://labb.localhost/t', 'nofollow noopener']]);
});

test('kvot, serverfel, nätfel, timeout och skräpsvar lämnar sidan orörd', async () => {
	const failures: [string, typeof fetch][] = [
		['429', answer({ values: values() }, 429)],
		['500', answer({ values: values() }, 500)],
		['inga värden', answer({ values: null })],
		['nätfel', async () => Promise.reject(new TypeError('nätfel'))],
		['timeout', async () => Promise.reject(new DOMException('timeout', 'TimeoutError'))],
		['html i stället för json', async () => new Response('<h1>Error 1102</h1>')],
		['fel form', answer({ values: { price: null } })],
		['utgånget pris', answer({ values: { ...values(), price: { ...values().price, validThrough: '2000-01-01' } } })],
	];
	for (const [what, request] of failures) {
		const p = page();
		await createLoader(p.root, p.doc, 'telefon', request).load();
		assert(p.untouched(), what);
	}
});

test('anropet får inte mellanlagras och har en tidsgräns', async () => {
	let seen: RequestInit | undefined;
	const p = page();
	await createLoader(p.root, p.doc, 'telefon', async (_url, init) => {
		seen = init;
		return new Response('{"values":null}');
	}).load();
	assert.equal(seen!.cache, 'no-store');
	assert(seen!.signal instanceof AbortSignal);
});

test('gamla värden töms före ny hämtning och ett sent svar används inte', async () => {
	const p = page();
	let fail = false;
	const request = (async () => {
		if (fail) throw new Error('fel');
		return new Response(JSON.stringify({ values: values() }));
	}) as typeof fetch;
	const loader = createLoader(p.root, p.doc, 'telefon', request);
	await loader.load();
	assert(!p.untouched());
	fail = true;
	await loader.load();
	assert(p.untouched());
	fail = false;
	const pending = loader.load();
	loader.clear(); // till exempel att sidan lämnas
	await pending;
	assert(p.untouched());
});

test('skadlig text visas som text och skadliga länkar stoppar allt', () => {
	const evil = '<img src=x onerror=alert(1)>';
	const data = values();
	data.price.retailer = evil;
	data.price.variant = evil;
	data.value!.motivation = evil;
	data.value!.sources[0].publisher = evil;
	data.value!.sources[0].title = '</a><script>alert(1)</script>';
	const p = page();
	show(p.root, p.doc, data, stockholmDate(new Date()));
	assert(p.get('[data-detail="price"]').textContent.includes(evil));
	const tags = ['price', 'value'].flatMap((n) => p.get(`[data-detail="${n}"]`).all().map((x) => x.tag));
	assert(tags.every((t) => ['div', 'p', 'a', 'ul', 'li'].includes(t)));

	for (const url of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,x', ' vbscript:x', '/relativ']) {
		for (const where of ['price', 'source'] as const) {
			const bad = values();
			if (where === 'price') bad.price.url = url;
			else bad.value!.sources[0].url = url;
			const q = page();
			assert.throws(() => show(q.root, q.doc, bad, stockholmDate(new Date())), `${where} ${url}`);
			assert(q.untouched());
		}
	}
});
