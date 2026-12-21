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

	const errors: string[] = [];
	for (const { path, text } of files) {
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
