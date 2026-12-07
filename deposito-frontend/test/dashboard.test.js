import test from 'node:test';
import assert from 'node:assert/strict';

import {
  getPeriodDateRange,
  computeDashboardMetrics,
} from '../src/utils/dashboard.js';

test('getPeriodDateRange builds startDate for hoje/semana/mes and omits dates for tudo', () => {
  const fixedNow = new Date(2026, 11, 10, 15, 30, 0); // 10 Dec 2026 (Thursday)

  const hoje = getPeriodDateRange('hoje', fixedNow);
  assert.ok(hoje.startDate);
  const hojeStart = new Date(hoje.startDate);
  assert.equal(hojeStart.getFullYear(), 2026);
  assert.equal(hojeStart.getMonth(), 11);
  assert.equal(hojeStart.getDate(), 10);
  assert.equal(hojeStart.getHours(), 0);

  const semana = getPeriodDateRange('semana', fixedNow);
  const semanaStart = new Date(semana.startDate);
  assert.equal(semanaStart.getDate(), 6); // Sunday of same week

  const mes = getPeriodDateRange('mes', fixedNow);
  const mesStart = new Date(mes.startDate);
  assert.equal(mesStart.getDate(), 1);

  const tudo = getPeriodDateRange('tudo', fixedNow);
  assert.deepEqual(tudo, {});
});

test('computeDashboardMetrics aggregates revenue, historical cost, profit, payment breakdown and top 8 products', () => {
  const sales = [
    {
      id: 1,
      total_amount: '50.00',
      payment_method: 'Pix',
      items: [
        { name: 'Heineken 330ml', quantity: 4, unit_price: '8.50', cost_price: '5.00' },
        { name: 'Gelo 3kg', quantity: 2, unit_price: '8.00', cost_price: '3.00' },
      ],
    },
    {
      id: 2,
      total_amount: '30.00',
      payment_method: 'Dinheiro',
      items: [
        { name: 'Heineken 330ml', quantity: 2, unit_price: '8.50', cost_price: '5.50' },
        { name: 'Coca-Cola 2L', quantity: 1, unit_price: '13.00', cost_price: '7.00' },
      ],
    },
  ];

  const metrics = computeDashboardMetrics(sales);
  assert.equal(metrics.revenue, 80);
  assert.equal(metrics.cost, 44);
  assert.equal(metrics.profit, 36);
  assert.equal(metrics.marginPercent, 45);
  assert.equal(metrics.ticketAvg, 40);
  assert.equal(metrics.salesCount, 2);

  const pix = metrics.byPayment.find((p) => p.method === 'Pix');
  const dinheiro = metrics.byPayment.find((p) => p.method === 'Dinheiro');
  const debito = metrics.byPayment.find((p) => p.method === 'Débito');
  assert.equal(pix.total, 50);
  assert.equal(dinheiro.total, 30);
  assert.equal(debito.total, 0);

  assert.equal(metrics.topProducts[0].name, 'Heineken 330ml');
  assert.equal(metrics.topProducts[0].quantity, 6);
});
