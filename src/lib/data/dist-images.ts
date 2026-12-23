// Byggets spärr: bara godkända bilder, och inget om utkast eller avpublicerat. Allt som inte är godkänt stoppas:
// - produktbilder: publicerad och inte avpublicerad produkt, dokumenterad bildrätt, godkänd
//   version, och exakt det innehåll som godkändes, på just den produktens bildadress
// - övriga bilder och binärfiler: listade i src/config/site-images.json, se site-images.ts
// - textfiler får inte bära inbäddade bilder eller dolt innehåll
// - public/ får bara innehålla listade filer och Cloudflares styrfiler
// Filnamn och filändelser räcker aldrig för att en fil ska släppas igenom.
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { revisionsOf } from './history.ts';
import { findLeaks } from './leaks.ts';
import { loadCatalog } from './load.ts';
import { publicCatalog } from './published.ts';
import { findProductLookalikes, isListedAt, LIST, type SiteImage, siteImages } from './site-images.ts';
import type { Catalog } from './types.ts';
import { imageErrors } from './validate.ts';

const TEXT = new Set(['.html', '.css', '.js', '.mjs', '.xml', '.txt', '.json', '.webmanifest']);
/** Cloudflares styrfiler saknar ändelse. */
const TEXT_NAMES = new Set(['_redirects', '_headers']);
const SVG_ROOT = /^\uFEFF?\s*(?:<\?[^>]*>\s*|<!--[\s\S]*?-->\s*|<!DOCTYPE[^>]*>\s*)*<svg\b/i;
const EMBEDDED = /data:\s*(?:image\/|[^,"'\s)]*;base64)|[A-Za-z0-9+/]{256,}/i;

const isTextName = (path: string) => TEXT.has(extname(path).toLowerCase()) || TEXT_NAMES.has(path);
const sha256 = (content: Buffer) => createHash('sha256').update(content).digest('hex');

/** Textinnehållet, eller null om filen i själva verket är binär. */
function asText(content: Buffer): string | null {
	if (content.includes(0)) return null;
	try {
		return new TextDecoder('utf-8', { fatal: true }).decode(content);
	} catch {
		return null;
	}
}

/** Bildadress i bygget → den enda SHA-256 som får ligga där. */
export function approvedProductImages(catalog: Catalog, today: string): Map<string, string> {
	const approved = new Map<string, string>();
	for (const [id, product] of publicCatalog(catalog).products) {
		const { image } = product;
		if (!image || imageErrors(catalog, id, image, today).length) continue;
		const current = catalog.images.get(image.src);
		const recorded = revisionsOf(catalog, 'products', id).at(-1)?.facts.image as { src?: string; sha256?: string } | undefined;
		if (current && recorded?.src === image.src && recorded.sha256 === current) approved.set(image.src.slice(1), current);
	}
	return approved;
}

/** Alla textfiler i bygget, för läckagekontrollen. */
export const textFiles = (dist: string) =>
	readdirSync(dist, { recursive: true, encoding: 'utf8' })
		.map((entry) => ({ path: entry.split(sep).join('/'), full: join(dist, entry) }))
		.filter(({ path, full }) => isTextName(path) && lstatSync(full).isFile())
		.map(({ path, full }) => ({ path, text: readFileSync(full, 'utf8') }));

/**
 * public/ kopieras rakt av, så där får bara listade filer och Cloudflares styrfiler ligga.
 * En textfil med uppgifter om ett utkast går annars inte säkert att känna igen.
 */
function unlistedPublicFiles(root: string, list: SiteImage[]): string[] {
	const dir = join(root, 'public');
	if (!existsSync(dir)) return [];
	return readdirSync(dir, { recursive: true, encoding: 'utf8' }).flatMap((entry) => {
		const path = entry.split(sep).join('/');
		const stat = lstatSync(join(dir, entry));
		if (stat.isDirectory() || TEXT_NAMES.has(path)) return [];
		const listed = stat.isFile() && isListedAt(list, path, sha256(readFileSync(join(dir, entry))));
		return listed ? [] : [`public/${path}: filen får inte ligga i public/ utan att stå i ${LIST}.`];
	});
}

export function findUnapprovedFiles(dist: string, root: string, today = new Date().toISOString().slice(0, 10)): string[] {
	const errors: string[] = [];
	const { catalog } = loadCatalog(join(root, 'src/content'));
	const products = approvedProductImages(catalog, today);
	const site = siteImages(root, errors);
	for (const entry of readdirSync(dist, { recursive: true, encoding: 'utf8' })) {
		const path = entry.split(sep).join('/');
		const stat = lstatSync(join(dist, entry));
		if (stat.isDirectory()) continue;
		if (!stat.isFile()) {
			errors.push(`${path}: länkar är inte tillåtna i bygget.`);
			continue;
		}
		const content = readFileSync(join(dist, entry));
		const hash = sha256(content);
		if (path.startsWith('media/')) {
			if (products.get(path) !== hash) errors.push(`${path}: inte en godkänd bild för en publicerad produkt.`);
			continue;
		}
		if (isListedAt(site, path, hash)) continue;
		const text = isTextName(path) ? asText(content) : null;
		if (text === null || SVG_ROOT.test(text)) {
			errors.push(`${path}: bild eller binärfil som inte finns i ${LIST}.`);
		} else if (EMBEDDED.test(text)) {
			errors.push(`${path}: innehåller en inbäddad bild eller binär data.`);
		}
	}
	errors.push(...unlistedPublicFiles(root, site));
	return errors;
}

/** Stoppar bygget, och tar bort dist/ så att inget kan publiceras av misstag. */
export const imageGuard = () => {
	let root = '';
	return {
		name: 'elektroniktips:bildskydd',
		hooks: {
			'astro:config:done': ({ config }: { config: { root: URL } }) => {
				root = fileURLToPath(config.root);
			},
			'astro:build:done': async ({ dir }: { dir: URL }) => {
				const dist = fileURLToPath(dir);
				const errors = [
					...findUnapprovedFiles(dist, root),
					...(await findProductLookalikes(root)),
					...findLeaks(textFiles(dist), loadCatalog(join(root, 'src/content')).catalog),
				];
				if (!errors.length) return;
				rmSync(dist, { recursive: true, force: true });
				throw new Error(`Bildskyddet stoppade bygget:\n${errors.join('\n')}`);
			},
		},
	};
};
