Avpublicering: en JSON-fil per post, till exempel `2027-01-01-produktnamn.json`:

`{ "kind": "products", "item": "<filnamn>", "date": "ÅÅÅÅ-MM-DD", "approvedBy": "<skribent>", "reason": "" }`

`kind` är `products`, `assessments` (`item`: `produkt/datum`), `reviews`, `comparisons`, `guides` eller `prices` (`item`: `produkt/datum-butik`).
Kör sedan `npm run lock`. Ändra eller radera aldrig den avpublicerade filen. Granska med `npm run history`.

Återkalla ett pris med `"kind": "prices"`. Varken prisfilen eller bedömningar som hänvisar till den ändras.
Pris, prisvärdhet och totalbetyg döljs efter nästa driftsättning, och ett äldre pris tar inte över.
En publicerad bedömning daterad senast samma dag som återkallelsen får behålla hänvisningen, även om priset
inte uppfyller dagens regler. En nyare bedömning måste använda en ny prisnotering. `npm run history` listar
anledningen och de bedömningar som berörs.
