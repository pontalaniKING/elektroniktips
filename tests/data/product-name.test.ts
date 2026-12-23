import assert from 'node:assert/strict';
import { test } from 'node:test';
import { brandLabel, fullName } from '../../src/lib/product-name.ts';

test('märket visas för sig och läggs till i hela namnet', () => {
	assert.equal(brandLabel('Apple', 'iPhone 15'), 'Apple');
	assert.equal(fullName('Apple', 'iPhone 15'), 'Apple iPhone 15');
});

test('märket upprepas inte när namnet redan börjar med det', () => {
	for (const [brand, name] of [['OnePlus', 'OnePlus 12'], ['Apple', 'apple iPhone 15']]) {
		assert.equal(brandLabel(brand, name), undefined);
		assert.equal(fullName(brand, name), name);
	}
	// Bara ett helt ord räknas.
	assert.equal(brandLabel('One', 'OnePlus 12'), 'One');
});
