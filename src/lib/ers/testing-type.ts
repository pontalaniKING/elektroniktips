// Testtypen härleds ur underlaget – den kan inte påstås utan att egna tester finns.
import type { AreaId, Assessment } from './types.ts';

export type TestingType = 'full' | 'partial' | 'research';
export type AreaBasis = 'own_test' | 'external' | 'hybrid' | 'none';

/** Områden som måste ha egna dokumenterade tester för "fullständigt fysiskt testad". */
export const FULL_TEST_AREAS: readonly AreaId[] = ['camera', 'battery', 'display', 'performance', 'usability'];

export function areaBasis(assessment: Assessment, id: AreaId): AreaBasis {
	const area = assessment.areas[id];
	if (area?.status !== 'assessed' || area.evidence.length === 0) return 'none';
	const own = area.evidence.filter((e) => e.type === 'own_test').length;
	if (own === 0) return 'external';
	return own === area.evidence.length ? 'own_test' : 'hybrid';
}

export function testingType(assessment: Assessment): TestingType {
	const tested = (id: AreaId) => ['own_test', 'hybrid'].includes(areaBasis(assessment, id));
	if (FULL_TEST_AREAS.every(tested)) return 'full';
	return (Object.keys(assessment.areas) as AreaId[]).some(tested) ? 'partial' : 'research';
}
