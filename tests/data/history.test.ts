import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addToLock, checkHistory, nextRevision, unrecorded } from '../../src/lib/data/history.ts';
import type { Catalog, VersionedKind } from '../../src/lib/data/types.ts';
import { fictionalCatalog as base, TODAY } from './fixtures.ts';

/** Godkänner en ny version av produktens fakta, som "npm run lock" gör. */
function record(catalog: Catalog, id: string, kind: VersionedKind = 'products') {
	const next = nextRevision(catalog, kind, id, TODAY);
	if ('error' in next) return next.error;
	catalog.history.set(next.key, next.record);
}

function fictionalCatalog() {
	const catalog = base();
	for (const { kind, id } of unrecorded(catalog)) record(catalog, id, kind);
	return catalog;
}

const PRICE = 'test-telefon/2026-10-01-test-butik';
const ASSESSMENT = 'test-telefon/2026-10-01';

test('nya poster måste låsas, och låset omfattar priser och publicerade bedömningar', () => {
	const catalog = fictionalCatalog();
	assert.equal(checkHistory(catalog, {}).length, 7);
	const lock = addToLock(catalog, {});
	assert.deepEqual(Object.keys(lock), [
		`assessments/${ASSESSMENT}`,
		'history/comparisons/test-telefon-vs-test-telefon-2/001',
		'history/guides/test-guide/001',
		'history/products/test-telefon-2/001',
		'history/products/test-telefon/001',
		'history/reviews/test-telefon/001',
		`prices/${PRICE}`,
	]);
	assert.deepEqual(checkHistory(catalog, lock), []);
});

test('ändrad, borttagen eller avpublicerad historik stoppas och kan inte låsas om', () => {
	const lock = addToLock(fictionalCatalog(), {});
	const changes = [
		(c = fictionalCatalog()) => ((c.prices.get(PRICE)!.amount = 2), c),
		(c = fictionalCatalog()) => ((c.assessments.get(ASSESSMENT)!.total = 8), c),
		(c = fictionalCatalog()) => (c.prices.delete(PRICE), c),
		(c = fictionalCatalog()) => (c.assessments.delete(ASSESSMENT), c),
		(c = fictionalCatalog()) => ((c.assessments.get(ASSESSMENT)!.status = 'draft'), c),
	];
	for (const change of changes) {
		const catalog = change();
		assert.equal(checkHistory(catalog, lock).length, 1);
		assert.equal(checkHistory(catalog, addToLock(catalog, lock)).length, 1);
	}
});

test('utkast till bedömning får ändras fritt', () => {
	const catalog = fictionalCatalog();
	catalog.assessments.get(ASSESSMENT)!.status = 'draft';
	const lock = addToLock(catalog, {});
	catalog.assessments.get(ASSESSMENT)!.total = 1;
	assert.deepEqual(checkHistory(catalog, lock), []);
});

test('fältordning påverkar inte låset', () => {
	const catalog = fictionalCatalog();
	const lock = addToLock(catalog, {});
	const price = catalog.prices.get(PRICE)!;
	catalog.prices.set(PRICE, Object.fromEntries(Object.entries(price).reverse()) as typeof price);
	assert.deepEqual(checkHistory(catalog, lock), []);
});

const phone = (c: Catalog) => c.products.get('test-telefon')!;

test('en publicerad produkt utan godkänd version stoppar bygget', () => {
	assert.match(checkHistory(base(), {}).join(), /innehållet är inte godkänt/);
});

test('ändrade fakta stoppar tills en ny version med anteckning är godkänd', () => {
	const changes: [string, (c: Catalog) => void][] = [
		['värde', (c) => (phone(c).specifications[0].value = 2)],
		['källans adress', (c) => (phone(c).specifications[0].citations[0].url = 'https://example.com/ny')],
		['källans kontrolldatum', (c) => (phone(c).specifications[0].citations[0].checkedAt = '2026-10-02')],
		['källans namn', (c) => (c.sources.get('test-tillverkare')!.publisher = 'PÅHITTAT namn')],
		['källans typ', (c) => (c.sources.get('test-tillverkare')!.type = 'media')],
		['enheten', (c) => (c.categories.get('mobiler')!.specTemplate[0].unit = 'kg')],
		['varumärket', (c) => (c.brands.get('test-marke')!.name = 'PÅHITTAT annat')],
		['borttagen specifikation', (c) => (phone(c).specifications = [])],
	];
	for (const [what, change] of changes) {
		const catalog = fictionalCatalog();
		const lock = addToLock(catalog, {});
		change(catalog);
		assert.match(checkHistory(catalog, lock).join(), /products\/test-telefon: innehållet är inte godkänt/, what);
		assert.match(record(catalog, 'test-telefon')!, /revisionNote/, what);
	}
});

test('en godkänd ändring sparar båda versionerna', () => {
	const catalog = fictionalCatalog();
	let lock = addToLock(catalog, {});
	phone(catalog).specifications[0].value = 2;
	phone(catalog).revisionNote = 'PÅHITTAD rättelse av vikten';
	assert.equal(record(catalog, 'test-telefon'), undefined);
	lock = addToLock(catalog, lock);
	assert.deepEqual(checkHistory(catalog, lock), []);
	const values = ['001', '002'].map(
		(n) => (catalog.history.get(`products/test-telefon/${n}`)!.facts.specifications as { value: number }[])[0].value,
	);
	assert.deepEqual(values, [1, 2]);

	// Samma anteckning får inte återanvändas för nästa ändring.
	phone(catalog).specifications[0].value = 3;
	assert.match(record(catalog, 'test-telefon')!, /revisionNote/);
});

test('produktversioner kan inte skrivas om, raderas eller kringgås genom avpublicering', () => {
	const changes: ((c: Catalog) => void)[] = [
		(c) => (c.history.get('products/test-telefon/001')!.note = 'PÅHITTAD omskrivning'),
		(c) => void c.history.delete('products/test-telefon/001'),
		(c) => (phone(c).status = 'draft'),
		(c) => void c.products.delete('test-telefon'),
	];
	for (const change of changes) {
		const catalog = fictionalCatalog();
		const lock = addToLock(catalog, {});
		change(catalog);
		assert.notDeepEqual(checkHistory(catalog, lock), []);
	}
});

test('en citerad källa i en publicerad bedömning kan inte byta typ obemärkt', () => {
	const catalog = fictionalCatalog();
	const lock = addToLock(catalog, {});
	catalog.sources.get('test-labb')!.type = 'media';
	assert.match(checkHistory(catalog, lock).join(), new RegExp(`assessments/${ASSESSMENT}: låst historik`));
});

test('publicerade texter versioneras: ändrad brödtext kräver ny anteckning och den gamla bevaras', () => {
	for (const kind of ['reviews', 'comparisons', 'guides'] as const) {
		const catalog = fictionalCatalog();
		let lock = addToLock(catalog, {});
		const [id, item] = [...catalog[kind]][0];
		item.body = 'PÅHITTAD ny brödtext';
		assert.match(checkHistory(catalog, lock).join(), new RegExp(`${kind}/${id}: innehållet`));
		assert.match(record(catalog, id, kind)!, /revisionNote/);
		item.revisionNote = 'PÅHITTAD rättelse';
		assert.equal(record(catalog, id, kind), undefined);
		lock = addToLock(catalog, lock);
		assert.deepEqual(checkHistory(catalog, lock), []);
		assert.equal(catalog.history.get(`${kind}/${id}/001`)!.facts.body, undefined);
		assert.equal(catalog.history.get(`${kind}/${id}/002`)!.facts.body, 'PÅHITTAD ny brödtext');
		item.status = 'draft';
		assert.match(checkHistory(catalog, lock).join(), /Skapa en avpublicering/);
	}
});
