import test from 'node:test';
import assert from 'node:assert/strict';

import {
  resolveBarcodeScan,
  clampCartQuantity,
  calculateChange,
  calculateCartTotal,
} from '../src/utils/pos.js';

const PRODUCTS = [
  { id: 1, name: 'Heineken 330ml', barcode: '7891149103300', sell_price: '8.50', stock_quantity: 12 },
  { id: 2, name: 'Coca-Cola 2L', barcode: '7894900011517', sell_price: '10.00', stock_quantity: 3 },
  { id: 3, name: 'Coca-Cola Lata 350ml', barcode: '7894900010015', sell_price: '4.50', stock_quantity: 20 },
];

test('resolveBarcodeScan matches exact barcode first, then single name match', () => {
  const exact = resolveBarcodeScan('7891149103300', PRODUCTS);
  assert.equal(exact.status, 'exact');
  assert.equal(exact.product.id, 1);

  const single = resolveBarcodeScan('heineken', PRODUCTS);
  assert.equal(single.status, 'single_match');
  assert.equal(single.product.id, 1);

  const ambiguous = resolveBarcodeScan('coca-cola', PRODUCTS);
  assert.equal(ambiguous.status, 'none');

  const missing = resolveBarcodeScan('9999999999999', PRODUCTS);
  assert.equal(missing.status, 'none');
});

test('clampCartQuantity never exceeds available stock or goes below zero', () => {
  assert.equal(clampCartQuantity(9, 3), 3);
  assert.equal(clampCartQuantity(6, 12), 6);
  assert.equal(clampCartQuantity(0, 5), 0);
  assert.equal(clampCartQuantity(-4, 5), 0);
  assert.equal(clampCartQuantity(3, 0), 0);
});

test('calculateChange computes cash change and validates sufficiency', () => {
  const exact = calculateChange(35.5, '');
  assert.equal(exact.isBlank, true);
  assert.equal(exact.isSufficient, true);
  assert.equal(exact.change, 0);

  const ok = calculateChange(35.5, '50');
  assert.equal(ok.isBlank, false);
  assert.equal(ok.isSufficient, true);
  assert.equal(ok.received, 50);
  assert.equal(ok.change, 14.5);

  const short = calculateChange(35.5, '20');
  assert.equal(short.isSufficient, false);
  assert.equal(short.change, 0);
});

test('calculateCartTotal sums item prices and quantities accurately', () => {
  const total = calculateCartTotal([
    { sell_price: '8.50', quantidade: 3 },
    { sell_price: '10.00', quantidade: 1 },
  ]);
  assert.equal(total, 35.5);
});
