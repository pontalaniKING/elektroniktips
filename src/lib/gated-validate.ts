// De enda reglerna för vad som får visas. Bygget prövar datafilen med dem, Workern prövar den
// igen vid varje anrop och webbläsaren prövar svaret. Ett enda fel eller okänt fält gör att
// ingenting visas. Webbläsarens kontroll kan inte hindra en läsare från att ändra sin egen sida.
import { gradeLabel } from './ers/calculate.ts';
import { priceStatus } from './ers/price.ts';
import { isAmount, isHttpsUrl, isRating, isSingleLine, isText, MAX_NAME, MAX_TEXT, MAX_TITLE } from './ers/rules.ts';
import type { GatedValues } from './price-gate.ts';

export const GROUPS = { independent: 'Oberoende test', manufacturer: 'Tillverkaren', authority: 'Myndighet' } as const;

/** Vilken produkt och variant värdena ska gälla. */
export interface Expected {
	product: string;
	variantId: string;
	variant: string;
}

function ensure(condition: unknown, what: string): asserts condition {
	if (!condition) throw new Error(`Svaret godkänns inte: ${what}.`);
}

/** Ett objekt med exakt de här fälten, varken fler eller färre. */
function fields(value: unknown, ...names: string[]): Record<string, unknown> {
	ensure(typeof value === 'object' && value !== null && !Array.isArray(value), 'inte ett objekt');
	const keys = Object.keys(value);
	ensure(keys.length === names.length && names.every((n) => keys.includes(n)), 'fel fält');
	return value as Record<string, unknown>;
}

const list = (value: unknown): unknown[] => {
	ensure(Array.isArray(value), 'inte en lista');
	return value;
};
const text = (value: unknown, max: number) => ensure(isText(value, max), 'text');
const score = (value: unknown) => ensure(isRating(value), 'betyg');
const link = (value: unknown) => ensure(isHttpsUrl(value), 'länk');
const host = (value: unknown) => new URL(value as string).hostname.replace(/^www\./, '');

/** Ett datum som finns och inte ligger i framtiden. */
function pastDay(value: unknown, today: string) {
	const status = priceStatus(value as string, today);
	ensure(status.state !== 'invalid', 'datum');
	return status;
}

/**
 * Ger värdena, eller null när svaret säger att inget får visas. Kastar vid allt annat.
 * @param today svenskt datum
 */
export function validate(body: unknown, expected: Expected, today: string): GatedValues | null {
	if (typeof body === 'object' && body !== null && (body as { values?: unknown }).values === null) {
		fields(body, 'values');
		return null;
	}
	const answer = fields(body, 'product', 'values');
	ensure(answer.product === expected.product, 'fel produkt');
	const values = fields(answer.values, 'price', 'value', 'total');

	const price = fields(values.price, 'amount', 'currency', 'variantId', 'variant', 'retailer', 'url', 'verifiedAt', 'validThrough');
	ensure(isAmount(price.amount), 'belopp');
	ensure(price.currency === 'SEK', 'valuta');
	ensure(expected.variantId && expected.variant, 'ingen variant angiven');
	ensure(price.variantId === expected.variantId && price.variant === expected.variant, 'fel variant');
	text(price.variant, MAX_NAME);
	ensure(isSingleLine(price.variant), 'radbrytning i varianten');
	text(price.retailer, MAX_NAME);
	link(price.url);
	const status = pastDay(price.verifiedAt, today);
	ensure(status.state === 'current', 'för gammalt pris');
	// Sista dagen räknas ut på nytt. Den som skickar svaret får inte förlänga den.
	ensure(price.validThrough === status.validThrough, 'fel giltighetstid');

	if (values.value !== null) {
		const value = fields(values.value, 'score', 'motivation', 'sources', 'tests');
		score(value.score);
		text(value.motivation, MAX_TEXT);
		const sources = list(value.sources);
		const tests = list(value.tests);
		ensure(sources.length + tests.length > 0, 'underlag saknas');
		for (const item of sources) {
			const source = fields(item, 'group', 'publisher', 'title', 'url', 'checkedAt');
			ensure(typeof source.group === 'string' && Object.hasOwn(GROUPS, source.group), 'okänd källtyp');
			text(source.publisher, MAX_NAME);
			text(source.title, MAX_TITLE);
			link(source.url);
			pastDay(source.checkedAt, today);
		}
		for (const item of tests) {
			const own = fields(item, 'reference', 'tester', 'period', 'method');
			[own.reference, own.tester, own.period].forEach((v) => text(v, MAX_NAME));
			text(own.method, MAX_TEXT);
		}
		// Samma regel som i innehållskontrollen: priskällan räcker inte som underlag.
		ensure(
			tests.length > 0 || sources.some((s) => host((s as { url: string }).url) !== host(price.url)),
			'underlag om produkten saknas',
		);
	}

	if (values.total !== null) {
		// Utan prisvärdhet finns inget totalbetyg. Vikterna räknas aldrig om.
		ensure(values.value !== null, 'totalbetyg utan prisvärdhet');
		const total = fields(values.total, 'score', 'label');
		score(total.score);
		ensure(total.label === gradeLabel(total.score as number), 'fel omdöme');
	}
	return values as unknown as GatedValues;
}

/** En produkt i datafilen: vad den ska gälla och värdena. */
export interface GatedEntry {
	expected: Expected;
	values: GatedValues;
}

/** Prövar en post i datafilen för en viss produktadress. Kastar vid minsta fel. */
export function checkEntry(slug: string, entry: unknown, today: string): GatedValues {
	const { expected, values } = fields(entry, 'expected', 'values');
	const { product, variantId, variant } = fields(expected, 'product', 'variantId', 'variant');
	ensure(product === slug, 'fel produkt');
	const checked = validate({ product: slug, values }, { product, variantId, variant } as Expected, today);
	ensure(checked, 'inga värden');
	return checked;
}
