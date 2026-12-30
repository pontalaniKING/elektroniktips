---
title: "AirPods Pro 3 kan fylla lagringen på din iPhone"
seoTitle: "AirPods Pro 3-bugg kan fylla lagringen på iPhone"
description: "Ett rapporterat fel med AirPods Pro 3 kan få iPhone att spara samma uppdateringsfil om och om igen. Så ser du om du är drabbad och vad du kan prova."
lead: "Krymper utrymmet på din iPhone utan att du vet varför? Använder du AirPods Pro 3 kan ett fel i hörlurarnas uppdatering vara orsaken. Apple har inte bekräftat felet."
status: published
approval: "Godkänd av redaktören 2026-12-30"
publishedAt: 2026-12-30
updatedAt: 2026-12-30
topic: airpods
certainty: rapporterat
image: { src: /images/nyheter/oronsnackor.webp, alt: "Trådlösa öronsnäckor i ett öppet laddfodral på ett skrivbord", caption: "Genrebild. AI-genererad för Elektroniktips." }
guides: [iphone-lagringen-full, bluetooth-fungerar-inte]
sources:
  - { publisher: "Apple Developer Forums", title: "AirPods Pro 3 firmware catalog lists a malformed 9B47 version", url: "https://developer.apple.com/forums/thread/865782", publishedAt: 2026-12-20 }
  - { publisher: "MacRumors", title: "Your AirPods Pro 3 Might Be Eating Your iPhone's Storage", url: "https://www.macrumors.com/2026/12/28/airpods-pro-3-storage-bug/", publishedAt: 2026-12-28 }
  - { publisher: "AppleInsider", title: "AirPods Pro 3 firmware issue could be filling up your iPhone's storage", url: "https://appleinsider.com/articles/26/12/29/airpods-pro-3-firmware-issue-is-filling-up-your-iphones-storage", publishedAt: 2026-12-29 }
  - { publisher: "Notebookcheck", title: "AirPods Pro 3 bug can fill iPhone storage with hundreds of copies of the same 18 MB update", url: "https://www.notebookcheck.net/AirPods-Pro-3-bug-can-fill-iPhone-storage-with-hundreds-of-copies-of-the-same-18-MB-update.1490888.0.html", publishedAt: 2026-12-29 }
---

Felet beskrevs den 20 december av en utvecklare i Apples utvecklarforum och har sedan uppmärksammats av flera teknikmedier. Forumet är öppet för utvecklare, så inlägget är inte ett besked från Apple. MacRumors har sett upprepade installationsförsök i ett eget test med betan av iOS 27.4.

## Vad är det som händer?

Uppdateringen med beteckningen 9B47 verkar vara felmärkt i Apples lista. Telefonen tror att en nyare version finns, packar upp filen och får nej från hörlurarna, som redan har den. Sedan börjar det om. Varje kopia tar omkring 18 MB och hamnar under systemdata.

Utvecklaren uppger att systemdata på en telefon nådde omkring 120 till 137 GB på fyra veckor. Alla med AirPods Pro 3 är inte drabbade.

## Så kontrollerar du din iPhone

1. Öppna **Inställningar**, **Allmänt** och **iPhone-lagring**.
2. Bläddra ned till **Systemdata** och notera siffran.
3. Använd hörlurarna en stund och titta igen.

## Vad kan du prova?

Det finns ingen säker lösning ännu. Enligt MacRumors och Notebookcheck kan du prova att glömma AirPods Pro 3: öppna **Inställningar** och **Bluetooth**, tryck på informationsknappen vid hörlurarna och välj att glömma enheten. Det ska hindra att fler kopior läggs till.

Räkna med det här:

- Det är inte säkert att du får tillbaka utrymmet. Gamla kopior kan försvinna långsamt, och det kan ta flera dagar.
- Hörlurarna tas även bort från dina andra Apple-enheter.
- Parkopplar du dem igen kan felet komma tillbaka.

Att radera hela telefonen hjälper enligt utvecklaren inte, eftersom den hämtar samma felaktiga uppgift igen. I de källor vi har läst fanns den 30 december varken någon kommentar eller rättning från Apple.
