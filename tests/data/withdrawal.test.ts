import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addToLock, checkHistory, nextRevision, unrecorded } from '../../src/lib/data/history.ts';
import { findLeaks } from '../../src/lib/data/leaks.ts';
import { getCurrentAssessment, publicCatalog } from '../../src/lib/data/published.ts';
import type { Catalog, WithdrawalKind } from '../../src/lib/data/types.ts';
import { validateCatalog } from '../../src/lib/data/validate.ts';
import { fictionalCatalog, TODAY } from './fixtures.ts';

const PHONE = 'test-telefon';
const ASSESSMENT = 'test-telefon/2026-10-01';
const COMPARISON = 'test-telefon-vs-test-telefon-2';

/** Katalog där allt publicerat är godkänt och låst. */
function lockedCatalog() {
	const catalog = fictionalCatalog();
	for (const { kind, id } of unrecorded(catalog)) {
		const next = nextRevision(catalog, kind, id, TODAY);
		assert(!('error' in next));
		catalog.history.set(next.key, next.record);
	}
	return { catalog, lock: addToLock(catalog, {}) };
}

function withdraw(catalog: Catalog, kind: WithdrawalKind, item: string, change: object = {}) {
	const record = { kind, item, date: TODAY, approvedBy: 'test-person', reason: 'PÅHITTAD anledning', ...change };
	catalog.withdrawals.set(`${TODAY}-${catalog.withdrawals.size}`, record);
}

const run = (catalog: Catalog) => {
	const result = validateCatalog(catalog, TODAY);
	return { ...result, errors: result.errors.filter((e) => !e.includes('innehåller testdata')) };
};
const sizes = (catalog: Catalog) => {
	const c = publicCatalog(catalog);
	return [c.products, c.assessments, c.reviews, c.comparisons, c.guides].map((m) => m.size);
};

test('en avpublicerad produkt försvinner publikt utan att något låst ändras', () => {
	const { catalog, lock } = lockedCatalog();
	const before = structuredClone(catalog);
	withdraw(catalog, 'products', PHONE);
	const after = addToLock(catalog, lock);

	assert.deepEqual(sizes(catalog), [1, 0, 0, 0, 0]);
	assert.equal(getCurrentAssessment(catalog, PHONE), undefined);
	assert.equal(publicCatalog(catalog).prices.size, 0);
	assert.deepEqual(checkHistory(catalog, after), []);
	for (const [key, hash] of Object.entries(lock)) assert.equal(after[key], hash, key);
	assert.deepEqual([...catalog.history], [...before.history]); // historiken finns kvar internt
	assert.deepEqual(catalog.products, before.products);

	const { errors, warnings } = run(catalog);
	assert.deepEqual(errors, []);
	assert.equal(warnings.filter((w) => w.includes('döljs')).length, 3);
});

test('anledning, datum och godkännare är interna', () => {
	const { catalog } = lockedCatalog();
	withdraw(catalog, 'guides', 'test-guide');
	assert.equal(publicCatalog(catalog).withdrawals.size, 0);
	assert(![...publicCatalog(catalog).history.keys()].some((k) => k.startsWith('guides/')));
});

test('varje innehållstyp kan avpubliceras för sig', () => {
	const cases: [WithdrawalKind, string, number[]][] = [
		['assessments', ASSESSMENT, [2, 0, 1, 1, 1]],
		['reviews', PHONE, [2, 1, 0, 1, 1]],
		['comparisons', COMPARISON, [2, 1, 1, 0, 1]],
		['guides', 'test-guide', [2, 1, 1, 1, 0]],
	];
	for (const [kind, item, expected] of cases) {
		const { catalog, lock } = lockedCatalog();
		withdraw(catalog, kind, item);
		assert.deepEqual(sizes(catalog), expected, kind);
		assert.deepEqual(run(catalog).errors, [], kind);
		assert.deepEqual(checkHistory(catalog, addToLock(catalog, lock)), [], kind);
	}
});

test('en avpublicerad produkt kan inte användas i nya eller ändrade jämförelser och guider', () => {
	const changed = lockedCatalog().catalog;
	withdraw(changed, 'products', PHONE);
	changed.guides.get('test-guide')!.body = 'PÅHITTAD ändring';
	assert.match(run(changed).errors.join(), /guides\/test-guide: produkten test-telefon är avpublicerad/);

	const added = lockedCatalog().catalog;
	withdraw(added, 'products', PHONE);
	added.guides.set('ny-guide', { ...added.guides.get('test-guide')! });
	assert.match(run(added).errors.join(), /guides\/ny-guide: produkten test-telefon är avpublicerad/);

	// Även en ny jämförelse stoppas; här saknas den godkända versionen.
	const fresh = fictionalCatalog();
	withdraw(fresh, 'products', PHONE);
	assert.match(run(fresh).errors.join(), /comparisons\/.*avpublicerad/);
});

test('nya bedömningar av en avpublicerad produkt stoppas', () => {
	const { catalog } = lockedCatalog();
	withdraw(catalog, 'products', PHONE, { date: '2026-10-01' });
	const old = catalog.assessments.get(ASSESSMENT)!;
	catalog.assessments.set('test-telefon/2026-10-02', { ...old, reviewDate: '2026-10-02', lastVerified: '2026-10-02' });
	assert.match(run(catalog).errors.join(), /kan inte få nya publicerade bedömningar/);
});

test('en äldre bedömning tar inte över när den senaste avpubliceras, men en ny gör det', () => {
	const { catalog } = lockedCatalog();
	const old = catalog.assessments.get(ASSESSMENT)!;
	catalog.assessments.set('test-telefon/2026-10-02', { ...old, reviewDate: '2026-10-02' });
	withdraw(catalog, 'assessments', 'test-telefon/2026-10-02');
	assert.equal(getCurrentAssessment(catalog, PHONE), undefined);
	assert.equal(getCurrentAssessment(publicCatalog(catalog), PHONE), undefined);
	catalog.assessments.set('test-telefon/2026-10-03', { ...old, reviewDate: '2026-10-03' });
	assert.equal(getCurrentAssessment(catalog, PHONE)!.reviewDate, '2026-10-03');
});

test('avpublicering kräver godkännare, giltigt datum och ett publicerat mål, en gång', () => {
	const cases: [object, RegExp][] = [
		[{ approvedBy: 'ingen' }, /okänd godkännare/],
		[{ date: '2026-10-03' }, /framtiden/],
		[{ item: 'ingen' }, /är inte publicerad/],
	];
	for (const [change, expected] of cases) {
		const { catalog } = lockedCatalog();
		withdraw(catalog, 'guides', 'test-guide', change);
		assert.match(run(catalog).errors.join(), expected);
	}
	const { catalog } = lockedCatalog();
	withdraw(catalog, 'guides', 'test-guide');
	withdraw(catalog, 'guides', 'test-guide');
	assert.match(run(catalog).errors.join(), /redan avpublicerad/);
});

test('en låst avpublicering kan inte ändras eller tas bort', () => {
	for (const change of [
		(c: Catalog) => ([...c.withdrawals.values()][0].reason = 'PÅHITTAD ny'),
		(c: Catalog) => c.withdrawals.clear(),
	]) {
		const { catalog, lock } = lockedCatalog();
		withdraw(catalog, 'products', PHONE);
		const after = addToLock(catalog, lock);
		change(catalog);
		assert.match(checkHistory(catalog, after).join(), /withdrawals\/.*låst historik/);
	}
});

test('avpublicerat innehåll upptäcks om det ligger kvar i bygget', () => {
	const { catalog } = lockedCatalog();
	withdraw(catalog, 'products', PHONE);
	const found = (path: string, text: string) => findLeaks([{ path, text }], catalog).join();
	assert.match(found('a.html', 'PÅHITTAD telefon A'), /dolt innehåll \(products\/test-telefon\)/);
	assert.match(found('produkter/mobiler/test-telefon/index.html', ''), /dolt innehåll/);
});
