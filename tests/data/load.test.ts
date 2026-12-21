import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { loadCatalog } from '../../src/lib/data/load.ts';
import { validateCatalog } from '../../src/lib/data/validate.ts';
import { stockholmDate } from '../../src/lib/ers/price.ts';
import { fictionalCatalog } from './fixtures.ts';

function withFiles(files: Record<string, string>) {
	const dir = mkdtempSync(join(tmpdir(), 'ers-'));
	for (const [path, text] of Object.entries(files)) {
		mkdirSync(dirname(join(dir, path)), { recursive: true });
		writeFileSync(join(dir, path), text);
	}
	const result = loadCatalog(dir);
	rmSync(dir, { recursive: true });
	return result;
}

test('alla samlingar kan skrivas till disk och läsas tillbaka oförändrade', () => {
	const catalog = fictionalCatalog();
	catalog.history.set('products/test-telefon/001', {
		kind: 'products',
		item: 'test-telefon',
		revision: 1,
		recordedAt: '2026-10-01',
		approvedBy: 'test-person',
		note: 'PÅHITTAD',
		facts: { name: 'PÅHITTAD' },
	});
	catalog.withdrawals.set('2026-10-02-guide', {
		kind: 'guides',
		item: 'test-guide',
		date: '2026-10-02',
		approvedBy: 'test-person',
		reason: 'PÅHITTAD',
	});
	const files: Record<string, string> = {};
	for (const [name, map] of Object.entries(catalog)) {
		const mdx = ['reviews', 'comparisons', 'guides'].includes(name);
		for (const [id, data] of map as Map<string, unknown>) {
			files[`${name}/${id}.${mdx ? 'mdx' : 'json'}`] = mdx
				? `---\n${JSON.stringify(data)}\n---\nText`
				: JSON.stringify(data);
		}
	}
	const loaded = withFiles(files);
	assert.deepEqual(loaded.errors, []);
	for (const name of Object.keys(catalog) as (keyof typeof catalog)[]) {
		assert.deepEqual([...loaded.catalog[name].keys()].sort(), [...catalog[name].keys()].sort(), name);
	}
});

test('okända fält stoppas: eget betyg, affiliateuppgifter och kopierade specifikationer', () => {
	const c = fictionalCatalog();
	const review = c.reviews.get('test-telefon')!;
	const cases: [string, object, object][] = [
		['reviews/a.mdx', review, { score: 9 }],
		['reviews/a.mdx', review, { specifications: [] }],
		['comparisons/a.mdx', c.comparisons.values().next().value!, { total: 9 }],
		['products/a.json', c.products.get('test-telefon')!, { affiliateUrl: 'https://example.com/' }],
		['prices/a/b.json', c.prices.values().next().value!, { commission: 5 }],
		['assessments/a/b.json', c.assessments.values().next().value!, { sponsored: true }],
	];
	for (const [path, data, extra] of cases) {
		const json = JSON.stringify({ ...data, ...extra });
		const { errors } = withFiles({ [path]: path.endsWith('mdx') ? `---\n${json}\n---` : json });
		assert.match(errors.join(), new RegExp(Object.keys(extra)[0]), path);
	}
});

test('trasiga filer, fel filtyp och fel filnamn rapporteras', () => {
	const bad = {
		'brands/a.json': '{',
		'brands/B.json': '{"name":"B"}',
		'brands/c.yaml': 'name: C',
		'prices/utan-mapp.json': '{}',
		'reviews/d.md': 'text',
		'guides/e.mdx': '---\ntitle: inte JSON\n---',
	};
	assert.equal(withFiles(bad).errors.length, Object.keys(bad).length);
});

test('ogiltiga datum och priser i annan valuta stoppas', () => {
	const price = fictionalCatalog().prices.values().next().value!;
	for (const change of [{ verifiedAt: '2026-02-30' }, { currency: 'EUR' }, { market: 'NO' }, { amount: 0 }]) {
		const { errors } = withFiles({ 'prices/a/b.json': JSON.stringify({ ...price, ...change }) });
		assert.match(errors.join(), new RegExp(Object.keys(change)[0]));
	}
});

test('projektets eget innehåll är giltigt och innehåller inga produkter eller betyg', () => {
	const { catalog, errors } = loadCatalog('src/content');
	assert.deepEqual([...errors, ...validateCatalog(catalog, stockholmDate(new Date())).errors], []);
	assert.equal(catalog.products.size + catalog.assessments.size, 0);
});
