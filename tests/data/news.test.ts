import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const dir = new URL('../../src/content/news/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.md') && f !== 'README.md');
const guides = new Set(readdirSync(new URL('../../src/content/articles/', import.meta.url)).map((f) => f.slice(0, -3)));

test('varje nyhet länkar till guider som finns och har unik titel och beskrivning', () => {
	const seen = new Set<string>();
	for (const file of files) {
		const text = readFileSync(new URL(file, dir), 'utf8');
		for (const key of ['title', 'seoTitle', 'description']) {
			const value = `${key}:${text.match(new RegExp(`^${key}: (.*)$`, 'm'))?.[1]}`;
			assert(!seen.has(value), `${file}: ${value} används flera gånger`);
			seen.add(value);
		}
		const list = text.match(/^guides: \[(.*)\]$/m)?.[1] ?? '';
		for (const id of list.split(',').map((s) => s.trim()).filter(Boolean)) assert(guides.has(id), `${file}: guiden ${id} finns inte`);
	}
});

test('rykten märks i rubriken eller ingressen och en bekräftad nyhet kallas aldrig rykte', () => {
	for (const file of files) {
		const text = readFileSync(new URL(file, dir), 'utf8');
		const title = text.match(/^title: (.*)$/m)![1];
		if (/^certainty: rykte$/m.test(text)) assert.match(title, /rykte/i, file);
		if (/^certainty: bekraftat$/m.test(text)) assert.doesNotMatch(title, /rykte/i, file);
	}
});
