# Elektroniktips

Svensk konsumentportal för teknik, [elektroniktips.com](https://elektroniktips.com). Byggd med Astro och publicerad på Cloudflare Workers (statiska sidor och ett litet API, se `wrangler.jsonc`).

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
| `worker/` | API:t `/api/varden/<produkt>` för pris och prisberoende betyg |
| `wrangler.jsonc` | Inställningar för bygge och publicering i Cloudflare |

## Cloudflare

Webbplatsen körs som en Cloudflare Worker med statiska filer och ett litet API, inte som Cloudflare Pages. Byggen startas av Cloudflare Workers Builds när en gren pushas. `master` är produktionsgrenen. Byggkommando, förhandskommando och domän ställs in i Cloudflares panel, inte i koden.

`wrangler.jsonc` pekar ut `dist/`, visar `404.html` för okända adresser och läser `public/_redirects`. Filen anger varken domän eller routes. Domänerna `elektroniktips.com` och `www.elektroniktips.com` hanteras i panelen. Lägg inte in dem i filen: domäner som saknas i en sådan lista kan kopplas bort vid nästa driftsättning.

`workers_dev` och `preview_urls` är `false`, och driftsättningar från filen håller dem så. `workers_dev` gäller produktionens `workers.dev`-adress. `preview_urls` gäller Version URLs och Workers.dev Preview URLs. Cloudflare skiljer på tre saker:

| Funktion | Vad det är | Läge 2026-12-29 |
| --- | --- | --- |
| Version URLs (tidigare kallade Preview URLs) | Adress till en uppladdad version, eller ett alias för den. Använder produktionens variabler och bindningar. | Avstängda |
| Workers.dev Preview URLs | `workers.dev`-adresser för förhandsvisning, reglaget **Preview** under Domains → Worker URL | Avstängda |
| Worker Previews | Separat funktion som skapas med `wrangler preview`, med egna inställningar (`previews` i `wrangler.jsonc`) | Inte uppsatta i panelen och används inte |

Worker Previews kan även få adresser på egna domäner. Det styrs inte av `preview_urls`; båda domänerna står som Production i panelen. Det är inte prövat vad som händer om `wrangler preview` körs med dagens inställningar. **Kör inte `wrangler preview` utan ett uttryckligt beslut.**

Workers Builds kör `npx wrangler versions upload` för andra grenar än `master` (avläst i panelen 2026-12-29). Med dagens inställning ska den uppladdade versionen inte få någon publik adress. Testa därför lokalt före merge och kontrollera i produktion efter driftsättningen.

Sidor, bilder, CSS och JavaScript levereras direkt som filer. Workern (`worker/index.ts`) anropas bara för `/api/*`. Även okända adresser besvaras direkt med `404.html` (prövat lokalt med `wrangler dev`). Som reserv lämnar Workern allt annat vidare till filerna. Når kontot sin kvot svarar `/api/*` med 429 och sidorna visar ”Visas inte”.

`GET /api/varden/<produkt>` svarar med värdena eller `{"values":null}`. Värden lämnas bara ut på `elektroniktips.com` och `www.elektroniktips.com`, och bara när värdespärren är öppen (se nedan). Datafilen `worker/generated/gated-data.json` skapas vid varje bygge.

### Värdespärren

Spärren är stängd från början. Den är öppen för ett anrop bara när allt detta stämmer:

1. Variabeln `SHOW_VALUES` är exakt `true`. Saknas den, eller har den något annat innehåll, är spärren stängd.
2. `HIDE_VALUES` är tom. Den är ett separat nödstopp.
3. Anropet gäller `elektroniktips.com` eller `www.elektroniktips.com`. `workers.dev`-adresser, `develop` och versionsadresser ger alltid dolda värden.

Varje svar under `/api/` har rubriken `x-varden-sparr: oppen` eller `stangd`. Den säger inget om produkter eller data, och `oppen` betyder inte att det finns några värden att visa.

**`SHOW_VALUES` får inte sättas förrän KV-kontrollen är byggd, testad och godkänd.** Det gäller både `wrangler.jsonc` och Cloudflares panel. KV-kontrollen finns inte ännu, och koden kan inte själv upptäcka om variabeln sätts i panelen.

Lokal testning: skapa `.dev.vars` (ingår inte i Git) med nedanstående och kör `npx --no -- wrangler dev`. `LOCAL_TEST` tillåter bara `localhost` och `127.0.0.1` och får aldrig sättas i Cloudflare.

```
SHOW_VALUES=true
LOCAL_TEST=true
```

### Öppna sidor

Sidskriptet frågar igen var 60:e sekund medan värden visas och var 5:e minut annars. Det slutar när fliken är dold, nätet saknas eller ingen har rört sidan på 5 minuter. Mus, mushjul, tangent och tryck räknas som användning, liksom att gå tillbaka till fliken eller sidan. Själva rullningen räknas inte, eftersom sidan kan utlösa den själv. Det gör inte heller fokus eller återanslutet nät. Efter ett 429 görs inga anrop på 30 minuter; tidpunkten sparas i `localStorage` (`varden-vanta-till`), inget annat.

### Nödstopp

Det externa nödstoppet är en WAF-regel (Custom rule) i Cloudflare. Den blockerar alla anrop vars sökväg börjar med `/api/`, utan kodändring eller driftsättning. Regeln finns bara i panelen, inte i Git.

| Inställning | Värde |
| --- | --- |
| Namn | `Nödstopp – blockera API` |
| Uttryck | `starts_with(http.request.uri.path, "/api/")` |
| Åtgärd | Block (svaret blir 403) |
| Ordning | Först |
| Normalläge | **Disabled** |

**Aktivera (stäng API:t):**

1. Öppna Cloudflare → `elektroniktips.com` → Security → Security rules.
2. Klicka på regeln `Nödstopp – blockera API`.
3. Välj **Active** under Status och klicka **Save**. Ändra inget annat.
4. Kontrollera att `https://elektroniktips.com/api/varden/test` ger 403 och att startsidan fortfarande laddar.

**Avaktivera (öppna API:t igen):**

1. Öppna samma regel.
2. Välj **Disabled** under Status och klicka **Save**.
3. Kontrollera att adressen inte längre ger 403. Utan Workern i produktion ger den 404. Med Workern ska den ge `{"values":null}` så länge värdespärren är stängd.

Regeln gäller bara `/api/` på zonens domäner. Den skyddar inte Version URLs, Workers.dev Preview URLs, Worker Previews eller `workers.dev`, och inte värden som skulle hamna utanför `/api/`. Flyttas API:t måste regeln ändras. Lägg inte in en IP Access-regel med Allow: den går före WAF-regeln.

**Testat 2026-12-28, utan Worker i produktion:**

| Anrop | Före | Regeln Active | Regeln Disabled igen |
| --- | --- | --- | --- |
| `/api/varden/test` | 404 | 403 | 404 |
| `/api/varden/test?a=1`, `//api/varden/test`, `/%61pi/varden/test`, `/api/` | inte testat | 403 | 404 |

Security Events visade blockeringarna under Custom rules. Med regeln påslagen fungerade startsidan, `/produkter/`, övriga länkade sidor som svarade före testet och de fem testade bild-, CSS- och ikonfilerna. Ingen JavaScript-fil ingick. Några länkar från startsidan gav 404 både före och under testet.

**Säkerhetskontroll 2: godkänd 2026-12-29, med Workern i produktion:**

| Anrop | Regeln Disabled | Regeln Active | Regeln Disabled igen |
| --- | --- | --- | --- |
| `/api/varden/test` | 200, `{"values":null}`, `stangd` | 403 | 200, `{"values":null}`, `stangd` |

Med regeln påslagen gav även `/api/varden/test?a=1`, `/api/` och API-adressen på `www` 403, medan startsidan och `/produkter/` svarade 200. Security Events visade blockeringarna under Custom rules. Strax efter avstängningen gav ett anrop fortfarande 403. Vid en ny kontroll omkring två minuter senare svarade alla anrop 200.

**Inte testat:**

- Bilder, CSS och JavaScript med regeln på och Workern i produktion. Produktsidor finns ännu inte.
- `//api/varden/test` och `/%61pi/varden/test` med regeln på och Workern i produktion.
- Att `www` svarar 301 på API-adressen.
- `/x/../api/varden/test` skickad oförändrad, till exempel med `curl --path-as-is`. Webbläsaren förenklar sökvägen före anropet.
- Exakt hur lång tid det tar innan aktivering och avaktivering verkar.

**`SHOW_VALUES` får inte aktiveras.** KV-kontrollen av godkänt databygge (se Värdespärren) är ännu inte byggd.

**Reserv i koden:** Workern döljer alla värden när variabeln `HIDE_VALUES` har ett innehåll. Det finns ännu inget verifierat sätt att sätta den i produktion:

- Före första driftsättningen av Workern tog Cloudflares panel inte emot variabler. Det har inte prövats igen efter driftsättningen.
- En ändring av variabler i panelen kan möjligen driftsätta den senast uppladdade versionen, till exempel en från `develop`. Uppgiften är inte bekräftad. Ändra inte variabler i panelen förrän det är utrett.

**Aktivera inte riktiga värden i produktion.** Nödstoppet är verifierat, men KV-kontrollen saknas.

### Produktionsstatus 2026-12-29

- Första driftsättningen av Workern från `master` är gjord.
- `elektroniktips.com` och `www.elektroniktips.com` är Workerns domäner. Produktionens `workers.dev`-adress, Version URLs och Workers.dev Preview URLs är avstängda. Worker Previews används inte.
- Säkerhetskontroll 1 (WAF utan Worker, 2026-12-28) och 2 (WAF med Workern, 2026-12-29) är godkända.
- Workern har inga variabler eller hemligheter och ingen annan bindning än `ASSETS`. `SHOW_VALUES` är inte satt, inga riktiga priser eller betyg finns och WAF-regeln står som **Disabled**.

## Wrangler

Wrangler är låst till 4.177.0 i `package.json`. Uppdatera bara medvetet, i en egen commit:

1. Läs versionsnyheterna och kör `npm install --save-dev --save-exact wrangler@<version>`.
2. Kör `npm ci`, `npm test`, `npm run build`, `npm run check`, typkontroll och `npx --no -- wrangler versions upload --dry-run`.
3. Pusha till `develop` och kontrollera versionen i Cloudflares bygglogg före merge.

Se över versionen i början av varje fas, och direkt vid en säkerhetsvarning.

## Arbetssätt

Arbeta på `develop`, aldrig direkt på `master`. Kör `npm test`, `npm run build` och `npm run check` före granskning.
