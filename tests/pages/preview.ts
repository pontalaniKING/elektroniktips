// Bygger en tillfällig kopia med fiktiv data för lokal granskning. Rör aldrig src/content/.
import { buildDemo } from './demo.ts';

console.log(`Demobygget ligger i ${await buildDemo({ images: false })}. Visa det med "npm run preview" i den mappen.`);
