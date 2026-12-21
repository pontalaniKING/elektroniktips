# Elektroniktips

Svensk konsumentportal för teknik, [elektroniktips.com](https://elektroniktips.com). Byggd med Astro och publicerad på Cloudflare Workers (statiska filer, se `wrangler.jsonc`).

## Kommandon

| Kommando | Gör |
| :-- | :-- |
| `npm install` | Installerar beroenden |
| `npm run dev` | Startar lokal server på `localhost:4321` |
| `npm run build` | Bygger webbplatsen till `dist/` |
| `npm run check` | Kontrollerar bygget: länkar, ankare, titlar, demotext och omdirigeringar |

## Struktur

| Plats | Innehåll |
| :-- | :-- |
| `src/config/navigation.ts` | Menyer och kategorier. Avsnitt utan innehåll har `published: false` |
| `src/styles/global.css` | Färger, typografi, avstånd och gemensamma byggstenar |
| `src/layouts/` | `BaseLayout` för alla sidor, `TextPage` för textsidor |
| `src/components/CategoryLanding.astro` | Delad mall för kategorisidor |
| `src/lib/schemas.ts` | Modeller för skribenter, källor och språk |
| `src/i18n/` | Språkinställningar. Svenska är standard utan prefix |
| `public/_redirects` | Omdirigeringar i Cloudflare |
| `wrangler.jsonc` | Inställningar för bygge och publicering i Cloudflare |

## Arbetssätt

Arbeta på `develop`, aldrig direkt på `master`. Kör `npm run build` och `npm run check` före granskning.
