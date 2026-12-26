import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { handle, type Env } from '../../worker/handler.ts';
import type { GatedData } from '../../src/lib/gated-data.ts';

const entry = () => ({
	price: {
		amount: 5437, currency: 'SEK', variant: '128 GB', retailer: 'Fiktiva Butiken',
		url: 'https://butik.localhost/x', verifiedAt: '2026-10-01', validThrough: '2026-11-30',
	},
	value: { score: 6, motivation: 'Fiktiv motivering', sources: [], tests: [] },
	total: { score: 7.7, label: 'Bra' },
});
const file = (): GatedData => ({ version: 1, generated: '2026-10-02', products: { telefon: entry() } });
const NOW = new Date('2026-10-02T12:00:00Z');
const SITE = 'https://elektroniktips.com/api/varden/telefon';

/** Spärren öppen. Utan detta är den stängd. */
const ON: Env = { SHOW_VALUES: 'true' };
const gate = (response: Response) => response.headers.get('x-varden-sparr');
const call = (url = SITE, { env = ON, data = file() as unknown, now = NOW, init = {} as RequestInit } = {}) =>
	handle(new Request(url, init), env, data, now);
const values = async (...args: Parameters<typeof call>) => ((await (await call(...args)).json()) as any).values;

test('giltigt pris lämnas ut med variant, butik, länk och kontrolldatum', async () => {
	assert.deepEqual(await values(), entry());
});

test('dag 60 visas, dag 61 och framtida datum inte, enligt svensk tid', async () => {
	// 30 november är dag 60. Vintertid: midnatt i Sverige är 23:00 UTC.
	assert(await values(SITE, { now: new Date('2026-11-30T22:59:59Z') }));
	assert.equal(await values(SITE, { now: new Date('2026-11-30T23:00:00Z') }), null);
	// Sommartid: midnatt är 22:00 UTC. 30 juni är dag 60 för ett pris från 1 maj.
	const summer = file();
	Object.assign(summer.products.telefon.price, { verifiedAt: '2027-05-01', validThrough: '2027-06-30' });
	assert(await values(SITE, { data: summer, now: new Date('2027-06-30T21:59:59Z') }));
	assert.equal(await values(SITE, { data: summer, now: new Date('2027-06-30T22:00:00Z') }), null);
	assert.equal(await values(SITE, { now: new Date('2026-09-30T12:00:00Z') }), null);
});

test('en förlängd validThrough i filen kringgår inte 60-dagarsregeln', async () => {
	const data = file();
	data.products.telefon.price.validThrough = '2099-01-01';
	assert.equal(await values(SITE, { data, now: new Date('2026-12-01T12:00:00Z') }), null);
});

const closed = async (url: string, env: Env, message: string) => {
	const response = await call(url, { env });
	assert.equal(gate(response), 'stangd', message);
	assert.deepEqual(await response.json(), { values: null }, message);
};

test('saknad eller felaktig SHOW_VALUES betyder stängt', async () => {
	await closed(SITE, {}, 'saknas');
	for (const SHOW_VALUES of [undefined, null, '', ' ', 'false', 'TRUE', 'True', ' true', 'true ', 'true\n', '1', 'ja', 'yes', 'on', true, 1, {}, ['true']]) {
		await closed(SITE, { SHOW_VALUES }, JSON.stringify(SHOW_VALUES) ?? 'undefined');
	}
	const open = await call(SITE, { env: { SHOW_VALUES: 'true' } });
	assert.equal(gate(open), 'oppen');
	assert.deepEqual(((await open.json()) as any).values, entry());
});

test('bara de två domänerna får värden', async () => {
	for (const url of [SITE, 'https://www.elektroniktips.com/api/varden/telefon', 'https://ELEKTRONIKTIPS.com:443/api/varden/telefon']) {
		assert.equal(gate(await call(url)), 'oppen', url);
		assert(await values(url), url);
	}
	for (const host of [
		'elektroniktips.pos-sjostrand.workers.dev',
		'develop-elektroniktips.pos-sjostrand.workers.dev',
		'fdd97131-elektroniktips.pos-sjostrand.workers.dev',
		'develop-elektroniktips.annan.workers.dev',
		'elektroniktips.com.example.org',
		'elektroniktips.com.',
		'staging.elektroniktips.com',
		'test.elektroniktips.com',
		'elektroniktips.co',
		'localhost',
		'127.0.0.1',
		'[::1]',
	]) {
		await closed(`https://${host}/api/varden/telefon`, ON, host);
	}
	// Ett domännamn i användardelen, sökvägen eller frågesträngen räknas inte.
	for (const url of [
		'https://elektroniktips.com@annan.workers.dev/api/varden/telefon',
		'https://annan.workers.dev/api/varden/telefon?host=elektroniktips.com',
		'https://annan.workers.dev/api/varden/telefon#elektroniktips.com',
	]) {
		if (url.includes('@')) assert.throws(() => new Request(url));
		else await closed(url, ON, url);
	}
});

test('Host och vidarebefordrade rubriker påverkar inte domänspärren', async () => {
	const spoofed = {
		host: 'elektroniktips.com',
		'x-forwarded-host': 'elektroniktips.com',
		'x-original-host': 'elektroniktips.com',
		forwarded: 'host=elektroniktips.com',
		origin: 'https://elektroniktips.com',
		referer: 'https://elektroniktips.com/',
	};
	const response = await call('https://fdd97131-elektroniktips.pos-sjostrand.workers.dev/api/varden/telefon', { init: { headers: spoofed } });
	assert.equal(gate(response), 'stangd');
	assert.deepEqual(await response.json(), { values: null });
});

test('den lokala testinställningen öppnar bara datorns egna adresser', async () => {
	const local: Env = { SHOW_VALUES: 'true', LOCAL_TEST: 'true' };
	for (const host of ['localhost:8787', '127.0.0.1:8787']) assert(await values(`http://${host}/api/varden/telefon`, { env: local }), host);
	for (const host of ['elektroniktips.pos-sjostrand.workers.dev', 'develop-elektroniktips.pos-sjostrand.workers.dev', 'localhost.example.org', '192.168.1.5']) {
		await closed(`http://${host}/api/varden/telefon`, local, host);
	}
	const site = 'http://localhost/api/varden/telefon';
	await closed(site, { LOCAL_TEST: 'true' }, 'utan SHOW_VALUES');
	for (const LOCAL_TEST of [undefined, '1', 'TRUE', true]) await closed(site, { SHOW_VALUES: 'true', LOCAL_TEST }, String(LOCAL_TEST));
	await closed(site, { ...local, HIDE_VALUES: '1' }, 'nödstopp');
});

test('HIDE_VALUES döljer allt, vad variabeln än innehåller', async () => {
	for (const HIDE_VALUES of ['1', 'true', 'false', '0', 'ja', true, false, 0]) {
		await closed(SITE, { ...ON, HIDE_VALUES }, String(HIDE_VALUES));
	}
	for (const HIDE_VALUES of [undefined, '', '  ']) assert(await values(SITE, { env: { ...ON, HIDE_VALUES } }));
	// En variabel som inte går att läsa stänger också.
	await closed(SITE, { ...ON, HIDE_VALUES: { toString: () => { throw new Error('fel'); } } }, 'oläsbar');
});

test('statusen visar bara om spärren är öppen, inget om produkter eller data', async () => {
	for (const env of [ON, {} as Env]) {
		const expected = env === ON ? 'oppen' : 'stangd';
		for (const [path, data] of [['telefon', file()], ['finns-inte', file()], ['telefon', null], ['', file()]] as const) {
			assert.equal(gate(await call(`https://elektroniktips.com/api/varden/${path}`, { env, data })), expected, path);
		}
		for (const method of ['HEAD', 'POST']) assert.equal(gate(await call(SITE, { env, init: { method } })), expected, method);
	}
	// Stängd spärr ger exakt samma rubriker och svar för en produkt som finns och en som inte finns.
	const answer = async (path: string) => {
		const response = await call(`https://elektroniktips.com/api/varden/${path}`, { env: {} });
		return [response.status, [...response.headers], await response.text()];
	};
	assert.deepEqual(await answer('telefon'), await answer('finns-inte'));
});

test('wrangler.jsonc slår aldrig på värden eller den lokala testinställningen', () => {
	assert.doesNotMatch(readFileSync('wrangler.jsonc', 'utf-8'), /"(SHOW_VALUES|LOCAL_TEST)"\s*:/);
});

test('inget sparas och villkorade anrop ger aldrig 304', async () => {
	const conditional = { 'if-none-match': '*', 'if-modified-since': 'Fri, 01 Jan 2100 00:00:00 GMT' };
	for (const response of [await call(), await call(SITE, { init: { headers: conditional } }), await call(SITE, { env: {} })]) {
		assert.equal(response.status, 200);
		assert.equal(response.headers.get('cache-control'), 'no-store');
		assert.equal(response.headers.get('cdn-cache-control'), 'no-store');
		assert.equal(response.headers.get('etag'), null);
		assert.equal(response.headers.get('last-modified'), null);
		assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
	}
	// Samma villkorade anrop efter att priset gått ut: nytt svar utan värden.
	assert.equal(await values(SITE, { init: { headers: conditional }, now: new Date('2026-12-05T12:00:00Z') }), null);
});

test('trasig eller ofullständig data ger inga värden och inget fel', async () => {
	const broken = (change: (e: any) => void) => {
		const data = file();
		change(data.products.telefon);
		return data;
	};
	const cases: unknown[] = [
		null, {}, 'text', { ...file(), version: 2 }, { version: 1 }, { version: 1, products: { telefon: null } },
		broken((e) => delete e.price),
		broken((e) => (e.price.verifiedAt = 'igår')),
		broken((e) => delete e.price.validThrough),
		broken((e) => (e.price.variant = ' ')),
		broken((e) => (e.price.retailer = '')),
		broken((e) => (e.price.amount = -1)),
		broken((e) => (e.price.url = 'javascript:alert(1)')),
		broken((e) => e.value.sources.push({ url: 'data:text/html,x' })),
	];
	for (const data of cases) {
		const response = await call(SITE, { data });
		assert.equal(response.status, 200);
		assert.deepEqual(await response.json(), { values: null }, JSON.stringify(data));
	}
	assert.equal(await values(SITE, { now: new Date('ogiltigt') }), null);
});

test('okänd produkt, konstiga adresser och andra metoder ger inga värden', async () => {
	for (const path of ['finns-inte', 'constructor', '__proto__', 'telefon/..%2f', 'TELEFON', '']) {
		const response = await call(`https://elektroniktips.com/api/varden/${path}`);
		assert.equal(((await response.json()) as any).values, null, path);
		assert.equal(response.headers.get('cache-control'), 'no-store');
	}
	const post = await call(SITE, { init: { method: 'POST' } });
	assert.equal(post.status, 405);
	assert.deepEqual(await post.json(), { values: null });
	assert.equal(await (await call(SITE, { init: { method: 'HEAD' } })).text(), '');
});

test('andra sökvägar lämnas till de statiska filerna, även om datan är trasig', async () => {
	const env: Env = { ASSETS: { fetch: async () => new Response('statisk sida') } };
	const response = await call('https://elektroniktips.com/produkter/mobiler/telefon/', { env, data: null });
	assert.equal(await response.text(), 'statisk sida');
	const failing: Env = { ASSETS: { fetch: async () => Promise.reject(new Error('fel')) } };
	assert.equal((await call('https://elektroniktips.com/finns-inte', { env: failing })).status, 503);
});
