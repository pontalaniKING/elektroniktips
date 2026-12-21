// Testdata märks med versaler (PÅHITTAD) eller reserverade adresser, så att vanlig text inte fastnar.
const WORDS = /PÅHITTA[DT]|TESTDATA/;
const ADDRESSES = /:\/\/([a-z0-9-]+\.)*(example\.(com|org|net)|[a-z0-9-]+\.(test|invalid|example))(?![a-z0-9.-])/i;

export const isTestData = (text: string) => WORDS.test(text) || ADDRESSES.test(text);
