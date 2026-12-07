import test from 'node:test';
import assert from 'node:assert/strict';

import {
  STORE_NAME,
  formatCurrency,
  formatMargin,
  shouldRedirectOnUnauthorized,
} from '../src/utils/format.js';

test('STORE_NAME defaults to Joker', () => {
  assert.equal(STORE_NAME, 'Joker');
});

test('formatCurrency formats numbers in pt-BR BRL currency', () => {
  const formatted = formatCurrency(12.5);
  assert.match(formatted, /R\$\s*12,50/);
  const zero = formatCurrency(0);
  assert.match(zero, /R\$\s*0,00/);
});

test('formatMargin computes unit profit and margin percentage safely', () => {
  const res = formatMargin(10, 15);
  assert.equal(res.profit, 5);
  assert.equal(Math.round(res.marginPercent * 100) / 100, 33.33);

  const zeroSell = formatMargin(10, 0);
  assert.equal(zeroSell.profit, -10);
  assert.equal(zeroSell.marginPercent, 0);
});

test('shouldRedirectOnUnauthorized redirects on 401 for protected routes but avoids redirect loop on /login', () => {
  assert.equal(shouldRedirectOnUnauthorized(401, '/products', '/'), true);
  assert.equal(shouldRedirectOnUnauthorized(401, '/sales', '/dashboard'), true);
  assert.equal(shouldRedirectOnUnauthorized(401, '/login', '/login'), false);
  assert.equal(shouldRedirectOnUnauthorized(401, 'https://api.test/login', '/login'), false);
  assert.equal(shouldRedirectOnUnauthorized(500, '/products', '/'), false);
});
