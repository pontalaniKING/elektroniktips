import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLoader, HIDDEN, HIDDEN_INTERVAL_MS, IDLE_MS, LIMITED_INTERVAL_MS, show, SHOWN_INTERVAL_MS, start, TIMEOUT_MS } from '../../src/lib/gated-client.ts';
import { validate } from '../../src/lib/gated-validate.ts';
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
	const root = {
		querySelector: (s: string) => (s === '[data-gated]' ? slots.values().next().value : (slots.get(s) ?? null)),
		dataset: { product: 'telefon', variantId: 'gb128', variant: '128 GB' },
	} as unknown as ParentNode;
	const doc = { createElement: (tag: string) => new Node_(tag) } as unknown as Document;
	const get = (s: string) => slots.get(s)!;
	const untouched = () =>
		['price', 'total', 'value'].every(
			(n) =>
				get(`[data-gated="${n}"]`).textContent === HIDDEN &&
				get(`[data-detail="${n}"]`).textContent === '' &&
				get(`[data-detail="${n}"]`).hidden,
		);
	return { root, doc, get, untouched };
}

/** Styrd klocka med timers, så att inget test behöver vänta. */
function clock(start = Date.parse('2026-12-26T12:00:00Z')) {
	let time = start;
	let id = 0;
	const timers = new Map<number, { at: number; run: () => void }>();
	const settle = () => new Promise((done) => setImmediate(done));
	return {
		now: () => time,
		setTimeout: (run: () => void, ms: number) => (timers.set(++id, { at: time + ms, run }), id),
		clearTimeout: (timer: number) => void timers.delete(timer),
		delays: () => [...timers.values()].map((t) => t.at - time),
		sleep: (ms: number) => (time += ms),
		async tick(ms: number) {
			const end = time + ms;
			for (;;) {
				const due = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
				if (!due) break;
				timers.delete(due[0]);
				time = Math.max(time, due[1].at);
				due[1].run();
				await settle();
			}
			time = end;
			await settle();
		},
		settle,
	};
}

const expected = { product: 'telefon', variantId: 'gb128', variant: '128 GB' };
const TODAY = '2026-12-26';
const values = (): GatedValues => ({
	price: {
		amount: 5437, currency: 'SEK', variantId: 'gb128', variant: '128 GB', retailer: 'Fiktiva Butiken',
		url: 'https://butik.localhost/x', verifiedAt: '2026-12-20', validThrough: '2027-02-18',
	},
	value: {
		score: 6, motivation: 'Fiktiv motivering', tests: [],
		sources: [{ group: 'independent', publisher: 'Fiktiva Labbet', title: 'Test', url: 'https://labb.localhost/t', checkedAt: '2026-10-01' }],
	},
	total: { score: 7.7, label: 'Bra' },
});
const good = () => ({ product: 'telefon', values: values() });
const reply = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
	new Response(typeof body === 'string' ? body : JSON.stringify(body), {
		status,
		headers: { 'content-type': 'application/json; charset=utf-8', ...headers },
	});

/** En laddare mot en server som testet styr. */
function setup(first: () => Promise<Response> | Response = () => reply(good())) {
	const p = page();
	const time = clock();
	const server = { answer: first, calls: [] as { url: string; init: RequestInit }[] };
	const environment = {
		...time,
		request: (async (url: string, init: RequestInit) => {
			server.calls.push({ url, init });
			return server.answer();
		}) as typeof fetch,
	};
	const loader = createLoader(p.root, p.doc, expected, environment);
	return { p, time, server, loader, environment };
}

test('värdena fylls i med variant, butik, länk, datum och källor', async () => {
	const { p, server, loader } = setup();
	await loader.check();
	assert.match(p.get('[data-gated="price"]').textContent, /437 kr för 128 GB/);
	assert.match(p.get('[data-detail="price"]').textContent, /Fiktiva Butiken.*kontrollerat/);
	assert.equal(p.get('[data-gated="total"]').textContent, '7,7 (Bra)');
	assert.equal(p.get('[data-gated="value"]').textContent, '6,0');
	const links = p.get('[data-detail="value"]').all().filter((n) => n.tag === 'a');
	assert.deepEqual(links.map((a) => [a.href, a.rel]), [['https://labb.localhost/t', 'nofollow noopener']]);
	const [{ url, init }] = server.calls;
	assert.equal(url, '/api/varden/telefon');
	assert.deepEqual([init.cache, init.redirect, init.signal instanceof AbortSignal], ['no-store', 'error', true]);
});

type Change = (b: any) => void;
const judge = (change: Change, today = TODAY) => {
	const body = good();
	change(body);
	return () => validate(body, expected, today);
};

test('giltiga gränsvärden godkänns', () => {
	const accepted: [string, Change, string?][] = [
		['oförändrat', () => {}],
		['betyg 9,5', (b) => Object.assign(b.values.total, { score: 9.5, label: 'Exceptionell' })],
		['betyg 10,0', (b) => Object.assign(b.values.total, { score: 10.0, label: 'Exceptionell' })],
		['betyg 1,0', (b) => (b.values.value.score = 1)],
		['exakt 60 dagar', () => {}, '2027-02-18'],
		['kontrollerat i dag', () => {}, '2026-12-20'],
		['utan prisvärdhet och totalbetyg', (b) => Object.assign(b.values, { value: null, total: null })],
		['bara eget test', (b) => Object.assign(b.values.value, { sources: [], tests: [{ reference: 'T1', tester: 'A', period: 'P', method: 'M' }] })],
	];
	for (const [what, change, today] of accepted) assert.doesNotThrow(judge(change, today), what);
	assert.equal(validate({ values: null }, expected, TODAY), null);
});

test('felaktiga betyg, priser, länkar, datum, produkter och fält avvisas', () => {
	const rejected: [string, Change, string?][] = [];
	for (const score of [10.1, 99, 0.9, 0, -1, 7.25, '7.7', null, NaN, Infinity, -Infinity, true, [7]]) {
		rejected.push([`totalbetyg ${String(score)}`, (b) => (b.values.total.score = score)]);
		rejected.push([`prisvärdhet ${String(score)}`, (b) => (b.values.value.score = score)]);
	}
	for (const amount of [0, -1, '5437', null, NaN, Infinity, 100_001, 1e12, 99.999]) {
		rejected.push([`belopp ${String(amount)}`, (b) => (b.values.price.amount = amount)]);
	}
	for (const currency of ['EUR', 'sek', 'kr', '', null]) rejected.push([`valuta ${currency}`, (b) => (b.values.price.currency = currency)]);
	for (const url of ['http://butik.localhost/x', 'javascript:alert(1)', 'data:text/html,x', '//butik.localhost', '/x', 'https://a:b@butik.localhost/', 'https://', 'https://a b', 5]) {
		rejected.push([`butikslänk ${url}`, (b) => (b.values.price.url = url)]);
		rejected.push([`källänk ${url}`, (b) => (b.values.value.sources[0].url = url)]);
	}
	for (const retailer of ['', '  ', 5, null, 'x'.repeat(5001)]) rejected.push(['butik', (b) => (b.values.price.retailer = retailer)]);
	for (const day of ['2026-02-30', '2026-13-01', '26-12-20', '2026-12-20T00:00:00Z', '', null, 20261220]) {
		rejected.push([`datum ${day}`, (b) => (b.values.price.verifiedAt = day)]);
		rejected.push([`källdatum ${day}`, (b) => (b.values.value.sources[0].checkedAt = day)]);
	}
	rejected.push(
		['framtida prisdatum', (b) => Object.assign(b.values.price, { verifiedAt: '2026-12-27', validThrough: '2027-02-25' })],
		['framtida källdatum', (b) => (b.values.value.sources[0].checkedAt = '2026-12-27')],
		['dag 61', () => {}, '2027-02-19'],
		['förlängd giltighet', (b) => (b.values.price.validThrough = '2099-01-01')],
		['gammalt datum med framtida slutdag', (b) => Object.assign(b.values.price, { verifiedAt: '2020-01-01', validThrough: '2099-01-01' })],
		['gammalt men korrekt räknat', (b) => Object.assign(b.values.price, { verifiedAt: '2026-10-01', validThrough: '2026-11-30' })],
		['fel produkt', (b) => (b.product = 'annan')],
		['fel variant-id', (b) => (b.values.price.variantId = 'gb256')],
		['fel variantnamn', (b) => (b.values.price.variant = '256 GB')],
		['fel omdöme', (b) => (b.values.total.label = 'Påhittad')],
		['okänd källtyp', (b) => (b.values.value.sources[0].group = 'toString')],
		['inget underlag', (b) => (b.values.value.sources = [])],
		['källor inte en lista', (b) => (b.values.value.sources = {})],
	);
	// Varje fält på varje nivå: saknat, och ett extra.
	const places: ((b: any) => any)[] = [(b) => b, (b) => b.values, (b) => b.values.price, (b) => b.values.value, (b) => b.values.value.sources[0], (b) => b.values.total];
	for (const at of places) {
		for (const key of Object.keys(at(good()))) rejected.push([`saknar ${key}`, (b) => delete at(b)[key]]);
		rejected.push(['extra fält', (b) => (at(b).extra = 1)]);
	}
	for (const [what, change, today] of rejected) assert.throws(judge(change, today), what);
	for (const body of [null, [], '', 5, {}, { values: {} }, { values: [] }, { values: null, extra: 1 }, { values: values() }, JSON.parse('{"__proto__":{},"values":null}')]) {
		assert.throws(() => validate(body, expected, TODAY), JSON.stringify(body));
	}
	assert.throws(() => validate(good(), { ...expected, variantId: '', variant: '' }, TODAY), 'sida utan variant');
});

test('API-fel, fel typ av svar och manipulerad JSON döljer allt, även efter att värden visats', async () => {
	const failures: [string, () => Response | Promise<Response>][] = [
		...[201, 204, 304, 403, 404, 429, 500, 503].map((status) => [`status ${status}`, () => (status === 204 || status === 304 ? new Response(null, { status }) : reply(good(), status))] as [string, () => Response]),
		['1102 som HTML', () => new Response('<h1>Error 1102</h1>', { status: 503, headers: { 'content-type': 'text/html' } })],
		['HTML med 200', () => new Response('<h1>Error 1102</h1>', { headers: { 'content-type': 'text/html' } })],
		['rätt kropp men fel typ', () => new Response(JSON.stringify(good()), { headers: { 'content-type': 'text/plain' } })],
		['trasig JSON', () => reply('{"values"')],
		['tom kropp', () => reply('')],
		['manipulerad', () => reply(JSON.stringify(good()).replace('5437', '-5437'))],
		['stängd spärr', () => reply({ values: null })],
		['nätfel', () => Promise.reject(new TypeError('nätfel'))],
	];
	for (const [what, answer] of failures) {
		const { p, server, loader, time } = setup();
		await loader.check();
		assert(!p.untouched(), what);
		server.answer = answer;
		await time.tick(SHOWN_INTERVAL_MS);
		assert(p.untouched(), what);
		assert.deepEqual(time.delays(), [what === 'status 429' ? LIMITED_INTERVAL_MS : HIDDEN_INTERVAL_MS], what);
	}
});

test('spärren stängs medan sidan är öppen: värdena försvinner vid nästa kontroll', async () => {
	const { p, server, loader, time } = setup();
	await loader.check();
	const node = p.get('[data-detail="price"]').children[0];
	await time.tick(SHOWN_INTERVAL_MS);
	assert.equal(server.calls.length, 2);
	assert.equal(p.get('[data-detail="price"]').children[0], node, 'samma svar ritas inte om');
	server.answer = () => reply({ values: null });
	await time.tick(SHOWN_INTERVAL_MS - 1);
	assert(!p.untouched());
	await time.tick(1);
	assert(p.untouched());
	await time.tick(HIDDEN_INTERVAL_MS - 1);
	assert.equal(server.calls.length, 3, 'glesare när inget visas');
	server.answer = () => reply(good());
	await time.tick(1);
	assert(!p.untouched(), 'värdena kommer tillbaka');
});

test('timeout döljer allt och ett svar efteråt används inte', async () => {
	const { p, server, loader, time } = setup();
	await loader.check();
	let answer!: (r: Response) => void;
	server.answer = () => new Promise((done) => (answer = done));
	await time.tick(SHOWN_INTERVAL_MS);
	await time.tick(TIMEOUT_MS - 1);
	assert(!p.untouched());
	await time.tick(1);
	assert(p.untouched());
	assert(server.calls.at(-1)!.init.signal!.aborted);
	answer(reply(good()));
	await time.settle();
	assert(p.untouched());
	assert.deepEqual(time.delays(), [HIDDEN_INTERVAL_MS]);
});

test('ett gammalt svar som kommer efter ett nyare ignoreras', async () => {
	const waiting: ((r: Response) => void)[] = [];
	const { p, loader, time } = setup(() => new Promise((done) => waiting.push(done)));
	const old = loader.check();
	loader.stop();
	const newer = loader.check();
	waiting[1](reply({ values: null }));
	await newer;
	waiting[0](reply(good()));
	await old;
	assert(p.untouched());
	assert.deepEqual(time.delays(), [HIDDEN_INTERVAL_MS], 'bara en timer');
});

test('en timer som försenats av viloläge döljer före den nya kontrollen', async () => {
	const { p, server, loader, time } = setup();
	await loader.check();
	server.answer = () => new Promise(() => {});
	time.sleep(3_600_000);
	await time.tick(0);
	assert.equal(server.calls.length, 2);
	assert(p.untouched());
});

test('läsarens klocka efter: serverns senare datum gäller', async () => {
	const { p, loader } = setup(() => reply(good(), 200, { date: 'Fri, 19 Feb 2027 12:00:00 GMT' }));
	await loader.check();
	assert(p.untouched());
});

test('dold flik, lämnad sida och avbrott stoppar allt; återkomst ger en ny kontroll direkt', async () => {
	const { p, server, time, environment } = setup();
	const doc = Object.assign(new EventTarget(), { visibilityState: 'hidden', createElement: (tag: string) => new Node_(tag), querySelector: () => p.root });
	const win = new EventTarget();
	const fire = (target: EventTarget, type: string, extra = {}) => target.dispatchEvent(Object.assign(new Event(type), extra));
	const turn = (state: string) => {
		doc.visibilityState = state;
		fire(doc, 'visibilitychange');
		return time.settle();
	};
	start(doc as unknown as Document, win as unknown as Window, environment);
	await time.settle();
	assert.equal(server.calls.length, 0, 'en dold flik hämtar inget');
	await turn('visible');
	assert.equal(server.calls.length, 1);
	assert(!p.untouched());

	await turn('hidden');
	assert(p.untouched());
	assert.deepEqual(time.delays(), []);
	await time.tick(3_600_000);
	assert.equal(server.calls.length, 1, 'inga anrop i bakgrunden');

	await turn('visible');
	assert.equal(server.calls.length, 2);
	for (const [leave, back] of [
		[() => fire(win, 'pagehide'), () => fire(win, 'pageshow', { persisted: true })],
		[() => fire(win, 'offline'), () => fire(win, 'online')],
	]) {
		const calls: number = server.calls.length;
		leave();
		assert(p.untouched());
		assert.deepEqual(time.delays(), []);
		back();
		await time.settle();
		assert.equal(server.calls.length, calls + 1);
		assert(!p.untouched());
	}
	const before = server.calls.length;
	fire(win, 'pageshow', { persisted: false });
	await time.settle();
	assert.equal(server.calls.length, before);
});

test('skadlig text visas som text och en skadlig länk stoppar allt', () => {
	const evil = '<img src=x onerror=alert(1)>';
	const data = values();
	data.price.retailer = evil;
	data.value!.motivation = evil;
	data.value!.sources[0].publisher = evil;
	const p = page();
	show(p.root, p.doc, data);
	assert(p.get('[data-detail="price"]').textContent.includes(evil));
	const tags = ['price', 'value'].flatMap((n) => p.get(`[data-detail="${n}"]`).all().map((x) => x.tag));
	assert(tags.every((t) => ['div', 'p', 'a', 'ul', 'li'].includes(t)));
	const bad = values();
	bad.value!.sources[0].url = 'javascript:alert(1)';
	const q = page();
	assert.throws(() => show(q.root, q.doc, bad));
	assert(q.untouched());
});

/** En startad sida med styrd klocka. */
async function started(answer: () => Response = () => reply(good())) {
	const s = setup(answer);
	const doc = Object.assign(new EventTarget(), { visibilityState: 'visible', createElement: (tag: string) => new Node_(tag), querySelector: () => s.p.root });
	const win = new EventTarget();
	start(doc as unknown as Document, win as unknown as Window, s.environment);
	await s.time.settle();
	let x = 0;
	const touch = async (type = 'pointermove', screenX = ++x) => {
		win.dispatchEvent(Object.assign(new Event(type), { screenX, screenY: 0 }));
		await s.time.settle();
	};
	return { ...s, doc, win, touch };
}

test('en flik som ingen rör slutar fråga och döljer värdena, tills någon rör den igen', async () => {
	const s = await started();
	await s.time.tick(IDLE_MS - 1);
	assert(!s.p.untouched());
	await s.time.tick(SHOWN_INTERVAL_MS);
	assert(s.p.untouched());
	assert.deepEqual(s.time.delays(), [], 'inga timers kvar');
	const calls = s.server.calls.length;
	assert.equal(calls, 5, 'vid start och efter 1–4 minuter');
	await s.time.tick(3_600_000);
	assert.equal(s.server.calls.length, calls);
	await s.touch('wheel');
	assert.equal(s.server.calls.length, calls + 1);
	assert(!s.p.untouched());
	await s.touch();
	assert.equal(s.server.calls.length, calls + 1, 'rörelser ger inga extra anrop');
});

test('en flik som används fortsätter att kontrollera', async () => {
	const s = await started();
	for (let minute = 0; minute < 30; minute++) {
		await s.touch();
		await s.time.tick(SHOWN_INTERVAL_MS);
	}
	assert.equal(s.server.calls.length, 31);
	assert(!s.p.untouched());
});

test('en stängd spärr i en orörd flik kostar ett enda anrop', async () => {
	const s = await started(() => reply({ values: null }));
	await s.time.tick(86_400_000);
	assert.equal(s.server.calls.length, 1);
	assert.deepEqual(s.time.delays(), []);
});

test('rörelser efter att fliken dolts ger inga anrop', async () => {
	const s = await started();
	s.doc.visibilityState = 'hidden';
	s.doc.dispatchEvent(new Event('visibilitychange'));
	await s.touch();
	await s.time.tick(3_600_000);
	assert.equal(s.server.calls.length, 1);
	assert(s.p.untouched());
});

test('scroll, fokus, stillastående pekare och återanslutet nät väcker inte en orörd sida', async () => {
	const s = await started();
	await s.touch('pointermove', 500);
	await s.time.tick(IDLE_MS + SHOWN_INTERVAL_MS);
	assert(s.p.untouched());
	const calls = s.server.calls.length;
	for (const type of ['scroll', 'focus', 'offline', 'online', 'scroll']) await s.touch(type);
	await s.touch('pointermove', 500);
	await s.time.tick(3_600_000);
	assert.equal(s.server.calls.length, calls);
	assert(s.p.untouched());
	assert.deepEqual(s.time.delays(), []);
	await s.touch('keydown');
	assert.equal(s.server.calls.length, calls + 1);
	assert(!s.p.untouched());
});

test('återanslutet nät i en använd sida kontrollerar, men räknas inte som aktivitet', async () => {
	const s = await started();
	await s.time.tick(IDLE_MS - 1000);
	await s.touch('offline');
	await s.touch('online');
	assert(!s.p.untouched());
	await s.time.tick(SHOWN_INTERVAL_MS);
	assert(s.p.untouched(), 'fem minuter sedan läsaren var där');
	assert.deepEqual(s.time.delays(), []);
});

/** En delad lagring, som webbläsarens. */
const memory = () => {
	const items = new Map<string, string>();
	return { items, getItem: (k: string) => items.get(k) ?? null, setItem: (k: string, v: string) => void items.set(k, v) };
};
const limited = () => new Response('', { status: 429 });

test('429 stoppar alla anrop i 30 minuter, också efter flikbyte, bakåtnavigering och omladdning', async () => {
	const s = setup(limited);
	const storage = memory();
	const environment = { ...s.environment, storage };
	const open = async () => {
		const doc = Object.assign(new EventTarget(), { visibilityState: 'visible', createElement: (t: string) => new Node_(t), querySelector: () => s.p.root });
		const win = new EventTarget();
		start(doc as unknown as Document, win as unknown as Window, environment);
		await s.time.settle();
		const fire = async (target: EventTarget, type: string, extra = {}) => {
			target.dispatchEvent(Object.assign(new Event(type), extra));
			await s.time.settle();
		};
		const turn = async (state: string) => {
			doc.visibilityState = state;
			await fire(doc, 'visibilitychange');
		};
		return { fire: (type: string, extra = {}) => fire(win, type, extra), turn };
	};
	const page1 = await open();
	assert.equal(s.server.calls.length, 1);
	assert.deepEqual([...storage.items.keys()], ['varden-vanta-till']);
	s.server.answer = () => reply(good());
	for (let i = 0; i < 10; i++) {
		await page1.turn('hidden');
		await page1.turn('visible');
		await page1.fire('pagehide');
		await page1.fire('pageshow', { persisted: true });
		await page1.fire('offline');
		await page1.fire('online');
		await page1.fire('keydown');
	}
	await open(); // en ny sidladdning
	assert.equal(s.server.calls.length, 1);
	assert(s.p.untouched());
	await page1.turn('hidden');
	await s.time.tick(LIMITED_INTERVAL_MS - 1);
	await page1.turn('visible');
	assert.equal(s.server.calls.length, 1, 'en millisekund före');
	await s.time.tick(1);
	assert(s.server.calls.length >= 2);
	assert(!s.p.untouched());
});

test('nätfel, timeout och andra fel varken förlänger eller häver väntan', async () => {
	const storage = memory();
	const s = setup(limited);
	const loader = createLoader(s.p.root, s.p.doc, expected, { ...s.environment, storage });
	await loader.check();
	const until = storage.items.get('varden-vanta-till');
	s.server.answer = () => Promise.reject(new TypeError('nätfel'));
	for (let i = 0; i < 3; i++) {
		loader.stop();
		await loader.check();
	}
	assert.equal(s.server.calls.length, 1);
	assert.equal(storage.items.get('varden-vanta-till'), until);
	await s.time.tick(LIMITED_INTERVAL_MS);
	assert.equal(s.server.calls.length, 2, 'väntan är slut');
	assert.deepEqual(s.time.delays(), [HIDDEN_INTERVAL_MS], 'nätfelet efter 429 ger vanlig väntan');
	s.server.answer = () => new Promise(() => {});
	await s.time.tick(HIDDEN_INTERVAL_MS + TIMEOUT_MS);
	assert.deepEqual(s.time.delays(), [HIDDEN_INTERVAL_MS]);
	assert.equal(storage.items.get('varden-vanta-till'), until);
});

test('en annan flik döljer sina värden när väntan har börjat', async () => {
	const storage = memory();
	const s = setup();
	const loader = createLoader(s.p.root, s.p.doc, expected, { ...s.environment, storage });
	await loader.check();
	storage.setItem('varden-vanta-till', String(s.time.now() + LIMITED_INTERVAL_MS));
	await s.time.tick(SHOWN_INTERVAL_MS);
	assert(s.p.untouched());
	assert.equal(s.server.calls.length, 1);
});

test('orimliga sparade värden och spärrad lagring stoppar inte sidan', async () => {
	for (const storage of [
		{ getItem: () => '99999999999999', setItem() {} },
		{ getItem: () => 'skräp', setItem() {} },
		{ getItem: () => { throw new Error('spärrad'); }, setItem: () => { throw new Error('spärrad'); } },
	]) {
		const s = setup();
		const loader = createLoader(s.p.root, s.p.doc, expected, { ...s.environment, storage });
		await loader.check();
		assert(!s.p.untouched());
		s.server.answer = limited;
		await s.time.tick(SHOWN_INTERVAL_MS);
		assert(s.p.untouched());
		assert.deepEqual(s.time.delays(), [LIMITED_INTERVAL_MS]);
	}
});

test('beloppsgränserna 1 och 100 000, totalbetyg och underlag', () => {
	for (const amount of [1, 100_000]) assert.doesNotThrow(judge((b) => (b.values.price.amount = amount)), String(amount));
	for (const amount of [0.99, 1e-9, 100_000.01]) assert.throws(judge((b) => (b.values.price.amount = amount)), String(amount));
	assert.throws(judge((b) => (b.values.value = null)), /totalbetyg utan prisvärdhet/);
	assert.throws(judge((b) => (b.values.value.sources[0].url = 'https://www.butik.localhost/annan')), /underlag om produkten/);
});

test('klick och tryck väcker en orörd sida', async () => {
	for (const type of ['pointerdown', 'touchstart']) {
		const s = await started();
		await s.time.tick(IDLE_MS + SHOWN_INTERVAL_MS);
		assert(s.p.untouched(), type);
		const calls = s.server.calls.length;
		await s.touch(type);
		assert.equal(s.server.calls.length, calls + 1, type);
		assert(!s.p.untouched(), type);
	}
});

test('bara ett anrop i taget', async () => {
	const s = setup(() => new Promise(() => {}));
	s.loader.check();
	s.loader.check();
	await s.time.settle();
	assert.equal(s.server.calls.length, 1);
});

test('återanslutet nät i en dold flik ger inget anrop', async () => {
	const s = await started();
	s.doc.visibilityState = 'hidden';
	s.doc.dispatchEvent(new Event('visibilitychange'));
	await s.touch('online');
	assert.equal(s.server.calls.length, 1);
});

test('textgränserna gäller varje fält', () => {
	const own = { reference: 'T1', tester: 'A', period: 'P', method: 'M' };
	const fields: [string, number, (b: any, text: string) => void][] = [
		['variant', 200, () => {}],
		['butik', 200, (b, t) => (b.values.price.retailer = t)],
		['utgivare', 200, (b, t) => (b.values.value.sources[0].publisher = t)],
		['rubrik', 300, (b, t) => (b.values.value.sources[0].title = t)],
		['motivering', 5000, (b, t) => (b.values.value.motivation = t)],
		['testreferens', 200, (b, t) => (b.values.value.tests = [{ ...own, reference: t }])],
		['testare', 200, (b, t) => (b.values.value.tests = [{ ...own, tester: t }])],
		['testperiod', 200, (b, t) => (b.values.value.tests = [{ ...own, period: t }])],
		['testmetod', 5000, (b, t) => (b.values.value.tests = [{ ...own, method: t }])],
	];
	for (const [what, max, set] of fields.slice(1)) {
		assert.doesNotThrow(judge((b) => set(b, 'x'.repeat(max))), what);
		assert.throws(judge((b) => set(b, 'x'.repeat(max + 1))), /text/, what);
	}
	for (const length of [200, 201]) {
		const variant = 'x'.repeat(length);
		const body = good();
		body.values.price.variant = variant;
		const check = () => validate(body, { ...expected, variant }, TODAY);
		if (length === 200) assert.doesNotThrow(check);
		else assert.throws(check, /text/);
	}
});

test('klienten godtar inget variantnamn med radbrytning', () => {
	for (const br of ['\n', '\r\n', '\r', '\v', '\f', '\u0085', '\u2028', '\u2029']) {
		const variant = `128${br}GB`;
		const body = good();
		body.values.price.variant = variant;
		assert.throws(() => validate(body, { ...expected, variant }, TODAY), /radbrytning/, JSON.stringify(br));
	}
});
