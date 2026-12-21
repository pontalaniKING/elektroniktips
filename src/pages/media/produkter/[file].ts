// Den enda vägen för en produktbild att nå bygget: produkten måste vara publik.
import type { APIRoute, GetStaticPaths } from 'astro';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { siteCatalog } from '../../../lib/data/site';

const TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', avif: 'image/avif' };

export const getStaticPaths = (() => {
	const files = [...siteCatalog().products.values()].flatMap((p) => (p.image ? [p.image.src.split('/').at(-1)!] : []));
	return [...new Set(files)].map((file) => ({ params: { file } }));
}) satisfies GetStaticPaths;

export const GET: APIRoute = ({ params }) =>
	new Response(readFileSync(join(process.cwd(), 'src/product-images', params.file!)), {
		headers: { 'Content-Type': TYPES[params.file!.split('.').at(-1)!] },
	});
