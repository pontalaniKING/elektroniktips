// Datafilen till Workern: det enda den får veta om priser och prisberoende betyg.
// Byggs ur publicerat innehåll. Workern prövar dessutom datumet vid varje visning.
import { isTestData } from './data/markers.ts';
import { getCurrentAssessment, publicCatalog } from './data/published.ts';
import type { Catalog } from './data/types.ts';
import { checkEntry, type GatedEntry } from './gated-validate.ts';
import { gatedValues } from './price-gate.ts';

export interface GatedData {
	version: 2;
	/** Svenskt datum då filen byggdes. */
	generated: string;
	/** Nyckel: produktens adress, <varumärke>-<modell>. */
	products: Record<string, GatedEntry>;
}

export function gatedData(catalog: Catalog, today: string): { data: GatedData; withheld: string[] } {
	const live = publicCatalog(catalog);
	const products: GatedData['products'] = {};
	/** Produkter vars bedömning hänvisar till ett pris som ändå inte får visas. */
	const withheld: string[] = [];
	for (const id of [...live.products.keys()].sort()) {
		const values = gatedValues(catalog, id, today);
		const priceRef = getCurrentAssessment(live, id)?.priceRef;
		if (values) {
			// Varianten hämtas ur innehållet, inte ur värdena, så att de kan jämföras.
			const variantId = live.prices.get(priceRef!)!.variant;
			const variant = live.products.get(id)!.variants.find((v) => v.id === variantId)!;
			const entry = { expected: { product: id, variantId: variant.id, variant: variant.name }, values };
			// Samma prövning som Workern och webbläsaren gör. Fel här stoppar bygget.
			try {
				checkEntry(id, entry, today);
			} catch (error) {
				throw new Error(`${id}: ${(error as Error).message}`);
			}
			products[id] = entry;
		} else if (priceRef) withheld.push(id);
	}
	return { data: { version: 2, generated: today, products }, withheld };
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
