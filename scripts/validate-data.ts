// Validerar src/content/ före varje bygge. "--lock" låser nya prisposter och publicerade bedömningar.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { addToLock, checkHistory, nextRevision, unrecorded, type Lock } from '../src/lib/data/history.ts';
import { loadCatalog } from '../src/lib/data/load.ts';
import { validateCatalog } from '../src/lib/data/validate.ts';
import { stockholmDate } from '../src/lib/ers/price.ts';

const lockFile = 'src/content/history.lock.json';
const writeLock = process.argv.includes('--lock');

const { catalog, errors } = loadCatalog('src/content');
let lock: Lock = existsSync(lockFile) ? JSON.parse(readFileSync(lockFile, 'utf8')) : {};

const today = stockholmDate(new Date());
const result = validateCatalog(catalog, today);
errors.push(...result.errors);
const revisions: [file: string, json: string][] = [];
if (writeLock && errors.length === 0) {
	for (const { kind, id } of unrecorded(catalog)) {
		const next = nextRevision(catalog, kind, id, today);
		if ('error' in next) errors.push(next.error!);
		else {
			catalog.history.set(next.key, next.record);
			revisions.push([`src/content/history/${next.key}.json`, JSON.stringify(next.record, null, '\t') + '\n']);
		}
	}
	lock = addToLock(catalog, lock);
}
errors.push(...checkHistory(catalog, lock));

for (const warning of result.warnings) console.warn(`Varning: ${warning}`);
if (errors.length) {
	console.error(`Datakontrollen stoppade bygget (${errors.length} fel):`);
	for (const error of errors) console.error(`- ${error}`);
	process.exit(1);
}
for (const [file, json] of revisions) {
	mkdirSync(dirname(file), { recursive: true });
	writeFileSync(file, json, { flag: 'wx' }); // skriver aldrig över en tidigare version
}
if (writeLock) writeFileSync(lockFile, JSON.stringify(lock, null, '\t') + '\n');
console.log(`Datakontroll: 0 fel, ${catalog.products.size} produkter, ${Object.keys(lock).length} låsta poster.`);
