# Köpguider och jämförelser (/produkter/kopguider/)

En fil per text: `<adress>.md`. Filnamnet blir `/produkter/kopguider/<adress>/` och ändras inte efter publicering.
Sidhuvudet beskrivs i `src/lib/buying/schema.ts`. Texterna visas på `/produkter/`, på sin kategorisida och i sitemap.

- Handlar om produkttyper och hur man väljer, inte om enskilda modeller. Inga priser, betyg eller påståenden om egna tester.
- Nya texter börjar som `status: draft`. Efter ägarens godkännande: `published`, fyll i `approval` och sätt datumen.
- Läs originalkällan och länka den. Skilj på vad en källa säger och vad som är vårt råd.
- Förhandsgranska utkast med `VISA_UTKAST=ja npm run build` eller `astro dev`. Utkast byggs inte annars, men repot är publikt.
