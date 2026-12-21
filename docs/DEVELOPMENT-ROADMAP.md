# Development roadmap

Uppdateras när ett steg godkänns. Reglerna i `AGENTS.md` gäller alltid: inget commit, push, merge
eller deploy utan uttryckligt godkännande.

| Steg | Innehåll | Status |
| :-- | :-- | :-- |
| Phase 1 | Design, kategorisidor, Cloudflare Workers | Godkänd, på `develop` |
| 2A-1 | ERS 1.0: modell, beräkning, 60-dagarsregeln | Genomförd |
| 2A-2 | Datamodell, historik, avpublicering | Genomförd |
| 2A-3a | Statiska produktsidor, källor, bildskydd | Genomförd |
| 2A-3b | Cloudflare Worker för pris, prisvärdhet och totalbetyg | Ej påbörjad, väntar på separat godkännande |
| 2A-4 | Recensioner | Inte godkänd |
| 2A-5 | Jämförelser och köpguider | Inte godkänd |
| 2A-6 | Länkning, varumärken, brödsmulor, ”Så bedömer vi” | Inte godkänd |
| 2A-7 | Första mobilerna | Inte godkänd |

## Krav före första riktiga betyget (2A-7)

- Bedömningsanvisningarna i `docs/ers/` är godkända.
- ”Så bedömer vi produkter” beskriver ERS. Sidan säger i dag att inga sifferbetyg sätts.
- 2A-3b är godkänd och verifierad i en förhandsvisning.

## 2A-3a: beslut

- Adressen är `/produkter/mobiler/<varumärke>-<modell>/` och ändras aldrig efter publicering.
- Den byggda sidan innehåller aldrig pris, prisvärdhet eller totalbetyg. Utan 2A-3b står ”Visas inte”.
- Produktlistan visar namn, bild och testtyp. Inga betyg eller priser.
- Bara publicerade produkters bilder byggs.
- En avpublicerad produkt ger 404.
- Läsaren ser ”Uppdaterad <datum>”, aldrig den interna ändringsanteckningen.
