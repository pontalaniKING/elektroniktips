# Development roadmap

Uppdateras när ett steg godkänns. Reglerna i `AGENTS.md` gäller alltid: inget commit, push, merge
eller deploy utan uttryckligt godkännande.

| Steg | Innehåll | Status |
| :-- | :-- | :-- |
| Phase 1 | Design, kategorisidor, Cloudflare Workers | Godkänd, på `develop` |
| 2A-1 | ERS 1.0: modell, beräkning, 60-dagarsregeln | Genomförd |
| 2A-2 | Datamodell, historik, avpublicering | Genomförd |
| 2A-3a | Statiska produktsidor, källor, bildskydd | Genomförd |
| 2A-3b-1 | Datafil med godkända prisberoende värden | Godkänd, på `develop` |
| 2A-3b-2 | Worker-kod och klientskript | Godkänd, på `develop` |
| 2A-3b-3 | Inkoppling i `wrangler.jsonc` och verifiering i förhandsvisning | Driftsatt 2026-12-29, värdespärren stängd |
| Bild-1 | Rättighetsfält och kontroll av produktbilder | Godkänd, på `develop` |
| Bild-2 | Neutral mobilillustration på kort och produktsidor | Godkänd, på `develop` |
| Namnkontroll | Läckagespärren jämför hela produktnamn i stället för delsträngar | Godkänd, på `develop` |
| Bildskydd | Endast godkända bilder och listade filer i `dist/` | Godkänd, på `develop` |
| Bild-3 | Kommandot `npm run image` för riktiga produktbilder | Inte påbörjad, kräver separat beslut |
| 2A-4 | Recensioner, med skärpt läckagekontroll (se nedan) | Inte godkänd |
| 2A-5 | Jämförelser och köpguider, med skärpt läckagekontroll (se nedan) | Inte godkänd |
| 2A-6 | Länkning, varumärken, brödsmulor, ”Så bedömer vi” | Inte godkänd |
| 2A-7 | Första mobilerna | Inte godkänd |

Koden för stegen som är godkända eller genomförda ligger på `master` och är driftsatt sedan 2026-12-29.

## Krav före första riktiga betyget (2A-7)

- Bedömningsanvisningarna i `docs/ers/` är godkända.
- ”Så bedömer vi produkter” beskriver ERS. Sidan säger i dag att inga sifferbetyg sätts.
- 2A-3b-3 är driftsatt med stängd värdespärr (klart 2026-12-29).
- Ett nödstopp för produktion är verifierat (klart 2026-12-29, se nedan).
- KV-kontrollen av godkänt databygge är byggd, testad och godkänd (se nedan).

## Absolut krav innan `SHOW_VALUES` får sättas: KV-kontroll

Inte påbörjad, kräver separat godkännande.

- Värden visas bara för det databygge som är godkänt i KV. Saknad post, fel, timeout eller avvikelse ger dolda värden.
- Godkännandet ska gå att återkalla med en publiceringsgeneration som bara höjs, så att ett gammalt godkänt databygge inte av misstag kan aktiveras igen.
- KV kan ge ett sparat svar i 60 sekunder eller mer efter en ändring. Det ersätter inte nödstoppet.

## Nödstopp i produktion

Det externa nödstoppet, en WAF-regel, är verifierat med Workern i produktion (säkerhetskontroll 2,
2026-12-29, se `README.md`). `HIDE_VALUES` är testad lokalt men inte i produktion. Version URLs och
Workers.dev Preview URLs är avstängda, och Worker Previews används inte. Ändringar testas därför
lokalt och kontrolleras i produktion efter driftsättningen.

Riktiga värden får fortfarande inte aktiveras: KV-kontrollen saknas.

## Krav när recensioner, jämförelser och guider byggs (2A-4 och 2A-5)

Läckagekontrollen för deras titlar och beskrivningar är enklare än produktkontrollen: den söker exakt
text som delsträng. Den skiljer inte på versaler eller uppdelad HTML, och en kort titel kan stoppa
en längre publicerad. Det ska lösas innan den första sådana sidan publiceras.

## Bilder: beslut

- Den neutrala mobilillustrationen är standard tills vidare.
- Inga riktiga produktbilder hämtas eller läggs in utan separat beslut.
- En produktbild kräver verifierad licens eller uttryckligt tillstånd och visas alltid hel.
- Märket visas för sig och upprepas inte i produktnamnet.
- Ett dolt produktnamn spärras som helt namn. Ett längre publicerat namn (iPhone 15 Pro) går före ett
  kortare dolt (iPhone 15). En längre variant som inte finns i katalogen räknas som den dolda.
- HTML prövas som den sammanhängande synliga texten, och attribut och skript för sig.
- Bildskydd: allt i `dist/` som inte är text måste vara en godkänd produktbild eller stå i `src/config/site-images.json`. Kontrollen ligger i själva Astro-bygget (`src/lib/data/dist-images.ts`) och i `npm run check`.
- Bygget skapar inga egna bildfiler. Startsidans varianter ligger färdiga i `public/images/start/`. `astro:assets` för bilder stoppas av bildskyddet.
- Öppet: utkastens originalbilder syns i det publika repot om de committas.
- Ett längre publikt namn täcker inte ett kortare dolt namn över en blockgräns (stycke, rubrik, tabellcell, radbrytning).
- Delar en publik och en dold produkt samma namn godkänns det bara med märket före namnet eller på
  den publika produktens egen sida.
- Kategoribilderna behåller sin nuvarande stil.
- Startsidan (beslut 2026-12-23): den fotorealistiska bilden behålls. Den är AI-genererad och bekräftad av projektägaren. Filens metadata (C2PA) anger ChatGPT som bildmodell och 2026-12-02 som datum; signaturen har inte verifierats kryptografiskt. De neutrala illustrationerna är reservbilder för saknade produktbilder och ersätter inte startsidans bild.
- `public/` får bara innehålla listade filer och `_redirects`/`_headers`. Läckagekontrollen körs även i själva bygget.

## 2A-3a: beslut

- Adressen är `/produkter/mobiler/<varumärke>-<modell>/` och ändras aldrig efter publicering.
- Den byggda sidan innehåller aldrig pris, prisvärdhet eller totalbetyg. Utan 2A-3b står ”Visas inte”.
- Produktlistan visar namn, bild och testtyp. Inga betyg eller priser.
- Bara publicerade produkters bilder byggs.
- En avpublicerad produkt ger 404.
- Läsaren ser ”Uppdaterad <datum>”, aldrig den interna ändringsanteckningen.
