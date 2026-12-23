Originalbilder för produkter. Mappen kopieras aldrig till bygget i sin helhet: en bild når
`dist/media/produkter/` bara om produkten är publicerad och inte avpublicerad, bildrätten är
dokumenterad och bilden är den godkända versionen.

Lägg aldrig produktbilder i `public/`. Bygget stoppas för varje bild där som inte finns i
`src/config/site-images.json`.

Repot är publikt: en bild som committas här kan ses på GitHub även om produkten är ett utkast.
