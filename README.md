# Elektroniktips

Svensk konsumentportal för teknik, [elektroniktips.com](https://elektroniktips.com). Byggd med Astro och publicerad på Cloudflare Workers (statiska filer, se `wrangler.jsonc`).

## Kommandon

| Kommando | Gör |
| :-- | :-- |
| `npm install` | Installerar beroenden |
| `npm run dev` | Startar lokal server på `localhost:4321` |
| `npm run build` | Validerar produktdata och bygger webbplatsen till `dist/` |
| `npm test` | Kör testerna för ERS och datamodellen |
| `npm run lock` | Sparar godkända versioner och låser dem, nya priser, bedömningar och avpubliceringar mot ändringar |
| `npm run history` | Intern granskning av versioner och avpubliceringar |
| `npm run demo` | Bygger en tillfällig kopia med fiktiv data för granskning |
| `npm run check` | Kontrollerar bygget: länkar, ankare, titlar, demotext, omdirigeringar, testdata och utkast |

## Struktur

| Plats | Innehåll |
| :-- | :-- |
| `src/config/navigation.ts` | Menyer och kategorier. Avsnitt utan innehåll har `published: false` |
| `src/styles/global.css` | Färger, typografi, avstånd och gemensamma byggstenar |
| `src/layouts/` | `BaseLayout` för alla sidor, `TextPage` för textsidor |
| `src/components/CategoryLanding.astro` | Delad mall för kategorisidor |
| `src/components/Icon.astro` | Lokala linjeikoner. Inga emojier som bilder |
| `public/images/kategorier/` | Egna kategoriillustrationer (SVG) |
| `src/lib/schemas.ts` | Modeller för skribenter, källor och språk |
| `src/lib/data/` | Produktmodellen: scheman, validering, historiklås och utkastfilter |
| `src/lib/ers/` | ERS-modeller och beräkning |
| `src/content/` | Varumärken, kategorier, produkter, priser, bedömningar och redaktionellt innehåll |
| `docs/DEVELOPMENT-ROADMAP.md` | Steg, status och krav |
| `src/product-images/` | Produktbilder, byggs bara för publicerade produkter |
| `docs/ers/` | Bedömningsanvisningar (utkast) |
| `tests/` | Tester med påhittade testdata |
| `src/i18n/` | Språkinställningar. Svenska är standard utan prefix |
| `public/_redirects` | Omdirigeringar i Cloudflare |
| `wrangler.jsonc` | Inställningar för bygge och publicering i Cloudflare |

## Cloudflare

Webbplatsen körs som en Cloudflare Worker med statiska filer, inte som Cloudflare Pages. Byggen startas av Cloudflare Workers Builds när en gren pushas. `master` är produktionsgrenen. Byggkommando, förhandskommando och domän ställs in i Cloudflares panel, inte i koden.

`wrangler.jsonc` pekar ut `dist/`, visar `404.html` för okända adresser och läser `public/_redirects`. Filen anger varken domän eller routes.

Innan `develop` slås ihop med `master` första gången, kontrollera i panelen:

1. Domänen `elektroniktips.com` ligger under Settings > Domains & Routes.
2. Workern har inga variabler, hemligheter eller bindningar som sajten behöver. En helt statisk Worker använder inga.
3. Byggkommandot är `npm run build` och produktionsgrenen är `master`.

## Wrangler

Wrangler är låst till 4.177.0 i `package.json`. Uppdatera bara medvetet, i en egen commit:

1. Läs versionsnyheterna och kör `npm install --save-dev --save-exact wrangler@<version>`.
2. Kör `npm ci`, `npm test`, `npm run build`, `npm run check`, typkontroll och `npx --no -- wrangler versions upload --dry-run`.
3. Pusha till `develop` och kontrollera versionen i Cloudflares bygglogg före merge.

Se över versionen i början av varje fas, och direkt vid en säkerhetsvarning.

## Arbetssätt

Arbeta på `develop`, aldrig direkt på `master`. Kör `npm test`, `npm run build` och `npm run check` före granskning.
