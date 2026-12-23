// Läser src/content/ från disk. Inget annat läses, så testdata i tests/ kan inte följa med.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, sep } from 'node:path';
import { author, source } from '../schemas.ts';
import * as schemas from './schemas.ts';
import type { Catalog, CollectionName } from './types.ts';
import { webpSize } from './webp.ts';

const COLLECTIONS = {
	authors: { schema: author, ext: '.json', depth: 1 },
	sources: { schema: source, ext: '.json', depth: 1 },
	brands: { schema: schemas.brand, ext: '.json', depth: 1 },
	categories: { schema: schemas.category, ext: '.json', depth: 1 },
	products: { schema: schemas.product, ext: '.json', depth: 1 },
	history: { schema: schemas.revision, ext: '.json', depth: 3 },
	withdrawals: { schema: schemas.withdrawal, ext: '.json', depth: 1 },
	prices: { schema: schemas.price, ext: '.json', depth: 2 },
	assessments: { schema: schemas.assessment, ext: '.json', depth: 2 },
	reviews: { schema: schemas.review, ext: '.mdx', depth: 1 },
	comparisons: { schema: schemas.comparison, ext: '.mdx', depth: 1 },
	guides: { schema: schemas.guide, ext: '.mdx', depth: 1 },
} as const;

const SEGMENT = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const BODY = /^---\r?\n[\s\S]*?\r?\n---\r?\n?/;

/** MDX-filernas sidhuvud skrivs som JSON (giltig YAML), så att inget extra beroende behövs. */
function frontmatter(raw: string): unknown {
	const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(raw);
	if (!match) throw new Error('sidhuvud saknas');
	return JSON.parse(match[1]);
}

export function loadCatalog(
	contentDir: string,
	imageDir = join(contentDir, '..', 'product-images'),
): { catalog: Catalog; errors: string[] } {
	const errors: string[] = [];
	const catalog = Object.fromEntries(
		Object.keys(COLLECTIONS).map((name) => [name, new Map()]),
	) as unknown as Catalog;

	for (const [name, { schema, ext, depth }] of Object.entries(COLLECTIONS)) {
		const dir = join(contentDir, name);
		if (!existsSync(dir)) continue;
		for (const entry of readdirSync(dir, { recursive: true, encoding: 'utf8' }).sort()) {
			const path = join(dir, entry);
			if (statSync(path).isDirectory() || entry.endsWith('README.md')) continue;
			const where = `${name}/${entry.split(sep).join('/')}`;
			const segments = entry.slice(0, -ext.length).split(sep);
			if (!entry.endsWith(ext) || segments.length !== depth || !segments.every((s) => SEGMENT.test(s))) {
				errors.push(`${where}: fel filtyp, mapp eller filnamn (ska vara ${ext}, små bokstäver och bindestreck).`);
				continue;
			}
			let data: unknown;
			let body = '';
			try {
				const raw = readFileSync(path, 'utf8');
				data = ext === '.mdx' ? frontmatter(raw) : JSON.parse(raw);
				if (ext === '.mdx') body = raw.replace(BODY, '').replace(/\r\n/g, '\n').trim();
			} catch (error) {
				errors.push(`${where}: går inte att läsa (${(error as Error).message}).`);
				continue;
			}
			const parsed = schema.safeParse(data);
			if (!parsed.success) {
				for (const issue of parsed.error.issues) {
					errors.push(`${where}: ${issue.path.join('.') || '(filen)'}: ${issue.message}`);
				}
				continue;
			}
			(catalog[name as CollectionName] as Map<string, unknown>).set(segments.join('/'), ext === '.mdx' ? { ...parsed.data, body } : parsed.data);
		}
	}
	catalog.images = new Map();
	catalog.imageSizes = new Map();
	for (const product of catalog.products.values()) {
		const src = product.image?.src;
		if (!src) continue;
		const file = join(imageDir, basename(src));
		if (existsSync(file) && statSync(file).isFile()) {
			const content = readFileSync(file);
			catalog.images.set(src, createHash('sha256').update(content).digest('hex'));
			const size = webpSize(content);
			if (size) catalog.imageSizes.set(src, size);
		}
	}
	return { catalog, errors };
}
