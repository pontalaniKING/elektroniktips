// Workerns ingång. Inte inkopplad förrän wrangler.jsonc pekar hit (2A-3b-3).
// Datafilen skapas vid bygget av scripts/generate-gated-data.ts.
import data from './generated/gated-data.json';
import { handle, type Env } from './handler.ts';

export default {
	fetch: (request: Request, env: Env) => handle(request, env, data),
};
