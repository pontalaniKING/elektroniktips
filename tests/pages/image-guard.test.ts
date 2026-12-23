// Försöker få opublicerade bilder till dist/ i ett riktigt bygge, med neutrala filnamn,
// omkodade och skalade kopior.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';
import sharp from 'sharp';
import { findUnapprovedFiles } from '../../src/lib/data/dist-images.ts';
import { buildDemo, HIDDEN_IMAGES, IDS } from './demo.ts';

let demo = '';
const temporary: string[] = [];
before(async () => (demo = await buildDemo()), { timeout: 180_000 });
after(() => [demo, ...temporary].forEach((d) => d && rmSync(d, { recursive: true, force: true })));

/** En egen kopia av det byggda demoprojektet, så att testerna inte stör varandra. */
function copy() {
	const dir = mkdtempSync(join(tmpdir(), 'demo-'));
	temporary.push(dir);
	cpSync(demo, dir, { recursive: true, verbatimSymlinks: true, filter: (from) => !from.endsWith('node_modules') });
	symlinkSync(join(import.meta.dirname, '../../node_modules'), join(dir, 'node_modules'));
	return dir;
}
const put = (dir: string, path: string, content: string | Buffer) => {
	mkdirSync(dirname(join(dir, path)), { recursive: true });
	writeFileSync(join(dir, path), content);
};
const original = (dir: string, name: string) => readFileSync(join(dir, 'src/product-images', `${name}.webp`));
/** Astro direkt, utan npm-skripten: spärren sitter i själva bygget. */
const build = (dir: string) => {
	const result = spawnSync(process.execPath, ['node_modules/astro/bin/astro.mjs', 'build'], {
		cwd: dir,
		encoding: 'utf8',
		env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' },
	});
	return { status: result.status, output: result.stdout + result.stderr };
};
const errors = (dir: string) => findUnapprovedFiles(join(dir, 'dist'), dir);
const editJson = (dir: string, path: string, change: (data: any) => void) => {
	const file = join(dir, path);
	const data = JSON.parse(readFileSync(file, 'utf8'));
	change(data);
	writeFileSync(file, JSON.stringify(data));
};
const approvedPath = `media/produkter/${IDS.x}.webp`;
const rejected = `${approvedPath}: inte en godkänd bild för en publicerad produkt.`;

test('ett rent bygge har bara den publicerade produktens bild, byte för byte', () => {
	assert.deepEqual(errors(demo), []);
	assert.deepEqual(readdirSync(join(demo, 'dist/media/produkter')), [`${IDS.x}.webp`]);
	assert.deepEqual(readFileSync(join(demo, 'dist', approvedPath)), original(demo, IDS.x));
});

test('dolda bilder i public/ stoppar bygget: neutrala namn, kopior, omkodade och skalade', async () => {
	const dir = copy();
	const hidden = original(dir, HIDDEN_IMAGES[0]);
	const png = await sharp(hidden).png().toBuffer();
	const smuggled: Record<string, Buffer | string> = {
		'images/a.webp': hidden,
		'images/b.png': png,
		'images/c.webp': await sharp(hidden).resize(400, 400).webp().toBuffer(),
		'd.jpg': await sharp(original(dir, HIDDEN_IMAGES[1])).jpeg({ quality: 40 }).toBuffer(),
		'media/produkter/e.webp': await sharp(hidden).webp({ quality: 50 }).toBuffer(),
		'utan-andelse': png,
		'f.txt': png,
		'g.html': png,
		'h.svg': `<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/png;base64,${png.toString('base64')}"/></svg>`,
		'i.xml': '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h9v9z"/></svg>',
		'j.json': JSON.stringify({ bild: `data:image/png;base64,${png.toString('base64')}` }),
		'k.css': `a{background:url(data:image/png;base64,${png.toString('base64')})}`,
		'l.js': `const bild = "${png.toString('base64')}";`,
	};
	for (const [path, content] of Object.entries(smuggled)) put(dir, `public/${path}`, content);
	const result = build(dir);
	assert.notEqual(result.status, 0);
	for (const path of Object.keys(smuggled)) assert(result.output.includes(`${path}: `), `${path} stoppades inte`);
	assert(!existsSync(join(dir, 'dist')), 'dist/ ska vara borttagen');
});

test('en fil i public/ på den godkända bildens adress kan inte byta ut den', async () => {
	const dir = copy();
	put(dir, `public/${approvedPath}`, await sharp(original(dir, HIDDEN_IMAGES[0])).webp({ quality: 50 }).toBuffer());
	const result = build(dir);
	// Astro låter filen i public/ gå före. Då måste spärren stoppa bygget.
	assert.notEqual(result.status, 0);
	assert(result.output.includes(rejected), result.output);
});

test('en dold originalbild som importeras i en sida räknas om av Astro och stoppas', () => {
	const dir = copy();
	put(
		dir,
		'src/pages/smyg.astro',
		`---\nimport { Image } from 'astro:assets';\nimport bild from '../product-images/${HIDDEN_IMAGES[0]}.webp';\n---\n<Image src={bild} width={300} alt="" />\n`,
	);
	const result = build(dir);
	assert.notEqual(result.status, 0);
	assert.match(result.output, /_astro\/\S+: bild eller binärfil som inte finns i/);
	assert(!existsSync(join(dir, 'dist')));
});

test('produktens status avgör, inte filen: utkast och avpublicerad stoppas med samma bild och namn', () => {
	const draft = copy();
	editJson(draft, `src/content/products/${IDS.x}.json`, (p) => (p.status = 'draft'));
	assert.deepEqual(errors(draft), [rejected]);

	const withdrawn = copy();
	put(
		withdrawn,
		'src/content/withdrawals/2026-10-03-test.json',
		JSON.stringify({ kind: 'products', item: IDS.x, date: '2026-10-03', approvedBy: 'demo', reason: 'Fiktiv orsak' }),
	);
	assert.deepEqual(errors(withdrawn), [rejected]);
});

test('bilden måste ha dokumenterad rätt och vara den godkända versionen', async () => {
	const noRights = copy();
	editJson(noRights, `src/content/products/${IDS.x}.json`, (p) => delete p.image.rights.verifiedBy);
	assert.deepEqual(errors(noRights), [rejected]);

	// Både originalet och filen i bygget byts efter godkännandet.
	const swapped = copy();
	const other = await sharp(original(swapped, HIDDEN_IMAGES[0])).toBuffer();
	writeFileSync(join(swapped, 'src/product-images', `${IDS.x}.webp`), other);
	writeFileSync(join(swapped, 'dist', approvedPath), other);
	assert.deepEqual(errors(swapped), [rejected]);
});

test('en godkänd bild får bara ligga på sin egen adress, och länkar tillåts inte', () => {
	const dir = copy();
	put(dir, 'dist/images/kopia.webp', original(dir, IDS.x));
	symlinkSync(join(dir, 'src/product-images', `${HIDDEN_IMAGES[0]}.webp`), join(dir, 'dist/lank.webp'));
	assert.deepEqual(errors(dir).sort(), [
		'images/kopia.webp: bild eller binärfil som inte finns i src/config/site-images.json.',
		'lank.webp: länkar är inte tillåtna i bygget.',
	]);
});

test('en produktoriginal kan inte godkännas som sajtbild', () => {
	const dir = copy();
	const content = original(dir, HIDDEN_IMAGES[0]);
	editJson(dir, 'src/config/site-images.json', (list) =>
		list.push({ file: 'public/images/start/x.webp', sha256: createHash('sha256').update(content).digest('hex'), use: 'startsida', source: 'test', rights: { status: 'egen', basis: 'test' } }),
	);
	put(dir, 'public/images/start/x.webp', content);
	put(dir, 'dist/images/start/x.webp', content);
	const found = errors(dir).join('\n');
	assert.match(found, /public\/images\/start\/x\.webp: är en produktbild/);
	assert.match(found, /^images\/start\/x\.webp: bild eller binärfil/m);
});

test('byggkontrollen kör samma bildskydd på ett färdigt bygge', () => {
	const dir = copy();
	put(dir, 'dist/neutral.png', 'inte ens en riktig bild');
	const result = spawnSync(process.execPath, ['scripts/check-site.mjs'], { cwd: dir, encoding: 'utf8' });
	assert.equal(result.status, 1);
	assert.match(result.stderr, /neutral\.png: bild eller binärfil/);
});

test('textfiler om opublicerade produkter i public/ stoppar bygget, oavsett namn och ändelse', () => {
	const dir = copy();
	const secret = 'Fiktiv Utkastmodell Z, 8765 mAh';
	const smuggled: Record<string, string> = {
		'a.txt': secret,
		'data/b.json': JSON.stringify({ modell: secret }),
		'c.css': `/* ${secret} */`,
		'd.mjs': `export default '${secret}';`,
		'e.html': '<p>8765 mAh utan något produktnamn</p>',
	};
	for (const [path, content] of Object.entries(smuggled)) put(dir, `public/${path}`, content);
	const result = build(dir);
	assert.notEqual(result.status, 0);
	for (const path of Object.keys(smuggled)) assert(result.output.includes(`public/${path}: `), `${path} stoppades inte`);
	assert(!existsSync(join(dir, 'dist')), 'dist/ ska vara borttagen');
});

test('en genererad sida som nämner en opublicerad produkt stoppar bygget', () => {
	const dir = copy();
	put(dir, 'src/pages/smyg.txt.ts', "export const GET = () => new Response('Snart: Fiktiv Utkastmodell Z');\n");
	const result = build(dir);
	assert.notEqual(result.status, 0);
	assert.match(result.output, /smyg\.txt: innehåller dolt innehåll \(products\/fiktiv-utkastmodell-z\)/);
	assert(!existsSync(join(dir, 'dist')));
});
