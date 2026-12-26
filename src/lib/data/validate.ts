// Regler som spänner över flera filer. Ett fel här stoppar bygget.
import { validateAssessment } from '../ers/assessment.ts';
import { smartphone10 } from '../ers/models/smartphone-1.0.ts';
import { priceStatus, validatePrice } from '../ers/price.ts';
import { isSingleLine, isText, MAX_NAME, MAX_TEXT, MAX_TITLE } from '../ers/rules.ts';
import { testingType } from '../ers/testing-type.ts';
import type { AreaId, Assessment, ErsModel, Evidence } from '../ers/types.ts';
import { isRecorded } from './history.ts';
import { isTestData } from './markers.ts';
import { compact, slugify } from './slugs.ts';
import type { AssessmentRecord, Catalog, VersionedKind } from './types.ts';
import { isWithdrawn } from './withdrawals.ts';
import { fullName } from '../product-name.ts';
import { nameKey } from './product-mentions.ts';

/** Vilken modell som gäller för en kategori och ERS-version. */
const MODELS: Record<string, ErsModel> = { 'mobiler@ERS-1.0': smartphone10 };

const PRICE_WARNING_DAYS = 50;
const VERIFICATION_WARNING_DAYS = 180;

/** Vilka utgivartyper som får styrka varje underlagstyp, så att läsaren aldrig vilseleds. */
const ALLOWED_SOURCES: Record<string, string[]> = {
	independent: ['test_lab', 'media', 'authority'],
	manufacturer: ['manufacturer', 'official'],
	authority: ['authority', 'official'],
};
/** Ett pris i fri text skulle ligga kvar i den statiska sidan efter 60 dagar. */
const PRICE_IN_TEXT = /\d[\d\s.,]*\s?(kr\b|kronor|sek\b|:-)/i;

/** Produktbilder är kvadratiska WebP med denna sida. */
const IMAGE_SIZE = 800;

/** Översätter en sparad bedömning till ERS-kärnans form. */
export function toErsAssessment(record: AssessmentRecord, catalog: Catalog): Assessment {
	const areas: Assessment['areas'] = {};
	for (const [id, area] of Object.entries(record.areas)) {
		areas[id as AreaId] =
			area.status === 'not_evaluated'
				? area
				: {
						...area,
						evidence: area.evidence.map(
							(e): Evidence =>
								e.type === 'own_test' ? e : { type: e.type, reference: e.citation.url },
						),
					};
	}
	return {
		ratingVersion: record.ratingVersion,
		areas,
		total: record.total,
		price: record.priceRef ? catalog.prices.get(record.priceRef) : undefined,
	};
}

const host = (url: string) => new URL(url).hostname.replace(/^www\./, '');

type ProductRecord = Catalog['products'] extends Map<string, infer P> ? P : never;

/** Krav på bilden till en publik produkt: dokumenterad rätt, format och mått. */
export function imageErrors(catalog: Catalog, where: string, image: ProductRecord['image'], today: string): string[] {
	const errors: string[] = [];
	if (!image) return errors;
	const { rights } = image;
	const missing: (keyof typeof rights)[] = (['type', 'verifiedBy', 'verifiedAt', 'allowCrop'] as const).filter(
		(k) => rights[k] === undefined,
	);
	if (rights.type === 'licens') missing.push(...(['sourceUrl', 'termsUrl'] as const).filter((k) => !rights[k]));
	if (rights.type === 'tillstand' && !rights.reference) missing.push('reference');
	if (missing.length) errors.push(`${where}: bildrätten är inte dokumenterad. Saknas: ${missing.join(', ')}.`);
	if (rights.verifiedBy && !catalog.authors.has(rights.verifiedBy)) {
		errors.push(`${where}: bildrätten är kontrollerad av en okänd person ${rights.verifiedBy}.`);
	}
	if (rights.verifiedAt && rights.verifiedAt > today) {
		errors.push(`${where}: bildrättens kontrolldatum ligger i framtiden.`);
	}
	if (!catalog.images.has(image.src)) return errors; // saknad fil har ett eget fel
	const size = catalog.imageSizes.get(image.src);
	if (!image.src.endsWith('.webp') || !size) errors.push(`${where}: bilden ska vara en WebP-fil.`);
	else if (size.width !== IMAGE_SIZE || size.height !== IMAGE_SIZE) {
		errors.push(`${where}: bilden ska vara ${IMAGE_SIZE} × ${IMAGE_SIZE} px, inte ${size.width} × ${size.height}.`);
	}
	return errors;
}

export function validateCatalog(catalog: Catalog, today: string): { errors: string[]; warnings: string[] } {
	const errors: string[] = [];
	const warnings: string[] = [];
	const { authors, sources, brands, categories, products, prices, assessments } = catalog;

	for (const [name, collection] of Object.entries(catalog)) {
		for (const [id, data] of collection as Map<string, unknown>) {
			if (isTestData(JSON.stringify(data))) {
				errors.push(`${name}/${id}: innehåller testdata. Testdata hör hemma i tests/.`);
			}
		}
	}

	const approval = (where: string, item: { status: string; approvedBy?: string }) => {
		if (item.status !== 'published') return;
		if (!item.approvedBy) errors.push(`${where}: publicering kräver approvedBy.`);
		else if (!authors.has(item.approvedBy)) errors.push(`${where}: okänd godkännare ${item.approvedBy}.`);
	};

	const isCurrent = (id: string, record: AssessmentRecord) =>
		![...assessments].some(
			([other, a]) =>
				other !== id && a.product === record.product && a.status === 'published' && a.reviewDate > record.reviewDate,
		);

	const checkCitation = (
		where: string,
		c: { source: string; evidenceType: string; checkedAt: string },
		published: boolean,
		latest = today,
	) => {
		const source = sources.get(c.source);
		if (!source) return void errors.push(`${where}: okänd källa ${c.source}.`);
		if (published && source.type === 'leak') errors.push(`${where}: läckor får inte styrka publicerade uppgifter.`);
		else if (!ALLOWED_SOURCES[c.evidenceType].includes(source.type)) {
			const what = c.evidenceType === 'independent' ? 'vara en oberoende källa' : `styrka underlagstypen ${c.evidenceType}`;
			errors.push(`${where}: ${c.source} (${source.type}) kan inte ${what}.`);
		}
		if (c.checkedAt > latest) errors.push(`${where}: källan är kontrollerad efter ${latest}.`);
	};

	const staticText = (where: string, texts: unknown[]) => {
		if (texts.some((t) => typeof t === 'string' && PRICE_IN_TEXT.test(t))) {
			errors.push(`${where}: skriv inga priser i fri text. Priset visas bara ur prisnoteringen.`);
		}
	};

	// Adresser: <varumärke>-<modell>, unika även när bara bindestreck eller skiljetecken skiljer.
	const taken = new Map<string, string>();
	const claim = (key: string, where: string) => {
		const other = taken.get(key);
		if (other && other !== where) errors.push(`${where}: dubblett av ${other}.`);
		taken.set(key, where);
	};
	for (const [id, brand] of brands) claim(`brand:${compact(brand.name)}`, `brands/${id}`);
	for (const [id, product] of products) {
		const where = `products/${id}`;
		claim(`address:${compact(id)}`, where);
		claim(`model:${product.brand}:${compact(product.model)}`, where);
		const expected = `${product.brand}-${slugify(product.model)}`;
		// Efter publicering ligger adressen fast, även om modellnamnet rättas.
		const locked = [...catalog.history.values()].some((r) => r.kind === 'products' && r.item === id);
		if (locked ? !id.startsWith(`${product.brand}-`) : id !== expected) {
			errors.push(`${where}: filnamnet ska vara ${expected}.json (varumärke och modell).`);
		}
	}

	for (const [id, product] of products) {
		const where = `products/${id}`;
		approval(where, product);
		if (product.status === 'published') {
			const specs = [product, ...product.variants].flatMap((x) => x.specifications);
			staticText(where, [product.name, product.image?.alt, product.image?.rights.credit, ...specs.map((s) => s.value)]);
			if (!isWithdrawn(catalog, 'products', id)) errors.push(...imageErrors(catalog, where, product.image, today));
		}
		if (!brands.has(product.brand)) errors.push(`${where}: okänt varumärke ${product.brand}.`);
		if (product.image && !catalog.images.has(product.image.src) && !isWithdrawn(catalog, 'products', id)) {
			errors.push(`${where}: bildfilen ${product.image.src} finns inte i src/product-images/.`);
		}
		const category = categories.get(product.category);
		if (!category) {
			errors.push(`${where}: okänd kategori ${product.category}.`);
			continue;
		}
		const keys = new Set(category.specTemplate.map((s) => s.key));
		const variants = product.variants.map((v) => v.id);
		if (new Set(variants).size !== variants.length) errors.push(`${where}: två varianter har samma id.`);
		// En avpublicerad fil får inte ändras, och dess varianter visas aldrig.
		for (const v of isWithdrawn(catalog, 'products', id) ? [] : product.variants) {
			if (!isText(v.name, MAX_NAME)) errors.push(`${where}: variantnamnet för ${v.id} saknas eller är längre än ${MAX_NAME} tecken.`);
			else if (!isSingleLine(v.name)) errors.push(`${where}: variantnamnet för ${v.id} får inte innehålla radbrytningar.`);
		}
		for (const specs of [product.specifications, ...product.variants.map((v) => v.specifications)]) {
			const seen = new Set<string>();
			for (const spec of specs) {
				const at = `${where}: ${spec.key}`;
				if (!keys.has(spec.key)) errors.push(`${at}: finns inte i kategorins specifikationsmall.`);
				if (seen.has(spec.key)) errors.push(`${at}: anges flera gånger.`);
				seen.add(spec.key);
				if (spec.value !== null && spec.citations.length === 0) errors.push(`${at}: värdet saknar källa.`);
				for (const c of spec.citations) checkCitation(at, c, product.status === 'published');
			}
		}
	}

	for (const [id, price] of prices) {
		const where = `prices/${id}`;
		const [folder, file] = id.split('/');
		const product = products.get(price.product);
		// En återkallad notering visas aldrig och får inte ändras. Därför stoppar dess variant eller
		// värden inte bygget. Filen, produkten och placeringen krävs fortfarande för spårbarheten.
		const retired = isWithdrawn(catalog, 'prices', id);
		if (!product) errors.push(`${where}: okänd produkt ${price.product}.`);
		else if (retired) {
			// Inget mer att pröva här.
		} else if (!price.variant) {
			errors.push(`${where}: variant saknas. Ange vilken av produktens varianter priset gäller.`);
		} else if (!product.variants.some((v) => v.id === price.variant)) {
			errors.push(`${where}: okänd variant ${price.variant}.`);
		}
		if (folder !== price.product || !file.startsWith(`${price.verifiedAt}-`)) {
			errors.push(`${where}: ska ligga som ${price.product}/${price.verifiedAt}-<butik>.json.`);
		}
		// Varje prisnotering prövas, också om ingen prisvärdhet bedöms.
		if (!retired) {
			errors.push(...validatePrice(price, today).map((e) => `${where}: ${e}`));
		}
	}

	for (const [id, record] of assessments) {
		const where = `assessments/${id}`;
		const published = record.status === 'published';
		approval(where, record);
		if (id !== `${record.product}/${record.reviewDate}`) {
			errors.push(`${where}: ska ligga som ${record.product}/${record.reviewDate}.json.`);
		}
		if (!authors.has(record.author)) errors.push(`${where}: okänd skribent ${record.author}.`);
		if (record.reviewDate > today) errors.push(`${where}: reviewDate ligger i framtiden.`);
		if (record.lastVerified < record.reviewDate || record.lastVerified > today) {
			errors.push(`${where}: lastVerified måste ligga mellan reviewDate och idag.`);
		}

		if (published) {
			const texts = Object.entries(record.areas).flatMap(([areaId, area]) => {
				if (area.status === 'not_evaluated') return [area.reason];
				if (areaId === 'value') return [];
				return [area.motivation, 'updatePromise' in area ? area.updatePromise : undefined];
			});
			staticText(where, [...texts, record.confidence.reason]);
		}

		const independent = new Set<string>();
		for (const [areaId, area] of Object.entries(record.areas)) {
			if (area.status !== 'assessed') continue;
			for (const e of area.evidence) {
				if (e.type === 'own_test') {
					if (!authors.has(e.tester)) errors.push(`${where}: ${areaId}: okänd testare ${e.tester}.`);
					continue;
				}
				// Underlagets typ och källans egen typ måste stämma överens.
				if (e.citation.evidenceType !== e.type) {
					errors.push(`${where}: ${areaId}: underlagets typ (${e.type}) stämmer inte med källhänvisningen.`);
				}
				checkCitation(`${where}: ${areaId}`, e.citation, published, record.lastVerified);
				if (e.type === 'independent') independent.add(e.citation.source);
			}
		}

		const price = record.priceRef ? prices.get(record.priceRef) : undefined;
		// Gäller bara publicerade bedömningar som inte är nyare än återkallelsen.
		const withdrawal = [...catalog.withdrawals.values()].find((w) => w.kind === 'prices' && w.item === record.priceRef);
		const priceWithdrawn = published && !!price && !!withdrawal && record.reviewDate <= withdrawal.date;
		if (priceWithdrawn && isCurrent(id, record)) {
			warnings.push(`${where}: prisnoteringen ${record.priceRef} är avpublicerad ${withdrawal.date}. Prisvärdhet och totalbetyg döljs.`);
		}

		// Prisvärdhetens texter skickas till läsaren och har samma gränser där.
		if (record.areas.value?.status === 'assessed' && !priceWithdrawn) {
			const limit = (name: string, value: unknown, max: number) => {
				if (!isText(value, max)) errors.push(`${where}: value: ${name} saknas eller är längre än ${max} tecken.`);
			};
			limit('motiveringen', record.areas.value.motivation, MAX_TEXT);
			for (const e of record.areas.value.evidence) {
				if (e.type === 'own_test') {
					limit('testreferensen', e.reference, MAX_NAME);
					limit('testperioden', e.period, MAX_NAME);
					limit('testmetoden', e.method, MAX_TEXT);
					limit('testarens namn', authors.get(e.tester)?.name, MAX_NAME);
				} else {
					limit('källans rubrik', e.citation.title, MAX_TITLE);
					limit('utgivarens namn', sources.get(e.citation.source)?.publisher, MAX_NAME);
				}
			}
		}

		const product = products.get(record.product);
		if (!product) {
			errors.push(`${where}: okänd produkt ${record.product}.`);
			continue;
		}
		if (published && product.status !== 'published') errors.push(`${where}: produkten är inte publicerad.`);
		const model = MODELS[`${product.category}@${record.ratingVersion}`];
		if (!model) {
			errors.push(`${where}: ingen ${record.ratingVersion}-modell för kategorin ${product.category}.`);
			continue;
		}

		for (const w of catalog.withdrawals.values()) {
			if (published && w.kind === 'prices' && w.item === record.priceRef && record.reviewDate > w.date) {
				errors.push(`${where}: prisnoteringen ${record.priceRef} är avpublicerad ${w.date}.`);
			}
		}
		if (record.priceRef && !price) errors.push(`${where}: prisnoteringen ${record.priceRef} finns inte.`);
		if (price) {
			if (price.product !== record.product) errors.push(`${where}: priset gäller en annan produkt.`);
			const status = priceStatus(price.verifiedAt, record.reviewDate);
			if (status.state !== 'current' && !priceWithdrawn) {
				errors.push(`${where}: priset var inte giltigt på bedömningsdagen ${record.reviewDate}.`);
			}
		}

		const ers = toErsAssessment(record, catalog);
		errors.push(...validateAssessment(model, ers, today, { priceWithdrawn }).map((e) => `${where}: ${e}`));

		const derived = testingType(ers);
		if (record.testingType !== derived) {
			errors.push(`${where}: testingType är ${record.testingType} men underlaget motsvarar ${derived}.`);
		}
		const { value } = record.areas;
		if (value.status === 'assessed') {
			for (const c of value.competitors) {
				if (!authors.has(c.verifiedBy)) errors.push(`${where}: value: okänd granskare ${c.verifiedBy}.`);
				const checked = priceStatus(c.verifiedAt, record.reviewDate);
				if (checked.state !== 'current') {
					errors.push(`${where}: value: kontrollen av ${c.name} gällde inte på bedömningsdagen.`);
				}
				// Konkurrenten får inte vara produkten själv, med eller utan märket framför.
				const brand = brands.get(product.brand)?.name ?? '';
				const own = [product.name, fullName(brand, product.name)].map(nameKey);
				if (own.includes(nameKey(c.name))) {
					errors.push(`${where}: value: produkten kan inte vara sin egen konkurrent.`);
				}
			}
		}
		for (const w of catalog.withdrawals.values()) {
			if (published && w.kind === 'products' && w.item === record.product && record.reviewDate > w.date) {
				errors.push(`${where}: produkten är avpublicerad ${w.date} och kan inte få nya publicerade bedömningar.`);
			}
		}
		if (value.status === 'assessed' && price) {
			// Butiken som gav priset kan inte ensam vara underlag om produkten.
			const shop = host(price.url);
			const aboutProduct = value.evidence.some((e) => {
				if (e.type === 'own_test') return true;
				const type = sources.get(e.citation.source)?.type;
				return type !== 'retailer' && type !== 'leak' && host(e.citation.url) !== shop;
			});
			if (!aboutProduct) errors.push(`${where}: value: kräver produktunderlag från en annan källa än priskällan.`);
		}

		// Konfidensen sätts redaktionellt. Koden påminner bara, den höjer eller stoppar aldrig.
		if (!published || isCurrent(id, record)) {
			const { level } = record.confidence;
			const unevaluated = Object.values(record.areas).filter((a) => a.status === 'not_evaluated').length;
			if (level === 'High' && derived !== 'full') {
				warnings.push(`${where}: High utan fullständigt eget test. Kontrollera att motiveringen visar kvalitet, oberoende, aktualitet, täckning och samstämmighet.`);
			}
			if (level === 'High' && unevaluated) warnings.push(`${where}: High trots ${unevaluated} ej utvärderade områden.`);
			if (level !== 'Low' && derived === 'research' && independent.size === 0) {
				warnings.push(`${where}: ${level} utan oberoende eller eget test.`);
			}
		}
	}

	const requireProducts = (kind: VersionedKind, id: string, ids: string[], published: boolean) => {
		const where = `${kind}/${id}`;
		for (const productId of ids) {
			const product = products.get(productId);
			if (!product) errors.push(`${where}: okänd produkt ${productId}.`);
			else if (published && product.status !== 'published') {
				errors.push(`${where}: produkten ${productId} är inte publicerad.`);
			} else if (published && isWithdrawn(catalog, 'products', productId) && !isWithdrawn(catalog, kind, id)) {
				// Redan godkända texter döljs. Nya eller ändrade får inte använda produkten.
				if (isRecorded(catalog, kind, id)) warnings.push(`${where}: döljs, ${productId} är avpublicerad.`);
				else errors.push(`${where}: produkten ${productId} är avpublicerad.`);
			}
		}
	};

	const withdrawn = new Set<string>();
	for (const [id, w] of catalog.withdrawals) {
		const where = `withdrawals/${id}`;
		const name = `${w.kind}/${w.item}`;
		if (!authors.has(w.approvedBy)) errors.push(`${where}: okänd godkännare ${w.approvedBy}.`);
		if (w.date > today) errors.push(`${where}: datumet ligger i framtiden.`);
		const published = w.kind === 'prices' ? prices.has(w.item) : catalog[w.kind].get(w.item)?.status === 'published';
		if (!published) errors.push(`${where}: ${name} är inte publicerad.`);
		if (withdrawn.has(name)) errors.push(`${where}: ${name} är redan avpublicerad.`);
		withdrawn.add(name);
	}

	for (const name of ['reviews', 'comparisons', 'guides'] as const) {
		for (const [id, item] of catalog[name]) {
			const where = `${name}/${id}`;
			approval(where, item);
			if (!authors.has(item.author)) errors.push(`${where}: okänd skribent ${item.author}.`);
			if (item.status === 'published' && !item.publishedAt) errors.push(`${where}: publishedAt saknas.`);
		}
	}
	for (const [id, review] of catalog.reviews) {
		requireProducts('reviews', id, [review.product], review.status === 'published');
		if (id !== review.product) errors.push(`reviews/${id}: filen ska heta ${review.product}.mdx.`);
	}
	for (const [id, comparison] of catalog.comparisons) {
		const where = `comparisons/${id}`;
		requireProducts('comparisons', id, comparison.products, comparison.status === 'published');
		if (new Set(comparison.products).size !== comparison.products.length) {
			errors.push(`${where}: samma produkt anges två gånger.`);
		}
		const expected = [...comparison.products].sort().join('-vs-');
		if (id !== expected) errors.push(`${where}: filen ska heta ${expected}.mdx.`);
		if (new Set(comparison.products.map((p) => products.get(p)?.category)).size > 1) {
			errors.push(`${where}: produkterna måste tillhöra samma kategori.`);
		}
	}
	for (const [id, guide] of catalog.guides) {
		const where = `guides/${id}`;
		const picks = guide.picks.map((p) => p.product);
		requireProducts('guides', id, picks, guide.status === 'published');
		if (!categories.has(guide.category)) errors.push(`${where}: okänd kategori ${guide.category}.`);
		if (picks.some((p) => products.has(p) && products.get(p)!.category !== guide.category)) {
			errors.push(`${where}: alla val måste tillhöra kategorin ${guide.category}.`);
		}
	}

	// Påminnelser för det som gäller just nu. Stoppar aldrig bygget.
	for (const [id, product] of products) {
		if (product.status !== 'published' || isWithdrawn(catalog, 'products', id)) continue;
		const latest = [...assessments.entries()]
			.filter(([, a]) => a.product === id && a.status === 'published')
			.sort(([, a], [, b]) => a.reviewDate.localeCompare(b.reviewDate))
			.at(-1);
		if (!latest) continue;
		const [key, record] = latest;
		const price = record.priceRef ? prices.get(record.priceRef) : undefined;
		if (price && record.areas.value.status === 'assessed' && !isWithdrawn(catalog, 'prices', record.priceRef!)) {
			const status = priceStatus(price.verifiedAt, today);
			if (status.state !== 'invalid' && status.ageDays >= PRICE_WARNING_DAYS) {
				warnings.push(`assessments/${key}: priset gäller till ${status.validThrough}.`);
			}
		}
		const age = (Date.parse(today) - Date.parse(record.lastVerified)) / 86_400_000;
		if (age > VERIFICATION_WARNING_DAYS) warnings.push(`assessments/${key}: senast verifierad ${record.lastVerified}.`);
	}

	return { errors, warnings };
}
