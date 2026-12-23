import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findImageLeaks, findLeaks } from '../../src/lib/data/leaks.ts';
import { words } from '../../src/lib/data/product-mentions.ts';
import { slugify } from '../../src/lib/data/slugs.ts';
import { fictionalCatalog } from './fixtures.ts';

type Item = [brand: string, name: string, status: 'published' | 'draft'];
const idOf = (brand: string, name: string) => `${slugify(brand)}-${slugify(name)}`;

/** En katalog med just de här produkterna. */
function catalogOf(items: Item[]) {
	const catalog = fictionalCatalog();
	const template = catalog.products.get('test-telefon')!;
	catalog.brands = new Map(items.map(([brand]) => [slugify(brand), { name: brand }]));
	catalog.products = new Map(
		items.map(([brand, name, status]) => [idOf(brand, name), { ...template, brand: slugify(brand), name, model: name, status }]),
	);
	for (const map of [catalog.assessments, catalog.prices, catalog.reviews, catalog.comparisons, catalog.guides, catalog.history, catalog.withdrawals]) {
		map.clear();
	}
	return catalog;
}

/** Vilka dolda produkter spärren hittar i en sida. */
const leaks = (items: Item[], text: string, path = 'index.html') =>
	findLeaks([{ path, text }], catalogOf(items)).map((e) => e.match(/products\/([a-z0-9-]+)/)![1]);

/** Så som en publik produktsida nämner sin produkt. */
const page = (brand: string, name: string) =>
	`<title>${brand} ${name} – specifikationer</title><span class="eyebrow">${brand}</span><h1>${name}</h1>` +
	`<a href="/produkter/mobiler/${idOf(brand, name)}/">${name}</a>`;

const FAMILY = ['iPhone 15', 'iPhone 15 Pro', 'iPhone 15 Pro Max'];

test('ett dolt namn i familjen blockerar aldrig ett publicerat grannamn, åt något håll', () => {
	for (const hidden of FAMILY) {
		for (const live of FAMILY.filter((n) => n !== hidden)) {
			const items: Item[] = [['Apple', live, 'published'], ['Apple', hidden, 'draft']];
			assert.deepEqual(leaks(items, page('Apple', live)), [], `${hidden} dold, ${live} publik`);
		}
	}
});

test('iPhone 15, 15 Pro och 15 Pro Max hittas var för sig när de är dolda', () => {
	for (const hidden of FAMILY) {
		const items: Item[] = FAMILY.map((name) => ['Apple', name, name === hidden ? 'draft' : 'published']);
		const others = FAMILY.filter((n) => n !== hidden).map((n) => page('Apple', n)).join('');
		assert.deepEqual(leaks(items, others), [], `falsk träff för ${hidden}`);
		for (const text of [`<p>Snart: ${hidden}.</p>`, `${others}<li>Apple ${hidden}</li>`, `<img alt="${hidden}">`]) {
			assert.deepEqual(leaks(items, text), [idOf('Apple', hidden)], `${hidden}: ${text}`);
		}
	}
});

test('ett kortare publicerat namn döljer inte ett längre utkast', () => {
	const items: Item[] = [['Apple', 'iPhone 15', 'published'], ['Apple', 'iPhone 15 Pro', 'draft']];
	assert.deepEqual(leaks(items, `${page('Apple', 'iPhone 15')} och iPhone 15 Pro`), ['apple-iphone-15-pro']);
});

test('en okänd längre variant räknas som det dolda namnet, för säkerhets skull', () => {
	assert.deepEqual(leaks([['Apple', 'iPhone 15', 'draft']], 'iPhone 15 Plus'), ['apple-iphone-15']);
	// Men andra tal och andra ord är inte samma produkt.
	assert.deepEqual(leaks([['Apple', 'iPhone 15', 'draft']], 'iPhone 150 och MiniPhone 15'), []);
});

const TWINS: Item[] = [['Alfa', 'Modell 1', 'published'], ['Beta', 'Modell 1', 'draft']];
const ALFA_PAGE = 'produkter/mobiler/alfa-modell-1/index.html';

test('exakt samma produktnamn: det publika märket eller den egna sidan avgör', () => {
	// Den egna sidan och märket före namnet visar vilken som menas.
	assert.deepEqual(leaks(TWINS, `${page('Alfa', 'Modell 1')}<nav>Mobiler / Modell 1</nav>`, ALFA_PAGE), []);
	for (const text of ['Alfa Modell 1', '<span>Alfa</span><h3>Modell 1</h3>', '<img alt="Alfa Modell 1 framifrån">']) {
		assert.deepEqual(leaks(TWINS, text), [], text);
	}
});

test('exakt samma produktnamn: utan säker identitet godkänns det inte', () => {
	for (const text of ['Modell 1', '<h3>Modell 1</h3>', '<img alt="Modell 1">', 'Alfa Modell 1 och Modell 1']) {
		const errors = findLeaks([{ path: 'index.html', text }], catalogOf(TWINS));
		assert.equal(errors.length, 1, text);
		assert.match(errors[0], /tvetydigt produktnamn.*beta-modell-1/);
	}
});

test('exakt samma produktnamn: det dolda märket stoppas, även på den publika sidan', () => {
	for (const text of ['Beta Modell 1', '<a href="/produkter/mobiler/beta-modell-1/">x</a>', '<span>Beta</span> <h3>Modell 1</h3>']) {
		const errors = findLeaks([{ path: ALFA_PAGE, text }], catalogOf(TWINS));
		assert.equal(errors.length, 1, text);
		assert.match(errors[0], /innehåller dolt innehåll.*beta-modell-1/);
	}
	assert.deepEqual(leaks(TWINS, '', 'produkter/mobiler/beta-modell-1/index.html'), ['beta-modell-1']);
	// Utan publik namne är namnet i sig en läcka.
	assert.deepEqual(leaks([['Beta', 'Modell 1', 'draft']], 'Modell 1'), ['beta-modell-1']);
});

test('olika märken med liknande modellnamn hålls isär', () => {
	const items: Item[] = [['Alfa', 'Nova 5', 'published'], ['Beta', 'Nova 5 Pro', 'draft'], ['Gamma', 'Nova 50', 'draft']];
	assert.deepEqual(leaks(items, page('Alfa', 'Nova 5')), []);
	assert.deepEqual(leaks(items, 'Nova 5 Pro'), ['beta-nova-5-pro']);
	assert.deepEqual(leaks(items, 'Gamma Nova 50'), ['gamma-nova-50']);
});

test('versaler, mellanslag, bindestreck och HTML-koder spelar ingen roll', () => {
	const items: Item[] = [['Apple', 'iPhone 15 Pro', 'draft']];
	for (const text of [
		'IPHONE 15 PRO', 'iphone15pro', 'iPhone  15\n\tPro', 'iPhone-15-Pro', 'iPhone\u00a015\u2011Pro',
		'iPhone&nbsp;15&#160;Pro', 'iPhone&#x20;15 Pro', '{"t":"\\niPhone 15\\u00a0Pro"}', '?q=iPhone%2015%20Pro',
	]) {
		assert.deepEqual(leaks(items, text), ['apple-iphone-15-pro'], JSON.stringify(text));
	}
	assert.deepEqual(words('Galaxy S24+'), ['galaxy', 's', '24', 'plus']);
});

test('plustecknet skiljer modeller åt', () => {
	const items: Item[] = [['Samsung', 'Galaxy S24+', 'published'], ['Samsung', 'Galaxy S24', 'draft']];
	assert.deepEqual(leaks(items, page('Samsung', 'Galaxy S24+')), []);
	assert.deepEqual(leaks(items, 'GalaxyS24'), ['samsung-galaxy-s24']);
});

test('avpublicerade produkter skyddas på samma sätt', () => {
	const catalog = catalogOf([['Apple', 'iPhone 15', 'published'], ['Apple', 'iPhone 15 Pro', 'published']]);
	catalog.withdrawals.set('2026-10-02-x', {
		kind: 'products', item: 'apple-iphone-15', date: '2026-10-02', approvedBy: 'test-person', reason: 'skäl',
	});
	const find = (text: string) => findLeaks([{ path: 'index.html', text }], catalog);
	assert.deepEqual(find(page('Apple', 'iPhone 15 Pro')), []);
	assert.equal(find('<p>iPhone 15</p>').length, 1);
});

/** Ett utkast där namn, modell och bildfil skiljer sig åt. */
function draftWithImage() {
	const catalog = catalogOf([['Apple', 'iPhone 15', 'draft']]);
	const product = catalog.products.get('apple-iphone-15')!;
	product.name = 'iPhone 15 Black Edition';
	product.image = { ...product.image!, src: '/media/produkter/hemlig-bild.webp', alt: 'a', rights: { holder: 'h', basis: 'b' } };
	catalog.images = new Map([[product.image.src, 'abc']]);
	return catalog;
}

test('dolda produkter hittas via modell, delningslänk, bildadress och dolda tecken', () => {
	const catalog = draftWithImage();
	for (const text of [
		'Nya iPhone 15',
		'<meta name="description" content="Apple iPhone 15">',
		'https://x.se/?u=https%3A%2F%2Fy.se%2Fapple-iphone-15%2F',
		'<img src="/media/produkter/hemlig-bild.webp">',
		'iPho&shy;ne 15',
		'iPhone <strong>15</strong>',
		'<span class="a" data-astro-cid-x1>iPhone</span> 15',
	]) {
		assert.equal(findLeaks([{ path: 'index.html', text }], catalog).length, 1, text);
	}
});

test('ett filnamn med en dold produkt stoppas, även om bilden har gjorts om', () => {
	const catalog = draftWithImage();
	const find = (path: string) => findImageLeaks([{ path, sha256: 'annan' }], catalog);
	assert.match(find('images/apple-iphone-15-400.webp').join(), /filnamnet nämner dolt innehåll/);
	assert.deepEqual(find('images/kategorier/mobiler.svg'), []);
});

test('formatering mitt i ett publicerat längre namn ger inget falskt stopp', () => {
	const items: Item[] = [['Apple', 'iPhone 15 Pro', 'published'], ['Apple', 'iPhone 15', 'draft']];
	assert.deepEqual(leaks(items, '<h2>iPhone 15 <em>Pro</em></h2>'), []);
});

test('två tal slås inte ihop till ett modellnummer', () => {
	const items: Item[] = [['Apple', 'iPhone 15', 'draft']];
	assert.deepEqual(leaks(items, 'iPhone 1,5 meter, version 1.5 och iPhone 1 5'), []);
});

test('ett namn som bara är siffror kräver märket eller adressen', () => {
	const items: Item[] = [['Xiaomi', '14', 'draft']];
	assert.deepEqual(leaks(items, 'Sida 14 av 20, 14 dagar'), []);
	for (const text of ['Xiaomi 14', '/produkter/mobiler/xiaomi-14/']) {
		assert.deepEqual(leaks(items, text), ['xiaomi-14'], text);
	}
});

const HIDDEN_PRO: Item[] = [['Apple', 'iPhone 15 Pro', 'draft']];
const SPLIT: [string, string][] = [
	['text och länk', '<p>Vi väntar på iPhone <a href="/x/">15 Pro</a>.</p>'],
	['länk och text', '<p><a href="/x/">iPhone</a> 15 Pro kommer.</p>'],
	['flera element', '<div><h2>iPhone</h2><p>15</p></div><ul><li>Pro</li></ul>'],
	['tabellceller', '<table><tr><td>iPhone</td><td>15</td><td>Pro</td></tr></table>'],
	['radbrytning', 'iPhone<br>15<br/>Pro'],
	['strong', 'iPhone <strong>15</strong> Pro'],
	['em', '<em>iPhone</em> <em>15</em> <em>Pro</em>'],
	['span utan mellanrum', '<span class="a">iPhone</span><span title="x > y">15</span><span>Pro</span>'],
	['mitt i ett ord', 'iPh<span>one</span> 15 P<em>ro</em>'],
	['mitt i ett tal', 'iPhone 1<strong>5</strong> Pro'],
	['kommentar mitt i namnet', 'iPhone <!-- x -->15 Pro'],
	['länkar utan mellanrum', '<a>Nyheter</a><a>iPhone 15 Pro</a>'],
	['kodad HTML i ett flöde', '<rss><description>iPhone &lt;strong&gt;15&lt;/strong&gt; Pro</description></rss>'],
	['CDATA', '<rss><description><![CDATA[iPhone <em>15</em> Pro]]></description></rss>'],
	['skript med mindre än', '<p>x</p><script>if (a<b) t = "iPhone 15 Pro"; c>d</script>'],
];

test('ett dolt namn som delas upp i HTML hittas i den sammanhängande texten', () => {
	for (const [label, text] of SPLIT) assert.deepEqual(leaks(HIDDEN_PRO, text), ['apple-iphone-15-pro'], label);
});

test('uppdelade publika namn ger inget falskt stopp för ett kortare utkast', () => {
	const items: Item[] = [['Apple', 'iPhone 15 Pro', 'published'], ['Apple', 'iPhone 15', 'draft']];
	// Delat på flera block går det inte att säkert säga att det längre namnet menas.
	const overBlocks = new Set(['flera element', 'tabellceller', 'radbrytning']);
	for (const [label, text] of SPLIT) {
		assert.deepEqual(leaks(items, text), overBlocks.has(label) ? ['apple-iphone-15'] : [], label);
	}
});

test('ett längre publikt namn täcker inte ett dolt namn över en blockgräns', () => {
	const hidden: Item[] = [['Apple', 'iPhone 15', 'draft'], ['Apple', 'iPhone 15 Pro', 'published']];
	for (const text of [
		'<h2>Apple iPhone 15</h2><p>Pro och contra</p>',
		'<td>Apple iPhone 15</td><td>Pro</td>',
		'<p>Apple iPhone 15<br>Pro och contra</p>',
	]) {
		assert.deepEqual(leaks(hidden, text), ['apple-iphone-15'], text);
	}
	assert.deepEqual(leaks(hidden, '<h2>Apple <span>iPhone 15</span> <em>Pro</em></h2>'), []);
});
