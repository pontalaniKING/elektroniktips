# Apple-nyheter (/apple-nyheter/)

En fil per nyhet: `<adress>.md`. Filnamnet blir `/apple-nyheter/<adress>/` och ändras inte efter publicering.
Startsidan, översikten, sitemap och RSS uppdateras av sig själva.

1. Kopiera en befintlig fil och skriv om den. Börja med `status: draft`.
2. Läs originalkällan. Skriv egen svensk text, översätt inte ordagrant och kopiera inte stycken.
3. Välj `certainty`:
   - `bekraftat`: Apple har själv sagt det.
   - `rapporterat`: användare eller medier rapporterar, Apple har inte bekräftat.
   - `rykte`: läckor och uppgifter från leverantörskedjan om sådant som inte är lanserat.
   - `spekulation`: tolkningar, till exempel av kod i en betaversion.
4. Originalkällan står först i `sources`, med sitt eget publiceringsdatum.
5. Skriv vad nyheten betyder i Sverige när funktioner är begränsade i EU eller inte finns på svenska.
6. Förhandsgranska utkast med `VISA_UTKAST=ja npx astro build` eller `astro dev`.
7. Efter ägarens godkännande: `status: published`, fyll i `approval` och sätt `publishedAt` till rätt dag.

`topic`: iphone, ios, watch, mac, ipad, airpods eller tjanster. `featured: true` ger huvudnyheten (nyaste vinner).

Bilder: bara filer i `public/images/nyheter/` som står i `src/config/site-images.json`. Bilder från Apple, MacRumors
eller andra medier används inte utan dokumenterad rätt. Utan bild visas en färgad ruta med ämnets ikon.
Hitta aldrig på uppgifter eller citat, och skriv inga priser. Rätta fel öppet och ändra `updatedAt`.

Bevakning med RSS (läses av en människa, publicerar aldrig något automatiskt): Apple Newsroom
`https://www.apple.com/newsroom/rss-feed.rss`, Apple Developer `https://developer.apple.com/news/rss/news.rss`,
9to5Mac `https://9to5mac.com/feed/`, MacRumors `http://feeds.macrumors.com/MacRumors-All`.

Utkast byggs inte, men repot är publikt: ett pushat utkast går att läsa på GitHub.
