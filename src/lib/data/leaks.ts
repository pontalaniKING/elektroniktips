// Sista spärren: letar efter testdata, utkast och avpublicerat i det färdiga bygget.
import { isTestData } from './markers.ts';
import { publicCatalog } from './published.ts';
import type { Catalog } from './types.ts';

/** Texter som bara får synas om posten är publik. */
function textsOf(catalog: Catalog) {
	const items: { what: string; strings: string[]; segment?: string }[] = [];
	for (const [id, p] of catalog.products) items.push({ what: `products/${id}`, strings: [p.name], segment: id });
	for (const name of ['reviews', 'comparisons', 'guides'] as const) {
		for (const [id, item] of catalog[name]) items.push({ what: `${name}/${id}`, strings: [item.title, item.description] });
	}
	for (const [id, a] of catalog.assessments) {
		const strings = Object.values(a.areas).flatMap((area) =>
			area.status !== 'assessed'
				? []
				: [area.motivation, ...('updatePromise' in area ? [area.updatePromise] : [])],
		);
		items.push({ what: `assessments/${id}`, strings });
	}
	return items;
}

export function findLeaks(files: { path: string; text: string }[], catalog: Catalog): string[] {
	const visible = textsOf(publicCatalog(catalog));
	const names = new Set(visible.map((item) => item.what));
	const allowed = new Set(visible.flatMap((item) => item.strings));
	const hidden = textsOf(catalog).filter((item) => !names.has(item.what));

	// Aldrig publikt, oavsett om posten det hör till syns.
	const internal = [
		...[...catalog.history.values()].map((r) => r.note).filter((n) => n !== 'Första publiceringen'),
		...[...catalog.products.values()].flatMap((p) => p.revisionNote ?? []),
		...[...catalog.withdrawals.values()].map((w) => w.reason),
	];
	/** Prisvärdhetens motivering beror på priset och får inte ligga i byggda filer. */
	const gated = [...catalog.assessments.values()].flatMap((a) =>
		a.areas.value.status === 'assessed' ? [a.areas.value.motivation] : [],
	);

	const errors: string[] = [];
	for (const { path, text } of files) {
		if (internal.some((s) => !allowed.has(s) && text.includes(s))) errors.push(`${path}: innehåller intern anteckning.`);
		if (gated.some((s) => text.includes(s))) errors.push(`${path}: innehåller prisberoende text.`);
		for (const [, content] of text.matchAll(/<(?:span|strong)\b[^>]*\sdata-gated="[^"]*"[^>]*>([^<]*)</g)) {
			if (content !== 'Visas inte') errors.push(`${path}: en prisberoende plats är ifylld i det statiska bygget.`);
		}
		for (const [, content] of text.matchAll(/<div\b[^>]*\sdata-detail="[^"]*"[^>]*>([\s\S]*?)<\/div>/g)) {
			if (content.trim() !== '') errors.push(`${path}: en prisberoende plats är ifylld i det statiska bygget.`);
		}
		if (isTestData(text)) errors.push(`${path}: innehåller testdata.`);
		for (const item of hidden) {
			const inPath = item.segment !== undefined && path.split('/').includes(item.segment);
			// Samma text i en publik post, till exempel oförändrad motivering, är tillåten.
			if (inPath || item.strings.some((s) => !allowed.has(s) && text.includes(s))) {
				errors.push(`${path}: innehåller dolt innehåll (${item.what}).`);
			}
		}
	}
	return errors;
}

/** Produktbilder i bygget, på innehåll och adress: bara publika produkters bilder får finnas. */
export function findImageLeaks(files: { path: string; sha256: string }[], catalog: Catalog): string[] {
	const live = [...publicCatalog(catalog).products.values()].flatMap((p) => (p.image ? [p.image.src] : []));
	const paths = new Set(live.map((src) => src.slice(1)));
	const allowed = new Set(live.map((src) => catalog.images.get(src)));
	const hidden = new Set([...catalog.images.values()].filter((sha) => !allowed.has(sha)));
	return files.flatMap(({ path, sha256 }) =>
		hidden.has(sha256) || (path.startsWith('media/') && !paths.has(path))
			? [`${path}: bild som inte får publiceras.`]
			: [],
	);
}
