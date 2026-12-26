// Grundregler för värden som får visas. Delas av bygget, Workern och webbläsaren.
// Inga beroenden: filen följer med ut i alla tre.

/** Lägre eller högre belopp än så här för en mobil är ett fel. */
export const MIN_AMOUNT = 1;
export const MAX_AMOUNT = 100_000;
/** Längsta namn (butik, variant, utgivare, testare), rubrik, brödtext och adress. */
export const MAX_NAME = 200;
export const MAX_TITLE = 300;
export const MAX_TEXT = 5000;
export const MAX_URL = 2000;

/** Text med innehåll och högst så många tecken. */
export const isText = (value: unknown, max: number): value is string =>
	typeof value === 'string' && value.trim() !== '' && value.length <= max;

/** Utan radbrytningar. Webbsidan skriver om dem, så att namnet inte längre går att jämföra. */
export const isSingleLine = (value: unknown): value is string =>
	typeof value === 'string' && !/[\n\v\f\r\u0085\u2028\u2029]/.test(value);

const decimals = (value: number, count: number) => Math.abs(value * 10 ** count - Math.round(value * 10 ** count)) < 1e-6;

/** Minst 1, högst 100 000 och högst hela ören. */
export const isAmount = (value: unknown): value is number =>
	typeof value === 'number' && value >= MIN_AMOUNT && value <= MAX_AMOUNT && decimals(value, 2);

/** Betyg 1,0–10,0 med högst en decimal. */
export const isRating = (value: unknown): value is number =>
	typeof value === 'number' && value >= 1 && value <= 10 && decimals(value, 1);

/** En fullständig https-adress utan inloggningsuppgifter. */
export function isHttpsUrl(value: unknown): value is string {
	if (typeof value !== 'string' || value.length > MAX_URL || !/^https:\/\/\S+$/.test(value)) return false;
	try {
		const url = new URL(value);
		return url.protocol === 'https:' && !url.username && !url.password;
	} catch {
		return false;
	}
}
