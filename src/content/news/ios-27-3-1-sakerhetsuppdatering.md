---
title: "iOS 27.3.1 rättar tre säkerhetsbrister, en av dem kan ha utnyttjats"
seoTitle: "iOS 27.3.1: säkerhetsbrist kan ha utnyttjats, uppdatera nu"
description: "Apple har rättat tre säkerhetsbrister i iOS 27.3.1. En av dem kan ha utnyttjats mot utvalda personer. Så uppdaterar du din iPhone."
lead: "Har du inte installerat iOS 27.3.1 ännu är det läge att göra det. Apple känner till en rapport om att en av bristerna kan ha utnyttjats mot utvalda personer med äldre versioner än iOS 27.3."
status: published
approval: "Godkänd av redaktören 2026-12-30"
publishedAt: 2026-12-30
updatedAt: 2026-12-30
topic: ios
certainty: bekraftat
image: { src: /images/nyheter/mobil-och-dator.webp, alt: "Mobil och laptop på ett skrivbord", caption: "Genrebild. AI-genererad för Elektroniktips." }
featured: true
guides: [iphone-uppdatering-gar-inte, sakerhetskopiera-iphone, sakerhetsuppdateringar-mobil]
sources:
  - { publisher: "Apple Support", title: "About the security content of iOS 27.3.1 and iPadOS 27.3.1", url: "https://support.apple.com/en-us/150281", publishedAt: 2026-12-21 }
  - { publisher: "Apple Support", title: "Apple security releases", url: "https://support.apple.com/en-us/100100", publishedAt: 2026-12-21 }
  - { publisher: "AppleInsider", title: "Latest Apple OS patches fixes flaw actively being exploited by hackers", url: "https://appleinsider.com/articles/26/12/22/latest-apple-os-patches-fixes-flaw-actively-being-exploited-by-hackers", publishedAt: 2026-12-22 }
---

Uppdateringen släpptes den 21 december, en vecka efter iOS 27.3.

## SQLite-bristen i säkerhetskopieringen

SQLite är ett vanligt format för databasfiler. Apple beskriver följden så här: ”Processing a maliciously crafted SQLite database may lead to arbitrary code execution.” På svenska: om telefonen behandlar en databasfil som är skapad i skadligt syfte kan angriparen få den att köra valfri kod.

Rättningen begränsar i vilka mappar SQLite-databaser behandlas under säkerhetskopieringen. Det är den här bristen Apple har fått en rapport om: den kan ha utnyttjats i en extremt sofistikerad attack mot särskilt utvalda personer med versioner före iOS 27.3.

## De två andra bristerna

- **Certifikatkontrollen (boringssl).** En angripare med en priviligierad position i nätverket kunde i vissa fall avlyssna trafik.
- **WebKit, motorn i Safari.** En webbplats kunde ta reda på din ip-adress trots att Private Relay var påslaget.

## Är du drabbad?

Apple säger inte hur många som har angripits, men beskriver attacken som riktad mot utvalda personer. Uppdatera ändå. När en brist är känd ökar risken att den används igen.

## Vilka enheter gäller det?

iOS 27.3.1 finns för iPhone 11 och senare, och iPadOS 27.3.1 för nyare iPad-modeller. Samma dag kom även iPadOS 26.7.5, iOS 18.7.13, iPadOS 18.7.13 och iPadOS 17.7.12 för äldre enheter.

## Så uppdaterar du

1. Gör en säkerhetskopia.
2. Öppna **Inställningar**, **Allmänt** och **Programuppdatering**.
3. Installera den version som visas.
