// Datafilen till Workern: det enda den får veta om priser och prisberoende betyg.
// Byggs ur publicerat innehåll. Workern prövar dessutom datumet vid varje visning.
import { isTestData } from './data/markers.ts';
import { getCurrentAssessment, publicCatalog } from './data/published.ts';
import type { Catalog } from './data/types.ts';
import { gatedValues, type GatedValues } from './price-gate.ts';

export interface GatedData {
	version: 1;
	/** Svenskt datum då filen byggdes. */
	generated: string;
	/** Nyckel: produktens adress, <varumärke>-<modell>. */
	products: Record<string, GatedValues>;
}

export function gatedData(catalog: Catalog, today: string): { data: GatedData; withheld: string[] } {
	const live = publicCatalog(catalog);
	const products: GatedData['products'] = {};
	/** Produkter vars bedömning hänvisar till ett pris som ändå inte får visas. */
	const withheld: string[] = [];
	for (const id of [...live.products.keys()].sort()) {
		const values = gatedValues(catalog, id, today);
		if (values) products[id] = values;
		else if (getCurrentAssessment(live, id)?.priceRef) withheld.push(id);
	}
	return { data: { version: 1, generated: today, products }, withheld };
}

/** Kontrollerar att den skrivna filen är exakt den som publicerat innehåll ger. */
export function findGatedDataErrors(json: string | null, catalog: Catalog): string[] {
	if (json === null) return ['Datafilen till Workern saknas. Kör "npm run build".'];
	try {
		const { generated } = JSON.parse(json) as GatedData;
		if (json === serializeGatedData(gatedData(catalog, generated).data)) return [];
	} catch (error) {
		return [`Datafilen till Workern godkänns inte: ${(error as Error).message}`];
	}
	return ['Datafilen till Workern stämmer inte med det publicerade innehållet.'];
}

/** Sista spärren innan filen skrivs: testdata får aldrig nå en riktig Worker. */
export function serializeGatedData(data: GatedData): string {
	const json = JSON.stringify(data, null, '\t') + '\n';
	if (isTestData(json)) throw new Error('Datafilen innehåller testdata och skrivs inte.');
	return json;
}
