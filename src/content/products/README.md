En JSON-fil per produkt: `<varumarke-modell>.json`. Filnamnet blir produktens permanenta adress.
Varje specifikation med ett värde kräver en källa. Saknas uppgiften anges `null`.
Schema: `src/lib/data/schemas.ts`. Nya produkter börjar med `"status": "draft"`.

Fakta i en publicerad produkt får bara ändras med en ny `revisionNote` (vad och varför), följt av
`npm run lock`. Tidigare versioner ligger kvar i `../history/products/`.

Bilder läggs i `public/images/`. Filens SHA-256 sparas i versionen, så en utbytt bild kräver ny
`revisionNote`. Ta bort en produkt från sajten med en avpublicering, se `../withdrawals/README.md`.
