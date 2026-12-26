// Avgör vilka prisberoende värden som får visas ett visst datum. Den statiska sidan använder
// aldrig den här: datafilen till Workern byggs med den. Allt tveksamt ger null, det vill säga
// "Visas inte".
import { smartphone10 } from './ers/models/smartphone-1.0.ts';
import { currentResult } from './ers/assessment.ts';
import { gradeLabel } from './ers/calculate.ts';
import { priceStatus } from './ers/price.ts';
import { getCurrentAssessment, publicCatalog } from './data/published.ts';
import type { AssessmentRecord, Catalog } from './data/types.ts';
import { toErsAssessment } from './data/validate.ts';

export interface ValueSource {
	group: 'independent' | 'manufacturer' | 'authority';
	publisher: string;
	title: string;
	url: string;
	checkedAt: string;
}
export interface ValueTest {
	reference: string;
	tester: string;
	period: string;
	method: string;
}
export interface GatedValues {
	price: {
		amount: number;
		currency: string;
		variantId: string;
		variant: string;
		retailer: string;
		url: string;
		verifiedAt: string;
		/** Sista dagen priset får visas (svenskt datum). */
		validThrough: string;
	};
	value: { score: number; motivation: string; sources: ValueSource[]; tests: ValueTest[] } | null;
	total: { score: number; label: string } | null;
}

/** Motivering och underlag för prisvärdheten. Fälten plockas ett och ett, inget annat följer med. */
function valueDetails(live: Catalog, record: AssessmentRecord, score: number): NonNullable<GatedValues['value']> {
	const area = record.areas.value;
	if (area.status !== 'assessed') throw new Error('Prisvärdheten är inte bedömd.');
	const sources: ValueSource[] = [];
	const tests: ValueTest[] = [];
	for (const e of area.evidence) {
		if (e.type === 'own_test') {
			const { reference, period, method } = e;
			tests.push({ reference, tester: live.authors.get(e.tester)!.name, period, method });
		} else {
			const { source, evidenceType, title, url, checkedAt } = e.citation;
			sources.push({ group: evidenceType, publisher: live.sources.get(source)!.publisher, title, url, checkedAt });
		}
	}
	return { score, motivation: area.motivation, sources, tests };
}

export function gatedValues(catalog: Catalog, productId: string, today: string): GatedValues | null {
	try {
		const live = publicCatalog(catalog);
		const record = getCurrentAssessment(live, productId);
		const price = record?.priceRef ? live.prices.get(record.priceRef) : undefined;
		if (!record || !price || price.product !== productId) return null;
		const status = priceStatus(price.verifiedAt, today);
		if (status.state !== 'current') return null;
		// Ett pris utan känd variant kan läsas som att det gäller alla varianter. Då visas inget.
		const variant = live.products.get(productId)?.variants.find((v) => v.id === price.variant);
		if (!variant) return null;

		const result = currentResult(smartphone10, toErsAssessment(record, live), today);
		const value = result.areas.value;
		const { amount, currency, retailer, url, verifiedAt } = price;
		return {
			price: { amount, currency, variantId: variant.id, variant: variant.name, retailer, url, verifiedAt, validThrough: status.validThrough },
			value: value?.state === 'assessed' ? valueDetails(live, record, value.score) : null,
			total: result.total === null ? null : { score: result.total, label: gradeLabel(result.total) },
		};
	} catch {
		return null;
	}
}
