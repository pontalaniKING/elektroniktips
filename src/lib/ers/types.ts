// Gemensamma typer för ERS. Modellen (vikter) är skild från bedömningen (betyg).

export type AreaId =
	| 'camera'
	| 'battery'
	| 'display'
	| 'performance'
	| 'software'
	| 'build'
	| 'usability'
	| 'value';

export interface ErsArea {
	readonly id: AreaId;
	readonly label: { readonly sv: string };
	/** Vikt i hela procent. */
	readonly weight: number;
	/** Sant om tillverkarens uppgifter inte räcker ensamma för ett betyg. */
	readonly requiresTest: boolean;
}

export interface ErsModel {
	readonly version: string;
	readonly category: string;
	readonly areas: readonly ErsArea[];
	/** Prisklasser i stigande ordning, för prisvärdhetsjämförelsen. */
	readonly priceClasses: readonly { readonly id: string; readonly from: number; readonly label: string }[];
}

export type Evidence =
	| { type: 'manufacturer' | 'independent'; reference: string }
	| { type: 'own_test'; reference: string; tester: string; period: string; method: string };

/** Redaktionell kontroll av en konkurrents prisklass. Inget konkurrentpris sparas. */
export interface Competitor {
	name: string;
	priceClass: string;
	verifiedBy: string;
	verifiedAt: string;
	sourceUrl?: string;
}

export type AreaAssessment =
	| {
			status: 'assessed';
			score: number;
			motivation: string;
			evidence: Evidence[];
			/** Bara mjukvara: uppdateringslöftet, skilt från kvaliteten i `motivation`. */
			updatePromise?: string;
			/** Bara prisvärdhet: prisklass och namngivna konkurrenter i den. */
			priceClass?: string;
			competitors?: Competitor[];
	  }
	| { status: 'not_evaluated'; reason?: string };

export interface PriceObservation {
	amount: number;
	currency: string;
	retailer: string;
	market: 'SE';
	url: string;
	/** Datum för senaste verifiering, ÅÅÅÅ-MM-DD. */
	verifiedAt: string;
}

export interface Assessment {
	ratingVersion: string;
	areas: Partial<Record<AreaId, AreaAssessment>>;
	/** Sparat totalbetyg. Utelämnas om något område saknas. */
	total?: number;
	/** Prisnoteringen som prisvärdhetsbetyget bygger på. */
	price?: PriceObservation;
}
