// Intern granskning. "npm run history" listar allt, "npm run history -- products/<id>" visar versionerna.
import { loadCatalog } from '../src/lib/data/load.ts';

const { catalog } = loadCatalog('src/content');
const wanted = process.argv[2];
const matches = (kind: string, item: string) => !wanted || `${kind}/${item}` === wanted;

for (const r of [...catalog.history.values()].filter((r) => matches(r.kind, r.item))) {
	console.log(`${r.kind}/${r.item}  version ${r.revision}  ${r.recordedAt}  godkänd av ${r.approvedBy}: ${r.note}`);
	if (wanted) console.log(JSON.stringify(r.facts, null, 2));
}
for (const [id, a] of catalog.assessments) {
	if (a.status === 'published' && matches('assessments', id)) {
		console.log(`assessments/${id}  totalt ${a.total ?? 'inget'}  godkänd av ${a.approvedBy}`);
		if (wanted) console.log(JSON.stringify(a, null, 2));
	}
}
for (const w of [...catalog.withdrawals.values()].filter((w) => matches(w.kind, w.item))) {
	console.log(`AVPUBLICERAD ${w.kind}/${w.item}  ${w.date}  godkänd av ${w.approvedBy}: ${w.reason}`);
	if (w.kind !== 'prices') continue;
	for (const [id, a] of catalog.assessments) {
		if (a.priceRef === w.item) console.log(`  bedömningen assessments/${id} bygger på det återkallade priset`);
	}
}
