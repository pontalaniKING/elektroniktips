import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { addToLock, checkHistory, nextRevision } from '../../src/lib/data/history.ts';
import { loadCatalog } from '../../src/lib/data/load.ts';
import { product as productSchema } from '../../src/lib/data/schemas.ts';
import type { Catalog } from '../../src/lib/data/types.ts';
import { validateCatalog } from '../../src/lib/data/validate.ts';
import { fictionalCatalog, TODAY } from './fixtures.ts';

const SRC = '/media/produkter/test.png';
const root = mkdtempSync(join(tmpdir(), 'bild-'));
after(() => rmSync(root, { recursive: true }));
const sha = (text: string) => createHash('sha256').update(text).digest('hex');

/** Skriver en produkt och eventuellt en bildfil till disk och läser in dem på riktigt. */
function load(imageContent: string | null) {
	const dir = mkdtempSync(join(root, 'p-'));
	const product = {
		...fictionalCatalog().products.get('test-telefon')!,
		image: { src: SRC, alt: 'a', rights: { holder: 'h', basis: 'b' } },
	};
	mkdirSync(join(dir, 'content/products'), { recursive: true });
	writeFileSync(join(dir, 'content/products/test-telefon.json'), JSON.stringify(product));
	if (imageContent !== null) {
		mkdirSync(join(dir, 'product-images'), { recursive: true });
		writeFileSync(join(dir, 'product-images/test.png'), imageContent);
	}
	return loadCatalog(join(dir, 'content'), join(dir, 'product-images'));
}

function catalogWithImage(content: string) {
	const catalog = fictionalCatalog();
	const loaded = load(content);
	assert.deepEqual(loaded.errors, []);
	catalog.products = new Map([['test-telefon', loaded.catalog.products.get('test-telefon')!]]);
	catalog.images = loaded.catalog.images;
	return catalog;
}

function approve(catalog: Catalog) {
	const next = nextRevision(catalog, 'products', 'test-telefon', TODAY);
	if ('error' in next) return next.error;
	catalog.history.set(next.key, next.record);
}
const productErrors = (catalog: Catalog, lock: Record<string, string>) =>
	checkHistory(catalog, lock).filter((e) => e.includes('products/'));
const storedHash = (catalog: Catalog, n: string) =>
	(catalog.history.get(`products/test-telefon/${n}`)!.facts.image as { sha256: string }).sha256;

test('bildens SHA-256 räknas på filens innehåll och sparas i versionen', () => {
	const catalog = catalogWithImage('bild ett');
	assert.equal(catalog.images.get(SRC), sha('bild ett'));
	assert.equal(approve(catalog), undefined);
	assert.equal(storedHash(catalog, '001'), sha('bild ett'));
});

test('en utbytt bild kräver ny anteckning, och den gamla hashen bevaras', () => {
	const catalog = catalogWithImage('bild ett');
	approve(catalog);
	let lock = addToLock(catalog, {});
	catalog.images = load('bild två').catalog.images; // samma sökväg, nytt innehåll
	assert.match(productErrors(catalog, lock).join(), /inte godkänt/);
	assert.match(approve(catalog)!, /revisionNote/);

	catalog.products.get('test-telefon')!.revisionNote = 'PÅHITTAD bildrättelse';
	assert.equal(approve(catalog), undefined);
	lock = addToLock(catalog, lock);
	assert.deepEqual(productErrors(catalog, lock), []);
	assert.deepEqual([storedHash(catalog, '001'), storedHash(catalog, '002')], [sha('bild ett'), sha('bild två')]);
});

test('en bildfil som saknas stoppas', () => {
	const catalog = load(null).catalog;
	assert.equal(catalog.images.size, 0);
	assert.match(validateCatalog(catalog, TODAY).errors.join(), /bildfilen .* finns inte/);
});

test('bildsökvägen måste vara en bildfil under /media/produkter/', () => {
	const base = fictionalCatalog().products.get('test-telefon')!;
	const parse = (src: string) =>
		productSchema.safeParse({ ...base, image: { src, alt: 'a', rights: { holder: 'h', basis: 'b' } } }).success;
	assert(parse(SRC));
	for (const src of ['/media/produkter/../x.png', '/media/produkter/x.svg', 'https://example.com/x.png', '/images/x.png']) {
		assert(!parse(src), src);
	}
});

test('en avpublicerad produkts bild får tas bort, och hashen finns kvar', () => {
	const catalog = catalogWithImage('bild ett');
	approve(catalog);
	const lock = addToLock(catalog, {});
	catalog.images = new Map();
	assert.match(productErrors(catalog, lock).join(), /inte godkänt/); // inte tillåtet så länge produkten är publik
	catalog.withdrawals.set('2026-10-02-bild', {
		kind: 'products',
		item: 'test-telefon',
		date: TODAY,
		approvedBy: 'test-person',
		reason: 'PÅHITTAD rättighetsfråga',
	});
	assert.deepEqual(productErrors(catalog, addToLock(catalog, lock)), []);
	assert.doesNotMatch(validateCatalog(catalog, TODAY).errors.join(), /bildfilen/);
	assert.equal(storedHash(catalog, '001'), sha('bild ett'));
});
