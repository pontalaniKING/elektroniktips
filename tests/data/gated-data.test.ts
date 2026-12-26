import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadCatalog } from '../../src/lib/data/load.ts';
import { validateCatalog } from '../../src/lib/data/validate.ts';
import type { Catalog, WithdrawalKind } from '../../src/lib/data/types.ts';
import { gatedData, serializeGatedData, type GatedData } from '../../src/lib/gated-data.ts';
import { buildDemo, IDS, SECRETS } from '../pages/demo.ts';
import { fictionalCatalog, TODAY } from './fixtures.ts';

const PHONE = 'test-telefon';
const PRICE = 'test-telefon/2026-10-01-test-butik';
const ASSESSMENT = 'test-telefon/2026-10-01';

const changed = (change: (c: Catalog) => void) => {
	const catalog = fictionalCatalog();
	change(catalog);
	return catalog;
};
const withdraw = (c: Catalog, kind: WithdrawalKind, item: string) =>
	c.withdrawals.set(kind, { kind, item, date: TODAY, approvedBy: 'test-person', reason: 'INTERNORSAK' });
const entry = (c: Catalog, today = TODAY) => gatedData(c, today).data.products[PHONE]?.values;

test('datafilen har exakt de fält som får visas', () => {
	const { data, withheld } = gatedData(fictionalCatalog(), TODAY);
	assert.deepEqual(Object.keys(data), ['version', 'generated', 'products']);
	assert.deepEqual(Object.keys(data.products), [PHONE]);
	assert.deepEqual(withheld, []);
	assert.deepEqual(Object.keys(data.products[PHONE]), ['expected', 'values']);
	assert.deepEqual(data.products[PHONE].expected, { product: PHONE, variantId: data.products[PHONE].values.price.variantId, variant: 'Stor' });
	const { price, value, total } = data.products[PHONE].values;
	assert.match(price.variantId, /^[a-z0-9-]+$/);
	assert.deepEqual(price, {
		amount: 1, currency: 'SEK', variantId: price.variantId, variant: 'Stor', retailer: 'PÅHITTAD butik',
		url: 'https://butik.example.com/pris', verifiedAt: '2026-10-01', validThrough: '2026-11-30',
	});
	assert.deepEqual(Object.keys(value!), ['score', 'motivation', 'sources', 'tests']);
	assert.deepEqual(Object.keys(value!.sources[0]), ['group', 'publisher', 'title', 'url', 'checkedAt']);
	assert.equal(value!.sources[0].publisher, 'PÅHITTAT labb');
	assert.deepEqual(total, { score: 7.7, label: 'Bra' });
});

test('dag 60 tas med, dag 61 och framtida datum inte', () => {
	assert(entry(fictionalCatalog(), '2026-11-30'));
	assert.equal(entry(fictionalCatalog(), '2026-12-01'), undefined);
	assert.equal(entry(fictionalCatalog(), '2026-09-30'), undefined);
	assert.deepEqual(gatedData(fictionalCatalog(), '2026-12-01').withheld, [PHONE]);
});

test('utan tydlig variant visas inga värden', () => {
	for (const [what, change] of [
		['pris utan variant', (c: Catalog) => delete c.prices.get(PRICE)!.variant],
		['okänd variant', (c: Catalog) => (c.prices.get(PRICE)!.variant = 'liten')],
		['produkt utan varianter', (c: Catalog) => (c.products.get(PHONE)!.variants = [])],
	] as const) {
		assert.equal(entry(changed(change)), undefined, what);
	}
});

test('utkast och avpublicerat kommer aldrig med', () => {
	const drafts = [
		(c: Catalog) => (c.products.get(PHONE)!.status = 'draft'),
		(c: Catalog) => (c.assessments.get(ASSESSMENT)!.status = 'draft'),
	];
	for (const change of drafts) assert.equal(entry(changed(change)), undefined);
	for (const [kind, item] of [['products', PHONE], ['prices', PRICE], ['assessments', ASSESSMENT]] as const) {
		assert.equal(entry(changed((c) => withdraw(c, kind, item))), undefined, kind);
	}
});

test('en äldre bedömning tar inte en avpublicerads plats', () => {
	const catalog = changed((c) => {
		c.assessments.set('test-telefon/2026-10-02', { ...c.assessments.get(ASSESSMENT)!, reviewDate: '2026-10-02' });
		withdraw(c, 'assessments', 'test-telefon/2026-10-02');
	});
	assert.equal(entry(catalog), undefined);
});

test('otillräckligt underlag: priset kan visas utan totalbetyg eller prisvärdhet', () => {
	const noTotal = changed((c) => {
		const a = c.assessments.get(ASSESSMENT)!;
		a.areas.camera = { status: 'not_evaluated', reason: 'PÅHITTAD' };
		delete a.total;
	});
	assert.equal(entry(noTotal).total, null);
	assert.equal(entry(noTotal).value!.score, 6);
	const noValue = changed((c) => {
		const a = c.assessments.get(ASSESSMENT)!;
		a.areas.value = { status: 'not_evaluated', reason: 'PÅHITTAD' };
		delete a.total;
	});
	assert.equal(entry(noValue).value, null);
	assert.equal(entry(noValue).total, null);
});

test('testdata stoppas innan filen skrivs', () => {
	assert.throws(() => serializeGatedData(gatedData(fictionalCatalog(), TODAY).data), /testdata/);
});

test('mot riktiga filer: bara publicerad produkt med giltigt pris, inget internt', { timeout: 180_000 }, async () => {
	const dir = await buildDemo();
	try {
		const { catalog, errors } = loadCatalog(join(dir, 'src/content'));
		assert.deepEqual(errors, []);
		const json = serializeGatedData(gatedData(catalog, '2026-10-02').data);
		assert.deepEqual(Object.keys((JSON.parse(json) as GatedData).products), [IDS.x]);
		for (const hidden of [SECRETS.note, SECRETS.reason, IDS.y, IDS.draft, IDS.withdrawn, 'approvedBy', 'revision', 'status', 'withdraw', 'history', 'priceRef']) {
			assert(!json.includes(hidden), hidden);
		}

		// Byggsteget använder dagens datum. Demopriset är från 2026-10-01 och har gått ut.
		execFileSync(process.execPath, ['scripts/generate-gated-data.ts'], { cwd: dir, stdio: 'pipe' });
		const written = JSON.parse(readFileSync(join(dir, 'worker/generated/gated-data.json'), 'utf8')) as GatedData;
		assert.deepEqual(written.products, {});
		assert(!existsSync(join(dir, 'dist/worker')));
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test('innehållskontrollen stoppar för långa texter i varje fält', () => {
	const long = 'x'.repeat(5001);
	const source = (c: Catalog) => (c.assessments.get(ASSESSMENT)!.areas.value as any).evidence[0].citation;
	const ownTest = (c: Catalog, change: object) => {
		const value = c.assessments.get(ASSESSMENT)!.areas.value as any;
		const tester = c.authors.keys().next().value!;
		value.evidence.push({ type: 'own_test', reference: 'T1', tester, period: 'P', method: 'M', ...change });
	};
	const cases: [RegExp, (c: Catalog) => unknown][] = [
		[/variantnamnet/, (c) => (c.products.get(PHONE)!.variants[0].name = long)],
		[/källans rubrik/, (c) => (source(c).title = long)],
		[/utgivarens namn/, (c) => (c.sources.get(source(c).source)!.publisher = long)],
		[/testreferensen/, (c) => ownTest(c, { reference: long })],
		[/testperioden/, (c) => ownTest(c, { period: long })],
		[/testmetoden/, (c) => ownTest(c, { method: long })],
		[/testarens namn/, (c) => (ownTest(c, {}), (c.authors.values().next().value!.name = long))],
	];
	for (const [message, change] of cases) {
		const catalog = changed(change);
		assert.match(validateCatalog(catalog, TODAY).errors.join('\n'), message);
	}
});

test('datafilen byggs inte om ett värde bryter mot Workerns regler', () => {
	const catalog = changed((c) => {
		const value = c.assessments.get(ASSESSMENT)!.areas.value as any;
		c.sources.get(value.evidence[0].citation.source)!.publisher = 'x'.repeat(201);
	});
	assert.throws(() => gatedData(catalog, TODAY), /test-telefon: Svaret godkänns inte/);
});

test('datafilen byggs inte med en radbrytning i variantnamnet', () => {
	const catalog = fictionalCatalog();
	catalog.products.get(PHONE)!.variants[0].name = 'Stor\r\nblå';
	assert.throws(() => gatedData(catalog, TODAY), /radbrytning i varianten/);
});
