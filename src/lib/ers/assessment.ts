// Validerar en sparad bedömning och avgör vad som får visas ett visst datum.
import { calculateErs, type ErsResult, type Scores } from './calculate.ts';
import { priceClass, priceStatus, validatePrice } from './price.ts';
import { isHttpsUrl, isRating } from './rules.ts';
import type { AreaId, Assessment, ErsArea, ErsModel, Evidence } from './types.ts';

/** Så många av de sju övriga områdena måste vara bedömda för att kunna jämföra värdet. */
export const MIN_AREAS_FOR_VALUE = 4;
export const MIN_COMPETITORS = 2;

const filled = (value: unknown) => typeof value === 'string' && value.trim() !== '';

/**
 * Parametrar som bara spårar besöket och inte väljer innehåll. Alla andra behålls,
 * eftersom till exempel ?id=1 och ?id=2 kan vara olika sidor.
 */
const TRACKING_PARAMS = new Set([
	'ref', 'gclid', 'dclid', 'gbraid', 'wbraid', 'fbclid', 'msclkid', 'ttclid', 'twclid',
	'mc_cid', 'mc_eid', 'igshid', '_ga', '_gl',
]);

/**
 * Nyckel för att avgöra om två adresser pekar på samma sida. Ignorerar http/https,
 * "www.", ankare, avslutande snedstreck, spårningsparametrar och parametrarnas ordning.
 * Sökvägens och parametrarnas skiftläge behålls. Annan text än webbadresser jämförs som den är.
 */
function pageKey(value: string): string {
	const text = value.trim();
	let url: URL;
	try {
		url = new URL(text);
	} catch {
		return text;
	}
	if (url.protocol !== 'http:' && url.protocol !== 'https:') return text;
	for (const name of [...url.searchParams.keys()]) {
		const lower = name.toLowerCase();
		if (TRACKING_PARAMS.has(lower) || lower.startsWith('utm_')) url.searchParams.delete(name);
	}
	url.searchParams.sort();
	const host = url.host.replace(/^www\./, '').replace(/\.(?=:|$)/, '');
	const path = url.pathname.replace(/\/+$/, '');
	const query = url.searchParams.toString();
	return `${host}${path}${query ? `?${query}` : ''}`;
}

function validateEvidence(area: ErsArea, evidence: Evidence[] | undefined): string[] {
	if (!Array.isArray(evidence) || evidence.length === 0) return [`${area.id}: underlag saknas.`];
	const errors: string[] = [];
	for (const item of evidence) {
		if (!['manufacturer', 'independent', 'own_test'].includes(item.type)) {
			errors.push(`${area.id}: okänd typ av underlag.`);
		}
		if (!filled(item.reference)) errors.push(`${area.id}: underlag saknar referens.`);
		if (item.type === 'own_test' && ![item.tester, item.period, item.method].every(filled)) {
			errors.push(`${area.id}: eget test kräver testare, testperiod och metod.`);
		}
	}
	if (area.requiresTest && !evidence.some((e) => e.type === 'independent' || e.type === 'own_test')) {
		errors.push(`${area.id}: tillverkarens uppgifter räcker inte. Oberoende eller eget test krävs.`);
	}
	return errors;
}

const toScores = (model: ErsModel, assessment: Assessment): Scores =>
	Object.fromEntries(
		model.areas.map(({ id }) => {
			const area = assessment.areas[id];
			return [id, area?.status === 'assessed' ? area.score : null];
		}),
	);

/**
 * Alla fel som ska stoppa bygget. Ett korrekt markerat "ej utvärderat" och ett
 * utgånget (historiskt) pris är inte fel.
 */
export function validateAssessment(
	model: ErsModel,
	assessment: Assessment,
	today: string,
	/** Priset är återkallat. Prisvärdheten visas då aldrig och det som bara gäller visningen prövas inte. */
	{ priceWithdrawn = false } = {},
): string[] {
	const errors: string[] = [];
	if (assessment.ratingVersion !== model.version) {
		errors.push(`Bedömningen gäller ${assessment.ratingVersion}, modellen är ${model.version}.`);
	}
	const known = new Set<string>(model.areas.map((a) => a.id));
	for (const id of Object.keys(assessment.areas)) {
		if (!known.has(id)) errors.push(`Okänt område: ${id}`);
	}

	for (const area of model.areas) {
		const entry = assessment.areas[area.id];
		if (!entry) {
			errors.push(`${area.id}: saknas. Markera området som ej utvärderat.`);
			continue;
		}
		if (entry.status === 'not_evaluated') continue;
		if (entry.status !== 'assessed') {
			errors.push(`${area.id}: okänd status.`);
			continue;
		}
		if (!isRating(entry.score)) errors.push(`${area.id}: betyget måste vara 1,0–10,0 med högst en decimal.`);
		if (!filled(entry.motivation)) errors.push(`${area.id}: motivering saknas.`);
		errors.push(...validateEvidence(area, entry.evidence));
	}

	if (assessment.areas.value?.status === 'assessed') {
		const { price } = assessment;
		if (!price) errors.push('value: prisvärdhet kräver en prisnotering.');
		else {
			if (!priceWithdrawn) errors.push(...validatePrice(price, today));
			// Prisets egen källa styrker priset, inte produktens egenskaper.
			const evidence = assessment.areas.value.evidence ?? [];
			const pricePage = pageKey(price.url ?? '');
			if (evidence.length && evidence.every((e) => pageKey(e.reference ?? '') === pricePage)) {
				errors.push('value: priset ensamt räcker inte. Underlag om produkten krävs.');
			}
		}
	}

	// Källorna för prisvärdheten skickas till läsaren tillsammans med priset.
	const valueArea = assessment.areas.value;
	if (valueArea?.status === 'assessed' && !priceWithdrawn) {
		if ((valueArea.evidence ?? []).some((e) => e.type !== 'own_test' && !isHttpsUrl(e.reference))) {
			errors.push('value: källorna måste ha https-adresser.');
		}
	}

	const software = assessment.areas.software;
	if (software?.status === 'assessed' && !filled(software.updatePromise)) {
		errors.push('software: beskriv uppdateringslöftet separat från kvaliteten.');
	}

	const value = assessment.areas.value;
	if (value?.status === 'assessed') {
		const others = model.areas.filter((x) => x.id !== 'value' && assessment.areas[x.id]?.status === 'assessed');
		if (others.length < MIN_AREAS_FOR_VALUE) {
			errors.push(`value: minst ${MIN_AREAS_FOR_VALUE} av de övriga områdena måste vara bedömda.`);
		}
		const competitors = value.competitors ?? [];
		const names = competitors.map((c) => c.name?.trim()).filter(Boolean);
		if (new Set(names.map((n) => n.toLowerCase())).size < MIN_COMPETITORS) {
			errors.push(`value: ange minst ${MIN_COMPETITORS} olika konkurrenter i samma prisklass.`);
		}
		for (const c of competitors) {
			const name = c.name?.trim();
			if (!name) errors.push('value: en konkurrent saknar namn.');
			else if (!value.motivation?.includes(name)) errors.push(`value: konkurrenten ${name} namnges inte i motiveringen.`);
			// En redaktör ska ha kontrollerat klassen, högst 60 dagar gammal kontroll.
			const checked = priceStatus(c.verifiedAt, today);
			if (!filled(c.verifiedBy) || checked.state === 'invalid') {
				errors.push(`value: prisklassen för ${name} är inte redaktionellt verifierad.`);
			}
			if (c.priceClass !== value.priceClass) {
				errors.push(`value: ${name} har prisklassen ${c.priceClass}, inte ${value.priceClass}.`);
			}
		}
		const amount = assessment.price?.amount;
		if (typeof amount === 'number' && amount > 0) {
			const expected = priceClass(model, amount);
			if (value.priceClass !== expected) {
				errors.push(`value: priset ${amount} kr hör till prisklassen ${expected}, inte ${value.priceClass}.`);
			}
		}
	}

	if (errors.length) return errors;

	const { total } = calculateErs(model, toScores(model, assessment));
	if (total === null && assessment.total !== undefined) {
		errors.push('Totalbetyg får inte sättas när ett område saknas.');
	} else if (total !== null && assessment.total !== total) {
		errors.push(`Sparat totalbetyg (${assessment.total}) stämmer inte med beräknat (${total}).`);
	}
	return errors;
}

export type AreaState =
	| { state: 'assessed'; score: number }
	| { state: 'not_evaluated' }
	/** Prisvärdhet vars prisunderlag har blivit för gammalt. */
	| { state: 'expired' };

export interface CurrentResult extends ErsResult {
	areas: Partial<Record<AreaId, AreaState>>;
}

/**
 * Det som får visas ett visst datum. Ändrar aldrig den sparade bedömningen.
 * Ett för gammalt pris påverkar bara prisvärdhet, och därmed totalbetyget.
 */
export function currentResult(model: ErsModel, assessment: Assessment, today: string): CurrentResult {
	const errors = validateAssessment(model, assessment, today);
	if (errors.length) throw new Error(errors.join(' '));

	const scores = toScores(model, assessment);
	const expired =
		scores.value !== null &&
		priceStatus(assessment.price!.verifiedAt, today).state !== 'current';
	if (expired) scores.value = null;

	const areas: CurrentResult['areas'] = {};
	for (const { id } of model.areas) {
		const score = scores[id];
		areas[id] =
			typeof score === 'number'
				? { state: 'assessed', score }
				: { state: id === 'value' && expired ? 'expired' : 'not_evaluated' };
	}
	return { ...calculateErs(model, scores), areas };
}
