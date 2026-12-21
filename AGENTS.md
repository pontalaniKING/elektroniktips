## Regler för projektet

- Arbeta på en utvecklingsgren. Ändra inte `master`.
- Gör ingen commit, push, merge eller deploy utan uttryckligt godkännande.
- Hitta inte på priser, specifikationer, betyg eller tillgänglighet. Skriv "Uppgift saknas".
- Ge aldrig intryck av att en produkt är fysiskt testad om den inte är det.
- Bygg inget betygssystem (ERS) förrän specifikationen är levererad.
- Sajten körs som en Cloudflare Worker (statiska filer), inte Pages. Ändra inte `name` i `wrangler.jsonc` och lägg inte till `routes`.
- Använd inga emojier som bilder. Använd `Icon.astro` eller illustrationerna i `public/images/kategorier/`.
- Använd variablerna i `src/styles/global.css` i stället för egna färger och typsnitt.
- Kör `npm run build` och `npm run check` efter ändringar.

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
