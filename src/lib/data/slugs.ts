// Produktadresser: <varumärke>-<modell>. Filnamnet är adressen.

/** "Galaxy S+ Ö" blir "galaxy-s-plus-o". */
export const slugify = (text: string) =>
	text
		.normalize('NFD')
		.replace(/\p{M}/gu, '')
		.toLowerCase()
		.replaceAll('+', ' plus ')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');

/** Jämförelsenyckel: "x-1" och "x1" räknas som samma. */
export const compact = (text: string) => slugify(text).replaceAll('-', '');

export const productPath = (id: string) => `/produkter/mobiler/${id}/`;
