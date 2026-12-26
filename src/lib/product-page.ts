// Formar det en produktsida och produktlistan får visa. Lämnar aldrig ifrån sig pris,
// prisvärdhet, totalbetyg, interna anteckningar eller något om utkast.
import { smartphone10 } from './ers/models/smartphone-1.0.ts';
import { testingType, type TestingType } from './ers/testing-type.ts';
import { getCurrentAssessment, assessmentNotice, publicCatalog } from './data/published.ts';
import { productPath } from './data/slugs.ts';
import type { Catalog } from './data/types.ts';
import { toErsAssessment } from './data/validate.ts';
import { brandLabel, fullName } from './product-name.ts';

export const TESTING_LABELS: Record<TestingType, string> = {
	full: 'Fullständigt fysiskt testad',
	partial: 'Delvis fysiskt testad',
	research: 'Researchbaserad bedömning',
};
const SOURCE_TYPES: Record<string, string> = {
	official: 'Officiell källa',
	manufacturer: 'Tillverkare',
	authority: 'Myndighet',
	test_lab: 'Testlabb',
	media: 'Redaktion',
	retailer: 'Butik',
};
export const EVIDENCE_GROUPS = {
	independent: 'Oberoende tester',
	manufacturer: 'Tillverkarens uppgifter',
	authority: 'Myndigheter',
} as const;
type EvidenceType = keyof typeof EVIDENCE_GROUPS;
const CONFIDENCE = { High: 'Hög', Medium: 'Medel', Low: 'Låg' } as const;

export interface SourceEntry {
	number: number;
	group: EvidenceType;
	publisher: string;
	sourceType: string;
	title: string;
	url: string;
	checkedAt: string;
}
type Citation = { source: string; title: string; url: string; checkedAt: string; evidenceType: EvidenceType };

const testingTypeOf = (live: Catalog, id: string) => {
	const record = getCurrentAssessment(live, id);
	return record ? testingType(toErsAssessment(record, live)) : undefined;
};

/** Det enda om bilden som når sidan. Av rättighetsuppgifterna följer bara angivelsen med. */
const publicImage = ({ image }: NonNullable<ReturnType<Catalog['products']['get']>>) =>
	image && { src: image.src, alt: image.alt, credit: image.rights.credit };

const card = (live: Catalog, id: string) => {
	const product = live.products.get(id)!;
	const type = testingTypeOf(live, id);
	return {
		url: productPath(id),
		brand: brandLabel(live.brands.get(product.brand)!.name, product.name),
		name: product.name,
		fullName: fullName(live.brands.get(product.brand)!.name, product.name),
		image: publicImage(product),
		testing: type ? TESTING_LABELS[type] : 'Ännu inte bedömd',
	};
};

export function productList(catalog: Catalog) {
	const live = publicCatalog(catalog);
	return [...live.products.keys()].map((id) => card(live, id)).sort((a, b) => a.fullName.localeCompare(b.fullName, 'sv'));
}

/** Null för utkast, avpublicerade och okända produkter. */
export function productView(catalog: Catalog, id: string) {
	const live = publicCatalog(catalog);
	const product = live.products.get(id);
	if (!product) return null;

	const sources = new Map<string, SourceEntry>();
	const cite = (c: Citation) => {
		const key = [c.source, c.url, c.checkedAt, c.evidenceType].join('|');
		if (!sources.has(key)) {
			const source = live.sources.get(c.source)!;
			sources.set(key, {
				number: sources.size + 1,
				group: c.evidenceType,
				publisher: source.publisher,
				sourceType: SOURCE_TYPES[source.type],
				title: c.title,
				url: c.url,
				checkedAt: c.checkedAt,
			});
		}
		return sources.get(key)!.number;
	};

	const sorted = (refs: number[]) => [...new Set(refs)].sort((a, b) => a - b);

	const template = live.categories.get(product.category)!.specTemplate;
	const specs = (list: typeof product.specifications, fields: typeof template) =>
		fields.map((field) => {
			const spec = list.find((s) => s.key === field.key);
			const value = spec?.value ?? null;
			return {
					key: field.key,
					label: field.label,
					value:
						value === null
							? null
							: typeof value === 'boolean'
								? value ? 'Ja' : 'Nej'
								: `${typeof value === 'number' ? value.toLocaleString('sv-SE') : value}${field.unit ? ` ${field.unit}` : ''}`,
					refs: value === null ? [] : sorted(spec!.citations.map(cite)),
			};
		});

	// Det som skiljer varianterna åt visas bara under varianterna. Huvudtabellen tar inte med
	// en sådan uppgift om den saknas för produkten som helhet.
	const variantKeys = new Set(product.variants.flatMap((v) => v.specifications.map((s) => s.key)));
	const specifications = specs(product.specifications, template).filter(
		(row) => row.value !== null || !variantKeys.has(row.key),
	);
	const variantFields = template.filter((field) => variantKeys.has(field.key));
	const variants = product.variants.map((v) => ({ name: v.name, specifications: specs(v.specifications, variantFields) }));

	const record = getCurrentAssessment(live, id);
	let assessment = null;
	let hasPrice = false;
	/** Varianten som priset gäller. Sidskriptet godtar inget pris för en annan. */
	let priceVariant: { id: string; name: string } | null = null;
	if (record) {
		const price = record.priceRef ? live.prices.get(record.priceRef) : undefined;
		hasPrice = !!price;
		priceVariant = product.variants.find((v) => v.id === price?.variant) ?? null;
		if (priceVariant) priceVariant = { id: priceVariant.id, name: priceVariant.name };
		const ownTests = new Map<string, { reference: string; tester: string; period: string; method: string }>();
		const areas = smartphone10.areas.map(({ id: areaId, label, weight }) => {
			const area = record.areas[areaId];
			const base = { id: areaId, label: label.sv, weight };
			if (area.status === 'not_evaluated') return { ...base, state: 'not_evaluated' as const, reason: area.reason };
			// Hela prisvärdhetsområdet beror på priset och fylls i vid sidvisningen.
			if (areaId === 'value') return { ...base, state: 'gated' as const };
			const refs: number[] = [];
			const tests: string[] = [];
			for (const e of area.evidence) {
				if (e.type !== 'own_test') refs.push(cite(e.citation));
				else {
					tests.push(e.reference);
					const tester = live.authors.get(e.tester)!.name;
					ownTests.set(e.reference, { reference: e.reference, tester, period: e.period, method: e.method });
				}
			}
			return {
				...base,
				state: 'assessed' as const,
				score: area.score,
				motivation: area.motivation,
				updatePromise: 'updatePromise' in area ? area.updatePromise : undefined,
				refs: sorted(refs),
				tests,
			};
		});
		const missing = areas.filter((a) => a.state === 'not_evaluated').map((a) => a.label);
		assessment = {
			notice: assessmentNotice(record),
			testing: testingType(toErsAssessment(record, live)),
			lastVerified: record.lastVerified,
			confidence: { level: CONFIDENCE[record.confidence.level], reason: record.confidence.reason },
			areas,
			ownTests: [...ownTests.values()],
			missing,
		};
	}

	// Källorna numreras i den ordning sidan visar dem (grupp för grupp). Alla hänvisningar,
	// som hittills pekat på insamlingsordningen, räknas om på samma gång.
	const order = Object.keys(EVIDENCE_GROUPS);
	const shown = [...sources.values()].sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
	const numbers = new Map(shown.map((source, i) => [source.number, i + 1]));
	const lists = [
		...specifications,
		...variants.flatMap((v) => v.specifications),
		...(assessment?.areas.flatMap((a) => (a.state === 'assessed' ? [a] : [])) ?? []),
	];
	for (const item of lists) item.refs = sorted(item.refs.map((n) => numbers.get(n)!));
	for (const source of shown) source.number = numbers.get(source.number)!;

	const latest = [...live.history.values()]
		.filter((r) => r.kind === 'products' && r.item === id)
		.sort((a, b) => a.revision - b.revision)
		.at(-1);

	return {
		...card(live, id),
		/** Bara datumet, aldrig ändringsanteckningen. */
		updated: latest && latest.revision > 1 ? latest.recordedAt : undefined,
		specifications,
		variants,
		assessment,
		hasPrice,
		priceVariant,
		sources: shown,
	};
}

export type ProductView = NonNullable<ReturnType<typeof productView>>;
