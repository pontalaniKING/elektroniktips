# Hjälpartiklar (/guider/)

En fil per artikel: `<adress>.md`, små bokstäver och bindestreck. Filnamnet blir
`/guider/<adress>/` och ändras inte efter publicering.

Sidhuvudet beskrivs i `src/lib/articles/schema.ts`. Nya artiklar skrivs med `status: draft`.
`published` sätts först efter ägarens godkännande, och `approval` anger när och hur.

Regler: besvara frågan i ingressen, hitta inte på tester eller fakta, länka källorna och
skriv inga priser. Vid ändring i sak uppdateras `updatedAt` och källornas `checkedAt`.

Utkast byggs aldrig, men repot är publikt: ett pushat utkast går att läsa på GitHub.
