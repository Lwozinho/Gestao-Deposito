import test from 'node:test';
import assert from 'node:assert/strict';

import { buildReceiptData } from '../src/utils/receipt.js';

test('buildReceiptData builds Joker non-fiscal receipt with subtotals and cash change', () => {
  const receipt = buildReceiptData({
    id: 42,
    status: 'fechada',
    customer_name: 'Mesa 5',
    payment_method: 'Dinheiro',
    total_amount: '34.00',
    amount_received: '50.00',
    change_amount: '16.00',
    closed_at: '2026-12-06T22:15:00.000Z',
    items: [
      { name: 'Heineken 330ml', quantity: 4, unit_price: '8.50' },
    ],
  });

  assert.equal(receipt.storeName, 'Joker');
  assert.equal(receipt.storeSubtitle, 'Bebidas & Whyskeria');
  assert.equal(receipt.storeSlogan, 'A cartada da sua resenha');
  assert.equal(receipt.saleId, 42);
  assert.equal(receipt.customerName, 'Mesa 5');
  assert.equal(receipt.items.length, 1);
  assert.equal(receipt.items[0].subtotal, 34);
  assert.equal(receipt.total, 34);
  assert.equal(receipt.amountReceived, 50);
  assert.equal(receipt.changeAmount, 16);
  assert.equal(receipt.footerNotice, 'Documento sem valor fiscal');
});

test('buildReceiptData omits cash tender/change for Pix or when amount_received is null', () => {
  const pixReceipt = buildReceiptData({
    id: 43,
    status: 'fechada',
    payment_method: 'Pix',
    total_amount: '20.00',
    amount_received: null,
    change_amount: null,
    items: [{ name: 'Coca-Cola 2L', quantity: 2, unit_price: '10.00' }],
  });

  assert.equal(pixReceipt.amountReceived, null);
  assert.equal(pixReceipt.changeAmount, null);
});
