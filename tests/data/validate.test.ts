import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AssessmentRecord, Catalog } from '../../src/lib/data/types.ts';
import { validateCatalog } from '../../src/lib/data/validate.ts';
import { fictionalCatalog, TODAY } from './fixtures.ts';

const PRICE = 'test-telefon/2026-10-01-test-butik';
const ASSESSMENT = 'test-telefon/2026-10-01';

// Fixturerna är testdata, som validatorn avsiktligt stoppar. Det felet filtreras bort här.
const run = (catalog: Catalog, today = TODAY) => {
	const { errors, warnings } = validateCatalog(catalog, today);
	return { errors: errors.filter((e) => !e.includes('innehåller testdata')), warnings };
};

type Change = (c: Catalog, a: AssessmentRecord) => void;

/** Utgår från en giltig katalog, förstör en sak och väntar sig just det felet. */
function rejects(name: string, expected: RegExp, change: Change) {
	test(name, () => {
		const catalog = fictionalCatalog();
		change(catalog, catalog.assessments.get(ASSESSMENT)!);
		assert.match(run(catalog).errors.join('\n'), expected);
	});
}

const product = (c: Catalog) => c.products.get('test-telefon')!;
const camera = (a: AssessmentRecord) => {
	assert(a.areas.camera.status === 'assessed');
	return a.areas.camera;
};

test('den påhittade katalogen är giltig, bortsett från att den är testdata', () => {
	assert.deepEqual(run(fictionalCatalog()), { errors: [], warnings: [] });
});

test('testdata stoppas om den hamnar i innehållet', () => {
	const { errors } = validateCatalog(fictionalCatalog(), TODAY);
	assert(errors.some((e) => e.startsWith('products/test-telefon: innehåller testdata')));
});

rejects('publicering utan godkännare', /kräver approvedBy/, (c) => delete product(c).approvedBy);
rejects('okänd godkännare', /okänd godkännare/, (c) => (product(c).approvedBy = 'ingen'));
rejects('okänt varumärke', /okänt varumärke/, (c) => (product(c).brand = 'ingen'));
rejects('okänd kategori', /okänd kategori/, (c) => (product(c).category = 'ingen'));
rejects('specifikation utanför mallen', /specifikationsmall/, (c) => (product(c).specifications[0].key = 'x'));
rejects('dubbel specifikation', /flera gånger/, (c) => product(c).specifications.push(product(c).specifications[0]));
rejects('värde utan källa', /saknar källa/, (c) => (product(c).specifications[0].citations = []));
rejects('okänd källa', /okänd källa/, (c) => (product(c).specifications[0].citations[0].source = 'ingen'));
rejects('läcka som källa', /läckor/, (c) => (product(c).specifications[0].citations[0].source = 'test-lacka'));
rejects('dubbla varianter', /samma id/, (c) => product(c).variants.push(product(c).variants[0]));
rejects('pris för okänd variant', /okänd variant/, (c) => (c.prices.get(PRICE)!.variant = 'liten'));
rejects('pris utan variant', /variant saknas/, (c) => delete c.prices.get(PRICE)!.variant);
rejects('pris på en produkt utan varianter', /okänd variant/, (c) => (c.products.get('test-telefon')!.variants = []));
rejects('pris i fel mapp eller med fel datum', /ska ligga som/, (c) => (c.prices.get(PRICE)!.verifiedAt = '2026-09-30'));
rejects('pris från framtiden', /framtiden/, (c) => (c.prices.get(PRICE)!.verifiedAt = '2026-10-03'));
rejects('bedömning med fel filnamn', /ska ligga som/, (_, a) => (a.reviewDate = '2026-09-30'));
rejects('lastVerified före reviewDate', /lastVerified/, (_, a) => (a.lastVerified = '2026-09-30'));
rejects('okänd skribent', /okänd skribent/, (_, a) => (a.author = 'ingen'));
rejects('tillverkaren som oberoende källa', /kan inte vara en oberoende/, (_, a) => {
	const e = camera(a).evidence[0];
	assert(e.type !== 'own_test');
	e.citation.source = 'test-tillverkare';
});
rejects('butiken som oberoende källa', /kan inte vara en oberoende/, (_, a) => {
	const e = camera(a).evidence[0];
	assert(e.type !== 'own_test');
	e.citation.source = 'test-butik';
});
rejects('underlagstyp som motsäger källhänvisningen', /stämmer inte med källhänvisningen/, (_, a) => {
	const e = camera(a).evidence[0];
	assert(e.type !== 'own_test');
	e.citation.evidenceType = 'manufacturer';
});
rejects('källa kontrollerad efter bedömningen', /kontrollerad efter/, (_, a) => {
	const e = camera(a).evidence[0];
	assert(e.type !== 'own_test');
	e.citation.checkedAt = '2026-10-02';
});
rejects('okänd testare', /okänd testare/, (_, a) => {
	camera(a).evidence = [{ type: 'own_test', reference: 't', tester: 'ingen', period: 'p', method: 'm', measurements: [] }];
});
rejects('fel testtyp', /testingType är full/, (_, a) => (a.testingType = 'full'));
rejects('fel totalbetyg (ERS-kärnan)', /stämmer inte med beräknat/, (_, a) => (a.total = 9));
rejects('saknad prisnotering', /finns inte/, (_, a) => (a.priceRef = 'test-telefon/x'));
rejects('pris för gammalt redan vid bedömningen', /inte giltigt på bedömningsdagen/, (c) => {
	c.prices.get(PRICE)!.verifiedAt = '2026-08-01';
});
rejects('publicerad bedömning av utkastprodukt', /inte publicerad/, (c) => (product(c).status = 'draft'));
rejects('recension av okänd produkt', /reviews.*okänd produkt/, (c) => (c.reviews.get('test-telefon')!.product = 'ingen'));
rejects('publicerat innehåll utan datum', /publishedAt/, (c) => delete c.reviews.get('test-telefon')!.publishedAt);
rejects('jämförelse med dubblett', /två gånger/, (c) => {
	c.comparisons.get('test-telefon-vs-test-telefon-2')!.products = ['test-telefon', 'test-telefon'];
});
rejects('jämförelse med fel filnamn', /filen ska heta/, (c) => {
	c.comparisons.set('b-vs-a', c.comparisons.get('test-telefon-vs-test-telefon-2')!);
});
rejects('guide med produkt från annan kategori', /tillhöra kategorin/, (c) => {
	c.categories.set('datorer', { name: 'D', specTemplate: [] });
	c.guides.get('test-guide')!.category = 'datorer';
});

test('konfidensen stoppar aldrig bygget och höjs aldrig, men koden varnar', () => {
	const catalog = fictionalCatalog();
	const a = catalog.assessments.get(ASSESSMENT)!;
	a.confidence.level = 'High';
	const one = run(catalog);
	assert.deepEqual(one.errors, []);
	assert.match(one.warnings.join(), /High utan fullständigt eget test/);

	// En andra oberoende källa tystar inte varningen.
	const e = camera(a).evidence[0];
	assert(e.type !== 'own_test');
	camera(a).evidence.push({ type: 'independent', citation: { ...e.citation, source: 'test-labb-2' } });
	assert.match(run(catalog).warnings.join(), /High utan fullständigt eget test/);
	assert.equal(a.confidence.level, 'High');

	a.confidence.level = 'Low';
	assert.deepEqual(run(catalog).warnings, []);
});

const manufacturerOnly = (a: AssessmentRecord, id: 'software' | 'build' | 'value') => {
	const area = a.areas[id];
	assert(area.status === 'assessed');
	const e = camera(a).evidence[0];
	assert(e.type !== 'own_test');
	area.evidence = [
		{ type: 'manufacturer', citation: { ...e.citation, source: 'test-tillverkare', evidenceType: 'manufacturer', url: 'https://example.com/spec' } },
	];
};

for (const id of ['software', 'build'] as const) {
	rejects(`${id}: enbart tillverkarens uppgifter`, new RegExp(`${id}: tillverkarens uppgifter räcker inte`), (_, a) => manufacturerOnly(a, id));
}

test('prisvärdhet får bedömas på research med tillverkarens specifikation som produktunderlag', () => {
	const catalog = fictionalCatalog();
	manufacturerOnly(catalog.assessments.get(ASSESSMENT)!, 'value');
	assert.deepEqual(run(catalog).errors, []);
});

const valueEvidence = (a: AssessmentRecord, change: { source?: string; url?: string }) => {
	const value = a.areas.value;
	assert(value.status === 'assessed');
	const e = value.evidence[0];
	assert(e.type !== 'own_test');
	Object.assign(e.citation, change);
};

rejects('prisvärdhet med en annan sida hos priskällan som underlag', /annan källa än priskällan/, (_, a) => {
	valueEvidence(a, { url: 'https://butik.example.com/produktsida' });
});
rejects('prisvärdhet med bara en annan butik som underlag', /annan källa än priskällan/, (_, a) => {
	const value = a.areas.value;
	assert(value.status === 'assessed');
	const e = value.evidence[0];
	assert(e.type !== 'own_test');
	// Tillverkartyp för att inte fastna på regeln om oberoende; källan är en butik.
	value.evidence = [{ type: 'manufacturer', citation: { ...e.citation, source: 'test-butik', evidenceType: 'manufacturer' } }];
});
rejects('fel prisklass', /hör till prisklassen under-3000/, (_, a) => {
	assert(a.areas.value.status === 'assessed');
	a.areas.value.priceClass = 'from-10000';
});

test('ett utgånget pris stoppar inte bygget, men ger påminnelse från dag 50', () => {
	assert.deepEqual(run(fictionalCatalog(), '2026-11-19').warnings, []);
	assert.match(run(fictionalCatalog(), '2026-11-20').warnings.join(), /gäller till 2026-11-30/);
	assert.deepEqual(run(fictionalCatalog(), '2027-03-01').errors, []);
});

const value = (a: AssessmentRecord) => {
	assert(a.areas.value.status === 'assessed');
	return a.areas.value;
};

rejects('okänd granskare av konkurrent', /okänd granskare/, (_, a) => (value(a).competitors[0].verifiedBy = 'ingen'));
rejects('för gammal kontroll av konkurrentens prisklass', /gällde inte på bedömningsdagen/, (_, a) => {
	value(a).competitors[0].verifiedAt = '2026-08-01';
});
rejects('kontroll gjord efter bedömningen', /gällde inte på bedömningsdagen/, (_, a) => {
	value(a).competitors[0].verifiedAt = '2026-10-02';
});
rejects('produkten som egen konkurrent', /egen konkurrent/, (_, a) => {
	const c = value(a).competitors[0];
	c.name = 'PÅHITTAD telefon A';
	value(a).motivation += ` ${c.name}`;
});
rejects('produkten som egen konkurrent, angiven med märket', /egen konkurrent/, (c, a) => {
	const competitor = value(a).competitors[0];
	competitor.name = `${c.brands.get('test')!.name} ${product(c).name}`;
	value(a).motivation += ` ${competitor.name}`;
});
rejects('produkten som egen konkurrent, med andra versaler och bindestreck', /egen konkurrent/, (c, a) => {
	const competitor = value(a).competitors[0];
	competitor.name = product(c).name.toUpperCase().replaceAll(' ', '-');
	value(a).motivation += ` ${competitor.name}`;
});
rejects('saknad bildfil', /bildfilen .* finns inte/, (c) => {
	product(c).image = { src: '/media/produkter/saknas.png', alt: 'a', rights: { holder: 'h', basis: 'b' } };
});
