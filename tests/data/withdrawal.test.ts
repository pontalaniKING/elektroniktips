import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addToLock, checkHistory, nextRevision, unrecorded } from '../../src/lib/data/history.ts';
import { findLeaks } from '../../src/lib/data/leaks.ts';
import { getCurrentAssessment, publicCatalog } from '../../src/lib/data/published.ts';
import { gatedData } from '../../src/lib/gated-data.ts';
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

const PRICE = 'test-telefon/2026-10-01-test-butik';

/** Ett belopp över dagens tak, med den prisklass det då hade. */
function tooExpensive(c: Catalog) {
	c.prices.get(PRICE)!.amount = 500_000;
	const { value } = c.assessments.get(ASSESSMENT)!.areas;
	assert(value.status === 'assessed');
	value.priceClass = 'from-10000';
	for (const competitor of value.competitors) competitor.priceClass = 'from-10000';
}

/** Fel som en redan låst notering eller bedömning kan ha om reglerna har skärpts efteråt. */
const OUTDATED: [string, (c: Catalog) => void, RegExp][] = [
	['http-länk', (c) => (c.prices.get(PRICE)!.url = 'http://butik.example.com/pris'), /https-adress/],
	['för högt belopp', tooExpensive, /högst 100000/],
	['under 1 kr', (c) => (c.prices.get(PRICE)!.amount = 0.5), /minst 1 /],
	['variant saknas', (c) => delete c.prices.get(PRICE)!.variant, /variant saknas/],
	['borttagen variant', (c) => (c.prices.get(PRICE)!.variant = 'borta'), /okänd variant/],
	['för långt butiksnamn', (c) => (c.prices.get(PRICE)!.retailer = 'x'.repeat(201)), /längre än 200/],
	[
		'http-källa för prisvärdheten',
		(c) => {
			const { value } = c.assessments.get(ASSESSMENT)!.areas;
			assert(value.status === 'assessed' && value.evidence[0].type !== 'own_test');
			value.evidence[0].citation.url = 'http://example.com/test-labb';
		},
		/källorna måste ha https/,
	],
	[
		'för lång motivering för prisvärdheten',
		(c) => {
			const { value } = c.assessments.get(ASSESSMENT)!.areas;
			assert(value.status === 'assessed');
			value.motivation += 'x'.repeat(5000);
		},
		/motiveringen .* 5000/,
	],
];

/** Gör felet innan något låses, som om posten godkänts under äldre regler. */
function outdatedCatalog(change: (c: Catalog) => void) {
	const catalog = fictionalCatalog();
	change(catalog);
	for (const { kind, id } of unrecorded(catalog)) {
		const next = nextRevision(catalog, kind, id, TODAY);
		assert(!('error' in next));
		catalog.history.set(next.key, next.record);
	}
	return { catalog, lock: addToLock(catalog, {}) };
}

test('ett återkallat pris stoppar inte bygget, döljer värdena och ändrar inget låst', () => {
	for (const [what, change, message] of OUTDATED) {
		const { catalog, lock } = outdatedCatalog(change);
		assert.match(run(catalog).errors.join(), message, what);
		const before = structuredClone([catalog.prices, catalog.assessments]);

		withdraw(catalog, 'prices', PRICE);
		const after = addToLock(catalog, lock);
		const { errors, warnings } = run(catalog);
		assert.deepEqual(errors, [], what);
		assert.match(warnings.join(), /assessments\/test-telefon\/2026-10-01: prisnoteringen .* döljs/, what);
		assert.deepEqual(checkHistory(catalog, after), [], what);
		for (const [key, hash] of Object.entries(lock)) assert.equal(after[key], hash, key);
		assert.deepEqual([catalog.prices, catalog.assessments], before, what);
		assert.equal(publicCatalog(catalog).prices.size, 0, what);
		assert.deepEqual(gatedData(catalog, TODAY).data.products, {}, what);
	}
});

test('en äldre bedömning med återkallat pris hindrar inte en ny bedömning med nytt pris', () => {
	const { catalog } = outdatedCatalog((c) => (c.prices.get(PRICE)!.url = 'http://butik.example.com/pris'));
	const old = catalog.assessments.get(ASSESSMENT)!;
	const fresh = 'test-telefon/2026-10-02-test-butik';
	catalog.prices.set(fresh, { ...catalog.prices.get(PRICE)!, url: 'https://butik.example.com/ny', verifiedAt: TODAY });
	catalog.assessments.set('test-telefon/2026-10-02', { ...old, reviewDate: TODAY, lastVerified: TODAY, priceRef: fresh });
	withdraw(catalog, 'prices', PRICE);

	assert.deepEqual(run(catalog).errors, []);
	// Bara den gällande bedömningen varnar, och den bygger på det nya priset.
	assert(!run(catalog).warnings.some((w) => w.includes('döljs')));
	assert.equal(gatedData(catalog, TODAY).data.products[PHONE].values.price.url, 'https://butik.example.com/ny');
});

test('en nyare bedömning eller ett utkast får inget undantag för ett återkallat pris', () => {
	const late = outdatedCatalog(tooExpensive).catalog;
	withdraw(late, 'prices', PRICE, { date: '2026-10-01' });
	const old = late.assessments.get(ASSESSMENT)!;
	late.assessments.set('test-telefon/2026-10-02', { ...old, reviewDate: TODAY, lastVerified: TODAY });
	const errors = run(late).errors;
	assert(errors.some((e) => e.startsWith('assessments/test-telefon/2026-10-02:') && e.includes('avpublicerad')));
	assert(errors.some((e) => e.startsWith('assessments/test-telefon/2026-10-02:') && e.includes('högst 100000')));
	assert(!errors.some((e) => e.startsWith(`assessments/${ASSESSMENT}:`)));

	const draft = outdatedCatalog(tooExpensive).catalog;
	draft.assessments.get(ASSESSMENT)!.status = 'draft';
	withdraw(draft, 'prices', PRICE);
	assert.match(run(draft).errors.join(), /högst 100000/);
});

test('en återkallelse av ett annat pris ger inget undantag', () => {
	const { catalog } = outdatedCatalog(tooExpensive);
	const other = 'test-telefon/2026-10-01-annan-butik';
	catalog.prices.set(other, { ...catalog.prices.get(PRICE)!, amount: 100 });
	withdraw(catalog, 'prices', other);
	assert.match(run(catalog).errors.join(), /högst 100000/);
});

test('variantnamn med radbrytning stoppas i innehållskontrollen', () => {
	for (const br of ['\n', '\r\n', '\r', '\v', '\f', '\u0085', '\u2028', '\u2029']) {
		const catalog = fictionalCatalog();
		catalog.products.get(PHONE)!.variants[0].name = `128${br}GB`;
		assert.match(run(catalog).errors.join(), /får inte innehålla radbrytningar/, JSON.stringify(br));
		// En avpublicerad produkt får inte ändras och stoppar därför inte bygget.
		withdraw(catalog, 'products', PHONE);
		assert(!run(catalog).errors.some((e) => e.includes('radbrytningar')), JSON.stringify(br));
	}
});

test('ett återkallat pris ger ingen påminnelse om när det går ut', () => {
	const { catalog } = lockedCatalog();
	catalog.prices.get(PRICE)!.verifiedAt = '2026-08-10';
	const expiry = () => validateCatalog(catalog, TODAY).warnings.filter((w) => w.includes('priset gäller till'));
	assert.equal(expiry().length, 1);
	withdraw(catalog, 'prices', PRICE);
	assert.equal(expiry().length, 0);
});

test('ett återkallat pris som inte gällde på bedömningsdagen stoppar inte bygget', () => {
	const old = 'test-telefon/2026-07-01-test-butik';
	const { catalog } = outdatedCatalog((c) => {
		c.prices.set(old, { ...c.prices.get(PRICE)!, verifiedAt: '2026-07-01' });
		c.assessments.get(ASSESSMENT)!.priceRef = old;
	});
	assert.match(run(catalog).errors.join(), /inte giltigt på bedömningsdagen/);
	withdraw(catalog, 'prices', old);
	assert.deepEqual(run(catalog).errors, []);
});
