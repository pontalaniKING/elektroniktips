// Sista spärren: letar efter testdata, utkast och avpublicerat i det färdiga bygget.
import { isTestData } from './markers.ts';
import { hiddenMentions } from './product-mentions.ts';
import { publicCatalog } from './published.ts';
import type { Catalog } from './types.ts';

/** Texter som bara får synas om posten är publik. */
function textsOf(catalog: Catalog) {
	const items: { what: string; strings: string[]; segment?: string }[] = [];
	// Produktnamn jämförs för sig, se product-mentions.ts. Här prövas adress och bildadress.
	for (const [id, p] of catalog.products) {
		// Bildadressen är en hel sökväg och kan därför sökas rakt av.
		items.push({ what: `products/${id}`, strings: p.image ? [p.image.src] : [], segment: id });
	}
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

/** De dolda produkter som en text nämner. Vad som är publikt avgörs av produktens id. */
function productMentions(catalog: Catalog) {
	const live = publicCatalog(catalog).products;
	const named = ([id, p]: [string, { brand: string; model: string; name: string }]) => ({
		id,
		brand: catalog.brands.get(p.brand)?.name ?? p.brand,
		model: p.model,
		name: p.name,
	});
	const mentions = hiddenMentions(
		[...live].map(named),
		[...catalog.products].filter(([id]) => !live.has(id)).map(named),
	);
	/** På en publik produkts egen sida avser dess namn den produkten. */
	return (text: string, path = '') => mentions(text, path.split('/').find((segment) => live.has(segment)));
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

	const mentions = productMentions(catalog);

	const errors: string[] = [];
	for (const { path, text } of files) {
		const mentioned = mentions(text, path);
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
			const isMentioned = item.segment !== undefined && mentioned.has(item.segment);
			const hasText = item.strings.some((s) => !allowed.has(s) && text.includes(s));
			if (!inPath && !hasText && isMentioned && mentioned.get(item.segment!)) {
				errors.push(`${path}: tvetydigt produktnamn som kan avse dolt innehåll (${item.what}). Skriv märket före namnet.`);
			} else if (inPath || isMentioned || hasText) {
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
	// Även filnamnet prövas: en omgjord bild har en annan hash men kan bära produktens namn.
	const mentions = productMentions(catalog);
	return files.flatMap(({ path, sha256 }) => {
		if (hidden.has(sha256) || (path.startsWith('media/') && !paths.has(path))) {
			return [`${path}: bild som inte får publiceras.`];
		}
		// En publik produkts bildadress pekas ut av produkten själv och behöver inte tolkas.
		if (paths.has(path)) return [];
		return [...mentions(path, path).keys()].map((id) => `${path}: filnamnet nämner dolt innehåll (products/${id}).`);
	});
}
