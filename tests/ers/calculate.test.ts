import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculateErs, gradeLabel, roundScore, validateModel } from '../../src/lib/ers/calculate.ts';
import { smartphone10 } from '../../src/lib/ers/models/smartphone-1.0.ts';
import type { AreaId, ErsModel } from '../../src/lib/ers/types.ts';
import { exampleScores } from './fixtures.ts';

const all = (score: number) =>
	Object.fromEntries(smartphone10.areas.map((a) => [a.id, score])) as Record<AreaId, number>;

test('modellen har de åtta fastställda vikterna, totalt 100 %', () => {
	assert.deepEqual(
		smartphone10.areas.map((a) => [a.id, a.weight]),
		[
			['camera', 15],
			['battery', 15],
			['display', 15],
			['performance', 15],
			['software', 15],
			['build', 10],
			['usability', 5],
			['value', 10],
		],
	);
	assert.deepEqual(validateModel(smartphone10), []);
	assert.throws(() => Object.assign(smartphone10.areas[0], { weight: 50 }), TypeError);
});

test('räkneexemplet ger 7,7 (Bra)', () => {
	const result = calculateErs(smartphone10, exampleScores);
	assert.equal(result.exact, 7.7);
	assert.equal(result.total, 7.7);
	assert.equal(result.label, 'Bra');
});

test('felaktiga vikter stoppas', () => {
	const withFirstWeight = (weight: number): ErsModel => ({
		...smartphone10,
		areas: smartphone10.areas.map((a, i) => (i === 0 ? { ...a, weight } : a)),
	});
	for (const weight of [14, 16, 0, -15, 15.5]) {
		const model = withFirstWeight(weight);
		assert.notDeepEqual(validateModel(model), [], `vikt ${weight}`);
		assert.throws(() => calculateErs(model, exampleScores), `vikt ${weight}`);
	}
	const duplicate = { ...smartphone10, areas: [...smartphone10.areas, smartphone10.areas[0]] };
	assert.notDeepEqual(validateModel(duplicate), []);
});

test('betyg utanför 1,0–10,0 eller med fel form stoppas', () => {
	for (const bad of [0, 0.99, 10.01, 11, -1, Number.NaN, Infinity, 7.123, '8' as unknown as number]) {
		assert.throws(
			() => calculateErs(smartphone10, { ...exampleScores, camera: bad }),
			RangeError,
			String(bad),
		);
	}
	assert.equal(calculateErs(smartphone10, all(1)).total, 1);
	assert.equal(calculateErs(smartphone10, all(10)).total, 10);
});

test('okänt område stoppas', () => {
	assert.throws(() => calculateErs(smartphone10, { ...exampleScores, camra: 8 } as never), /Okänt område/);
});

test('saknat område ger inget totalbetyg, för vart och ett av de åtta', () => {
	for (const { id } of smartphone10.areas) {
		for (const scores of [{ ...exampleScores, [id]: null }, { ...exampleScores, [id]: undefined }]) {
			assert.deepEqual(calculateErs(smartphone10, scores), {
				total: null,
				exact: null,
				label: null,
				missing: [id],
			});
		}
	}
});

test('bara totalen avrundas, halva uppåt', () => {
	// 7,70 + 0,15 × 0,33 = 7,7495 → 7,7. Avrundade delbetyg hade gett ett annat underlag.
	assert.equal(calculateErs(smartphone10, { ...exampleScores, camera: 8.33 }).total, 7.7);
	// Exakt 7,75 ska bli 7,8.
	const half = calculateErs(smartphone10, { ...exampleScores, usability: 9 });
	assert.equal(half.exact, 7.75);
	assert.equal(half.total, 7.8);
	assert.equal(roundScore(7.95), 8);
	assert.equal(roundScore(7.94), 7.9);
});

test('etiketter vid alla gränser', () => {
	const cases: [number, string][] = [
		[1, 'Mycket svag'],
		[2.9, 'Mycket svag'],
		[3, 'Svag'],
		[4.9, 'Svag'],
		[5, 'Genomsnittlig'],
		[5.9, 'Genomsnittlig'],
		[6, 'Godkänd'],
		[6.9, 'Godkänd'],
		[7, 'Bra'],
		[7.9, 'Bra'],
		[7.95, 'Mycket bra'],
		[8, 'Mycket bra'],
		[8.9, 'Mycket bra'],
		[9, 'Exceptionell'],
		[10, 'Exceptionell'],
	];
	for (const [score, label] of cases) assert.equal(gradeLabel(score), label, String(score));
	assert.throws(() => gradeLabel(10.1), RangeError);
});
