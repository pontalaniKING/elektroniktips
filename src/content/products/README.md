En JSON-fil per produkt: `<varumarke-modell>.json`. Filnamnet blir produktens permanenta adress.
Varje specifikation med ett värde kräver en källa. Saknas uppgiften anges `null`.
Schema: `src/lib/data/schemas.ts`. Nya produkter börjar med `"status": "draft"`.

Fakta i en publicerad produkt får bara ändras med en ny `revisionNote` (vad och varför), följt av
`npm run lock`. Tidigare versioner ligger kvar i `../history/products/`.

Filnamnet är `<varumärke>-<modell>.json` och blir sidans adress. Bilder läggs i `src/product-images/`. Filens SHA-256 sparas i versionen, så en utbytt bild kräver ny
`revisionNote`. Ta bort en produkt från sajten med en avpublicering, se `../withdrawals/README.md`.

`name` skrivs utan märket, eftersom märket visas för sig: `"brand": "apple"`, `"name": "iPhone 15"`.
Ingår märket i modellnamnet, som i OnePlus 12, skrivs hela namnet och inget eget märke visas.
