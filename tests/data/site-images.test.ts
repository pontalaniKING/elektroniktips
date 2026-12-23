// Listan över godkända sajtbilder: stämmer med projektet, går att granska och kan inte missbrukas.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import sharp from 'sharp';
import { findProductLookalikes, LIST, readList, siteImages, type SiteImage } from '../../src/lib/data/site-images.ts';

const root = join(import.meta.dirname, '../..');
const temporary: string[] = [];
after(() => temporary.forEach((d) => rmSync(d, { recursive: true, force: true })));

/** En kopia av projektets bilder och lista, med en extra post. */
function projectWith(entry: Partial<SiteImage> & { file: string }, content: Buffer | string, original?: Buffer) {
	const dir = mkdtempSync(join(tmpdir(), 'lista-'));
	temporary.push(dir);
	for (const path of ['public', 'src/assets/fonts', LIST]) cpSync(join(root, path), join(dir, path), { recursive: true });
	const put = (path: string, data: Buffer | string) => {
		mkdirSync(dirname(join(dir, path)), { recursive: true });
		writeFileSync(join(dir, path), data);
	};
	if (original) put('src/product-images/bild-1.webp', original);
	put(entry.file, content);
	const added = {
		sha256: createHash('sha256').update(content).digest('hex'),
		use: 'startsida',
		source: 'PÅHITTAD källa',
		rights: { status: 'egen', basis: 'PÅHITTAD grund' },
		...entry,
	};
	put(LIST, JSON.stringify([...readList(dir), added]));
	const errors: string[] = [];
	const approved = siteImages(dir, errors);
	return { dir, errors: errors.join('\n'), approved: approved.some((e) => e.file === entry.file) };
}

test('alla poster i projektets lista är giltiga, har källa och rättighetsstatus', () => {
	const errors: string[] = [];
	assert.equal(siteImages(root, errors).length, readList(root).length);
	assert.deepEqual(errors, []);
});

test('listan är sorterad och har en uppgift per rad, så att ändringar syns i Git', () => {
	const list = readList(root);
	assert.deepEqual(list.map((e) => e.file), [...new Set(list.map((e) => e.file))].sort());
	assert.equal(readFileSync(join(root, LIST), 'utf8'), `${JSON.stringify(list, null, '\t')}\n`);
});

test('startsidans bild är dokumenterad som AI-genererad och bekräftad', () => {
	const hero = readList(root).filter((e) => e.use === 'startsida');
	assert.equal(hero.length, 11);
	for (const { source, rights } of hero) {
		assert.match(source, /^AI-genererad\. Filens metadata \(C2PA\) anger ChatGPT som bildmodell och 2026-12-02/);
		assert.equal(rights.status, 'ai-genererad');
		assert.equal(rights.confirmedBy, 'projektägaren');
		assert.match(source, /signaturen har inte verifierats kryptografiskt/);
		assert.equal(rights.verifiedAt, '2026-12-23');
	}
});

test('fel plats, saknad källa, obekräftad AI-bild och inbäddad bild avvisas', () => {
	const file = 'public/images/start/ny.webp';
	assert(projectWith({ file }, 'x').approved);
	for (const [entry, expected, content] of [
		[{ file: 'public/images/mobil.webp' }, /fel användning eller plats/, 'x'],
		[{ file, use: 'kategori' }, /fel användning eller plats/, 'x'],
		[{ file, use: 'produkt' }, /fel användning eller plats/, 'x'],
		[{ file, source: '' }, /källa och rättighetsstatus/, 'x'],
		[{ file, rights: { status: 'okänd', basis: 'b' } }, /källa och rättighetsstatus/, 'x'],
		[{ file, rights: { status: 'oklarad', basis: 'b' } }, /källa och rättighetsstatus/, 'x'],
		[{ file, rights: { status: 'ai-genererad', basis: 'b' } }, /kräver confirmedBy/, 'x'],
		[{ file, rights: { status: 'ai-genererad', basis: 'b', confirmedBy: 'x', verifiedAt: '2099-01-01' } }, /kräver confirmedBy/, 'x'],
		[{ file, sha256: '0'.repeat(64) }, /saknas eller har ändrats/, 'x'],
		[{ file: 'public/images/kategorier/ny.svg', use: 'kategori' }, /bäddar in/, '<svg><image href="a.png"/></svg>'],
	] as const) {
		const result = projectWith(entry, content);
		assert(!result.approved, String(expected));
		assert.match(result.errors, expected);
	}
});

test('en produktbild kan inte listas: varken identisk, omkodad eller skalad', async () => {
	// Ett påhittat mönster, ingen produktbild.
	const original = await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800"><rect width="800" height="800" fill="#fff"/><rect x="250" y="100" width="300" height="600" fill="#234"/><circle cx="330" cy="190" r="50" fill="#c33"/></svg>')).webp().toBuffer();
	const file = 'public/images/start/ny.webp';
	assert.match(projectWith({ file }, original, original).errors, /är en produktbild/);
	for (const copy of [
		await sharp(original).webp({ quality: 30 }).toBuffer(),
		await sharp(original).resize(300, 300).webp().toBuffer(),
		await sharp(original).jpeg({ quality: 50 }).toBuffer(),
	]) {
		const { dir } = projectWith({ file }, copy, original);
		assert.deepEqual(await findProductLookalikes(dir), [`${LIST}: ${file}: ser ut som en produktbild och kan inte godkännas som sajtbild.`]);
	}
	// Projektets egna bilder förväxlas inte med en produktbild.
	const { dir } = projectWith({ file: 'public/images/start/hero-800.webp' }, readFileSync(join(root, 'public/images/start/hero-800.webp')), original);
	assert.deepEqual(await findProductLookalikes(dir), []);
});
