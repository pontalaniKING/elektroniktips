export interface NavLink {
	label: string;
	href: string;
}

// Produktkategorier som har en publicerad sida. Ordningen styr menyn, startsidan och /produkter/.
export const categories: (NavLink & { image: string })[] = [
	{ label: 'Mobiler', href: '/produkter/mobiler/', image: '/images/kategorier/mobiler.svg' },
	{ label: 'Datorer', href: '/produkter/datorer/', image: '/images/kategorier/datorer.svg' },
	{ label: 'Smarta hemmet', href: '/produkter/smarta-hem/', image: '/images/kategorier/smarta-hem.svg' },
	{ label: 'Laddare', href: '/produkter/laddare/', image: '/images/kategorier/laddare.svg' },
	{ label: 'Powerbanks', href: '/produkter/powerbanks/', image: '/images/kategorier/powerbanks.svg' },
	{ label: 'Mobiltillbehör', href: '/produkter/mobiltillbehor/', image: '/images/kategorier/mobiltillbehor.svg' },
];

// published: false = menypunkten är planerad men visas inte förrän avsnittet har innehåll.
const sections: (NavLink & { published: boolean })[] = [
	{ label: 'Start', href: '/', published: true },
	{ label: 'Jämför & välj', href: '/produkter/', published: true },
	{ label: 'Apple-nyheter', href: '/apple-nyheter/', published: true },
	{ label: 'Tekniknyheter', href: '/nyheter/', published: false },
	{ label: 'Guider & hjälp', href: '/guider/', published: true },
	{ label: 'Lär dig teknik', href: '/lar-dig/', published: false },
];

// Om oss, kontakt, integritetspolicy och cookies väntar på företagsuppgifter.
const about: (NavLink & { published: boolean })[] = [
	{ label: 'Så bedömer vi produkter', href: '/sa-bedomer-vi/', published: true },
	{ label: 'Om annonslänkar', href: '/annonslankar/', published: true },
	{ label: 'Om oss', href: '/om-oss/', published: false },
	{ label: 'Kontakta oss', href: '/kontakt/', published: false },
	{ label: 'Integritetspolicy', href: '/integritetspolicy/', published: false },
	{ label: 'Cookies', href: '/cookies/', published: false },
];

export const mainNav: NavLink[] = sections.filter((item) => item.published);
export const aboutNav: NavLink[] = about.filter((item) => item.published);
