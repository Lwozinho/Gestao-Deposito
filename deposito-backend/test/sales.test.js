const test = require('node:test');
const assert = require('node:assert/strict');

const db = require('../src/db');
const SaleController = require('../src/controllers/SaleController');

function createMockRes() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

test('SaleController.store recalculates totals on server, persists unit_cost and cash change_amount', async () => {
  const origGetClient = db.getClient;
  const queries = [];
  let released = false;
  db.getClient = async () => ({
    query: async (sql, params) => {
      queries.push({ sql, params });
      if (/SELECT .* FROM products WHERE id = \$1 FOR UPDATE/i.test(sql)) {
        return {
          rows: [
            {
              id: 1,
              name: 'Heineken 330ml',
              sell_price: '8.50',
              cost_price: '5.20',
              stock_quantity: 20,
              active: true,
            },
          ],
        };
      }
      if (/INSERT INTO sales/i.test(sql)) {
        return {
          rows: [
            {
              id: 99,
              total_amount: params[0],
              payment_method: params[1],
              status: params[2],
              customer_name: params[3],
              amount_received: params[4],
              change_amount: params[5],
              created_at: '2026-12-06T20:00:00.000Z',
              closed_at: '2026-12-06T20:00:00.000Z',
            },
          ],
        };
      }
      return { rows: [] };
    },
    release: () => {
      released = true;
    },
  });

  try {
    const res = createMockRes();
    await SaleController.store(
      {
        body: {
          status: 'fechada',
          payment_method: 'Dinheiro',
          total_amount: 0.01, // manipulated client value — must be ignored
          amount_received: 50,
          items: [{ product_id: 1, quantity: 4, unit_price: 0.01 }],
        },
      },
      res
    );

    assert.equal(res.statusCode, 201);
    assert.equal(queries[0].sql, 'BEGIN');
    assert.equal(queries[queries.length - 1].sql, 'COMMIT');
    assert.equal(released, true);
    assert.equal(Number(res.body.sale.total_amount), 34);
    assert.equal(Number(res.body.sale.amount_received), 50);
    assert.equal(Number(res.body.sale.change_amount), 16);

    const itemInsert = queries.find((q) => /INSERT INTO sale_items/i.test(q.sql));
    assert.ok(itemInsert);
    assert.match(itemInsert.sql, /unit_cost/i);
    assert.equal(Number(itemInsert.params[3]), 8.5);
    assert.equal(Number(itemInsert.params[4]), 5.2);
  } finally {
    db.getClient = origGetClient;
  }
});

test('SaleController.store returns 400 and rolls back when cash amount_received is less than server total', async () => {
  const origGetClient = db.getClient;
  const queries = [];
  db.getClient = async () => ({
    query: async (sql) => {
      queries.push(sql);
      if (/SELECT .* FROM products WHERE id = \$1 FOR UPDATE/i.test(sql)) {
        return {
          rows: [{ id: 1, name: 'Skol', sell_price: '10.00', cost_price: '6.00', stock_quantity: 10, active: true }],
        };
      }
      return { rows: [] };
    },
    release: () => {},
  });

  try {
    const res = createMockRes();
    await SaleController.store(
      {
        body: {
          status: 'fechada',
          payment_method: 'Dinheiro',
          amount_received: 15,
          items: [{ product_id: 1, quantity: 2 }],
        },
      },
      res
    );
    assert.equal(res.statusCode, 400);
    assert.equal(queries[queries.length - 1], 'ROLLBACK');
  } finally {
    db.getClient = origGetClient;
  }
});

test('SaleController.store returns 409 and rolls back when stock is insufficient', async () => {
  const origGetClient = db.getClient;
  const queries = [];
  db.getClient = async () => ({
    query: async (sql) => {
      queries.push(sql);
      if (/SELECT .* FROM products WHERE id = \$1 FOR UPDATE/i.test(sql)) {
        return {
          rows: [{ id: 1, name: 'Corona', sell_price: '9.00', cost_price: '5.00', stock_quantity: 2, active: true }],
        };
      }
      return { rows: [] };
    },
    release: () => {},
  });

  try {
    const res = createMockRes();
    await SaleController.store(
      {
        body: {
          status: 'fechada',
          payment_method: 'Pix',
          items: [{ product_id: 1, quantity: 5 }],
        },
      },
      res
    );
    assert.equal(res.statusCode, 409);
    assert.equal(queries[queries.length - 1], 'ROLLBACK');
  } finally {
    db.getClient = origGetClient;
  }
});

test('SaleController.cancelTab returns 409 and does NOT restore stock when tab is already canceled or closed', async () => {
  const origGetClient = db.getClient;
  const queries = [];
  db.getClient = async () => ({
    query: async (sql) => {
      queries.push(sql);
      if (/SELECT .* FROM sales WHERE id = \$1 FOR UPDATE/i.test(sql)) {
        return { rows: [{ id: 42, status: 'cancelada' }] };
      }
      if (/UPDATE products/i.test(sql)) {
        throw new Error('Must never restore stock for already canceled tab');
      }
      return { rows: [] };
    },
    release: () => {},
  });

  try {
    const res = createMockRes();
    await SaleController.cancelTab({ params: { id: '42' } }, res);
    assert.equal(res.statusCode, 409);
    assert.equal(queries[queries.length - 1], 'ROLLBACK');
  } finally {
    db.getClient = origGetClient;
  }
});

test('SaleController.closeTab returns 409 if tab is not open, and computes cash change when open', async () => {
  const origGetClient = db.getClient;
  let tabStatus = 'fechada';
  db.getClient = async () => ({
    query: async (sql, params) => {
      if (/SELECT .* FROM sales WHERE id = \$1 FOR UPDATE/i.test(sql)) {
        return { rows: [{ id: 7, status: tabStatus, total_amount: '42.00', customer_name: 'Mesa 3' }] };
      }
      if (/UPDATE sales/i.test(sql)) {
        return {
          rows: [
            {
              id: 7,
              status: 'fechada',
              total_amount: '42.00',
              customer_name: 'Mesa 3',
              payment_method: params[0],
              amount_received: params[1],
              change_amount: params[2],
              closed_at: '2026-12-06T22:00:00.000Z',
            },
          ],
        };
      }
      if (/FROM sale_items/i.test(sql)) {
        return { rows: [{ product_id: 1, name: 'Heineken', quantity: 4, unit_price: '10.50' }] };
      }
      return { rows: [] };
    },
    release: () => {},
  });

  try {
    const conflictRes = createMockRes();
    await SaleController.closeTab({ params: { id: '7' }, body: { payment_method: 'Pix' } }, conflictRes);
    assert.equal(conflictRes.statusCode, 409);

    tabStatus = 'aberta';
    const okRes = createMockRes();
    await SaleController.closeTab(
      { params: { id: '7' }, body: { payment_method: 'Dinheiro', amount_received: 50 } },
      okRes
    );
    assert.equal(okRes.statusCode, 200);
    assert.equal(Number(okRes.body.tab.change_amount), 8);
    assert.equal(okRes.body.tab.items.length, 1);
  } finally {
    db.getClient = origGetClient;
  }
});

test('SaleController.index uses a single aggregated SQL query without N+1 and supports date/payment filters', async () => {
  const origQuery = db.query;
  const calls = [];
  db.query = async (sql, params) => {
    calls.push({ sql, params });
    return { rows: [{ id: 1, total_amount: '50.00', items: [{ name: 'Skol', quantity: 5 }] }] };
  };

  try {
    const res = createMockRes();
    await SaleController.index(
      {
        query: {
          startDate: '2026-12-01T00:00:00.000Z',
          endDate: '2026-12-06T23:59:59.999Z',
          payment_method: 'Pix',
        },
      },
      res
    );
    assert.equal(res.statusCode, 200);
    assert.equal(calls.length, 1);
    assert.match(calls[0].sql, /json_agg/i);
    assert.equal(calls[0].params.length, 3);
  } finally {
    db.query = origQuery;
  }
});

test('SaleController.store does not reuse SQL parameter placeholders (avoids PG 42P08 type deduction error) and sets closed_at per status', async () => {
  const origGetClient = db.getClient;
  const insertQueries = [];

  db.getClient = async () => ({
    query: async (sql, params) => {
      if (/SELECT .* FROM products WHERE id = \$1 FOR UPDATE/i.test(sql)) {
        return {
          rows: [
            {
              id: 1,
              name: 'Heineken 330ml',
              sell_price: '10.00',
              cost_price: '6.00',
              stock_quantity: 10,
              active: true,
            },
          ],
        };
      }
      if (/INSERT INTO sales/i.test(sql)) {
        insertQueries.push({ sql, params });
        return {
          rows: [
            {
              id: insertQueries.length,
              total_amount: params[0],
              payment_method: params[1],
              status: params[2],
              customer_name: params[3],
              amount_received: params[4],
              change_amount: params[5],
              created_at: '2026-12-08T21:00:00.000Z',
              closed_at: params[2] === 'fechada' ? '2026-12-08T21:00:00.000Z' : null,
            },
          ],
        };
      }
      return { rows: [] };
    },
    release: () => {},
  });

  try {
    const directRes = createMockRes();
    await SaleController.store(
      {
        body: {
          status: 'fechada',
          payment_method: 'Pix',
          items: [{ product_id: 1, quantity: 1 }],
        },
      },
      directRes
    );
    assert.equal(directRes.statusCode, 201);

    const openTabRes = createMockRes();
    await SaleController.store(
      {
        body: {
          status: 'aberta',
          customer_name: 'Mesa 01',
          items: [{ product_id: 1, quantity: 1 }],
        },
      },
      openTabRes
    );
    assert.equal(openTabRes.statusCode, 201);

    assert.equal(insertQueries.length, 2);

    for (const { sql } of insertQueries) {
      const placeholders = sql.match(/\$\d+/g) || [];
      assert.equal(
        new Set(placeholders).size,
        placeholders.length,
        `SQL placeholder reused in INSERT INTO sales: ${sql}`
      );
    }

    assert.match(insertQueries[0].sql, /CURRENT_TIMESTAMP/i);
    assert.doesNotMatch(insertQueries[0].sql, /CASE\s+WHEN/i);
    assert.match(insertQueries[1].sql, /,\s*NULL\s*\)/i);
    assert.doesNotMatch(insertQueries[1].sql, /CURRENT_TIMESTAMP/i);
  } finally {
    db.getClient = origGetClient;
  }
});
