---
title: "macOS 27.3.1 är här med säkerhetsrättningar för Mac"
seoTitle: "macOS 27.3.1 släppt: säkerhetsrättningar för Mac"
description: "Apple har släppt macOS 27.3.1 och säkerhetsuppdaterat tre äldre versioner. Har du Tahoe eller Sequoia behöver du även Safari 27.3.1."
lead: "Har du en Mac finns det säkerhetsuppdateringar att installera. Kör du macOS Tahoe eller Sequoia ska du dessutom uppdatera Safari, inte bara systemet."
status: published
approval: "Godkänd av redaktören 2026-12-30"
publishedAt: 2026-12-30
updatedAt: 2026-12-30
topic: mac
certainty: bekraftat
guides: [flytta-bilder-mobil-till-dator, sakerhetskopiera-iphone]
sources:
  - { publisher: "Apple Support", title: "Apple security releases", url: "https://support.apple.com/en-us/100100", publishedAt: 2026-12-21 }
  - { publisher: "Apple Support", title: "About the security content of macOS Golden Gate 27.3.1", url: "https://support.apple.com/en-us/150285", publishedAt: 2026-12-21 }
  - { publisher: "Apple Support", title: "About the security content of macOS Tahoe 26.7.5", url: "https://support.apple.com/en-us/150286", publishedAt: 2026-12-21 }
  - { publisher: "Apple Support", title: "About the security content of macOS Sequoia 15.8.5", url: "https://support.apple.com/en-us/150287", publishedAt: 2026-12-21 }
  - { publisher: "Apple Support", title: "About the security content of macOS Sonoma 14.8.10", url: "https://support.apple.com/en-us/150288", publishedAt: 2026-12-21 }
  - { publisher: "Apple Support", title: "About the security content of Safari 27.3.1", url: "https://support.apple.com/en-us/150293", publishedAt: 2026-12-21 }
---

Uppdateringarna kom den 21 december.

## Vilken uppdatering gäller för dig?

| Du har | Installera | Rättar |
| --- | --- | --- |
| macOS 27 Golden Gate | 27.3.1 | Certifikatkontrollen och WebKit |
| macOS 26 Tahoe | 26.7.5 och Safari 27.3.1 | Certifikatkontrollen, plus WebKit via Safari |
| macOS 15 Sequoia | 15.8.5 och Safari 27.3.1 | Certifikatkontrollen, plus WebKit via Safari |
| macOS 14 Sonoma | 14.8.10 | Certifikatkontrollen |

## Vad är det för brister?

Bristen i certifikatkontrollen (boringssl) kunde låta en angripare med en priviligierad position i nätverket avlyssna trafik. Bristen i WebKit kunde avslöja din ip-adress för en webbplats trots Private Relay.

SQLite-bristen som kan ha utnyttjats på iPhone finns inte med i Apples listor för Mac.

## Så uppdaterar du

1. Säkerhetskopiera datorn, till exempel med Time Machine.
2. Öppna **Systeminställningar**, **Allmänt** och **Programuppdatering**.
3. Installera alla uppdateringar som visas, även Safari, och starta om om datorn ber om det.
