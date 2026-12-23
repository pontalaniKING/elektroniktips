import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import sharp from 'sharp';
import { addToLock, checkHistory, nextRevision } from '../../src/lib/data/history.ts';
import { loadCatalog } from '../../src/lib/data/load.ts';
import { product as productSchema } from '../../src/lib/data/schemas.ts';
import { webpSize } from '../../src/lib/data/webp.ts';
import type { Catalog } from '../../src/lib/data/types.ts';
import { validateCatalog } from '../../src/lib/data/validate.ts';
import { fictionalCatalog, TODAY } from './fixtures.ts';

const SRC = '/media/produkter/test.png';
const root = mkdtempSync(join(tmpdir(), 'bild-'));
after(() => rmSync(root, { recursive: true }));
const sha = (text: string) => createHash('sha256').update(text).digest('hex');

/** Skriver en produkt och eventuellt en bildfil till disk och läser in dem på riktigt. */
function load(imageContent: string | Buffer | null, file = 'test.png', rights: object = { holder: 'h', basis: 'b' }) {
	const dir = mkdtempSync(join(root, 'p-'));
	const product = {
		...fictionalCatalog().products.get('test-telefon')!,
		image: { src: `/media/produkter/${file}`, alt: 'a', rights },
	};
	mkdirSync(join(dir, 'content/products'), { recursive: true });
	writeFileSync(join(dir, 'content/products/test-telefon.json'), JSON.stringify(product));
	if (imageContent !== null) {
		mkdirSync(join(dir, 'product-images'), { recursive: true });
		writeFileSync(join(dir, 'product-images', file), imageContent);
	}
	return loadCatalog(join(dir, 'content'), join(dir, 'product-images'));
}

function catalogWithImage(content: string) {
	const catalog = fictionalCatalog();
	const loaded = load(content);
	assert.deepEqual(loaded.errors, []);
	catalog.products = new Map([['test-telefon', loaded.catalog.products.get('test-telefon')!]]);
	catalog.images = loaded.catalog.images;
	catalog.imageSizes = loaded.catalog.imageSizes;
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

const picture = (width = 800, height = 800, channels: 3 | 4 = 3) =>
	sharp({ create: { width, height, channels, background: { r: 120, g: 140, b: 180, alpha: 0.5 } } });
const RIGHTS = {
	holder: 'PÅHITTAD innehavare',
	basis: 'PÅHITTAD licens',
	type: 'licens',
	sourceUrl: 'https://bilder.localhost/x',
	termsUrl: 'https://bilder.localhost/villkor',
	verifiedBy: 'test-person',
	verifiedAt: TODAY,
	allowCrop: false,
};

/** Felen för en publicerad produkt med den här bilden och de här uppgifterna. */
async function imageErrors(rights: object, content?: Buffer, file = 'test.webp') {
	const loaded = load(content ?? (await picture().webp().toBuffer()), file, rights);
	assert.deepEqual(loaded.errors, []);
	const catalog = fictionalCatalog();
	catalog.products = new Map([['test-telefon', loaded.catalog.products.get('test-telefon')!]]);
	catalog.images = loaded.catalog.images;
	catalog.imageSizes = loaded.catalog.imageSizes;
	return validateCatalog(catalog, TODAY).errors.filter((e) => /bild/.test(e));
}

test('måtten läses ur alla tre sorters WebP', async () => {
	for (const file of [
		await picture(640, 480).webp().toBuffer(),
		await picture(640, 480).webp({ lossless: true }).toBuffer(),
		await picture(640, 480, 4).webp().toBuffer(),
	]) {
		assert.deepEqual(webpSize(file), { width: 640, height: 480 });
	}
	assert.equal(webpSize(await picture().png().toBuffer()), null);
	assert.equal(webpSize(Buffer.from('inte en bild')), null);
});

test('dokumenterad licens, tillstånd och egen bild godkänns', async () => {
	const { sourceUrl, termsUrl, ...common } = RIGHTS;
	assert.deepEqual(await imageErrors(RIGHTS), []);
	assert.deepEqual(await imageErrors({ ...common, type: 'tillstand', reference: 'PÅHITTAT ärende 1' }), []);
	assert.deepEqual(await imageErrors({ ...common, type: 'egen' }), []);
});

test('en publicerad bild utan dokumenterad rätt stoppas', async () => {
	assert.match(
		(await imageErrors({ holder: 'h', basis: 'b' })).join(),
		/Saknas: type, verifiedBy, verifiedAt, allowCrop/,
	);
	for (const key of ['sourceUrl', 'termsUrl', 'verifiedBy', 'verifiedAt', 'allowCrop']) {
		const rights: Record<string, unknown> = { ...RIGHTS };
		delete rights[key];
		assert.match((await imageErrors(rights)).join(), new RegExp(`Saknas: ${key}\\.`), key);
	}
	assert.match((await imageErrors({ ...RIGHTS, type: 'tillstand' })).join(), /Saknas: reference/);
});

test('okänd kontrollant och kontrolldatum i framtiden stoppas', async () => {
	assert.match((await imageErrors({ ...RIGHTS, verifiedBy: 'ingen' })).join(), /okänd person/);
	assert.match((await imageErrors({ ...RIGHTS, verifiedAt: '2099-01-01' })).join(), /framtiden/);
});

test('fel filformat eller fel mått stoppas', async () => {
	const png = await picture().png().toBuffer();
	assert.match((await imageErrors(RIGHTS, png, 'test.png')).join(), /ska vara en WebP/);
	assert.match((await imageErrors(RIGHTS, png)).join(), /ska vara en WebP/); // PNG med fel ändelse
	const small = await picture(600, 600).webp().toBuffer();
	assert.match((await imageErrors(RIGHTS, small)).join(), /800 × 800 px, inte 600 × 600/);
	const tall = await picture(800, 1200).webp().toBuffer();
	assert.match((await imageErrors(RIGHTS, tall)).join(), /inte 800 × 1200/);
});

test('ett utkast får ha en bild som ännu inte är dokumenterad', async () => {
	const loaded = load('utkast', 'test.png');
	const catalog = fictionalCatalog();
	catalog.products.get('test-telefon')!.image = loaded.catalog.products.get('test-telefon')!.image;
	catalog.products.get('test-telefon')!.status = 'draft';
	catalog.images = loaded.catalog.images;
	assert.doesNotMatch(validateCatalog(catalog, TODAY).errors.join(), /bildrätten|WebP/);
});
