# site-images.json

Allt i `dist/` som inte är text måste antingen vara en godkänd produktbild eller stå här.

| `use` | Vad | Plats |
|---|---|---|
| `kategori` | Egna kategoriillustrationer | `public/images/kategorier/*.svg` |
| `reservbild` | Den neutrala mobilillustrationen | `public/images/illustrationer/*.svg` |
| `startsida` | Startsidans bild, färdiga varianter | `public/images/start/*` |
| `ikon` | Webbplatsikonen | `public/favicon.svg`, `public/favicon.ico` |
| `typsnitt` | Typsnittsfiler | `src/assets/fonts/*.woff` |

Produktbilder får aldrig stå här. De hanteras i produktfilen, med egen rättighetskontroll.

Varje post har `source` (var filen kommer ifrån) och `rights`: `egen`, `licens` eller `ai-genererad`,
med grunden för bedömningen. `ai-genererad` kräver dessutom `confirmedBy` och `verifiedAt`.
En bild utan klarlagd rätt får inte läggas till.

I `public/` får bara filerna i listan ligga, plus `_redirects` och `_headers`.

Vid ändring: granska diffen för den här filen. En ny rad betyder att en ny fil blir publik.
