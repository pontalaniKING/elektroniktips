# Hjälpartiklar (/guider/)

En fil per artikel: `<adress>.md`, små bokstäver och bindestreck. Filnamnet blir
`/guider/<adress>/` och ändras inte efter publicering.

Sidhuvudet beskrivs i `src/lib/articles/schema.ts`. Nya artiklar skrivs med `status: draft`.
`published` sätts först efter ägarens godkännande, och `approval` anger när och hur.

Layout: `facts` i sidhuvudet ger faktarutan ”Kort besked”. Numrerade listor visas som steg.
Rutor skrivs som `<div class="box box-warning">` (även `-caution`, `-check`, `-info`) med en tom
rad före och efter innehållet. Citat (`>`) visas som varningsruta.

Översikten `/guider/` byggs automatiskt: `featured: true` blir huvudartikel, de tre nyaste
av övriga hamnar under ”Nya guider” och resten i raden nedanför. `image` anger bilden
(egen SVG i `public/images/guider/`, listad i `src/config/site-images.json`).

Regler: besvara frågan i ingressen, hitta inte på tester eller fakta, länka källorna och
skriv inga priser. Vid ändring i sak uppdateras `updatedAt` och källornas `checkedAt`.

Utkast byggs aldrig, men repot är publikt: ett pushat utkast går att läsa på GitHub.
