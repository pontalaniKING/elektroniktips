// Kontrollerar det färdiga bygget i dist/. Kör "npm run build" först.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { findUnapprovedFiles, textFiles } from '../src/lib/data/dist-images.ts';
import { findImageLeaks, findLeaks } from '../src/lib/data/leaks.ts';
import { loadCatalog } from '../src/lib/data/load.ts';
import { findProductLookalikes } from '../src/lib/data/site-images.ts';
import { findGatedDataErrors } from '../src/lib/gated-data.ts';

const root = process.argv[2] ?? 'dist';
if (!existsSync(join(root, 'index.html'))) {
	console.error(`Hittar inget bygge i ${root}/. Kör "npm run build" först.`);
	process.exit(1);
}

const errors = [];
const files = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.html'));
const isFile = (p) => existsSync(p) && statSync(p).isFile();
const target = (path) => [join(root, path), join(root, path, 'index.html')].find(isFile);
const all = (html, re) => [...html.matchAll(re)].map((m) => m[1]);
const ids = new Map();
const idsIn = (file) => {
	if (!ids.has(file)) ids.set(file, new Set(all(readFileSync(file, 'utf8'), /\sid="([^"]+)"/g)));
	return ids.get(file);
};
const seen = { title: new Map(), description: new Map() };

const feed = join(root, 'rss.xml');
const emptyFeed = isFile(feed) && !readFileSync(feed, 'utf8').includes('<item>');

for (const file of files) {
	const full = join(root, file);
	const html = readFileSync(full, 'utf8');
	const page = '/' + relative(root, full).split(sep).join('/').replace(/index\.html$/, '');
	const fail = (message) => errors.push(`${page}: ${message}`);

	if (!/<html[^>]*\slang="(sv|en)"/.test(html)) fail('saknar språk');
	if (all(html, /(<h1[\s>])/g).length !== 1) fail('ska ha exakt en h1');
	if (all(html, /(name="viewport")/g).length !== 1) fail('ska ha exakt en viewport-tagg');
	if (/lorem ipsum|Astro Blog/i.test(html)) fail('innehåller demotext');

	const meta = {
		title: all(html, /<title>([^<]*)<\/title>/g)[0],
		description: all(html, /<meta name="description" content="([^"]*)"/g)[0],
	};
	for (const [key, value] of Object.entries(meta)) {
		if (!value) fail(`saknar ${key}`);
		else if (seen[key].has(value)) fail(`har samma ${key} som ${seen[key].get(value)}`);
		else seen[key].set(value, page);
	}

	const pageIds = all(html, /\sid="([^"]+)"/g);
	for (const id of new Set(pageIds.filter((id, i) => pageIds.indexOf(id) !== i))) fail(`id "${id}" används flera gånger`);

	const srcset = all(html, /\ssrcset="([^"]+)"/g).flatMap((s) => s.split(',').map((x) => x.trim().split(' ')[0]));
	for (const link of new Set([...all(html, /\s(?:href|src)="([^"]*)"/g), ...srcset])) {
		if (/^https?:/.test(link)) continue;
		if (/^(mailto|tel|data):/.test(link)) continue;
		const [path, hash] = link.replace(/&#38;|&amp;/g, '&').split('#');
		const found = path === '' ? full : target(decodeURIComponent(path.split('?')[0]));
		if (!found) fail(`trasig länk: ${link}`);
		else if (hash && !idsIn(found).has(hash)) fail(`ankaret finns inte: ${link}`);
	}
	for (const src of all(html, /<(?:img|source|script|iframe)\b[^>]*?\s(?:src|srcset)="(https?:\/\/[^/"]+)/g)) {
		fail(`laddar en extern resurs från ${src}`);
	}
	if (emptyFeed && /href="[^"]*rss\.xml/.test(html)) fail('länkar till ett tomt RSS-flöde');
}

if (!isFile(join(root, '404.html'))) errors.push('404.html saknas');
if (isFile(join(root, '_redirects'))) {
	for (const line of readFileSync(join(root, '_redirects'), 'utf8').split('\n')) {
		if (!line.trim() || line.startsWith('#')) continue;
		const [from, to] = line.trim().split(/\s+/);
		if (target(from)) errors.push(`_redirects: ${from} har en riktig sida, ta bort raden`);
		if (to.startsWith('/') && !target(to)) errors.push(`_redirects: målet ${to} finns inte`);
	}
}

// Testdata och utkast får aldrig följa med i bygget.
const texts = textFiles(root);
const { catalog } = loadCatalog('src/content');
errors.push(...findLeaks(texts, catalog));
const binaries = readdirSync(root, { recursive: true, encoding: 'utf8' })
	.filter((f) => isFile(join(root, f)))
	.map((f) => ({
		path: f.split(sep).join('/'),
		sha256: createHash('sha256').update(readFileSync(join(root, f))).digest('hex'),
	}));
errors.push(...findImageLeaks(binaries, catalog));
errors.push(...findUnapprovedFiles(root, '.'), ...(await findProductLookalikes('.')));
// Artiklar: utkast får inte synas, publicerade ska kunna indexeras och finnas i sitemap.
const articleDir = 'src/content/articles';
const sitemap = readdirSync(root).filter((f) => /^sitemap-\d+\.xml$/.test(f)).map((f) => readFileSync(join(root, f), 'utf8')).join('');
for (const name of existsSync(articleDir) ? readdirSync(articleDir).filter((f) => f.endsWith('.md') && f !== 'README.md') : []) {
	const id = name.slice(0, -3);
	const head = readFileSync(join(articleDir, name), 'utf8').split(/^---\s*$/m)[1] ?? '';
	const field = (key) => new RegExp(`^${key}:\\s*"?(.*?)"?\\s*$`, 'm').exec(head)?.[1];
	const page = join(root, 'guider', id, 'index.html');
	if (field('status') !== 'published') {
		if (isFile(page)) errors.push(`${name}: utkastet har fått en sida.`);
		for (const value of [field('title'), field('description'), `/guider/${id}/`]) {
			const hit = value && texts.find((file) => file.text.includes(value));
			if (hit) errors.push(`${hit.path}: innehåller utkastet ${name}.`);
		}
		continue;
	}
	if (!isFile(page)) {
		errors.push(`${name}: publicerad artikel saknar sida.`);
		continue;
	}
	const html = readFileSync(page, 'utf8');
	const url = `https://elektroniktips.com/guider/${id}/`;
	if (!html.includes(`<link rel="canonical" href="${url}"`)) errors.push(`/guider/${id}/: fel eller saknad canonical.`);
	if (/name="robots"[^>]*noindex/.test(html)) errors.push(`/guider/${id}/: har noindex.`);
	if (!sitemap.includes(`<loc>${url}</loc>`)) errors.push(`/guider/${id}/: saknas i sitemap.`);
	const types = all(html, /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g).map((json) => JSON.parse(json)['@type']);
	if (!types.includes('Article') || !types.includes('BreadcrumbList')) errors.push(`/guider/${id}/: saknar strukturerad data.`);
}

const gatedFile = 'worker/generated/gated-data.json';
errors.push(...findGatedDataErrors(isFile(gatedFile) ? readFileSync(gatedFile, 'utf8') : null, catalog));

for (const error of errors) console.error(`Fel      ${error}`);
console.log(`${files.length} sidor kontrollerade, ${errors.length} fel.`);
process.exit(errors.length ? 1 : 0);
