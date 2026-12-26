// Körs i läsarens webbläsare. Hämtar värdena från Workern och fyller i de tomma platserna,
// och frågar igen så länge de visas. Vid minsta fel står "Visas inte" kvar. All text sätts
// som text, aldrig som HTML.
import { stockholmDate } from './ers/price.ts';
import { GROUPS, validate, type Expected } from './gated-validate.ts';
import type { GatedValues } from './price-gate.ts';

export const HIDDEN = 'Visas inte';
export const TIMEOUT_MS = 5000;
/** Så ofta frågas det igen medan värden visas. */
export const SHOWN_INTERVAL_MS = 60_000;
/** När inget visas behövs det bara för att värdena ska komma tillbaka. */
export const HIDDEN_INTERVAL_MS = 300_000;
/** Efter ett 429 (kvoten är slut eller för många anrop) frågar webbläsaren inte på så här länge. */
export const LIMITED_INTERVAL_MS = 1_800_000;
/** Enda uppgiften som sparas: till vilken tidpunkt väntan gäller. */
export const LIMITED_KEY = 'varden-vanta-till';
/** Utan mus, mushjul, tangent eller tryck så här länge slutar fliken att fråga. */
export const IDLE_MS = 300_000;
/**
 * Bara sådant en läsare gör. Inte scroll eller fokus: sidan kan själv utlösa dem, till exempel
 * när värdena döljs och sidan blir kortare.
 */
const ACTIVITY = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const;
const SLOTS = ['price', 'total', 'value'] as const;

const date = (day: string) =>
	new Intl.DateTimeFormat('sv-SE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
		new Date(`${day}T00:00:00Z`),
	);
const score = (value: number) => value.toLocaleString('sv-SE', { minimumFractionDigits: 1 });

export function reset(root: ParentNode) {
	for (const name of SLOTS) {
		const slot = root.querySelector(`[data-gated="${name}"]`);
		if (slot) slot.textContent = HIDDEN;
		const detail = root.querySelector<HTMLElement>(`[data-detail="${name}"]`);
		if (detail) {
			detail.replaceChildren();
			detail.hidden = true;
		}
	}
}

/** Fyller i prövade värden. Kastar vid en otillåten länk, innan sidan har ändrats. */
export function show(root: ParentNode, doc: Document, values: GatedValues) {
	const { price, value, total } = values;

	const element = (tag: string, ...children: (Node | string)[]) => {
		const node = doc.createElement(tag);
		node.append(...children);
		return node;
	};
	const link = (address: string, text: string) => {
		const url = new URL(address);
		if (url.protocol !== 'https:') throw new Error('Otillåten länk.');
		const node = element('a', text) as HTMLAnchorElement;
		node.href = url.href;
		node.rel = 'nofollow noopener';
		return node;
	};

	const texts: Partial<Record<(typeof SLOTS)[number], string>> = {
		price: `${price.amount.toLocaleString('sv-SE')} kr för ${price.variant}`,
	};
	const details: Partial<Record<(typeof SLOTS)[number], Node[]>> = {
		price: [element('p', 'Hos ', link(price.url, price.retailer), `. Priset kontrollerat ${date(price.verifiedAt)}.`)],
	};
	if (total) texts.total = `${score(total.score)} (${total.label})`;
	if (value) {
		texts.value = score(value.score);
		details.value = [
			element('p', value.motivation),
			element(
				'ul',
				...value.sources.map((s) =>
					element('li', `${GROUPS[s.group]}: `, link(s.url, `${s.publisher}, ${s.title}`), `. Kontrollerad ${date(s.checkedAt)}.`),
				),
				...value.tests.map((t) => element('li', `Eget test ${t.reference}: ${t.tester}, ${t.period}. ${t.method}`)),
			),
		];
	}

	for (const name of SLOTS) {
		const slot = root.querySelector(`[data-gated="${name}"]`);
		if (slot && texts[name]) slot.textContent = texts[name];
		const detail = root.querySelector<HTMLElement>(`[data-detail="${name}"]`);
		if (detail && details[name]) {
			detail.replaceChildren(...details[name]);
			detail.hidden = false;
		}
	}
}

export interface Environment {
	request: typeof fetch;
	now: () => number;
	setTimeout: (run: () => void, ms: number) => unknown;
	clearTimeout: (timer: any) => void;
	/** Falskt när läsaren inte har rört sidan på länge. */
	active: () => boolean;
	/** Delas av webbläsarens flikar. Saknas den gäller väntan bara den här sidan. */
	storage?: Pick<Storage, 'getItem' | 'setItem'>;
}

/** Ett anrop i taget. stop() döljer allt och gör att svar som är på väg inte används. */
export function createLoader(root: ParentNode, doc: Document, expected: Expected, environment: Partial<Environment> = {}) {
	const env: Environment = {
		request: (...args) => fetch(...args),
		now: () => Date.now(),
		setTimeout: (run, ms) => setTimeout(run, ms),
		clearTimeout: (timer) => clearTimeout(timer),
		active: () => true,
		...environment,
	};
	let latest = 0; // bara det senaste anropet får ändra sidan
	let pending: AbortController | null = null;
	let next: unknown;
	let shown = ''; // svaret som visas just nu
	let sleeping = false; // slutat fråga för att ingen rör sidan
	let blockedUntil = 0;

	/** Tid kvar av väntan efter ett 429, annars 0. Orimliga sparade värden räknas inte. */
	const waitLeft = () => {
		let stored = 0;
		try {
			stored = Number(env.storage?.getItem(LIMITED_KEY));
		} catch {}
		const left = [blockedUntil, stored].map((until) => until - env.now());
		return Math.max(0, ...left.filter((ms) => ms > 0 && ms <= LIMITED_INTERVAL_MS));
	};
	const block = () => {
		blockedUntil = env.now() + LIMITED_INTERVAL_MS;
		try {
			env.storage?.setItem(LIMITED_KEY, String(blockedUntil));
		} catch {}
	};

	const hide = () => {
		shown = '';
		reset(root);
	};
	const cancel = () => {
		latest++;
		env.clearTimeout(next);
		pending?.abort();
		pending = null;
	};
	const stop = () => {
		sleeping = false;
		cancel();
		hide();
	};
	const schedule = () => {
		const delay = waitLeft() || (shown ? SHOWN_INTERVAL_MS : HIDDEN_INTERVAL_MS);
		const due = env.now() + delay;
		next = env.setTimeout(() => {
			// En klart försenad timer betyder att datorn eller fliken har sovit.
			if (env.now() > due + TIMEOUT_MS) hide();
			// Ingen läser: ta bort värdena och vänta på att någon rör sidan igen.
			if (!env.active()) return sleep();
			check();
		}, delay);
	};

	const check = async () => {
		if (pending) return;
		sleeping = false;
		env.clearTimeout(next);
		if (waitLeft()) {
			hide();
			schedule();
			return;
		}
		const mine = ++latest;
		const controller = new AbortController();
		pending = controller;
		const limit = env.setTimeout(() => {
			if (mine !== latest) return;
			stop();
			schedule();
		}, TIMEOUT_MS);
		try {
			const response = await env.request(`/api/varden/${encodeURIComponent(expected.product)}`, {
				cache: 'no-store',
				redirect: 'error',
				signal: controller.signal,
			});
			if (response.status === 429) block();
			if (response.status !== 200 || !response.headers.get('content-type')?.startsWith('application/json')) {
				throw new Error('Oväntat svar.');
			}
			const body = await response.text();
			if (mine !== latest) return;
			// En läsare med klockan efter ska inte få se ett pris som har gått ut.
			const serverTime = Date.parse(response.headers.get('date') ?? '') || 0;
			const today = stockholmDate(new Date(Math.max(env.now(), serverTime)));
			const values = validate(JSON.parse(body), expected, today);
			if (!values) hide();
			else if (body !== shown) {
				hide();
				show(root, doc, values);
				shown = body;
			}
		} catch {
			if (mine !== latest) return;
			hide();
		} finally {
			env.clearTimeout(limit);
		}
		if (mine !== latest) return;
		pending = null;
		schedule();
	};
	/** Som stop(), men nästa sak läsaren gör startar kontrollen igen. */
	const sleep = () => {
		stop();
		sleeping = true;
	};
	return { check, stop, sleep, sleeping: () => sleeping };
}

export function start(doc: Document, win: Window, environment: Partial<Environment> = {}) {
	const root = doc.querySelector<HTMLElement>('[data-product]');
	if (!root || !root.querySelector('[data-gated]')) return;
	const { product = '', variantId = '', variant = '' } = root.dataset;
	const now = environment.now ?? (() => Date.now());
	let touched = now();
	const active = () => now() - touched < IDLE_MS;
	let storage = environment.storage;
	try {
		storage ??= win.localStorage;
	} catch {
		// Spärrad lagring: väntan gäller då bara så länge sidan finns kvar.
	}
	const loader = createLoader(root, doc, { product, variantId, variant }, { ...environment, active, storage });
	const { check, stop } = loader;
	// Sidan visas eller fliken väljs: räknas som att någon är där.
	const resume = () => {
		if (doc.visibilityState === 'hidden') return;
		touched = now();
		check();
	};

	// Inget visas eller hämtas medan sidan är dold, lämnad eller utan nät.
	doc.addEventListener('visibilitychange', () => (doc.visibilityState === 'hidden' ? stop() : resume()));
	win.addEventListener('pagehide', stop);
	win.addEventListener('pageshow', (event) => event.persisted && resume());
	win.addEventListener('offline', stop);
	// Att nätet kommer tillbaka säger inget om att någon läser.
	win.addEventListener('online', () => {
		if (doc.visibilityState === 'hidden') return;
		if (active()) check();
		else loader.sleep();
	});
	let pointer = '';
	for (const type of ACTIVITY) {
		win.addEventListener(
			type,
			(event) => {
				// En pekarhändelse utan förflyttning kommer från sidan, inte från läsaren.
				if (type === 'pointermove') {
					const { screenX, screenY } = event as PointerEvent;
					if (pointer === (pointer = `${screenX},${screenY}`)) return;
				}
				touched = now();
				if (loader.sleeping()) check();
			},
			{ passive: true },
		);
	}
	resume();
}
