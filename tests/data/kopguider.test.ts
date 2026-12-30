import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const dir = new URL('../../src/content/kopguider/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.md') && f !== 'README.md');
const guides = new Set(readdirSync(new URL('../../src/content/articles/', import.meta.url)).map((f) => f.slice(0, -3)));

test('köpguider länkar till guider som finns och har unik titel och beskrivning', () => {
	const seen = new Set<string>();
	for (const file of files) {
		const text = readFileSync(new URL(file, dir), 'utf8');
		for (const key of ['title', 'seoTitle', 'description']) {
			const value = text.match(new RegExp(`^${key}: (.*)$`, 'm'))![1];
			assert(!seen.has(`${key}:${value}`), `${file}: ${value} används flera gånger`);
			seen.add(`${key}:${value}`);
		}
		const listed = text.match(/^guides: \[(.*)\]$/m)?.[1].split(',').map((s) => s.trim()).filter(Boolean) ?? [];
		const linked = [...text.matchAll(/\]\(\/guider\/([a-z0-9-]+)\/\)/g)].map((m) => m[1]);
		for (const id of [...listed, ...linked]) assert(guides.has(id), `${file}: guiden ${id} finns inte`);
	}
});

test('köpguider innehåller inga priser, betyg eller påståenden om egna tester', () => {
	for (const file of files) {
		const text = readFileSync(new URL(file, dir), 'utf8');
		assert.doesNotMatch(text, /\d\s?(kr|kronor|SEK|euro|€|\$)(?![a-zåäö])/i, file);
		assert.doesNotMatch(text, /bäst i test|vi har testat|vårt test|\d\s?av (5|10) (stjärnor|poäng)/i, file);
	}
});
