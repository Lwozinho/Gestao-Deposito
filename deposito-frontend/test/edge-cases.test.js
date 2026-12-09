import test from 'node:test';
import assert from 'node:assert/strict';

import {
  formatCurrency,
  formatDateTime,
  formatMargin,
  shouldRedirectOnUnauthorized,
  getStoredUser,
} from '../src/utils/format.js';
import {
  resolveBarcodeScan,
  clampCartQuantity,
  calculateChange,
  calculateCartTotal,
  getLatestProductStock,
} from '../src/utils/pos.js';
import { buildReceiptData } from '../src/utils/receipt.js';
import { computeDashboardMetrics, getPeriodDateRange } from '../src/utils/dashboard.js';
import { computeInventoryStats, filterProducts } from '../src/utils/estoque.js';

test('format utilities handle invalid inputs, dates, and corrupted localStorage safely', () => {
  assert.match(formatCurrency(null), /R\$\s*0,00/);
  assert.match(formatCurrency('invalid'), /R\$\s*0,00/);
  assert.match(formatCurrency('19.90'), /R\$\s*19,90/);

  assert.equal(formatDateTime(null), '—');
  assert.equal(formatDateTime('not-a-date'), '—');
  assert.match(formatDateTime('2026-12-08T15:30:00.000Z'), /\d{2}\/\d{2}\/2026/);

  const lossMargin = formatMargin(12, 10);
  assert.equal(lossMargin.profit, -2);
  assert.equal(lossMargin.marginPercent, -20);

  assert.equal(shouldRedirectOnUnauthorized(403, '/sales', '/'), false);
  assert.equal(shouldRedirectOnUnauthorized(401, '/sales', '/login'), false);

  const prevStorage = globalThis.localStorage;
  try {
    let storedValue = '{"id":1,"name":"Admin"}';
    globalThis.localStorage = { getItem: () => storedValue };
    assert.deepEqual(getStoredUser(), { id: 1, name: 'Admin' });

    storedValue = '{invalid-json';
    assert.equal(getStoredUser(), null);

    storedValue = null;
    assert.equal(getStoredUser(), null);
  } finally {
    globalThis.localStorage = prevStorage;
  }
});

test('pos utilities handle comma decimals, floating-point totals, and empty/stale catalog edge cases', () => {
  assert.deepEqual(resolveBarcodeScan('', []), { status: 'none' });
  assert.deepEqual(resolveBarcodeScan('   ', [{ id: 1, name: 'Skol', barcode: '123' }]), { status: 'none' });

  const commaCash = calculateChange(12.3, '20,50');
  assert.equal(commaCash.isSufficient, true);
  assert.equal(commaCash.received, 20.5);
  assert.equal(commaCash.change, 8.2);

  const negativeCash = calculateChange(10, '-5');
  assert.equal(negativeCash.isSufficient, false);
  assert.equal(negativeCash.received, null);

  assert.equal(calculateCartTotal(null), 0);
  assert.equal(
    calculateCartTotal([
      { sell_price: 0.1, quantidade: 1 },
      { sell_price: 0.2, quantidade: 1 },
    ]),
    0.3
  );

  assert.equal(clampCartQuantity(2.9, 5.7), 2);
  assert.equal(getLatestProductStock(null, []), 0);
  assert.equal(getLatestProductStock({ id: 9, stock_quantity: 4 }, []), 4);
});

test('buildReceiptData handles null sales, missing total_amount, auto-computed change, and overrides', () => {
  assert.equal(buildReceiptData(null), null);

  const computed = buildReceiptData(
    {
      id: 77,
      status: 'fechada',
      payment_method: 'Dinheiro',
      amount_received: 50,
      items: [
        { name: 'Heineken', quantity: 3, sell_price: 8.5 },
        { name: 'Gelo', quantity: 1, unit_price: 10 },
      ],
    },
    { storeName: 'Joker Matriz' }
  );

  assert.equal(computed.storeName, 'Joker Matriz');
  assert.equal(computed.total, 35.5);
  assert.equal(computed.amountReceived, 50);
  assert.equal(computed.changeAmount, 14.5);
});

test('computeDashboardMetrics handles empty input and caps topProducts at 8 sorted descending', () => {
  const empty = computeDashboardMetrics(null);
  assert.equal(empty.revenue, 0);
  assert.equal(empty.marginPercent, 0);
  assert.equal(empty.ticketAvg, 0);
  assert.equal(empty.topProducts.length, 0);

  assert.deepEqual(getPeriodDateRange('desconhecido'), {});

  const items = Array.from({ length: 10 }, (_, idx) => ({
    name: `Produto ${idx + 1}`,
    quantity: idx + 1,
    cost_price: 2,
  }));
  const metrics = computeDashboardMetrics([{ id: 1, total_amount: 100, items }]);
  assert.equal(metrics.topProducts.length, 8);
  assert.equal(metrics.topProducts[0].name, 'Produto 10');
  assert.equal(metrics.topProducts[7].name, 'Produto 3');
});

test('estoque utilities handle null/empty inputs, default category Geral, and combined filters', () => {
  const emptyStats = computeInventoryStats(null);
  assert.equal(emptyStats.activeCount, 0);
  assert.equal(emptyStats.totalCostValue, 0);

  assert.deepEqual(filterProducts(null), []);

  const items = [
    { id: 1, name: 'Água 500ml', barcode: null, category: '', stock_quantity: 5, min_stock_limit: 5, active: true },
    { id: 2, name: 'Carvão 5kg', barcode: '789', category: 'Churrasco & Carvão', stock_quantity: 2, min_stock_limit: 5, active: true },
  ];
  const filtered = filterProducts(items, { category: 'Geral', status: 'baixo', search: 'água' });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 1);
});
