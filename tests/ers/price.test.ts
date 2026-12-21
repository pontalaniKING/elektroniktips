import assert from 'node:assert/strict';
import { test } from 'node:test';
import { priceStatus, stockholmDate, validatePrice } from '../../src/lib/ers/price.ts';
import { fictionalAssessment } from './fixtures.ts';

test('dag 0 och dag 60 är giltiga, dag 61 ogiltig', () => {
	const base = { validThrough: '2026-11-30' };
	assert.deepEqual(priceStatus('2026-10-01', '2026-10-01'), { state: 'current', ageDays: 0, ...base });
	assert.deepEqual(priceStatus('2026-10-01', '2026-11-30'), { state: 'current', ageDays: 60, ...base });
	assert.deepEqual(priceStatus('2026-10-01', '2026-12-01'), { state: 'expired', ageDays: 61, ...base });
});

test('gränsen stämmer över årsskifte och skottdag', () => {
	assert.equal(priceStatus('2026-12-21', '2027-02-19').state, 'current');
	assert.equal(priceStatus('2026-12-21', '2027-02-20').state, 'expired');
	assert.equal(priceStatus('2028-01-15', '2028-03-15').state, 'current'); // dag 60, via 29 februari
	assert.equal(priceStatus('2028-01-15', '2028-03-16').state, 'expired');
});

test('felaktiga och framtida verifieringsdatum är aldrig giltiga', () => {
	for (const bad of ['', '2026-13-01', '2026-02-30', '21/12/2026', '2026-1-1', '2026-10-01T10:00:00Z']) {
		assert.deepEqual(priceStatus(bad, '2026-12-21'), { state: 'invalid', reason: 'format' }, bad);
	}
	assert.deepEqual(priceStatus(undefined as never, '2026-12-21'), { state: 'invalid', reason: 'format' });
	assert.deepEqual(priceStatus('2026-12-22', '2026-12-21'), { state: 'invalid', reason: 'future' });
	assert.throws(() => priceStatus('2026-12-01', 'idag'), RangeError);
});

test('dagens datum räknas i svensk tid, även med sommartid', () => {
	assert.equal(stockholmDate(new Date('2026-11-30T22:59:59Z')), '2026-11-30');
	assert.equal(stockholmDate(new Date('2026-11-30T23:00:00Z')), '2026-12-01');
	assert.equal(stockholmDate(new Date('2026-06-30T21:59:59Z')), '2026-06-30');
	assert.equal(stockholmDate(new Date('2026-06-30T22:00:00Z')), '2026-07-01');
});

test('ofullständig prisnotering ger fel', () => {
	const price = fictionalAssessment().price!;
	assert.deepEqual(validatePrice(price, '2026-10-02'), []);
	const broken = [
		{ amount: 0 },
		{ currency: '' },
		{ retailer: ' ' },
		{ market: 'NO' },
		{ url: 'pris' },
		{ verifiedAt: '2027-01-01' },
		{ verifiedAt: 'igår' },
	];
	for (const change of broken) {
		assert.equal(validatePrice({ ...price, ...change } as never, '2026-10-02').length, 1, JSON.stringify(change));
	}
});
