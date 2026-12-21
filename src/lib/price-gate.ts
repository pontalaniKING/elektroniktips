// Avgör vilka prisberoende värden som får visas ett visst datum. Den statiska sidan använder
// aldrig den här: Workern i 2A-3b ska göra det. Allt tveksamt ger null, det vill säga "Visas inte".
import { smartphone10 } from './ers/models/smartphone-1.0.ts';
import { currentResult } from './ers/assessment.ts';
import { gradeLabel } from './ers/calculate.ts';
import { priceStatus } from './ers/price.ts';
import { getCurrentAssessment, publicCatalog } from './data/published.ts';
import type { Catalog } from './data/types.ts';
import { toErsAssessment } from './data/validate.ts';

export interface GatedValues {
	price: { amount: number; currency: string; retailer: string; url: string; verifiedAt: string };
	value: number | null;
	total: { score: number; label: string } | null;
}

export function gatedValues(catalog: Catalog, productId: string, today: string): GatedValues | null {
	try {
		const live = publicCatalog(catalog);
		const record = getCurrentAssessment(live, productId);
		const price = record?.priceRef ? live.prices.get(record.priceRef) : undefined;
		if (!record || !price || price.product !== productId) return null;
		if (priceStatus(price.verifiedAt, today).state !== 'current') return null;

		const result = currentResult(smartphone10, toErsAssessment(record, live), today);
		const value = result.areas.value;
		const { amount, currency, retailer, url, verifiedAt } = price;
		return {
			price: { amount, currency, retailer, url, verifiedAt },
			value: value?.state === 'assessed' ? value.score : null,
			total: result.total === null ? null : { score: result.total, label: gradeLabel(result.total) },
		};
	} catch {
		return null;
	}
}
