// 60-dagarsregeln. Fristående, så att den kan användas av både bygget och en framtida server.
import { isAmount, isHttpsUrl, isText, MAX_AMOUNT, MAX_NAME, MIN_AMOUNT } from './rules.ts';
import type { ErsModel, PriceObservation } from './types.ts';

export const MAX_PRICE_AGE_DAYS = 60;
const DAY_MS = 86_400_000;

export type PriceStatus =
	| { state: 'current' | 'expired'; ageDays: number; validThrough: string }
	| { state: 'invalid'; reason: 'format' | 'future' };

/** Prisklassen för ett belopp i kronor. */
export const priceClass = (model: ErsModel, amount: number) =>
	model.priceClasses.filter((c) => amount >= c.from).at(-1)!.id;

/** Tolkar ÅÅÅÅ-MM-DD. Ger null för fel format eller datum som inte finns. */
function parseDay(value: unknown): number | null {
	if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
	const time = Date.parse(`${value}T00:00:00Z`);
	if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== value) return null;
	return time / DAY_MS;
}

/** Kalenderdatumet i Sverige vid en viss tidpunkt. */
export function stockholmDate(now: Date): string {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone: 'Europe/Stockholm',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
	}).formatToParts(now);
	const part = (type: string) => parts.find((p) => p.type === type)!.value;
	return `${part('year')}-${part('month')}-${part('day')}`;
}

/** Dag 0–60 efter verifieringen är giltig. Dag 61 är ogiltig. */
export function priceStatus(verifiedAt: string, today: string): PriceStatus {
	const now = parseDay(today);
	if (now === null) throw new RangeError(`Ogiltigt dagens datum: ${today}`);

	const verified = parseDay(verifiedAt);
	if (verified === null) return { state: 'invalid', reason: 'format' };
	if (verified > now) return { state: 'invalid', reason: 'future' };

	const ageDays = now - verified;
	return {
		state: ageDays <= MAX_PRICE_AGE_DAYS ? 'current' : 'expired',
		ageDays,
		validThrough: new Date((verified + MAX_PRICE_AGE_DAYS) * DAY_MS).toISOString().slice(0, 10),
	};
}

/** Kontrollerar att prisnoteringen är komplett. Åldern prövas av priceStatus. */
export function validatePrice(price: PriceObservation, today: string): string[] {
	const errors: string[] = [];
	if (!isAmount(price.amount)) errors.push(`Pris saknas eller är ogiltigt (minst ${MIN_AMOUNT} och högst ${MAX_AMOUNT} kr).`);
	if (price.currency !== 'SEK') errors.push('Valutan måste vara SEK.');
	if (!isText(price.retailer, MAX_NAME)) errors.push(`Butik saknas eller är längre än ${MAX_NAME} tecken.`);
	if (price.market !== 'SE') errors.push('Priset måste gälla den svenska marknaden (SE).');
	if (!isHttpsUrl(price.url)) errors.push('Källadressen saknas eller är inte en giltig https-adress.');
	const status = priceStatus(price.verifiedAt, today);
	if (status.state === 'invalid') {
		errors.push(
			status.reason === 'future'
				? `Verifieringsdatumet ligger i framtiden: ${price.verifiedAt}`
				: `Ogiltigt verifieringsdatum: ${price.verifiedAt}`,
		);
	}
	return errors;
}
