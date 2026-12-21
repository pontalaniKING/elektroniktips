Avpublicering: en JSON-fil per post, till exempel `2027-01-01-produktnamn.json`:

`{ "kind": "products", "item": "<filnamn>", "date": "ÅÅÅÅ-MM-DD", "approvedBy": "<skribent>", "reason": "" }`

`kind` är `products`, `assessments` (`item`: `produkt/datum`), `reviews`, `comparisons`, `guides` eller `prices` (`item`: `produkt/datum-butik`).
Kör sedan `npm run lock`. Ändra eller radera aldrig den avpublicerade filen. Granska med `npm run history`.
