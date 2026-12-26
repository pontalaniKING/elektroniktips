## Regler för projektet

- Arbeta på en utvecklingsgren. Ändra inte `master`.
- Gör ingen commit, push, merge eller deploy utan uttryckligt godkännande.
- Hitta inte på priser, specifikationer, betyg eller tillgänglighet. Skriv "Uppgift saknas".
- Ge aldrig intryck av att en produkt är fysiskt testad om den inte är det.
- Betyg följer den godkända specifikationen ERS 1.0, se nedan.
- Sajten körs som en Cloudflare Worker (statiska filer och ett API under `/api/`), inte Pages. Ändra inte `name` i `wrangler.jsonc` och lägg inte till `routes`. Utöka inte `run_worker_first` utöver `/api/*`.
- Aktivera inte riktiga priser eller betyg i produktion förrän ett nödstopp har verifierats. Sätt inte variabler i Cloudflares panel, se `README.md`.
- Sätt aldrig `SHOW_VALUES`, varken i `wrangler.jsonc` eller i Cloudflare, förrän KV-kontrollen av godkänt databygge är byggd, testad och godkänd. `LOCAL_TEST` hör bara hemma i `.dev.vars`.
- Ändra inte Wrangler-versionen utan medvetet beslut, se `README.md`.
- Använd inga emojier som bilder. Använd `Icon.astro` eller illustrationerna i `public/images/kategorier/`.
- En mobil utan godkänd produktbild visar den egna illustrationen via `ProductImage.astro`. Beskär aldrig en produktbild.
- Använd variablerna i `src/styles/global.css` i stället för egna färger och typsnitt.
- Kör `npm test`, `npm run build` och `npm run check` efter ändringar.

## ERS 1.0 (godkänd)

- Skala 1,0–10,0. Etiketter: 9,0–10 Exceptionell, 8,0–8,9 Mycket bra, 7,0–7,9 Bra, 6,0–6,9 Godkänd, 5,0–5,9 Genomsnittlig, 3,0–4,9 Svag, 1,0–2,9 Mycket svag.
- Smartphones: kamera 15, batteri 15, skärm 15, prestanda 15, mjukvara 15, byggkvalitet 10, användarvänlighet 5, prisvärdhet 10 (%). Varje kategori får egna versionerade modeller. Ändra aldrig en publicerad modell.
- Delbetyg har högst en decimal. Totalen avrundas till en decimal (halva uppåt).
- Priser anges i SEK, minst 1 och högst 100 000. Prisets länk och källorna för prisvärdheten måste vara https. Inget totalbetyg utan prisvärdhet.
- Reglerna för vad som får visas finns i `src/lib/ers/rules.ts` och `src/lib/gated-validate.ts` och delas av bygget, Workern och webbläsaren.
- Saknar ett område underlag: "Ej utvärderat" och inget totalbetyg. Vikterna räknas aldrig om.
- Tillverkaruppgifter räcker inte ensamma för något av områdena kamera, batteri, skärm, prestanda, mjukvara, byggkvalitet eller användarvänlighet. Mjukvarans uppdateringslöfte motiveras skilt från kvaliteten.
- Område 1–7 jämförs med hela den svenska mobilmarknaden oavsett pris. Priset påverkar bara prisvärdhet.
- Prisvärdhet får vara researchbaserad men kräver komplett prisnotering (högst 60 dagar gammal), produktunderlag från annan källa än priskällan, minst 4 övriga bedömda områden, minst 2 namngivna konkurrenter och prisklass (under 3 000, 3 000–5 999, 6 000–9 999, från 10 000 kr). Priset ensamt räcker aldrig.
- Fullständigt fysiskt testad kräver egna tester av kamera, batteri, skärm, prestanda och användarvänlighet. Annars delvis testad eller researchbaserad.
- Konfidens (High, Medium, Low) sätts redaktionellt med motivering utifrån kvalitet, oberoende, aktualitet, täckning, samstämmighet och egna tester. Koden varnar bara.
- Varje betyg visas med bedömningsdatum, ERS-version och upplysningen i `assessmentNotice()`.
- Historiska priser, publicerade bedömningar, godkända versioner av produkter och texter (`src/content/history/`) och avpubliceringar (`src/content/withdrawals/`) ändras aldrig. Ändrat publicerat innehåll, även en utbytt bildfil, kräver ny `revisionNote` och `npm run lock`.
- Avpublicera genom en ny post i `src/content/withdrawals/`. Radera inte filen och gör den inte till utkast. Posten kräver `approvedBy`, datum och anledning (ett felaktigt pris återkallas likadant, se `src/content/withdrawals/README.md`; variantnamn får inte innehålla radbrytningar); skapa den bara efter uttryckligt godkännande. Intern historik: `npm run history`.
- Konkurrenter i en prisvärdhetsbedömning anges med namn, prisklass, `verifiedBy` och `verifiedAt`. En människa ska ha kontrollerat klassen. Skriv inga konkurrentpriser.
- Ett betyg finns bara i den centrala bedömningen. Recensioner, jämförelser och guider får inga egna.
- Affiliateuppgifter hålls helt utanför produktdata och ERS.
- Inga ERS-betyg i strukturerade data i Phase 2A.
- Publicering kräver mänskligt godkännande (`approvedBy`). Sätt aldrig `status: published` eller `approvedBy`, och kör inte `npm run lock`, utan uttryckligt godkännande.
- Bedömningsanvisningarna i `docs/ers/` är utkast tills de har godkänts. Sätt inga riktiga betyg innan dess.

## Produktdata

- Data ligger i `src/content/`, scheman i `src/lib/data/schemas.ts`, ERS-kod i `src/lib/ers/`.
- Sidor läser produktdata via `src/lib/data/published.ts`, aldrig med `getCollection` eller `getEntry`.
- Testdata ligger bara i `tests/` och är märkta som påhittade. `npm run demo` bygger en tillfällig kopia med fiktiv data.
- Produktfiler heter `<varumärke>-<modell>.json`. Adressen ändras aldrig efter publicering.
- `name` skrivs utan märket (Apple / iPhone 15), se `src/lib/product-name.ts`.
- Den neutrala mobilillustrationen är standard. Hämta eller lägg inte in riktiga produktbilder utan separat beslut.
- Produktsidor och listor får aldrig bygga in pris, prisvärdhet, totalbetyg eller interna anteckningar. Värdena märks `data-gated` och visar ”Visas inte”; `src/lib/price-gate.ts` avgör vad 2A-3b får fylla i.
- Produktbilder ligger i `src/product-images/`, aldrig i `public/`.
- Skriv inga priser i fri text.
- Recensioner, jämförelser och guider har en enklare läckagekontroll än produkter. Skärp den innan de
  första sidorna byggs, se `docs/DEVELOPMENT-ROADMAP.md`.

## Development

When starting the dev server, use background mode:

```
astro dev --background
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

## Documentation

Full documentation: https://docs.astro.build

Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)

## Bildfiler i bygget

- En ny sajtbild (inte produktbild) listas i `src/config/site-images.json` med SHA-256, användning, källa och rättighetsstatus. Reglerna står i `src/lib/data/site-images.ts`.
- Skriv inte `egen`, `licens` eller `ai-genererad` utan underlag. `confirmedBy` fylls bara i när en människa har bekräftat ursprunget.
- Startsidans fotorealistiska bild behålls. Illustrationerna är reservbilder och ersätter den inte.
- Använd inte `<Image>`, `<Picture>` eller `getImage` från `astro:assets`, och importera inga bilder. Spara färdiga varianter i stället.
- Listan får aldrig användas för produktbilder, och bildskyddet får inte stängas av för att få ett bygge att gå igenom.
