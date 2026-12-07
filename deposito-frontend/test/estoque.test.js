import test from 'node:test';
import assert from 'node:assert/strict';

import {
  computeInventoryStats,
  filterProducts,
  shouldInterceptBarcodeEnter,
} from '../src/utils/estoque.js';

const SAMPLE_PRODUCTS = [
  {
    id: 1,
    name: 'Heineken 330ml',
    barcode: '7891149103300',
    category: 'Cervejas',
    cost_price: '5.00',
    sell_price: '8.50',
    stock_quantity: 20,
    min_stock_limit: 5,
    active: true,
  },
  {
    id: 2,
    name: 'Skol Lata 350ml',
    barcode: '7891149101115',
    category: 'Cervejas',
    cost_price: '2.50',
    sell_price: '4.00',
    stock_quantity: 4,
    min_stock_limit: 6,
    active: true,
  },
  {
    id: 3,
    name: 'Coca-Cola 2L',
    barcode: '7894900011517',
    category: 'Refrigerantes',
    cost_price: '6.00',
    sell_price: '10.00',
    stock_quantity: 0,
    min_stock_limit: 5,
    active: true,
  },
  {
    id: 4,
    name: 'Cerveja Antiga',
    barcode: '0001112223334',
    category: 'Cervejas',
    cost_price: '3.00',
    sell_price: '5.00',
    stock_quantity: 10,
    min_stock_limit: 5,
    active: false,
  },
];

test('computeInventoryStats computes active KPIs ignoring archived products', () => {
  const stats = computeInventoryStats(SAMPLE_PRODUCTS);
  assert.equal(stats.activeCount, 3);
  assert.equal(stats.lowStockCount, 1);
  assert.equal(stats.outOfStockCount, 1);
  assert.equal(stats.totalCostValue, 110);
  assert.equal(stats.totalSellValue, 186);
});

test('filterProducts filters by search (name/barcode), category, and status including arquivados', () => {
  assert.equal(filterProducts(SAMPLE_PRODUCTS, { status: 'ativos' }).length, 3);
  assert.equal(filterProducts(SAMPLE_PRODUCTS, { status: 'baixo' }).length, 1);
  assert.equal(filterProducts(SAMPLE_PRODUCTS, { status: 'esgotado' }).length, 1);
  assert.equal(filterProducts(SAMPLE_PRODUCTS, { status: 'arquivados' }).length, 1);

  const byBarcode = filterProducts(SAMPLE_PRODUCTS, {
    search: '7894900011517',
    status: 'ativos',
  });
  assert.equal(byBarcode.length, 1);
  assert.equal(byBarcode[0].id, 3);

  const byCategory = filterProducts(SAMPLE_PRODUCTS, {
    category: 'Cervejas',
    status: 'ativos',
  });
  assert.equal(byCategory.length, 2);
});

test('shouldInterceptBarcodeEnter prevents premature form submit on scanner Enter', () => {
  assert.equal(shouldInterceptBarcodeEnter('Enter'), true);
  assert.equal(shouldInterceptBarcodeEnter('Tab'), false);
  assert.equal(shouldInterceptBarcodeEnter('Escape'), false);
});
