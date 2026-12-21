import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gatedValues } from '../../src/lib/price-gate.ts';
import { productView } from '../../src/lib/product-page.ts';
import type { Catalog, WithdrawalKind } from '../../src/lib/data/types.ts';
import { validateCatalog } from '../../src/lib/data/validate.ts';
import { fictionalCatalog, TODAY } from './fixtures.ts';

const PHONE = 'test-telefon';
const PRICE = 'test-telefon/2026-10-01-test-butik';
const ASSESSMENT = 'test-telefon/2026-10-01';

const withdraw = (c: Catalog, kind: WithdrawalKind, item: string) =>
	c.withdrawals.set(`${kind}`, { kind, item, date: TODAY, approvedBy: 'test-person', reason: 'PÅHITTAD' });
const changed = (change: (c: Catalog) => void) => {
	const catalog = fictionalCatalog();
	change(catalog);
	return catalog;
};
const errors = (c: Catalog) => validateCatalog(c, TODAY).errors.filter((e) => !e.includes('testdata')).join('\n');

test('giltigt underlag ger pris, prisvärdhet och totalbetyg', () => {
	const values = gatedValues(fictionalCatalog(), PHONE, TODAY)!;
	assert.equal(values.value!.score, 6);
	assert.deepEqual(values.total, { score: 7.7, label: 'Bra' });
});

test('pris äldre än 60 dagar visas aldrig', () => {
	assert(gatedValues(fictionalCatalog(), PHONE, '2026-11-30')); // dag 60
	assert.equal(gatedValues(fictionalCatalog(), PHONE, '2026-12-01'), null); // dag 61
	assert.equal(gatedValues(fictionalCatalog(), PHONE, '2026-09-30'), null); // före verifieringen
});

test('avpublicerat pris, bedömning eller produkt visas aldrig', () => {
	for (const [kind, item] of [['prices', PRICE], ['assessments', ASSESSMENT], ['products', PHONE]] as const) {
		assert.equal(gatedValues(changed((c) => withdraw(c, kind, item)), PHONE, TODAY), null, kind);
	}
	const view = productView(changed((c) => withdraw(c, 'prices', PRICE)), PHONE)!;
	assert.equal(view.hasPrice, false);
	const hidden = productView(changed((c) => withdraw(c, 'assessments', ASSESSMENT)), PHONE)!;
	assert.equal(hidden.assessment, null);
});

test('fel i underlag eller indata ger inga värden alls, aldrig gamla eller delvisa', () => {
	const broken: [string, (c: Catalog) => void, string?][] = [
		['saknad prisnotering', (c) => c.prices.clear()],
		['fel sparat totalbetyg', (c) => (c.assessments.get(ASSESSMENT)!.total = 9.9)],
		['trasigt prisdatum', (c) => (c.prices.get(PRICE)!.verifiedAt = 'igår')],
		['pris för annan produkt', (c) => (c.prices.get(PRICE)!.product = 'test-telefon-2')],
		['trasig bedömning', (c) => ((c.assessments.get(ASSESSMENT) as any).areas = null)],
		['ogiltigt dagens datum', () => {}, 'idag'],
	];
	for (const [what, change, today = TODAY] of broken) {
		assert.equal(gatedValues(changed(change), PHONE, today), null, what);
	}
});

test('otillräckligt underlag ger inget totalbetyg', () => {
	const catalog = changed((c) => {
		const a = c.assessments.get(ASSESSMENT)!;
		a.areas.camera = { status: 'not_evaluated', reason: 'PÅHITTAD' };
		delete a.total;
	});
	assert.equal(gatedValues(catalog, PHONE, TODAY)!.total, null);
	assert.deepEqual(productView(catalog, PHONE)!.assessment!.missing, ['Kamera']);
});

test('sidans data innehåller aldrig prisberoende värden eller interna anteckningar', () => {
	const catalog = fictionalCatalog();
	const text = JSON.stringify(productView(catalog, PHONE));
	for (const secret of ['7.7', 'Rival', 'butik', 'under-3000', 'approvedBy', 'revisionNote']) {
		assert(!text.includes(secret), secret);
	}
});

test('adressen är varumärke och modell, och dubbletter stoppas', () => {
	const add = (id: string, model: string) =>
		errors(changed((c) => c.products.set(id, { ...c.products.get(PHONE)!, model, status: 'draft' })));
	assert.match(add('test-fel-namn', 'Ny'), /filnamnet ska vara test-ny\.json/);
	assert.match(add('test-telefon2', 'Telefon2'), /dubblett/);
	assert.match(add('test-tele-fon', 'Tele fon'), /dubblett/);
	assert.doesNotMatch(add('test-telefon-plus', 'Telefon+'), /dubblett|filnamnet/);
	assert.match(errors(changed((c) => c.brands.set('test-2', { name: 'PÅHITTAT Märke' }))), /brands\/test-2: dubblett/);
});

test('priser i fri text på publicerade sidor stoppas', () => {
	for (const text of ['Kostar 4 990 kr', 'runt 5000 kronor', '999:-']) {
		const catalog = changed((c) => (c.assessments.get(ASSESSMENT)!.confidence.reason = text));
		assert.match(errors(catalog), /skriv inga priser/, text);
	}
});

test('avpublicering av pris: kräver befintlig notering och stoppar nya bedömningar med priset', () => {
	assert.equal(errors(changed((c) => withdraw(c, 'prices', PRICE))), '');
	assert.match(errors(changed((c) => withdraw(c, 'prices', 'test-telefon/2026-10-01-ingen'))), /inte publicerad/);
	const later = changed((c) => {
		withdraw(c, 'prices', PRICE);
		c.withdrawals.get('prices')!.date = '2026-09-30';
	});
	assert.match(errors(later), /prisnoteringen .* är avpublicerad/);
});
