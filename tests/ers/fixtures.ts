// PÅHITTADE testvärden. Ingen riktig produkt, butik, källa eller bedömning.
import assert from 'node:assert/strict';
import type { Assessment, AreaId } from '../../src/lib/ers/types.ts';

/** Det angivna räkneexemplet: ska ge 7,7. */
export const exampleScores: Record<AreaId, number> = {
	camera: 8,
	battery: 7,
	display: 9,
	performance: 8,
	software: 8,
	build: 7,
	usability: 8,
	value: 6,
};

export function fictionalAssessment(): Assessment {
	const areas: Assessment['areas'] = {};
	for (const [id, score] of Object.entries(exampleScores)) {
		areas[id as AreaId] = {
			status: 'assessed',
			score,
			motivation: 'PÅHITTAD motivering',
			evidence: [{ type: 'independent', reference: 'https://example.com/test' }],
		};
	}
	const software = areas.software!;
	const value = areas.value!;
	assert(software.status === 'assessed' && value.status === 'assessed');
	software.updatePromise = 'Påhittat löfte';
	value.motivation = 'PÅHITTAD jämförelse med Rival Ett och Rival Två';
	value.competitors = ['Rival Ett', 'Rival Två'].map((name) => ({
		name,
		priceClass: 'under-3000' as const,
		verifiedBy: 'test-person',
		verifiedAt: '2026-10-01',
	}));
	value.priceClass = 'under-3000';
	return {
		ratingVersion: 'ERS-1.0',
		areas,
		total: 7.7,
		price: {
			amount: 1,
			currency: 'SEK',
			retailer: 'PÅHITTAD butik',
			market: 'SE',
			url: 'https://example.com/pris',
			verifiedAt: '2026-10-01',
		},
	};
}
