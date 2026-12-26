// Den enda platsen där ERS-betyg räknas ut. Heltalsaritmetik undviker flyttalsfel.
import type { AreaId, ErsModel } from './types.ts';

export type Scores = Partial<Record<AreaId, number | null>>;

export interface ErsResult {
	/** Avrundat till en decimal, eller null om något område saknas. */
	total: number | null;
	/** Oavrundat värde, eller null. */
	exact: number | null;
	label: string | null;
	missing: AreaId[];
}

const LABELS: readonly (readonly [minTenths: number, label: string])[] = [
	[90, 'Exceptionell'],
	[80, 'Mycket bra'],
	[70, 'Bra'],
	[60, 'Godkänd'],
	[50, 'Genomsnittlig'],
	[30, 'Svag'],
	[10, 'Mycket svag'],
];

/**
 * Vad räknaren kan räkna med: 1,0–10,0 och hundradelar. Betyg som sparas eller visas får ha
 * högst en decimal; det prövas med isRating i rules.ts.
 */
export function isValidScore(score: unknown): score is number {
	return (
		typeof score === 'number' &&
		score >= 1 &&
		score <= 10 &&
		Math.abs(score * 100 - Math.round(score * 100)) < 1e-7
	);
}

/** Avrundar halva uppåt till en decimal och returnerar tiondelar (7,95 → 80). */
const toTenths = (score: number) => Math.floor((Math.round(score * 100) + 5) / 10);

export const roundScore = (score: number) => toTenths(score) / 10;

export function gradeLabel(score: number): string {
	if (!isValidScore(score)) throw new RangeError(`Ogiltigt betyg: ${score}`);
	const tenths = toTenths(score);
	return LABELS.find(([min]) => tenths >= min)![1];
}

export function validateModel(model: ErsModel): string[] {
	const errors: string[] = [];
	const ids = model.areas.map((a) => a.id);
	if (new Set(ids).size !== ids.length) errors.push('Modellen har samma område flera gånger.');
	for (const { id, weight } of model.areas) {
		if (!Number.isInteger(weight) || weight <= 0) errors.push(`Ogiltig vikt för ${id}: ${weight}`);
	}
	const sum = model.areas.reduce((total, a) => total + a.weight, 0);
	if (sum !== 100) errors.push(`Vikterna summerar till ${sum} %, inte 100 %.`);
	return errors;
}

/**
 * Räknar ut totalbetyget. Saknas ett område blir det inget totalbetyg –
 * vikterna fördelas aldrig om. Kastar fel vid ogiltig modell eller ogiltigt betyg.
 */
export function calculateErs(model: ErsModel, scores: Scores): ErsResult {
	const modelErrors = validateModel(model);
	if (modelErrors.length) throw new Error(modelErrors.join(' '));

	const known = new Set<string>(model.areas.map((a) => a.id));
	const unknown = Object.keys(scores).filter((id) => !known.has(id));
	if (unknown.length) throw new Error(`Okänt område: ${unknown.join(', ')}`);

	const missing: AreaId[] = [];
	let sum = 0; // hundradels poäng × procent
	for (const { id, weight } of model.areas) {
		const score = scores[id];
		if (score === null || score === undefined) {
			missing.push(id);
			continue;
		}
		if (!isValidScore(score)) throw new RangeError(`Ogiltigt betyg för ${id}: ${score}`);
		sum += Math.round(score * 100) * weight;
	}
	if (missing.length) return { total: null, exact: null, label: null, missing };

	const total = Math.floor((sum + 500) / 1000) / 10;
	return { total, exact: sum / 10000, label: gradeLabel(total), missing };
}
