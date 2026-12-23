// Produktnamnet skrivs utan märke (Apple + iPhone 15), så att märket visas en gång, för sig.
// Ingår märket ändå i namnet (OnePlus 12) visas inget eget märke.
const startsWithBrand = (brand: string, name: string) => `${name.toLowerCase()} `.startsWith(`${brand.toLowerCase()} `);

/** Märket att visa bredvid namnet, om namnet inte redan säger det. */
export const brandLabel = (brand: string, name: string) => (startsWithBrand(brand, name) ? undefined : brand);

/** Märke och namn ihop, för sidtitel, sortering och namnjämförelser. */
export const fullName = (brand: string, name: string) => (startsWithBrand(brand, name) ? name : `${brand} ${name}`);
