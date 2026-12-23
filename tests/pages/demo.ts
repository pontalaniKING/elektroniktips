// Fiktiv demokatalog för sidtester och lokal granskning. Skrivs bara till tillfälliga kopior.
// Saknar testdatamarkörer med flit, så att den kan byggas med de vanliga spärrarna.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import sharp from 'sharp';

const repo = resolve(import.meta.dirname, '../..');
const ok = { status: 'published', approvedBy: 'demo' };
const cite = (source: string, evidenceType: string, title: string) => ({
	source,
	title,
	url: `https://${source}.localhost/${title.toLowerCase().replaceAll(' ', '-')}`,
	checkedAt: '2026-10-01',
	evidenceType,
});
const maker = cite('fiktiv-tillverkare', 'manufacturer', 'Specifikationer');
const lab = cite('fiktivt-testlabb', 'independent', 'Fiktivt mobiltest');
const media = cite('fiktiv-redaktion', 'independent', 'Fiktiv recension');

/** Värden som aldrig får synas i ett statiskt bygge. */
export const SECRETS = {
	amount: 5437,
	total: '7,7',
	valueMotivation: 'Fiktiv jämförelse med Rivalmobil A och Rivalmobil B.',
	note: 'INTERNANTECKNING rättad vikt',
	reason: 'INTERNORSAK bildrätten upphörde',
};

const PRODUCTS = {
	x: { id: 'fiktiv-exempelmodell-x', model: 'Exempelmodell X', color: '#3867c8', file: 'fiktiv-exempelmodell-x' },
	y: { id: 'fiktiv-exempelmodell-y', model: 'Exempelmodell Y', color: '#2f8f6b', file: 'fiktiv-exempelmodell-y' },
	draft: { id: 'fiktiv-utkastmodell-z', model: 'Utkastmodell Z', color: '#b5532f', file: 'bild-1' },
	withdrawn: { id: 'fiktiv-avpublicerad-modell-w', model: 'Avpublicerad modell W', color: '#7a4fa3', file: 'bild-2' },
};
/** Utkastets och den avpublicerades bilder har filnamn som inte säger något om produkten. */
export const HIDDEN_IMAGES = [PRODUCTS.draft.file, PRODUCTS.withdrawn.file];
export const IDS = Object.fromEntries(Object.entries(PRODUCTS).map(([k, p]) => [k, p.id])) as Record<keyof typeof PRODUCTS, string>;

const json = (dir: string, path: string, data: unknown) => {
	mkdirSync(dirname(join(dir, path)), { recursive: true });
	writeFileSync(join(dir, path), JSON.stringify(data, null, '\t'));
};

const product = (model: string, image: string, weight: number | null) => ({
	...ok,
	name: model,
	model,
	brand: 'fiktiv',
	category: 'mobiler',
	specifications: [
		{ key: 'screen-size', value: 6.1, citations: [maker, lab, media] },
		{ key: 'battery-capacity', value: 4321, citations: [maker] },
		{ key: 'weight', value: weight, citations: weight === null ? [] : [lab] },
	],
	variants: [{ id: 'gb128', name: '128 GB', specifications: [{ key: 'storage', value: 128, citations: [maker] }] }],
	image: {
		src: `/media/produkter/${image}.webp`,
		alt: `Illustration av Fiktiv ${model}`,
		rights: { holder: 'Demo', basis: 'Egen illustration', type: 'egen', verifiedBy: 'demo', verifiedAt: '2026-10-01', allowCrop: false, credit: 'Fiktiv bildangivelse' },
	},
});

function assessment(productId: string, scores: Record<string, number | null>) {
	const areas = Object.fromEntries(
		Object.entries(scores).map(([id, score]) => [
			id,
			score === null
				? { status: 'not_evaluated', reason: 'Inget oberoende underlag finns ännu.' }
				: {
						status: 'assessed',
						score,
						motivation: `Fiktiv motivering som visar hur underlaget för området redovisas.`,
						evidence: [
							{ type: 'independent', citation: lab },
							...(id === 'camera' ? [{ type: 'independent', citation: media }, { type: 'manufacturer', citation: maker }] : []),
						],
						...(id === 'software' && { updatePromise: 'Fiktivt löfte om fem års uppdateringar.' }),
						...(id === 'value' && {
							motivation: SECRETS.valueMotivation,
							priceClass: '3000-5999',
							competitors: ['Rivalmobil A', 'Rivalmobil B'].map((name) => ({ name, priceClass: '3000-5999', verifiedBy: 'demo', verifiedAt: '2026-10-01' })),
						}),
					},
		]),
	);
	const complete = Object.values(scores).every((s) => s !== null);
	return {
		...ok,
		product: productId,
		ratingVersion: 'ERS-1.0',
		market: 'SE',
		testingType: 'research',
		reviewDate: '2026-10-01',
		lastVerified: '2026-10-01',
		author: 'demo',
		confidence: { level: 'Medium', reason: 'Fiktivt underlag: en oberoende källa och tillverkarens uppgifter.' },
		areas,
		...(complete && { total: 7.7, priceRef: `${productId}/2026-10-01-butik` }),
	};
}

/** Kopierar projektet, fyller i demokatalogen, godkänner och bygger. Returnerar mappen. */
export async function buildDemo({ images = true } = {}): Promise<string> {
	const dir = mkdtempSync(join(tmpdir(), 'demo-'));
	for (const path of ['src', 'public', 'scripts', 'package.json', 'astro.config.mjs', 'tsconfig.json']) {
		cpSync(join(repo, path), join(dir, path), { recursive: true });
	}
	symlinkSync(join(repo, 'node_modules'), join(dir, 'node_modules'));
	const content = (path: string, data: unknown) => json(dir, `src/content/${path}.json`, data);

	content('authors/demo', { name: 'Demoredaktör', role: 'Redaktör', bio: 'Fiktiv' });
	content('brands/fiktiv', { name: 'Fiktiv' });
	for (const [id, publisher, type] of [
		['fiktiv-tillverkare', 'Fiktiv AB', 'manufacturer'],
		['fiktivt-testlabb', 'Fiktiva Testlabbet', 'test_lab'],
		['fiktiv-redaktion', 'Fiktiva Redaktionen', 'media'],
	]) {
		content(`sources/${id}`, { publisher, type, homepage: `https://${id}.localhost/` });
	}
	mkdirSync(join(dir, 'src/product-images'), { recursive: true });
	// Y saknar alltid bild, så att reservbilden prövas. Utan "images" saknar alla det.
	const demoProduct = (key: keyof typeof PRODUCTS, weight: number | null) => {
		const { image, ...item } = product(PRODUCTS[key].model, PRODUCTS[key].file, weight);
		return images && key !== 'y' ? { ...item, image } : item;
	};
	for (const [key, p] of Object.entries(PRODUCTS)) {
		const item = demoProduct(key as keyof typeof PRODUCTS, key === 'y' ? null : 180);
		if ('image' in item) {
			// Enfärgad testfil, ingen produktbild. Behövs för att pröva spärrarna för bilder.
			await sharp({ create: { width: 800, height: 800, channels: 3, background: p.color } })
				.webp()
				.toFile(join(dir, `src/product-images/${p.file}.webp`));
		}
		content(`products/${p.id}`, key === 'draft' ? { ...item, status: 'draft' } : item);
	}
	content(`prices/${IDS.x}/2026-10-01-butik`, {
		product: IDS.x, variant: 'gb128', amount: SECRETS.amount, currency: 'SEK', retailer: 'Fiktiva Butiken', market: 'SE',
		url: 'https://butik.localhost/x', verifiedAt: '2026-10-01',
	});
	const scores = { camera: 8, battery: 7, display: 9, performance: 8, software: 8, build: 7, usability: 8, value: 6 };
	content(`assessments/${IDS.x}/2026-10-01`, assessment(IDS.x, scores));
	content(`assessments/${IDS.y}/2026-10-01`, assessment(IDS.y, { ...scores, battery: null, value: null }));

	const run = (script: string, ...args: string[]) =>
		execFileSync(process.execPath, [script, ...args], {
			cwd: dir,
			stdio: 'pipe',
			env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' },
		});
	run('scripts/validate-data.ts', '--lock');
	// En rättelse, så att sidan får "Uppdaterad", och en avpublicering.
	content(`products/${IDS.x}`, { ...demoProduct('x', 181), revisionNote: SECRETS.note });
	content('withdrawals/2026-10-02-demo', {
		kind: 'products', item: IDS.withdrawn, date: '2026-10-02', approvedBy: 'demo', reason: SECRETS.reason,
	});
	run('scripts/validate-data.ts', '--lock');
	run('scripts/validate-data.ts');
	run('scripts/generate-gated-data.ts');
	run('node_modules/astro/bin/astro.mjs', 'build');
	return dir;
}
