// Skyddar historiken: prisnoteringar, publicerade bedömningar, godkända versioner av produkter
// och texter samt avpubliceringar får inte ändras eller tas bort.
import { createHash } from 'node:crypto';
import type { AssessmentRecord, Catalog, VersionedKind } from './types.ts';
import { isWithdrawn } from './withdrawals.ts';

export type Lock = Record<string, string>;

export const VERSIONED: readonly VersionedKind[] = ['products', 'reviews', 'comparisons', 'guides'];

/** Oberoende av radbrytningar, indrag och fältordning. */
function canonical(value: unknown): string {
	if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
	if (value && typeof value === 'object') {
		return `{${Object.entries(value)
			.filter(([, v]) => v !== undefined)
			.sort(([a], [b]) => (a < b ? -1 : 1))
			.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`)
			.join(',')}}`;
	}
	return JSON.stringify(value);
}

const hash = (value: unknown) => createHash('sha256').update(canonical(value)).digest('hex');

/** Källans namn och typ följer med, så att de inte kan ändras obemärkt. */
const sourceFacts = (catalog: Catalog, id: string) => {
	const source = catalog.sources.get(id);
	return { id, publisher: source?.publisher, type: source?.type };
};

/** En avpublicerad produkts bild får tas bort, till exempel av rättighetsskäl. Den sparade hashen gäller då. */
function imageHash(catalog: Catalog, id: string, src: string) {
	const current = catalog.images.get(src);
	if (current || !isWithdrawn(catalog, 'products', id)) return current;
	const image = revisionsOf(catalog, 'products', id).at(-1)?.facts.image as { src: string; sha256?: string } | undefined;
	return image?.src === src ? image.sha256 : undefined;
}

/** En produkts fakta så som läsaren ser dem, med varumärke, enheter, källor och bildinnehåll. */
function productFacts(catalog: Catalog, id: string) {
	const product = catalog.products.get(id)!;
	const template = catalog.categories.get(product.category)?.specTemplate ?? [];
	const specs = (list: typeof product.specifications) =>
		list.map((spec) => {
			const field = template.find((t) => t.key === spec.key);
			return {
				key: spec.key,
				label: field?.label,
				unit: field?.unit,
				value: spec.value,
				citations: spec.citations.map((c) => ({ ...c, source: sourceFacts(catalog, c.source) })),
			};
		});
	return {
		name: product.name,
		model: product.model,
		brand: catalog.brands.get(product.brand)?.name,
		category: product.category,
		specifications: specs(product.specifications),
		variants: product.variants.map((v) => ({ id: v.id, name: v.name, specifications: specs(v.specifications) })),
		image: product.image && { ...product.image, sha256: imageHash(catalog, id, product.image.src) },
	};
}

/** Det som sparas i en version. Status, godkännare och anteckning ligger utanför. */
export function itemFacts(catalog: Catalog, kind: VersionedKind, id: string): Record<string, unknown> {
	let facts: object;
	if (kind === 'products') facts = productFacts(catalog, id);
	else {
		const { status, approvedBy, revisionNote, ...rest } = catalog[kind].get(id)!;
		facts = rest;
	}
	return JSON.parse(JSON.stringify(facts));
}

export function revisionsOf(catalog: Catalog, kind: VersionedKind, id: string) {
	return [...catalog.history.values()]
		.filter((r) => r.kind === kind && r.item === id)
		.sort((a, b) => a.revision - b.revision);
}

/** Sant om den publicerade posten är oförändrad sedan den senast godkända versionen. */
export function isRecorded(catalog: Catalog, kind: VersionedKind, id: string): boolean {
	const latest = revisionsOf(catalog, kind, id).at(-1);
	return !!latest && canonical(latest.facts) === canonical(itemFacts(catalog, kind, id));
}

export function unrecorded(catalog: Catalog): { kind: VersionedKind; id: string }[] {
	return VERSIONED.flatMap((kind) =>
		[...catalog[kind]]
			.filter(([id, item]) => item.status === 'published' && !isRecorded(catalog, kind, id))
			.map(([id]) => ({ kind, id })),
	);
}

/** Nästa version. En ändring kräver en ny revisionNote. */
export function nextRevision(catalog: Catalog, kind: VersionedKind, id: string, today: string) {
	const item = catalog[kind].get(id)!;
	const previous = revisionsOf(catalog, kind, id);
	const note = item.revisionNote ?? (previous.length ? undefined : 'Första publiceringen');
	if (!note || previous.some((r) => r.note === note)) {
		return { error: `${kind}/${id}: publicerat innehåll har ändrats. Skriv en ny revisionNote om vad och varför.` };
	}
	const revision = previous.length + 1;
	return {
		key: `${kind}/${id}/${String(revision).padStart(3, '0')}`,
		record: {
			kind,
			item: id,
			revision,
			recordedAt: today,
			approvedBy: item.approvedBy!,
			note,
			facts: itemFacts(catalog, kind, id),
		},
	};
}

function checkVersions(catalog: Catalog): string[] {
	const errors: string[] = [];
	for (const [key, r] of catalog.history) {
		if (key !== `${r.kind}/${r.item}/${String(r.revision).padStart(3, '0')}`) {
			errors.push(`history/${key}: fel filnamn för ${r.kind}/${r.item} version ${r.revision}.`);
		}
	}
	const items = new Map([...catalog.history.values()].map((r) => [`${r.kind}/${r.item}`, r]));
	for (const [name, { kind, item }] of items) {
		if (catalog[kind].get(item)?.status !== 'published') {
			errors.push(`${name}: har publicerad historik och får inte raderas eller göras till utkast. Skapa en avpublicering.`);
		}
		if (revisionsOf(catalog, kind, item).some((r, i) => r.revision !== i + 1)) {
			errors.push(`history/${name}: en version saknas.`);
		}
	}
	for (const { kind, id } of unrecorded(catalog)) {
		errors.push(`${kind}/${id}: innehållet är inte godkänt och låst. Kör "npm run lock" efter godkännande.`);
	}
	return errors;
}

/** Bedömningens lås omfattar även de citerade källornas namn och typ. */
function assessmentFacts(catalog: Catalog, record: AssessmentRecord) {
	const cited = Object.values(record.areas).flatMap((area) =>
		area.status === 'assessed'
			? area.evidence.flatMap((e) => (e.type === 'own_test' ? [] : [e.citation.source]))
			: [],
	);
	return { record, sources: [...new Set(cited)].sort().map((id) => sourceFacts(catalog, id)) };
}

function locked(catalog: Catalog): Lock {
	const entries: [string, string][] = [];
	for (const [id, price] of catalog.prices) entries.push([`prices/${id}`, hash(price)]);
	for (const [id, assessment] of catalog.assessments) {
		if (assessment.status === 'published') {
			entries.push([`assessments/${id}`, hash(assessmentFacts(catalog, assessment))]);
		}
	}
	for (const [id, revision] of catalog.history) entries.push([`history/${id}`, hash(revision)]);
	for (const [id, withdrawal] of catalog.withdrawals) entries.push([`withdrawals/${id}`, hash(withdrawal)]);
	return Object.fromEntries(entries);
}

export function checkHistory(catalog: Catalog, lock: Lock): string[] {
	const current = locked(catalog);
	const errors = checkVersions(catalog);
	for (const [key, value] of Object.entries(lock)) {
		if (!(key in current)) {
			errors.push(`${key}: låst historik har tagits bort eller ändrat status. Återställ filen.`);
		} else if (current[key] !== value) {
			errors.push(`${key}: låst historik har ändrats. Återställ filen och skapa en ny version.`);
		}
	}
	for (const key of Object.keys(current)) {
		if (!(key in lock)) errors.push(`${key}: inte låst ännu. Kör "npm run lock" efter godkännande.`);
	}
	return errors;
}

/** Lägger till nya poster. Skriver aldrig över en befintlig. */
export function addToLock(catalog: Catalog, lock: Lock): Lock {
	const merged = { ...locked(catalog), ...lock };
	return Object.fromEntries(Object.entries(merged).sort(([a], [b]) => (a < b ? -1 : 1)));
}
