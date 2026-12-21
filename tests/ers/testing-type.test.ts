import assert from 'node:assert/strict';
import { test } from 'node:test';
import { areaBasis, FULL_TEST_AREAS, testingType } from '../../src/lib/ers/testing-type.ts';
import type { AreaId, Evidence } from '../../src/lib/ers/types.ts';
import { fictionalAssessment } from './fixtures.ts';

const own: Evidence = { type: 'own_test', reference: 't', tester: 'T', period: 'P', method: 'M' };

function tested(ids: readonly AreaId[], keepExternal: AreaId[] = []) {
	const assessment = fictionalAssessment();
	for (const id of ids) {
		const area = assessment.areas[id]!;
		assert(area.status === 'assessed');
		area.evidence = keepExternal.includes(id) ? [...area.evidence, own] : [own];
	}
	return assessment;
}

test('utan egna tester är bedömningen researchbaserad', () => {
	assert.equal(testingType(fictionalAssessment()), 'research');
});

test('fullständig kräver egna tester av alla fem områden', () => {
	assert.equal(testingType(tested(FULL_TEST_AREAS)), 'full');
	for (const missing of FULL_TEST_AREAS) {
		assert.equal(testingType(tested(FULL_TEST_AREAS.filter((id) => id !== missing))), 'partial', missing);
	}
	assert.equal(testingType(tested(['build'])), 'partial');
});

test('underlaget anges per område, även hybrid', () => {
	const assessment = tested(['camera', 'display'], ['display']);
	assert.equal(areaBasis(assessment, 'camera'), 'own_test');
	assert.equal(areaBasis(assessment, 'display'), 'hybrid');
	assert.equal(areaBasis(assessment, 'battery'), 'external');
	assessment.areas.battery = { status: 'not_evaluated' };
	assert.equal(areaBasis(assessment, 'battery'), 'none');
});
