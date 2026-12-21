// ERS 1.0 för mobiltelefoner. Ändra aldrig en publicerad modell – skapa en ny version.
import type { ErsArea, ErsModel } from '../types.ts';

const area = (id: ErsArea['id'], sv: string, weight: number, requiresTest = false): ErsArea =>
	Object.freeze({ id, label: Object.freeze({ sv }), weight, requiresTest });

export const smartphone10: ErsModel = Object.freeze({
	version: 'ERS-1.0',
	category: 'mobiler',
	// Första versionen av prisklasserna. Varje klass börjar vid `from` kronor.
	priceClasses: Object.freeze([
		Object.freeze({ id: 'under-3000', from: 0, label: 'Under 3 000 kr' }),
		Object.freeze({ id: '3000-5999', from: 3000, label: '3 000–5 999 kr' }),
		Object.freeze({ id: '6000-9999', from: 6000, label: '6 000–9 999 kr' }),
		Object.freeze({ id: 'from-10000', from: 10000, label: 'Från 10 000 kr' }),
	]),
	areas: Object.freeze([
		area('camera', 'Kamera', 15, true),
		area('battery', 'Batteri', 15, true),
		area('display', 'Skärm', 15, true),
		area('performance', 'Prestanda', 15, true),
		area('software', 'Mjukvara', 15, true),
		area('build', 'Byggkvalitet', 10, true),
		area('usability', 'Användarvänlighet', 5, true),
		area('value', 'Prisvärdhet', 10),
	]),
});
