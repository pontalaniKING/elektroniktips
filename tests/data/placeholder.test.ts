import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import sharp from 'sharp';

const svg = 'public/images/illustrationer/smartfon.svg';
/** Originalet har en ljus bakgrund; sajtens bild är genomskinlig och läggs på samma ton. */
const pixels = (file: string) => sharp(file).flatten({ background: '#fbfcfe' }).removeAlpha().raw().toBuffer();

test('reservbilden ser ut som det godkända originalet och har ingen text', async () => {
	assert(!/<text|<image|href=/.test(readFileSync(svg, 'utf8')));
	const [served, original] = await Promise.all([pixels(svg), pixels('src/assets/illustrationer/smartfon-original.png')]);
	assert.equal(served.length, original.length);
	// Liten marginal för att olika versioner av ritbiblioteket kan jämna ut kanter olika.
	const difference = served.reduce((sum, v, i) => sum + Math.abs(v - original[i]), 0) / served.length;
	assert(difference < 0.5, String(difference));
});

test('reservbildens bakgrund är genomskinlig', async () => {
	const { data, info } = await sharp(svg).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
	const alpha = (x: number, y: number) => data[(y * info.width + x) * 4 + 3];
	for (const [x, y] of [[0, 0], [info.width - 1, 0], [0, info.height - 1], [info.width - 1, info.height - 1], [100, 300]]) {
		assert.equal(alpha(x, y), 0, `${x},${y}`);
	}
	assert.equal(alpha(300, 300), 255); // skärmen är fortfarande tät
});
