// Bygger sajten på riktigt med fiktiv data i en tillfällig kopia och granskar resultatet.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { buildDemo, HIDDEN_IMAGES, IDS, SECRETS } from './demo.ts';

let dir = '';
before(async () => (dir = await buildDemo()), { timeout: 180_000 });
after(() => dir && rmSync(dir, { recursive: true, force: true }));

const dist = (path: string) => join(dir, 'dist', path);
const page = (id: string) => readFileSync(dist(`produkter/mobiler/${id}/index.html`), 'utf8');
const files = () =>
	readdirSync(dist(''), { recursive: true, encoding: 'utf8' }).filter((f) => statSync(dist(f)).isFile());
const sha = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
const check = () =>
	spawnSync(process.execPath, ['scripts/check-site.mjs'], { cwd: dir, encoding: 'utf8' });

test('bara publicerade, inte avpublicerade produkter får en sida', () => {
	assert(existsSync(dist(`produkter/mobiler/${IDS.x}/index.html`)));
	assert(existsSync(dist(`produkter/mobiler/${IDS.y}/index.html`)));
	for (const id of [IDS.draft, IDS.withdrawn]) assert(!existsSync(dist(`produkter/mobiler/${id}`)), id);
	for (const f of files().filter((f) => /\.(html|xml)$/.test(f))) {
		const text = readFileSync(dist(f), 'utf8');
		assert(!text.includes(IDS.draft) && !text.includes(IDS.withdrawn), f);
	}
});

test('pris, prisvärdhet, totalbetyg och interna anteckningar finns inte i någon byggd fil', () => {
	for (const f of files().filter((f) => /\.(html|xml|js|json|txt|css)$/.test(f))) {
		const text = readFileSync(dist(f), 'utf8');
		for (const secret of [String(SECRETS.amount), '5 437', '5\u00a0437', SECRETS.valueMotivation, 'Rivalmobil', 'Fiktiva Butiken', SECRETS.note, SECRETS.reason]) {
			assert(!text.includes(secret), `${f}: ${secret}`);
		}
		if (f.endsWith('.html')) assert(!/>\s*7,7\s*</.test(text), f);
	}
	const html = page(IDS.x);
	const slots = [...html.matchAll(/data-gated="(\w+)"[^>]*>([^<]*)</g)].map((m) => [m[1], m[2]]);
	assert.deepEqual(slots.sort(), [['price', 'Visas inte'], ['total', 'Visas inte'], ['value', 'Visas inte']]);
});

test('sidan visar källor med namn, typ, datum och länk, uppdelade efter underlag', () => {
	const html = page(IDS.x);
	for (const expected of [
		'Oberoende tester', 'Tillverkarens uppgifter', 'Fiktiva Testlabbet', 'Testlabb', 'Fiktiv AB', 'Tillverkare',
		'href="https://fiktivt-testlabb.localhost/fiktivt-mobiltest"', 'Kontrollerad 1 oktober 2026',
		'Researchbaserad bedömning', 'Uppdaterad ',
	]) {
		assert(html.includes(expected), expected);
	}
});

test('flera källor per specifikation och område länkar var för sig till rätt källa', () => {
	const html = page(IDS.x);
	const sources = new Map(
		[...html.matchAll(/<li id="(kalla-\d+)"[^>]*>([\s\S]*?)<\/li>/g)].map((m) => [m[1], m[2]]),
	);
	// Numren följer visningsordningen: oberoende tester först, sedan tillverkaren.
	assert.deepEqual(
		[...sources].map(([id, li]) => [id, li.match(/\[(\d+)\]/)![1], li.match(/<strong[^>]*>([^<]+)</)![1]]),
		[
			['kalla-1', '1', 'Fiktiva Testlabbet'],
			['kalla-2', '2', 'Fiktiva Redaktionen'],
			['kalla-3', '3', 'Fiktiv AB'],
		],
	);
	// Varje synligt nummer pekar på ankaret med samma nummer.
	for (const [, anchor, label] of html.matchAll(/href="#kalla-(\d+)"[^>]*>\[(\d+)\]/g)) assert.equal(anchor, label);
	const refs = (from: string, to: string) => {
		const part = html.slice(html.indexOf(from), html.indexOf(to, html.indexOf(from)));
		return [...part.matchAll(/href="#(kalla-\d+)"/g)].map((m) => {
			assert(sources.has(m[1]), m[1]);
			return sources.get(m[1])!.match(/<strong[^>]*>([^<]+)</)![1];
		});
	};
	const all = ['Fiktiv AB', 'Fiktiva Redaktionen', 'Fiktiva Testlabbet'];
	assert.deepEqual(refs('>Skärmstorlek<', '</tr>').sort(), all);
	assert.deepEqual(refs('>Kamera <', '</li>').sort(), all);
	assert.deepEqual(refs('>Batteri <', '</li>'), ['Fiktiva Testlabbet']);
	assert.deepEqual(refs('>Batterikapacitet<', '</tr>'), ['Fiktiv AB']);
	assert.deepEqual(refs('>Vikt<', '</tr>'), ['Fiktiva Testlabbet']);
	assert.deepEqual(refs('>Lagring<', '</tr>'), ['Fiktiv AB']); // varianttabellen
});

test('variantuppgifter visas en enda gång', () => {
	const html = page(IDS.x);
	// Sidskriptet får varianten i ett attribut. Det syns inte och räknas inte här.
	assert(html.includes('data-variant-id="gb128" data-variant="128 GB"'));
	assert.equal(html.replace(/ data-variant="[^"]*"/, '').match(/128 GB/g)!.length, 2); // rubriken "Variant: 128 GB" och värdet
	assert(html.includes('Variant: 128 GB') && !html.includes('Varianter:'));
	assert(!/>Lagring</.test(html.slice(0, html.indexOf('Variant: 128 GB'))));
});

test('otillräckligt underlag ger "Totalbetyg saknas" utan plats att fylla i', () => {
	const html = page(IDS.y);
	assert(html.includes('Totalbetyg saknas') && html.includes('Uppgift saknas'));
	const markup = html.replace(/<script[\s\S]*?<\/script>/g, ''); // skriptet nämner platsernas namn
	assert(!markup.includes('data-gated') && !markup.includes('Uppdaterad '));
});

test('produktlistan visar namn, bild och testtyp men inga betyg eller priser', () => {
	const html = readFileSync(dist('produkter/mobiler/index.html'), 'utf8');
	const list = html.slice(html.indexOf('id="mobiler"'), html.indexOf('id="eu-markning"'));
	for (const expected of ['>Fiktiv</span>', '>Exempelmodell X</h3>', `/media/produkter/${IDS.x}.webp`, 'Researchbaserad bedömning']) {
		assert(list.includes(expected), expected);
	}
	assert(!/Betyg|Totalbetyg|\bPris\b|\bkr\b|\d,\d/i.test(list.replace(/<[^>]+>/g, ' ')));
});

test('utkastbilder och avpublicerade bilder saknas och kan inte hämtas på direktadress', async () => {
	const hidden = HIDDEN_IMAGES;
	const hashes = new Set(hidden.map((id) => sha(join(dir, 'src/product-images', `${id}.webp`))));
	assert.equal(hashes.size, 2);
	// Varken innehållet, filnamnet eller en hänvisning får finnas någonstans i bygget.
	for (const f of files()) {
		assert(!hashes.has(sha(dist(f))), f);
		assert(!hidden.some((name) => f.includes(name) || readFileSync(dist(f), 'latin1').includes(`${name}.webp`)), f);
	}

	const server = createServer((req, res) => {
		const path = dist(req.url!);
		if (existsSync(path) && statSync(path).isFile()) res.end(readFileSync(path));
		else res.writeHead(404).end();
	});
	await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
	const { port } = server.address() as { port: number };
	const status = async (path: string) => (await fetch(`http://127.0.0.1:${port}${path}`)).status;
	try {
		assert.equal(await status(`/media/produkter/${IDS.x}.webp`), 200);
		for (const id of hidden) {
			for (const path of [`/media/produkter/${id}.webp`, `/images/${id}.webp`, `/product-images/${id}.webp`, `/src/product-images/${id}.webp`]) {
				assert.equal(await status(path), 404, path);
			}
		}
	} finally {
		server.close();
	}
});

test('ett utkast med ett kortare namn blockerar inte de publicerade mobilerna', () => {
	const draft = JSON.parse(readFileSync(join(dir, `src/content/products/${IDS.x}.json`), 'utf8'));
	delete draft.image;
	const file = join(dir, 'src/content/products/fiktiv-exempelmodell.json');
	writeFileSync(file, JSON.stringify({ ...draft, name: 'Exempelmodell', model: 'Exempelmodell', status: 'draft' }));
	try {
		const result = check();
		assert.equal(result.status, 0, result.stderr);
	} finally {
		rmSync(file);
	}
});

test('ett utkast från ett annat märke med samma namn blockerar inte den publicerade mobilen', () => {
	const product = JSON.parse(readFileSync(join(dir, `src/content/products/${IDS.x}.json`), 'utf8'));
	delete product.image;
	const brand = join(dir, 'src/content/brands/annat.json');
	const draft = join(dir, 'src/content/products/annat-exempelmodell-x.json');
	writeFileSync(brand, JSON.stringify({ name: 'Annat' }));
	writeFileSync(draft, JSON.stringify({ ...product, brand: 'annat', status: 'draft' }));
	try {
		const result = check();
		assert.equal(result.status, 0, result.stderr);
	} finally {
		rmSync(brand);
		rmSync(draft);
	}
});

test('byggkontrollen godkänner bygget och stoppar en insmugglad bild eller ett ifyllt värde', () => {
	const clean = check();
	assert.equal(clean.status, 0, clean.stderr);
	cpSync(join(dir, 'src/product-images', `${HIDDEN_IMAGES[0]}.webp`), dist('smyg.webp'));
	const file = dist(`produkter/mobiler/${IDS.x}/index.html`);
	writeFileSync(file, page(IDS.x).replace(/(data-gated="total"[^>]*>)Visas inte/, '$17,7'));
	const dirty = check();
	assert.equal(dirty.status, 1);
	assert.match(dirty.stderr, /smyg\.webp: bild som inte får publiceras/);
	assert.match(dirty.stderr, /prisberoende plats är ifylld/);
});

test('byggkontrollen stoppar en ändrad eller saknad datafil och en ifylld detaljruta', () => {
	const data = join(dir, 'worker/generated/gated-data.json');
	const original = readFileSync(data, 'utf8');
	writeFileSync(data, JSON.stringify({ ...JSON.parse(original), products: { smyg: {} } }));
	assert.match(check().stderr, /stämmer inte med det publicerade innehållet/);
	rmSync(data);
	assert.match(check().stderr, /Datafilen till Workern saknas/);
	writeFileSync(data, original);
	const file = dist(`produkter/mobiler/${IDS.x}/index.html`);
	const before = page(IDS.x);
	const filled = before.replace(/(<div[^>]*data-detail="price"[^>]*>)/, '$1smyg');
	assert.notEqual(filled, before);
	writeFileSync(file, filled);
	assert.match(check().stderr, /prisberoende plats är ifylld/);
});

test('mobil utan produktbild visar den neutrala illustrationen, på kort och produktsida', () => {
	const src = '/images/illustrationer/smartfon.svg';
	assert(existsSync(dist(src)));
	const list = readFileSync(dist('produkter/mobiler/index.html'), 'utf8');
	const cards = [...list.matchAll(/<a[^>]*class="product"[^>]*>[\s\S]*?<\/a>/g)].map((m) => m[0]);
	const card = (id: string) => cards.find((c) => c.includes(`/produkter/mobiler/${id}/`))!;
	for (const html of [card(IDS.y), page(IDS.y)]) {
		assert(html.includes(`src="${src}"`) && html.includes('alt="Neutral illustration av en mobil"'));
		assert(!html.includes('<figcaption'));
	}
	for (const html of [card(IDS.x), page(IDS.x)]) {
		assert(html.includes(`/media/produkter/${IDS.x}.webp`) && !html.includes(src));
		// Angivelsen följer med bilden. Övriga rättighetsuppgifter stannar i produktfilen.
		assert(html.includes('Fiktiv bildangivelse') && !html.includes('Egen illustration'));
	}
	// Kategorisidan har en egen bild och illustrationen används bara i korten.
	const outsideCards = cards.reduce((html, c) => html.replace(c, ''), list);
	assert(outsideCards.includes('/images/guider/valj-mobil.webp') && !outsideCards.includes(src));
});

test('märket visas en gång för sig, och sidtiteln har hela namnet', () => {
	const html = page(IDS.x);
	assert(/<h1[^>]*>Exempelmodell X<\/h1>/.test(html) && /class="eyebrow"[^>]*>Fiktiv</.test(html));
	assert(html.includes('<title>Fiktiv Exempelmodell X – specifikationer'));
	const list = readFileSync(dist('produkter/mobiler/index.html'), 'utf8');
	assert(!/<h3[^>]*>Fiktiv /.test(list));
});
