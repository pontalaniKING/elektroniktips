// PÅHITTADE testdata. Får aldrig kopieras till src/content/ – kontrollen stoppar det.
import assert from 'node:assert/strict';
import type { AssessmentRecord, Catalog } from '../../src/lib/data/types.ts';

export const TODAY = '2026-10-02';
const approved = { status: 'published', approvedBy: 'test-person' } as const;
const base = { locale: 'sv', ...approved } as const;
const editorial = {
	...base,
	title: 'PÅHITTAD rubrik',
	description: 'PÅHITTAD beskrivning',
	author: 'test-person',
	publishedAt: '2026-10-01',
};

const citation = (source: string, evidenceType: 'manufacturer' | 'independent') => ({
	source,
	title: 'PÅHITTAD källa',
	url: `https://example.com/${source}`,
	checkedAt: '2026-10-01',
	evidenceType,
});

function assessment(): AssessmentRecord {
	const scores = { camera: 8, battery: 7, display: 9, performance: 8, software: 8, build: 7, usability: 8, value: 6 };
	const areas = Object.fromEntries(
		Object.entries(scores).map(([id, score]) => [
			id,
			{
				status: 'assessed',
				score,
				motivation: `PÅHITTAD motivering för ${id}`,
				evidence: [{ type: 'independent', citation: citation('test-labb', 'independent') }],
			},
		]),
	) as AssessmentRecord['areas'];
	const { software, value } = areas;
	assert(software.status === 'assessed' && value.status === 'assessed');
	software.updatePromise = 'PÅHITTAT löfte';
	value.motivation = 'PÅHITTAD jämförelse med Rival Ett och Rival Två';
	value.competitors = ['Rival Ett', 'Rival Två'].map((name) => ({
		name,
		priceClass: 'under-3000' as const,
		verifiedBy: 'test-person',
		verifiedAt: '2026-10-01',
	}));
	value.priceClass = 'under-3000';
	return {
		...approved,
		product: 'test-telefon',
		ratingVersion: 'ERS-1.0',
		market: 'SE',
		testingType: 'research',
		reviewDate: '2026-10-01',
		lastVerified: '2026-10-01',
		author: 'test-person',
		confidence: { level: 'Medium', reason: 'PÅHITTAD' },
		areas,
		total: 7.7,
		priceRef: 'test-telefon/2026-10-01-test-butik',
	};
}

/** En komplett och giltig katalog. Varje anrop ger en ny kopia. */
export function fictionalCatalog(): Catalog {
	const product = (name: string, model: string) => ({
		...base,
		name,
		model,
		brand: 'test',
		category: 'mobiler',
		specifications: [{ key: 'weight', value: 1, citations: [citation('test-tillverkare', 'manufacturer')] }],
		variants: [{ id: 'stor', name: 'Stor', specifications: [] }],
	});
	const source = (publisher: string, type: 'manufacturer' | 'test_lab' | 'leak' | 'retailer') => ({
		publisher,
		homepage: 'https://example.com/',
		type,
	});
	return {
		authors: new Map([
			['test-person', { locale: 'sv', name: 'PÅHITTAD Person', role: 'Test', expertise: [], bio: 'PÅHITTAD' }],
		]),
		sources: new Map([
			['test-tillverkare', source('PÅHITTAD tillverkare', 'manufacturer')],
			['test-labb', source('PÅHITTAT labb', 'test_lab')],
			['test-labb-2', source('PÅHITTAT labb 2', 'test_lab')],
			['test-lacka', source('PÅHITTAD läcka', 'leak')],
			['test-butik', source('PÅHITTAD butik', 'retailer')],
		]),
		brands: new Map([['test', { name: 'PÅHITTAT märke' }]]),
		categories: new Map([
			['mobiler', { name: 'Mobiltelefoner', ersVersion: 'ERS-1.0', specTemplate: [{ key: 'weight', label: 'Vikt' }] }],
		]),
		products: new Map([
			['test-telefon', product('PÅHITTAD telefon A', 'Telefon')],
			['test-telefon-2', product('PÅHITTAD telefon B', 'Telefon 2')],
		]),
		history: new Map(),
		withdrawals: new Map(),
		images: new Map(),
		imageSizes: new Map(),
		prices: new Map([
			[
				'test-telefon/2026-10-01-test-butik',
				{
					product: 'test-telefon',
					variant: 'stor',
					amount: 1,
					currency: 'SEK',
					retailer: 'PÅHITTAD butik',
					market: 'SE',
					url: 'https://butik.example.com/pris',
					verifiedAt: '2026-10-01',
				},
			],
		]),
		assessments: new Map([['test-telefon/2026-10-01', assessment()]]),
		reviews: new Map([
			[
				'test-telefon',
				{ ...editorial, product: 'test-telefon', verdict: 'V', pros: ['P'], cons: ['C'], bestFor: ['B'], notFor: ['N'] },
			],
		]),
		comparisons: new Map([
			['test-telefon-vs-test-telefon-2', { ...editorial, products: ['test-telefon', 'test-telefon-2'] }],
		]),
		guides: new Map([
			['test-guide', { ...editorial, category: 'mobiler', picks: [{ product: 'test-telefon', reason: 'R' }] }],
		]),
	};
}
