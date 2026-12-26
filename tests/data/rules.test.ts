// Samma regler i bygget som i Workern och webbläsaren. Bara påhittade uppgifter.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadCatalog } from '../../src/lib/data/load.ts';
import { isSingleLine } from '../../src/lib/ers/rules.ts';
import { gatedData } from '../../src/lib/gated-data.ts';
import { buildDemo, IDS } from '../pages/demo.ts';

test('bygget avvisar två decimaler, http-länkar, fel valuta och för höga belopp', { timeout: 180_000 }, async () => {
	const dir = await buildDemo({ images: false });
	try {
		const only = (folder: string) => {
			const base = join(dir, 'src/content', folder);
			const name = readdirSync(base, { recursive: true, encoding: 'utf8' }).find((f) => f.endsWith('.json'))!;
			return join(base, name);
		};
		const price = only(`prices/${IDS.x}`);
		const assessment = only(`assessments/${IDS.x}`);
		const validate = () => spawnSync(process.execPath, ['scripts/validate-data.ts'], { cwd: dir, encoding: 'utf8' });
		const unchanged = validate();
		assert.equal(unchanged.status, 0, unchanged.stdout + unchanged.stderr);

		const cases: [string, string, (data: any) => void, RegExp][] = [
			['två decimaler', assessment, (a) => (a.areas.camera.score = 7.25), /högst en decimal/],
			['http till butiken', price, (p) => (p.url = 'http://butik.localhost/x'), /https-adress/],
			['fel valuta', price, (p) => (p.currency = 'EUR'), /SEK/],
			['för högt belopp', price, (p) => (p.amount = 100_001), /högst 100000/],
			['under 1 kr', price, (p) => (p.amount = 0.99), /minst 1 /],
			['för långt butiksnamn', price, (p) => (p.retailer = 'x'.repeat(201)), /längre än 200/],
			['för lång motivering', assessment, (a) => (a.areas.value.motivation += 'x'.repeat(5000)), /motiveringen .* 5000/],
		];
		// Gränserna själva godtas av prisregeln (prisklassen styrs av bedömningen).
		const original = readFileSync(price, 'utf8');
		for (const amount of [1, 100_000]) {
			writeFileSync(price, JSON.stringify({ ...JSON.parse(original), amount }));
			assert.doesNotMatch(validate().stderr, /Pris saknas eller är ogiltigt/, String(amount));
		}
		writeFileSync(price, original);
		// Priset prövas också när prisvärdheten inte bedöms.
		const assessed = readFileSync(assessment, 'utf8');
		const without = JSON.parse(assessed);
		without.areas.value = { status: 'not_evaluated', reason: 'Fiktiv orsak' };
		delete without.total;
		writeFileSync(assessment, JSON.stringify(without));
		for (const [what, change, message] of [
			['http', (p: any) => (p.url = 'http://butik.localhost/x'), /https-adress/],
			['för högt', (p: any) => (p.amount = 500_000), /högst 100000/],
			['under 1 kr', (p: any) => (p.amount = 0.5), /minst 1 /],
		] as const) {
			const data = JSON.parse(original);
			change(data);
			writeFileSync(price, JSON.stringify(data));
			const result = validate();
			assert.notEqual(result.status, 0, what);
			assert.match(result.stdout + result.stderr, message, what);
		}
		writeFileSync(price, original);
		writeFileSync(assessment, assessed);

		for (const [what, file, change, message] of cases) {
			const before = readFileSync(file, 'utf8');
			const data = JSON.parse(before);
			change(data);
			writeFileSync(file, JSON.stringify(data));
			const result = validate();
			writeFileSync(file, before);
			assert.notEqual(result.status, 0, what);
			assert.match(result.stdout + result.stderr, message, what);
		}
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

const LINE_BREAKS = ['\n', '\r\n', '\r', '\v', '\f', '\u0085', '\u2028', '\u2029'];

test('isSingleLine avvisar alla sorters radbrytningar men inte vanliga blanktecken', () => {
	for (const br of LINE_BREAKS) assert(!isSingleLine(`128${br}GB`), JSON.stringify(br));
	for (const ok of ['128 GB', '128\u00a0GB', '8/128 GB, blå', 'Pro Max']) assert(isSingleLine(ok), ok);
});

test('bygget stoppar en radbrytning i ett variantnamn, och ett återkallat pris byggs utan värden', { timeout: 180_000 }, async () => {
	const dir = await buildDemo({ images: false });
	try {
		const run = (script: string, ...args: string[]) =>
			spawnSync(process.execPath, [script, ...args], { cwd: dir, encoding: 'utf8' });
		const path = join(dir, 'src/content/products', `${IDS.y}.json`);
		const original = readFileSync(path, 'utf8');
		for (const br of ['\n', '\r\n', '\u2028']) {
			const product = JSON.parse(original);
			product.variants[0].name = `128${br}GB`;
			writeFileSync(path, JSON.stringify(product));
			const result = run('scripts/validate-data.ts');
			assert.notEqual(result.status, 0, JSON.stringify(br));
			assert.match(result.stderr, /får inte innehålla radbrytningar/, JSON.stringify(br));
		}
		writeFileSync(path, original);

		// Fast datum inom demoprisets giltighetstid. Utan det hade priset redan hunnit gå ut.
		const gated = () => Object.keys(gatedData(loadCatalog(join(dir, 'src/content')).catalog, '2026-10-02').data.products);
		assert.deepEqual(gated(), [IDS.x]);
		const price = join(dir, 'src/content/prices', IDS.x, '2026-10-01-butik.json');
		const before = readFileSync(price, 'utf8');
		writeFileSync(
			join(dir, 'src/content/withdrawals/2026-10-02-pris.json'),
			JSON.stringify({ kind: 'prices', item: `${IDS.x}/2026-10-01-butik`, date: '2026-10-02', approvedBy: 'demo', reason: 'INTERNORSAK fel pris' }),
		);
		const locked = run('scripts/validate-data.ts', '--lock');
		assert.equal(locked.status, 0, locked.stderr);
		assert.match(locked.stderr, /prisnoteringen .* är avpublicerad/);
		assert.equal(readFileSync(price, 'utf8'), before);
		assert.deepEqual(gated(), []);
		assert.equal(run('scripts/generate-gated-data.ts').status, 0);
		const history = run('scripts/history.ts').stdout;
		assert.match(history, /AVPUBLICERAD prices\/.*INTERNORSAK fel pris\n {2}bedömningen assessments\//);
		const built = run('node_modules/astro/bin/astro.mjs', 'build');
		assert.equal(built.status, 0, built.stdout + built.stderr);
		const page = readFileSync(join(dir, 'dist/produkter/mobiler', IDS.x, 'index.html'), 'utf8');
		assert.match(page, /data-gated="total"[^>]*>Visas inte</);
		assert.doesNotMatch(page, /data-variant-id|INTERNORSAK|butik\.localhost/);
		const checked = run('scripts/check-site.mjs');
		assert.equal(checked.status, 0, checked.stdout + checked.stderr);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
