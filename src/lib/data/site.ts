// Sidornas enda ingång till produktdata: läser från disk och tar bort allt som inte är publikt.
import { join } from 'node:path';
import { loadCatalog } from './load.ts';
import { publicCatalog } from './published.ts';

export function siteCatalog() {
	const { catalog, errors } = loadCatalog(join(process.cwd(), 'src/content'));
	if (errors.length) throw new Error(errors.join('\n'));
	return publicCatalog(catalog);
}
