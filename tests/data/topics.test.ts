import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import { topics } from '../../src/lib/articles/topics.ts';

test('varje guide finns i exakt ett ämne', () => {
	const files = readdirSync(new URL('../../src/content/articles', import.meta.url))
		.filter((f) => f.endsWith('.md') && f !== 'README.md')
		.map((f) => f.slice(0, -3));
	const listed = topics.flatMap((topic) => topic.guides);
	assert.deepEqual([...listed].sort(), files.sort());
});
