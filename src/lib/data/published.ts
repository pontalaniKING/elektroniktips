// Den enda vägen för sidor att läsa produktdata: utkast, avpublicerat och allt som hänger
// på dem tas bort. Källfilerna och historiken finns kvar.
import { formatDate } from '../../i18n/index.ts';
import type { AssessmentRecord, Catalog, VersionedKind } from './types.ts';
import { isWithdrawn } from './withdrawals.ts';

const only = <T>(map: Map<string, T>, keep: (value: T, id: string) => boolean) =>
	new Map([...map].filter(([id, value]) => keep(value, id)));

export function publicCatalog(catalog: Catalog): Catalog {
	const isLive = (kind: VersionedKind) => (item: { status: string }, id: string) =>
		item.status === 'published' && !isWithdrawn(catalog, kind, id);
	const products = only(catalog.products, isLive('products'));
	const visible = (...ids: string[]) => ids.every((id) => products.has(id));

	const published = only(catalog.assessments, (a) => a.status === 'published' && visible(a.product));
	/** Avpubliceras den senaste bedömningen får en äldre inte ta dess plats. */
	const latestWithdrawn = (product: string) => {
		const latest = [...published]
			.filter(([, a]) => a.product === product)
			.sort(([, a], [, b]) => a.reviewDate.localeCompare(b.reviewDate))
			.at(-1);
		return !!latest && isWithdrawn(catalog, 'assessments', latest[0]);
	};
	const assessments = only(
		published,
		(a, id) => !isWithdrawn(catalog, 'assessments', id) && !latestWithdrawn(a.product),
	);

	const reviews = only(catalog.reviews, (r, id) => isLive('reviews')(r, id) && visible(r.product));
	const comparisons = only(catalog.comparisons, (c, id) => isLive('comparisons')(c, id) && visible(...c.products));
	const guides = only(
		catalog.guides,
		(g, id) => isLive('guides')(g, id) && visible(...g.picks.map((p) => p.product)),
	);
	const shown = { products, reviews, comparisons, guides };
	return {
		...catalog,
		...shown,
		assessments,
		prices: only(catalog.prices, (p, id) => visible(p.product) && !isWithdrawn(catalog, 'prices', id)),
		history: only(catalog.history, (r) => shown[r.kind].has(r.item)),
		withdrawals: new Map(), // anledningar och godkännare är interna
	};
}

/** Alla publika bedömningar för en produkt, äldst först. */
export function assessmentHistory(catalog: Catalog, productId: string): AssessmentRecord[] {
	return [...publicCatalog(catalog).assessments.values()]
		.filter((a) => a.product === productId)
		.sort((a, b) => a.reviewDate.localeCompare(b.reviewDate));
}

/** Den bedömning som gäller: den senast publicerade. Alla sidor ska använda denna. */
export const getCurrentAssessment = (catalog: Catalog, productId: string) =>
	assessmentHistory(catalog, productId).at(-1);

/** Visas tillsammans med varje betyg: datum, version och vad betyget jämförts med. */
export const assessmentNotice = (record: AssessmentRecord) =>
	`Bedömd ${formatDate(new Date(record.reviewDate))} enligt ${record.ratingVersion}, jämfört med ` +
	'den svenska mobilmarknaden vid bedömningstillfället. Betyg från olika år är inte nödvändigtvis direkt jämförbara.';
