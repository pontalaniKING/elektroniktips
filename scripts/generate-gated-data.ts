// Skriver worker/generated/gated-data.json. Körs vid bygget, efter datakontrollen.
// Filen ligger utanför dist/ och Git.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { loadCatalog } from '../src/lib/data/load.ts';
import { stockholmDate } from '../src/lib/ers/price.ts';
import { gatedData, serializeGatedData } from '../src/lib/gated-data.ts';

const file = 'worker/generated/gated-data.json';
rmSync(file, { force: true }); // en äldre fil får aldrig ligga kvar om något går fel

const { catalog, errors } = loadCatalog('src/content');
if (errors.length) {
	console.error(`Datafilen skrevs inte:\n- ${errors.join('\n- ')}`);
	process.exit(1);
}
const { data, withheld } = gatedData(catalog, stockholmDate(new Date()));
for (const id of withheld) {
	console.warn(`Varning: inga värden för ${id}. Priset är för gammalt, saknar variant eller underlaget stämmer inte.`);
}
mkdirSync('worker/generated', { recursive: true });
writeFileSync(file, serializeGatedData(data));
console.log(`Datafil: ${Object.keys(data.products).length} produkter med prisberoende värden.`);
