`<produkt>/<ÅÅÅÅ-MM-DD>.json`, en fil per bedömning. En publicerad bedömning ändras aldrig:
skapa en ny fil med nytt datum. Citerade källors namn och typ låses samtidigt. Publicering kräver `approvedBy` och `npm run lock`.

Prisvärdhet: `competitors` är minst två poster `{ name, priceClass, verifiedBy, verifiedAt, sourceUrl? }`. Inga priser.
