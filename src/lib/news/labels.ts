/** Ämnen och säkerhetsnivåer för Apple-nyheter. Ordningen styr filtret på /apple-nyheter/. */
export const newsTopics = {
	iphone: { label: 'iPhone', icon: 'phone' },
	ios: { label: 'iOS och iPadOS', icon: 'shield' },
	watch: { label: 'Apple Watch', icon: 'watch' },
	mac: { label: 'Mac', icon: 'laptop' },
	ipad: { label: 'iPad', icon: 'tablet' },
	airpods: { label: 'AirPods', icon: 'headphones' },
	tjanster: { label: 'Tjänster och Apple Intelligence', icon: 'sparkle' },
} as const;

export const certainties = {
	bekraftat: { label: 'Bekräftat', explanation: 'Uppgifterna kommer från Apple.' },
	rapporterat: {
		label: 'Rapporterat',
		explanation: 'Uppgifterna kommer från användare eller medier. Apple har inte bekräftat dem.',
	},
	rykte: { label: 'Rykte', explanation: 'Uppgifterna är obekräftade och kan visa sig vara fel.' },
	spekulation: { label: 'Spekulation', explanation: 'Det här är en tolkning av ledtrådar, inte en uppgift om vad Apple har bestämt.' },
} as const;
