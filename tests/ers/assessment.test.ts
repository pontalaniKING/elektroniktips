import assert from 'node:assert/strict';
import { test } from 'node:test';
import { currentResult, validateAssessment } from '../../src/lib/ers/assessment.ts';
import { priceClass } from '../../src/lib/ers/price.ts';
import { smartphone10 } from '../../src/lib/ers/models/smartphone-1.0.ts';
import type { AreaId, Assessment, Competitor, Evidence } from '../../src/lib/ers/types.ts';
import { exampleScores, fictionalAssessment } from './fixtures.ts';

const TODAY = '2026-10-02';
const errors = (a: Assessment) => validateAssessment(smartphone10, a, TODAY);

function withEvidence(id: AreaId, evidence: Evidence[]) {
	const assessment = fictionalAssessment();
	const area = assessment.areas[id]!;
	assert(area.status === 'assessed');
	area.evidence = evidence;
	return assessment;
}

test('den påhittade exempelbedömningen är giltig', () => {
	assert.deepEqual(errors(fictionalAssessment()), []);
});

test('enbart tillverkaruppgifter räcker inte för något av områdena 1–7', () => {
	const maker: Evidence = { type: 'manufacturer', reference: 'https://example.com/spec' };
	for (const id of ['camera', 'battery', 'display', 'performance', 'software', 'build', 'usability'] as const) {
		assert.match(errors(withEvidence(id, [maker])).join(), /räcker inte/, id);
		// Tillsammans med ett oberoende test går det bra.
		const both: Evidence[] = [maker, { type: 'independent', reference: 'https://example.com/test' }];
		assert.deepEqual(errors(withEvidence(id, both)), [], id);
	}
});

test('saknat underlag, ofullständigt eget test och saknad motivering stoppas', () => {
	assert.match(errors(withEvidence('software', [])).join(), /underlag saknas/);
	const own = { type: 'own_test', reference: 'test-1', tester: 'T', period: '', method: 'M' } as const;
	assert.match(errors(withEvidence('camera', [own])).join(), /testperiod/);
	assert.deepEqual(errors(withEvidence('camera', [{ ...own, period: 'P' }])), []);

	const assessment = fictionalAssessment();
	const area = assessment.areas.build!;
	assert(area.status === 'assessed');
	area.motivation = ' ';
	assert.match(errors(assessment).join(), /motivering saknas/);
});

test('delbetyg utanför intervallet stoppas', () => {
	for (const bad of [0.9, 10.5]) {
		const assessment = fictionalAssessment();
		const area = assessment.areas.camera!;
		assert(area.status === 'assessed');
		area.score = bad;
		assert.match(errors(assessment).join(), /1,0–10,0/);
	}
});

test('fel totalbetyg och fel modellversion stoppas', () => {
	assert.match(errors({ ...fictionalAssessment(), total: 7.8 }).join(), /stämmer inte/);
	assert.match(errors({ ...fictionalAssessment(), total: undefined }).join(), /stämmer inte/);
	assert.match(errors({ ...fictionalAssessment(), ratingVersion: 'ERS-2.0' }).join(), /ERS-2.0/);
});

test('ej utvärderat område är giltigt utan totalbetyg, men inte med', () => {
	const assessment = fictionalAssessment();
	assessment.areas.usability = { status: 'not_evaluated' };
	assert.match(errors(assessment).join(), /får inte sättas/);
	delete assessment.total;
	assert.deepEqual(errors(assessment), []);
	const result = currentResult(smartphone10, assessment, TODAY);
	assert.equal(result.total, null);
	assert.deepEqual(result.missing, ['usability']);

	delete assessment.areas.usability; // utelämnat är inte samma sak som markerat
	assert.match(errors(assessment).join(), /usability: saknas/);
});

test('prisvärdhet utan prisnotering stoppas', () => {
	assert.match(errors({ ...fictionalAssessment(), price: undefined }).join(), /prisnotering/);
});

test('användarvänlighet godtar ett oberoende test eller ett eget dokumenterat test', () => {
	const independent: Evidence = { type: 'independent', reference: 'https://example.com/test' };
	const own: Evidence = { type: 'own_test', reference: 'test-1', tester: 'T', period: 'P', method: 'M' };
	assert.deepEqual(errors(withEvidence('usability', [independent])), []);
	assert.deepEqual(errors(withEvidence('usability', [own])), []);
});

test('priset ensamt räcker aldrig för prisvärdhet', () => {
	const priceUrl = fictionalAssessment().price!.url;
	// Giltigt pris men inget underlag alls.
	assert.match(errors(withEvidence('value', [])).join(), /value: underlag saknas/);
	// Prisets egen källa uppgiven som underlag, även i lätt ändrad form.
	for (const reference of [priceUrl, `${priceUrl}/`, `${priceUrl}#pris`]) {
		assert.match(errors(withEvidence('value', [{ type: 'independent', reference }])).join(), /priset ensamt/, reference);
	}
	// Priskällan tillsammans med underlag om produkten godtas.
	const both: Evidence[] = [
		{ type: 'independent', reference: priceUrl },
		{ type: 'independent', reference: 'https://example.com/test' },
	];
	assert.deepEqual(errors(withEvidence('value', both)), []);
});

/** Sant om `reference` räknas som prisets egen sida när priset hämtats från `priceUrl`. */
function isPricePage(priceUrl: string, reference: string): boolean {
	const assessment = withEvidence('value', [{ type: 'independent', reference }]);
	assessment.price!.url = priceUrl;
	// Https-kravet på källorna prövas för sig; här gäller det bara om sidan är prisets egen.
	const found = errors(assessment).filter((e) => !e.includes('https'));
	assert(found.every((e) => e.includes('priset ensamt')), found.join());
	return found.length > 0;
}

test('varianter av prisets adress räknas inte som en separat produktkälla', () => {
	const price = 'https://example.com/pris';
	const variants = [
		'https://example.com/pris',
		'https://example.com/pris/',
		'https://example.com/pris#pris',
		'https://example.com/pris?ref=123',
		'https://example.com/pris/?ref=123#pris',
		'https://example.com/pris?utm_source=x&utm_medium=y&gclid=1&fbclid=2',
		'https://example.com/pris?REF=123&UTM_Campaign=z',
		'https://example.com/pris?',
		'http://example.com/pris',
		'https://www.example.com/pris',
		'HTTPS://EXAMPLE.COM:443/pris',
		'  https://example.com./pris  ',
	];
	for (const reference of variants) assert(isPricePage(price, reference), reference);
	// Även när det är prisadressen som har tilläggen.
	assert(isPricePage(`${price}?ref=123`, price));
	// Meningsfulla parametrar: ordning och spårning spelar ingen roll.
	assert(isPricePage(`${price}?id=1&farg=svart`, `${price}/?farg=svart&ref=9&id=1`));
});

test('olika sidor slås inte ihop', () => {
	const price = 'https://example.com/pris';
	const others = [
		'https://example.com/test',
		'https://example.com/pris/test',
		'https://example.com/pris-test',
		'https://example.com/Pris',
		'https://example.com/pris?id=123',
		'https://example.com/pris?reference=123',
		'https://test.example.com/pris',
		'https://example.org/pris',
		'https://example.com:8080/pris',
		'test-1',
	];
	for (const reference of others) assert(!isPricePage(price, reference), reference);
	assert(!isPricePage(`${price}?id=1`, `${price}?id=2`));
	assert(!isPricePage(`${price}?id=1`, price));
	assert(!isPricePage(`${price}?id=a`, `${price}?id=A`));
});

test('underlag utan giltigt pris ger inget prisvärdhetsbetyg', () => {
	assert.match(errors({ ...fictionalAssessment(), price: undefined }).join(), /prisnotering/);
	const result = currentResult(smartphone10, fictionalAssessment(), '2026-12-01');
	assert.deepEqual(result.areas.value, { state: 'expired' });
});

test('dag 60 visas allt, dag 61 försvinner bara prisvärdhet och totalbetyg', () => {
	const assessment = fictionalAssessment(); // pris verifierat 2026-10-01
	const stored = structuredClone(assessment);

	const day60 = currentResult(smartphone10, assessment, '2026-11-30');
	assert.equal(day60.total, 7.7);
	assert.deepEqual(day60.areas.value, { state: 'assessed', score: 6 });

	const day61 = currentResult(smartphone10, assessment, '2026-12-01');
	assert.equal(day61.total, null);
	assert.equal(day61.label, null);
	assert.deepEqual(day61.areas.value, { state: 'expired' });
	assert.deepEqual(day61.missing, ['value']);
	for (const [id, score] of Object.entries(exampleScores).filter(([id]) => id !== 'value')) {
		assert.deepEqual(day61.areas[id as AreaId], { state: 'assessed', score }, id);
	}

	// Ett utgånget pris är historik, inte ett fel, och den sparade bedömningen är orörd.
	assert.deepEqual(validateAssessment(smartphone10, assessment, '2027-06-01'), []);
	assert.deepEqual(assessment, stored);
});

test('framtida verifieringsdatum stoppar bedömningen', () => {
	assert.match(validateAssessment(smartphone10, fictionalAssessment(), '2026-09-30').join(), /framtiden/);
	assert.throws(() => currentResult(smartphone10, fictionalAssessment(), '2026-09-30'), /framtiden/);
});

function withArea(id: AreaId, change: object) {
	const assessment = fictionalAssessment();
	Object.assign(assessment.areas[id]!, change);
	return assessment;
}

test('mjukvarans uppdateringslöfte motiveras separat', () => {
	assert.match(errors(withArea('software', { updatePromise: ' ' })).join(), /uppdateringslöftet/);
});

const rival = (name: string, change: Partial<Competitor> = {}): Competitor => ({
	name,
	priceClass: 'under-3000',
	verifiedBy: 'T',
	verifiedAt: '2026-10-01',
	...change,
});
const rivals = (second: Competitor) => errors(withArea('value', { competitors: [rival('Rival Ett'), second] })).join();

test('prisvärdhet kräver namngivna konkurrenter i motiveringen', () => {
	assert.match(errors(withArea('value', { competitors: [rival('Rival Ett')] })).join(), /minst 2/);
	assert.match(rivals(rival('rival ett')), /minst 2/);
	assert.match(rivals(rival(' ')), /saknar namn/);
	assert.match(rivals(rival('Rival Tre')), /Rival Tre namnges inte/);
});

test('varje konkurrents prisklass måste vara redaktionellt verifierad och samma som produktens', () => {
	assert.equal(rivals(rival('Rival Två')), '');
	for (const change of [{ verifiedBy: '' }, { verifiedAt: '' }, { verifiedAt: '2026-10-03' }]) {
		assert.match(rivals(rival('Rival Två', change)), /inte redaktionellt verifierad/, JSON.stringify(change));
	}
	assert.match(rivals(rival('Rival Två', { priceClass: '3000-5999' })), /Rival Två har prisklassen 3000-5999/);
});

test('priceClass måste motsvara priset i noteringen, vid samtliga gränser', () => {
	const ids = ['under-3000', '3000-5999', '6000-9999', 'from-10000'];
	const cases: [number, string][] = [
		[2999, 'under-3000'],
		[2999.99, 'under-3000'],
		[3000, '3000-5999'],
		[5999, '3000-5999'],
		[5999.99, '3000-5999'],
		[6000, '6000-9999'],
		[9999, '6000-9999'],
		[9999.99, '6000-9999'],
		[10000, 'from-10000'],
	];
	for (const [amount, expected] of cases) {
		assert.equal(priceClass(smartphone10, amount), expected, String(amount));
		for (const stated of ids) {
			const assessment = withArea('value', {
				priceClass: stated,
				competitors: [rival('Rival Ett', { priceClass: stated }), rival('Rival Två', { priceClass: stated })],
			});
			assessment.price!.amount = amount;
			if (stated === expected) assert.deepEqual(errors(assessment), [], `${amount} ${stated}`);
			else assert.match(errors(assessment).join(), /hör till prisklassen/, `${amount} ${stated}`);
		}
	}
});

test('prisvärdhet kräver att minst fyra övriga områden är bedömda', () => {
	const withoutAreas = (ids: AreaId[]) => {
		const assessment = fictionalAssessment();
		for (const id of ids) assessment.areas[id] = { status: 'not_evaluated' };
		delete assessment.total;
		return errors(assessment);
	};
	assert.deepEqual(withoutAreas(['camera', 'battery', 'display']), []);
	assert.match(withoutAreas(['camera', 'battery', 'display', 'build']).join(), /minst 4/);
});
