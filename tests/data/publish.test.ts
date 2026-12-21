import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { findLeaks } from '../../src/lib/data/leaks.ts';
import { assessmentHistory, assessmentNotice, getCurrentAssessment, publicCatalog } from '../../src/lib/data/published.ts';
import { fictionalCatalog } from './fixtures.ts';

const sizes = (c = fictionalCatalog()) =>
	[c.products, c.prices, c.assessments, c.reviews, c.comparisons, c.guides].map((m) => m.size);

test('publicerat innehåll finns med', () => {
	assert.deepEqual(sizes(publicCatalog(fictionalCatalog())), [2, 1, 1, 1, 1, 1]);
});

test('en utkastprodukt tar med sig allt som hänger på den', () => {
	const catalog = fictionalCatalog();
	catalog.products.get('test-telefon')!.status = 'draft';
	assert.deepEqual(sizes(publicCatalog(catalog)), [1, 0, 0, 0, 0, 0]);
});

test('utkast till innehåll och bedömningar tas bort', () => {
	const catalog = fictionalCatalog();
	for (const map of [catalog.assessments, catalog.reviews, catalog.comparisons, catalog.guides]) {
		for (const item of map.values()) item.status = 'draft';
	}
	assert.deepEqual(sizes(publicCatalog(catalog)), [2, 1, 0, 0, 0, 0]);
});

test('senaste publicerade bedömningen gäller och historiken finns kvar', () => {
	const catalog = fictionalCatalog();
	const first = catalog.assessments.get('test-telefon/2026-10-01')!;
	catalog.assessments.set('test-telefon/2026-10-03', { ...first, reviewDate: '2026-10-03', status: 'draft' });
	catalog.assessments.set('test-telefon/2026-10-02', { ...first, reviewDate: '2026-10-02' });
	assert.deepEqual(
		assessmentHistory(catalog, 'test-telefon').map((a) => a.reviewDate),
		['2026-10-01', '2026-10-02'],
	);
	assert.equal(getCurrentAssessment(catalog, 'test-telefon')!.reviewDate, '2026-10-02');
});

test('varje betyg får datum, version, marknad och upplysning om jämförbarhet', () => {
	const notice = assessmentNotice(fictionalCatalog().assessments.values().next().value!);
	for (const part of [/1 oktober 2026/, /ERS-1\.0/, /svenska mobilmarknaden vid bedömningstillfället/, /inte nödvändigtvis direkt jämförbara/]) {
		assert.match(notice, part);
	}
});

test('testdata i bygget upptäcks', () => {
	const catalog = fictionalCatalog();
	const page = (text: string) => findLeaks([{ path: 'index.html', text }], catalog);
	assert.equal(page('<p>PÅHITTAD telefon A</p>').length, 1);
	assert.equal(page('<a href="https://example.com/x">').length, 1);
	assert.deepEqual(page('<p>Så känner du igen en påhittad butik på www.example.se</p>'), []);
});

test('utkast i bygget upptäcks, i text och i adress', () => {
	const catalog = fictionalCatalog();
	const product = catalog.products.get('test-telefon')!;
	product.status = 'draft';
	product.name = 'Hemlig modell';
	assert.match(findLeaks([{ path: 'a.xml', text: 'Hemlig modell' }], catalog).join(), /dolt innehåll \(products/);
	assert.match(
		findLeaks([{ path: 'produkter/mobiler/test-telefon/index.html', text: '' }], catalog).join(),
		/dolt innehåll \(products/,
	);
});

const sourceFiles = (dir: string) =>
	readdirSync(dir, { recursive: true, encoding: 'utf8' })
		.filter((f) => /\.(astro|ts|mjs)$/.test(f))
		.map((f) => ({ file: join(dir, f), text: readFileSync(join(dir, f), 'utf8') }));

test('ingen kod utanför tests/ importerar testdata', () => {
	for (const { file, text } of [...sourceFiles('src'), ...sourceFiles('scripts')]) {
		assert.doesNotMatch(text, /from\s+['"][^'"]*tests\/|import\(\s*['"][^'"]*tests\//, file);
	}
});

test('inga sidor läser samlingarna direkt och kringgår utkastfiltret', () => {
	for (const dir of ['src/pages', 'src/components', 'src/layouts']) {
		for (const { file, text } of sourceFiles(dir)) // Skribenter och källor har inga utkast. Allt annat går via published.ts.
			assert.doesNotMatch(text, /get(Collection|Entry|Entries)\((?!\s*['"](sources|authors)['"])/, file);
	}
});
