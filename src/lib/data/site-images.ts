// Reglerna för src/config/site-images.json: vilka bilder och binärfiler, utöver produktbilder,
// som får finnas i bygget.
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import sharp from 'sharp';

export const LIST = 'src/config/site-images.json';

/** Vad en post får vara och var den får ligga. Foton får bara finnas på startsidan, i guiderna och i nyheterna. */
const USES: Record<string, RegExp> = {
	kategori: /^public\/images\/kategorier\/[a-z0-9-]+\.svg$/,
	guide: /^public\/images\/guider\/[a-z0-9-]+\.(svg|avif|webp|jpg)$/,
	nyhet: /^public\/images\/nyheter\/[a-z0-9-]+\.(avif|webp|jpg)$/,
	reservbild: /^public\/images\/illustrationer\/[a-z0-9-]+\.svg$/,
	startsida: /^public\/images\/start\/[a-z0-9-]+\.(avif|webp|jpg)$/,
	ikon: /^public\/favicon\.(svg|ico)$/,
	typsnitt: /^src\/assets\/fonts\/[a-z0-9-]+\.woff$/,
};
/** "ai-genererad" kräver att någon har bekräftat ursprunget, med datum. */
const STATUS = ['egen', 'licens', 'ai-genererad'];

export type SiteImage = {
	file: string;
	sha256: string;
	use: string;
	source: string;
	rights: { status: string; basis: string; confirmedBy?: string; verifiedAt?: string };
};

const sha256 = (content: Buffer) => createHash('sha256').update(content).digest('hex');
const EMBEDDED = /data:|<image\b/i;

export const readList = (root: string): SiteImage[] => JSON.parse(readFileSync(join(root, LIST), 'utf8'));

export function productOriginals(root: string): { file: string; content: Buffer }[] {
	const dir = join(root, 'src/product-images');
	if (!existsSync(dir)) return [];
	return readdirSync(dir, { recursive: true, encoding: 'utf8' })
		.filter((file) => lstatSync(join(dir, file)).isFile() && extname(file) !== '.md')
		.map((file) => ({ file, content: readFileSync(join(dir, file)) }));
}

/** Godkända poster. Felaktiga poster rapporteras och släpper inte igenom något. */
export function siteImages(root: string, errors: string[]): SiteImage[] {
	const originals = new Set(productOriginals(root).map((o) => sha256(o.content)));
	return readList(root).filter((entry) => {
		const { file, sha256: hash, use, source, rights } = entry;
		const fail = (why: string) => (errors.push(`${LIST}: ${file}: ${why}`), false);
		if (originals.has(hash)) return fail('är en produktbild och kan inte godkännas som sajtbild.');
		if (!USES[use]?.test(file)) return fail(`fel användning eller plats ("${use}").`);
		if (!source?.trim() || !rights?.basis?.trim() || !STATUS.includes(rights.status)) {
			return fail('källa och rättighetsstatus (egen, licens eller ai-genererad) måste anges.');
		}
		const date = rights.verifiedAt ?? '';
		const today = new Date().toISOString().slice(0, 10);
		if (rights.status === 'ai-genererad' && (!rights.confirmedBy?.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today)) {
			return fail('en AI-genererad bild kräver confirmedBy och ett verifiedAt som inte ligger i framtiden.');
		}
		const path = join(root, file);
		if (!existsSync(path) || sha256(readFileSync(path)) !== hash) return fail('filen saknas eller har ändrats.');
		if (file.endsWith('.svg') && EMBEDDED.test(readFileSync(path, 'utf8'))) return fail('SVG-filen bäddar in en annan bild.');
		return true;
	});
}

/** Får en fil med det här innehållet ligga här i bygget? */
export const isListedAt = (list: SiteImage[], path: string, hash: string) =>
	list.some(
		(e) =>
			e.sha256 === hash &&
			(e.use === 'typsnitt' ? path.startsWith('_astro/fonts/') : e.file === `public/${path}`),
	);

const thumbnail = (content: Buffer) =>
	sharp(content).flatten({ background: '#ffffff' }).resize(32, 32, { fit: 'fill' }).toColourspace('srgb').raw().toBuffer();

/**
 * Extra skydd mot misstag: en listad bild som ser ut som ett produktoriginal stoppas, även om den
 * har kodats om eller skalats. Beskurna eller redigerade kopior upptäcks inte.
 */
export async function findProductLookalikes(root: string): Promise<string[]> {
	const originals = await Promise.all(
		productOriginals(root).map((o) => thumbnail(o.content).catch(() => null)),
	);
	const errors: string[] = [];
	for (const { file, use } of readList(root)) {
		const path = join(root, file);
		if (use === 'typsnitt' || file.endsWith('.ico') || !existsSync(path)) continue;
		const image = await thumbnail(readFileSync(path)).catch(() => null);
		if (!image) {
			errors.push(`${LIST}: ${file}: går inte att läsa som bild.`);
			continue;
		}
		const close = originals.some(
			(o) => o && o.length === image.length && o.reduce((sum, v, i) => sum + Math.abs(v - image[i]), 0) / o.length < 4,
		);
		if (close) errors.push(`${LIST}: ${file}: ser ut som en produktbild och kan inte godkännas som sajtbild.`);
	}
	return errors;
}
