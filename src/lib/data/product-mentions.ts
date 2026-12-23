// Hittar vilka dolda produkter en text nämner. Hela namn jämförs, aldrig delsträngar av ord, och ett
// längre publikt namn går före ett kortare dolt: "iPhone 15 Pro" är inte "iPhone 15". Ett namn som
// både en publik och en dold produkt bär godkänns bara när sidan visar vilken som menas.
import { fullName } from '../product-name.ts';

export interface NamedProduct {
	/** Den stabila referensen: avgör vilken produkt det är, och om den är publik. */
	id: string;
	brand: string;
	model: string;
	name: string;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ensp: ' ', emsp: ' ', thinsp: ' ', plus: '+', hyphen: '-', shy: '' };

/** Tar bort skrivsätt i HTML, JSON och adresser som annars klistrar ihop eller delar ord. */
const decode = (text: string) =>
	text
		.replace(/&#(x[0-9a-f]+|\d+);/gi, (all, n) => {
			const code = Number(n[0].toLowerCase() === 'x' ? `0${n}` : n);
			return code <= 0x10ffff ? String.fromCodePoint(code) : all;
		})
		.replace(/&([a-z]+);/gi, (all, n) => ENTITIES[n.toLowerCase()] ?? all)
		.replace(/\\u([0-9a-f]{4})/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
		.replace(/\\[nrt]/g, ' ')
		.replace(/%([0-7][0-9a-f])/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
		.replace(/[\u00ad\u200b-\u200d\u2060\ufeff]/g, ''); // osynliga tecken inne i ord

const TAG = /<\/?[a-z][^\s/>]*(?:[^>"']|"[^"]*"|'[^']*')*>/gi;
const MARKUP = /<\/?[a-z][^\s/>]*(?:[^>"']|"[^"]*"|'[^']*')*>|<!(?:--|\[CDATA\[)/i;
const ATTRIBUTE = /=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
/** Formatering som kan stå mitt i ett tal: "1<b>5</b>" visas som 15. */
const INLINE = 'a|abbr|b|bdi|cite|code|data|del|dfn|em|font|i|ins|kbd|label|mark|q|s|small|span|strong|sub|sup|time|u|var|wbr';
const INLINE_TAG = new RegExp(`^</?(?:${INLINE})(?![\\w-])`, 'i');
/** Markerar i den synliga texten var ett block börjar eller slutar, till exempel ett stycke. */
const BLOCK = ' \u0001 ';
const INSIDE_NUMBER = new RegExp(`(?<=\\d)(?:</?(?:${INLINE})\\b[^<>]*>)+(?=\\d)`, 'gi');

/**
 * Det en läsare kan möta i en fil: den synliga texten i ett sammanhang, och för sig varje
 * attributvärde, kommentar och skript. Text utan HTML prövas som den är.
 */
export function readableParts(source: string, depth = 0): string[] {
	if (depth > 2) return [source];
	if (!MARKUP.test(source)) {
		// Kodad HTML, till exempel i ett flöde eller i JSON, tolkas efter avkodningen.
		const decoded = decode(source);
		return decoded !== source && MARKUP.test(decoded) ? readableParts(decoded, depth + 1) : [source];
	}
	const parts: string[] = [];
	const attributes = (tag: string) => {
		for (const [, a, b, c] of tag.matchAll(ATTRIBUTE)) parts.push(...readableParts(a ?? b ?? c, depth + 1));
	};
	/** Skript och kommentarer prövas både råa och tolkade, eftersom "<" där inte alltid är HTML. */
	const code = (content: string) => parts.push(content, ...readableParts(content, depth + 1));
	const visible = source
		.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, ' $1 ')
		.replace(/<!--([\s\S]*?)-->/g, (_, content) => (code(content), ''))
		.replace(/<(script|style)\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/\1\s*>/gi, (_, _tag, attrs, content) => {
			attributes(attrs);
			code(content);
			return ' ';
		})
		.replace(INSIDE_NUMBER, '')
		.replace(TAG, (tag) => (attributes(tag), INLINE_TAG.test(tag) ? ' ' : BLOCK));
	// Filer utan HTML i början (json, js, txt) prövas även råa.
	if (!source.trimStart().startsWith('<')) parts.push(source);
	return [...readableParts(visible, depth + 1), ...parts];
}

/**
 * Orden i en text, utan skillnad på versaler, mellanslag och bindestreck. Bokstäver och siffror
 * delas ("iPhone15" = "iPhone 15") och plustecken räknas som ett ord ("S24+" är inte "S24").
 */
export const words = (text: string): string[] =>
	decode(text)
		.normalize('NFKD')
		.replace(/\p{M}/gu, '')
		.toLowerCase()
		.replaceAll('+', ' plus ')
		.match(/\p{L}+|\p{N}+/gu) ?? [];

const NUMBER = /^\p{N}/u;

/** Lägger ett ord till en nyckel. Två tal hålls isär, så att "1,5" inte blir "15". */
const join = (key: string, previous: string | undefined, word: string) =>
	key + (previous !== undefined && NUMBER.test(previous) && NUMBER.test(word) ? '.' : '') + word;

/** Jämförelsenyckel för ett helt namn. */
export const nameKey = (text: string) => words(text).reduce((key, word, i, all) => join(key, all[i - 1], word), '');

/**
 * Sätten att nämna en produkt: namnet och modellen, med eller utan märket, och adressen.
 * Bara siffror ("14") säger inte vilken produkt det är. Då krävs märket eller adressen.
 */
const keysOf = (p: NamedProduct) =>
	[p.name, p.model, fullName(p.brand, p.name), fullName(p.brand, p.model), p.id]
		.map(nameKey)
		.filter((key) => /\p{L}/u.test(key));

/**
 * Returnerar en funktion som ger de dolda produkter en text nämner. Värdet är sant när namnet
 * även bärs av en publik produkt och sidan inte visar vilken som menas. "pageId" är den publika
 * produkt vars egen sida texten står på.
 */
export function hiddenMentions(publicProducts: NamedProduct[], hiddenProducts: NamedProduct[]) {
	const hidden = new Map<string, string[]>();
	for (const p of hiddenProducts) {
		for (const key of new Set(keysOf(p))) hidden.set(key, [...(hidden.get(key) ?? []), p.id]);
	}
	const visible = new Set(publicProducts.flatMap(keysOf));
	/** Bara namn som ingen dold produkt delar säger säkert att den publika menas. */
	const certain = new Set([...visible].filter((key) => !hidden.has(key)));
	const own = new Map(publicProducts.map((p) => [p.id, new Set(keysOf(p))]));
	const longest = Math.max(0, ...[...visible, ...hidden.keys()].map((key) => key.length));

	return (text: string, pageId?: string): Map<string, boolean> => {
		const onPage = pageId === undefined ? undefined : own.get(pageId);
		const found = new Map<string, boolean>();
		for (const part of readableParts(text)) {
			const list: string[] = [];
			/** Ordnummer där ett nytt block börjar. */
			const breaks = new Set<number>();
			for (const block of part.split(BLOCK.trim())) {
				breaks.add(list.length);
				list.push(...words(block));
			}
			/** Sista ordet i det längsta säkert publika namn som har börjat hittills. */
			let coveredTo = -1;
			for (let start = 0; start < list.length; start++) {
				const matches: { key: string; end: number }[] = [];
				let joined = '';
				for (let end = start; end < list.length; end++) {
					joined = join(joined, end > start ? list[end - 1] : undefined, list[end]);
					if (joined.length > longest) break;
					if (certain.has(joined) || onPage?.has(joined)) coveredTo = Math.max(coveredTo, end);
					if (hidden.has(joined)) matches.push({ key: joined, end });
				}
				// Ett dolt namn som helt ryms i ett säkert publikt är det publika som nämns. Fortsättningen
				// måste stå i samma block: "iPhone 15" följt av ett stycke "Pro och contra" är inte 15 Pro.
				for (const { key, end } of matches) {
					let covered = end <= coveredTo;
					for (let i = end + 1; covered && i <= coveredTo; i++) covered = !breaks.has(i);
					if (covered) continue;
					for (const id of hidden.get(key)!) found.set(id, (found.get(id) ?? true) && visible.has(key));
				}
			}
		}
		return found;
	};
}
