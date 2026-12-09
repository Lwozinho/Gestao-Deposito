const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const db = require('../src/db');
const authMiddleware = require('../src/middlewares/auth');
const AuthController = require('../src/controllers/AuthController');
const ProductController = require('../src/controllers/ProductController');
const StockEntryController = require('../src/controllers/StockEntryController');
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
    send(payload) {
      this.body = payload;
      return this;
    },
  };
}

// Garante que nenhuma query parametrizada reutiliza placeholders ($N) ou diverge do tamanho de params
function assertValidParameterizedSql(sql, params = []) {
  const placeholders = sql.match(/\$\d+/g) || [];
  assert.equal(
    new Set(placeholders).size,
    placeholders.length,
    `Placeholder SQL reutilizado (risco de erro PG 42P08): ${sql}`
  );
  if (placeholders.length > 0) {
    const indexes = placeholders.map((p) => Number(p.slice(1))).sort((a, b) => a - b);
    assert.equal(indexes[0], 1, `Placeholders devem iniciar em $1: ${sql}`);
    assert.equal(
      indexes[indexes.length - 1],
      params.length,
      `Quantidade de params (${params.length}) difere do maior placeholder ($${indexes[indexes.length - 1]}): ${sql}`
    );
  }
}

// --- AUTH MIDDLEWARE ---

test('authMiddleware blocks missing, malformed, and invalid tokens with 401 and accepts valid JWT', () => {
  const origSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'unit-test-secret';

  try {
    let nextCalled = false;
    const missingRes = createMockRes();
    authMiddleware({ headers: {} }, missingRes, () => {
      nextCalled = true;
    });
    assert.equal(missingRes.statusCode, 401);
    assert.equal(nextCalled, false);

    const malformedRes = createMockRes();
    authMiddleware({ headers: { authorization: 'Bearer' } }, malformedRes, () => {
      nextCalled = true;
    });
    assert.equal(malformedRes.statusCode, 401);
    assert.equal(nextCalled, false);

    const invalidRes = createMockRes();
    authMiddleware({ headers: { authorization: 'Bearer invalid.token.value' } }, invalidRes, () => {
      nextCalled = true;
    });
    assert.equal(invalidRes.statusCode, 401);
    assert.equal(nextCalled, false);

    const token = jwt.sign({ id: 77 }, 'unit-test-secret', { expiresIn: '1h' });
    const req = { headers: { authorization: `Bearer ${token}` } };
    const okRes = createMockRes();
    authMiddleware(req, okRes, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, true);
    assert.equal(req.userId, 77);
  } finally {
    process.env.JWT_SECRET = origSecret;
  }
});

// --- AUTH CONTROLLER ---

test('AuthController.login validates credentials and issues JWT token', async () => {
  const origQuery = db.query;
  const origSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'unit-test-secret';
  const passwordHash = await bcrypt.hash('senha123', 4);

  db.query = async (sql, params) => {
    assertValidParameterizedSql(sql, params);
    if (params[0] === 'operador@joker.com') {
      return {
        rows: [{ id: 10, name: 'Operador', email: 'operador@joker.com', password_hash: passwordHash }],
      };
    }
    return { rows: [] };
  };

  try {
    const emptyRes = createMockRes();
    await AuthController.login({ body: { email: '', password: '' } }, emptyRes);
    assert.equal(emptyRes.statusCode, 400);

    const unknownRes = createMockRes();
    await AuthController.login({ body: { email: 'naoexiste@joker.com', password: '123' } }, unknownRes);
    assert.equal(unknownRes.statusCode, 401);

    const wrongPassRes = createMockRes();
    await AuthController.login({ body: { email: 'operador@joker.com', password: 'errada' } }, wrongPassRes);
    assert.equal(wrongPassRes.statusCode, 401);

    const okRes = createMockRes();
    await AuthController.login({ body: { email: ' operador@joker.com ', password: 'senha123' } }, okRes);
    assert.equal(okRes.statusCode, 200);
    assert.equal(okRes.body.user.id, 10);
    assert.equal(okRes.body.user.email, 'operador@joker.com');
    const decoded = jwt.verify(okRes.body.token, 'unit-test-secret');
    assert.equal(decoded.id, 10);
  } finally {
    db.query = origQuery;
    process.env.JWT_SECRET = origSecret;
  }
});

test('AuthController.me returns authenticated user or 404 when missing', async () => {
  const origQuery = db.query;
  db.query = async (sql, params) => {
    assertValidParameterizedSql(sql, params);
    if (params[0] === 10) {
      return { rows: [{ id: 10, name: 'Admin', email: 'admin@joker.com' }] };
    }
    return { rows: [] };
  };

  try {
    const okRes = createMockRes();
    await AuthController.me({ userId: 10 }, okRes);
    assert.equal(okRes.statusCode, 200);
    assert.equal(okRes.body.name, 'Admin');

    const notFoundRes = createMockRes();
    await AuthController.me({ userId: 999 }, notFoundRes);
    assert.equal(notFoundRes.statusCode, 404);
  } finally {
    db.query = origQuery;
  }
});

test('AuthController.register validates short password and duplicate email', async () => {
  const origQuery = db.query;
  db.query = async (sql, params) => {
    assertValidParameterizedSql(sql, params);
    if (/COUNT/i.test(sql)) return { rows: [{ total: 0 }] };
    if (/SELECT id FROM users/i.test(sql)) return { rows: [{ id: 1 }] };
    return { rows: [] };
  };

  try {
    const shortPassRes = createMockRes();
    await AuthController.register(
      { headers: {}, body: { name: 'Ana', email: 'ana@joker.com', password: '123' } },
      shortPassRes
    );
    assert.equal(shortPassRes.statusCode, 400);

    const dupEmailRes = createMockRes();
    await AuthController.register(
      { headers: {}, body: { name: 'Ana', email: 'ana@joker.com', password: 'secret123' } },
      dupEmailRes
    );
    assert.equal(dupEmailRes.statusCode, 400);
  } finally {
    db.query = origQuery;
  }
});

// --- PRODUCT CONTROLLER ---

test('ProductController.index applies active and barcode filters correctly', async () => {
  const origQuery = db.query;
  const calls = [];
  db.query = async (sql, params = []) => {
    assertValidParameterizedSql(sql, params);
    calls.push({ sql, params });
    return { rows: [] };
  };

  try {
    const defaultRes = createMockRes();
    await ProductController.index({ query: {} }, defaultRes);
    assert.equal(defaultRes.statusCode, 200);
    assert.match(calls[0].sql, /active = TRUE/i);

    const allRes = createMockRes();
    await ProductController.index({ query: { includeInactive: 'true' } }, allRes);
    assert.equal(allRes.statusCode, 200);
    assert.doesNotMatch(calls[1].sql, /active = TRUE/i);

    const barcodeRes = createMockRes();
    await ProductController.index({ query: { barcode: ' 789123 ' } }, barcodeRes);
    assert.equal(barcodeRes.statusCode, 200);
    assert.deepEqual(calls[2].params, ['789123']);
  } finally {
    db.query = origQuery;
  }
});

test('ProductController.store handles duplicate name, duplicate barcode, and PG 23505 conflict', async () => {
  const origQuery = db.query;

  try {
    db.query = async (sql, params) => {
      assertValidParameterizedSql(sql, params);
      if (/LOWER\(name\)/i.test(sql)) return { rows: [{ id: 1 }] };
      return { rows: [] };
    };
    const dupNameRes = createMockRes();
    await ProductController.store(
      { body: { name: 'Heineken', cost_price: 5, sell_price: 9, stock_quantity: 10, min_stock_limit: 2 } },
      dupNameRes
    );
    assert.equal(dupNameRes.statusCode, 400);

    db.query = async (sql, params) => {
      assertValidParameterizedSql(sql, params);
      if (/INSERT INTO products/i.test(sql)) {
        const err = new Error('duplicate key');
        err.code = '23505';
        throw err;
      }
      return { rows: [] };
    };
    const conflictRes = createMockRes();
    await ProductController.store(
      {
        body: {
          name: 'Corona',
          barcode: '789000111',
          cost_price: 6,
          sell_price: 10,
          stock_quantity: 12,
          min_stock_limit: 3,
        },
      },
      conflictRes
    );
    assert.equal(conflictRes.statusCode, 409);
  } finally {
    db.query = origQuery;
  }
});

test('ProductController.update and delete return 404 for unknown products and allow editing archived products', async () => {
  const origQuery = db.query;

  try {
    db.query = async (sql, params) => {
      assertValidParameterizedSql(sql, params);
      return { rows: [], rowCount: 0 };
    };
    const updateMissing = createMockRes();
    await ProductController.update({ params: { id: '999' }, body: { name: 'X' } }, updateMissing);
    assert.equal(updateMissing.statusCode, 404);

    const deleteMissing = createMockRes();
    await ProductController.delete({ params: { id: '999' } }, deleteMissing);
    assert.equal(deleteMissing.statusCode, 404);

    const sqls = [];
    db.query = async (sql, params) => {
      assertValidParameterizedSql(sql, params);
      sqls.push(sql);
      if (/SELECT \* FROM products WHERE id = \$1/i.test(sql)) {
        return {
          rows: [
            {
              id: 5,
              name: 'Antiga',
              barcode: '123',
              category: 'Cervejas',
              cost_price: '4.00',
              sell_price: '7.00',
              stock_quantity: 0,
              min_stock_limit: 5,
              active: false,
            },
          ],
        };
      }
      if (/UPDATE products/i.test(sql)) {
        return { rows: [{ id: 5, name: 'Antiga Editada', active: false }] };
      }
      return { rows: [] };
    };

    const editArchivedRes = createMockRes();
    await ProductController.update({ params: { id: '5' }, body: { name: 'Antiga Editada' } }, editArchivedRes);
    assert.equal(editArchivedRes.statusCode, 200);
    assert.equal(editArchivedRes.body.name, 'Antiga Editada');
    assert.equal(sqls.some((s) => /LOWER\(name\)/i.test(s)), false);
  } finally {
    db.query = origQuery;
  }
});

// --- STOCK ENTRY CONTROLLER ---

test('StockEntryController.index supports filters and validates dates', async () => {
  const origQuery = db.query;
  const calls = [];
  db.query = async (sql, params = []) => {
    assertValidParameterizedSql(sql, params);
    calls.push({ sql, params });
    return { rows: [{ id: 1, product_name: 'Skol', quantity: 12 }] };
  };

  try {
    const filteredRes = createMockRes();
    await StockEntryController.index(
      {
        query: {
          product_id: '3',
          startDate: '2026-12-01T00:00:00.000Z',
          endDate: '2026-12-08T23:59:59.000Z',
        },
      },
      filteredRes
    );
    assert.equal(filteredRes.statusCode, 200);
    assert.equal(calls[0].params.length, 3);

    const badDateRes = createMockRes();
    await StockEntryController.index({ query: { endDate: 'invalida' } }, badDateRes);
    assert.equal(badDateRes.statusCode, 400);
  } finally {
    db.query = origQuery;
  }
});

test('StockEntryController.store keeps cost_price unchanged when update_cost_price is false and rolls back on 404', async () => {
  const origGetClient = db.getClient;

  try {
    const queries = [];
    let released = false;
    db.getClient = async () => ({
      query: async (sql, params = []) => {
        assertValidParameterizedSql(sql, params);
        queries.push({ sql, params });
        if (/SELECT .* FROM products WHERE id = \$1 FOR UPDATE/i.test(sql)) {
          return { rows: [{ id: 3, name: 'Brahma', stock_quantity: 10, cost_price: '3.00', active: true }] };
        }
        if (/INSERT INTO stock_entries/i.test(sql)) {
          return { rows: [{ id: 11, product_id: 3, quantity: 12, unit_cost: '3.50' }] };
        }
        if (/UPDATE products/i.test(sql)) {
          return { rows: [{ id: 3, name: 'Brahma', stock_quantity: 22, cost_price: '3.00' }] };
        }
        return { rows: [] };
      },
      release: () => {
        released = true;
      },
    });

    const keepCostRes = createMockRes();
    await StockEntryController.store(
      { userId: 1, body: { product_id: 3, quantity: 12, unit_cost: 3.5, update_cost_price: false } },
      keepCostRes
    );
    assert.equal(keepCostRes.statusCode, 201);
    assert.equal(released, true);
    const updateQuery = queries.find((q) => /UPDATE products/i.test(q.sql));
    assert.doesNotMatch(updateQuery.sql, /cost_price\s*=/i);

    const rollbackQueries = [];
    let releasedOn404 = false;
    db.getClient = async () => ({
      query: async (sql, params = []) => {
        assertValidParameterizedSql(sql, params);
        rollbackQueries.push(sql);
        return { rows: [] };
      },
      release: () => {
        releasedOn404 = true;
      },
    });

    const notFoundRes = createMockRes();
    await StockEntryController.store(
      { userId: 1, body: { product_id: 999, quantity: 6, unit_cost: 4 } },
      notFoundRes
    );
    assert.equal(notFoundRes.statusCode, 404);
    assert.equal(rollbackQueries[rollbackQueries.length - 1], 'ROLLBACK');
    assert.equal(releasedOn404, true);
  } finally {
    db.getClient = origGetClient;
  }
});

// --- SALE CONTROLLER (ALL FLOWS & EDGE CASES) ---

test('SaleController.getOpenTabs returns open tabs and handles DB failures with 500', async () => {
  const origQuery = db.query;

  try {
    db.query = async (sql, params = []) => {
      assertValidParameterizedSql(sql, params);
      return { rows: [{ id: 5, status: 'aberta', customer_name: 'Mesa 2', items: [] }] };
    };
    const okRes = createMockRes();
    await SaleController.getOpenTabs({}, okRes);
    assert.equal(okRes.statusCode, 200);
    assert.equal(okRes.body.length, 1);

    db.query = async () => {
      throw new Error('db down');
    };
    const errRes = createMockRes();
    await SaleController.getOpenTabs({}, errRes);
    assert.equal(errRes.statusCode, 500);
  } finally {
    db.query = origQuery;
  }
});

test('SaleController.store aggregates duplicate items in sorted lock order, validates archived/missing products, and rolls back on error', async () => {
  const origGetClient = db.getClient;

  try {
    // Comanda sem customer_name deve falhar antes de abrir transação
    const missingCustomerRes = createMockRes();
    await SaleController.store(
      { body: { status: 'aberta', customer_name: '   ', items: [{ product_id: 1, quantity: 1 }] } },
      missingCustomerRes
    );
    assert.equal(missingCustomerRes.statusCode, 400);

    // Itens duplicados devem ser somados e travados em ordem crescente de product_id
    const lockedIds = [];
    const insertedItems = [];
    let released = false;
    db.getClient = async () => ({
      query: async (sql, params = []) => {
        assertValidParameterizedSql(sql, params);
        if (/SELECT .* FROM products WHERE id = \$1 FOR UPDATE/i.test(sql)) {
          lockedIds.push(params[0]);
          const catalog = {
            2: { id: 2, name: 'Gelo', sell_price: '8.00', cost_price: '3.00', stock_quantity: 20, active: true },
            5: { id: 5, name: 'Whisky', sell_price: '120.00', cost_price: '80.00', stock_quantity: 10, active: true },
          };
          return { rows: [catalog[params[0]]] };
        }
        if (/INSERT INTO sales/i.test(sql)) {
          return {
            rows: [
              {
                id: 50,
                total_amount: params[0],
                payment_method: params[1],
                status: params[2],
                customer_name: params[3],
                amount_received: params[4],
                change_amount: params[5],
              },
            ],
          };
        }
        if (/INSERT INTO sale_items/i.test(sql)) {
          insertedItems.push({ product_id: params[1], quantity: params[2] });
        }
        return { rows: [] };
      },
      release: () => {
        released = true;
      },
    });

    const aggregatedRes = createMockRes();
    await SaleController.store(
      {
        body: {
          status: 'fechada',
          payment_method: 'Dinheiro',
          items: [
            { product_id: 5, quantity: 1 },
            { product_id: 2, quantity: 2 },
            { product_id: 2, quantity: 3 },
          ],
        },
      },
      aggregatedRes
    );
    assert.equal(aggregatedRes.statusCode, 201);
    assert.deepEqual(lockedIds, [2, 5]);
    assert.deepEqual(insertedItems, [
      { product_id: 2, quantity: 5 },
      { product_id: 5, quantity: 1 },
    ]);
    assert.equal(Number(aggregatedRes.body.sale.total_amount), 160);
    assert.equal(aggregatedRes.body.sale.amount_received, null);
    assert.equal(aggregatedRes.body.sale.change_amount, null);
    assert.equal(released, true);

    // Produto arquivado -> 400 + ROLLBACK
    const archivedQueries = [];
    db.getClient = async () => ({
      query: async (sql, params = []) => {
        assertValidParameterizedSql(sql, params);
        archivedQueries.push(sql);
        if (/SELECT .* FROM products/i.test(sql)) {
          return { rows: [{ id: 1, name: 'Descontinuado', sell_price: '10.00', cost_price: '5.00', stock_quantity: 5, active: false }] };
        }
        return { rows: [] };
      },
      release: () => {},
    });
    const archivedRes = createMockRes();
    await SaleController.store(
      { body: { status: 'fechada', payment_method: 'Pix', items: [{ product_id: 1, quantity: 1 }] } },
      archivedRes
    );
    assert.equal(archivedRes.statusCode, 400);
    assert.equal(archivedQueries[archivedQueries.length - 1], 'ROLLBACK');

    // Produto inexistente -> 404 + ROLLBACK
    const missingQueries = [];
    db.getClient = async () => ({
      query: async (sql, params = []) => {
        assertValidParameterizedSql(sql, params);
        missingQueries.push(sql);
        return { rows: [] };
      },
      release: () => {},
    });
    const missingProdRes = createMockRes();
    await SaleController.store(
      { body: { status: 'fechada', payment_method: 'Pix', items: [{ product_id: 999, quantity: 1 }] } },
      missingProdRes
    );
    assert.equal(missingProdRes.statusCode, 404);
    assert.equal(missingQueries[missingQueries.length - 1], 'ROLLBACK');
  } finally {
    db.getClient = origGetClient;
  }
});

test('SaleController.addItemsToTab validates status, updates stock/total, and commits transaction', async () => {
  const origGetClient = db.getClient;

  try {
    const badIdRes = createMockRes();
    await SaleController.addItemsToTab({ params: { id: 'abc' }, body: { items_to_add: [] } }, badIdRes);
    assert.equal(badIdRes.statusCode, 400);

    // Comanda já fechada -> 409 + ROLLBACK
    const closedQueries = [];
    db.getClient = async () => ({
      query: async (sql, params = []) => {
        assertValidParameterizedSql(sql, params);
        closedQueries.push(sql);
        if (/SELECT \* FROM sales WHERE id = \$1 FOR UPDATE/i.test(sql)) {
          return { rows: [{ id: 8, status: 'fechada', total_amount: '50.00' }] };
        }
        return { rows: [] };
      },
      release: () => {},
    });
    const closedRes = createMockRes();
    await SaleController.addItemsToTab(
      { params: { id: '8' }, body: { items_to_add: [{ product_id: 1, quantity: 2 }] } },
      closedRes
    );
    assert.equal(closedRes.statusCode, 409);
    assert.equal(closedQueries[closedQueries.length - 1], 'ROLLBACK');

    // Fluxo de sucesso
    const okQueries = [];
    let released = false;
    db.getClient = async () => ({
      query: async (sql, params = []) => {
        assertValidParameterizedSql(sql, params);
        okQueries.push({ sql, params });
        if (/SELECT \* FROM sales WHERE id = \$1 FOR UPDATE/i.test(sql)) {
          return { rows: [{ id: 8, status: 'aberta', total_amount: '50.00' }] };
        }
        if (/SELECT .* FROM products WHERE id = \$1 FOR UPDATE/i.test(sql)) {
          return { rows: [{ id: 1, name: 'Skol', sell_price: '5.50', cost_price: '3.00', stock_quantity: 10, active: true }] };
        }
        if (/UPDATE sales SET total_amount/i.test(sql)) {
          return { rows: [{ id: 8, status: 'aberta', total_amount: '61.00' }] };
        }
        return { rows: [] };
      },
      release: () => {
        released = true;
      },
    });
    const okRes = createMockRes();
    await SaleController.addItemsToTab(
      { params: { id: '8' }, body: { items_to_add: [{ product_id: 1, quantity: 2 }] } },
      okRes
    );
    assert.equal(okRes.statusCode, 200);
    assert.equal(okRes.body.tab.total_amount, '61.00');
    assert.equal(okQueries[0].sql, 'BEGIN');
    assert.equal(okQueries[okQueries.length - 1].sql, 'COMMIT');
    assert.equal(released, true);
  } finally {
    db.getClient = origGetClient;
  }
});

test('SaleController.cancelTab restores stock for every item and marks open tab as cancelada', async () => {
  const origGetClient = db.getClient;
  const restored = [];
  let released = false;

  db.getClient = async () => ({
    query: async (sql, params = []) => {
      assertValidParameterizedSql(sql, params);
      if (/SELECT \* FROM sales WHERE id = \$1 FOR UPDATE/i.test(sql)) {
        return { rows: [{ id: 12, status: 'aberta', customer_name: 'Mesa 9' }] };
      }
      if (/SELECT product_id, quantity FROM sale_items/i.test(sql)) {
        return {
          rows: [
            { product_id: 1, quantity: 3 },
            { product_id: 4, quantity: 2 },
          ],
        };
      }
      if (/UPDATE products SET stock_quantity = stock_quantity \+ \$1/i.test(sql)) {
        restored.push({ product_id: params[1], quantity: params[0] });
      }
      if (/UPDATE sales SET status = 'cancelada'/i.test(sql)) {
        return { rows: [{ id: 12, status: 'cancelada' }] };
      }
      return { rows: [] };
    },
    release: () => {
      released = true;
    },
  });

  try {
    const res = createMockRes();
    await SaleController.cancelTab({ params: { id: '12' } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.tab.status, 'cancelada');
    assert.deepEqual(restored, [
      { product_id: 1, quantity: 3 },
      { product_id: 4, quantity: 2 },
    ]);
    assert.equal(released, true);
  } finally {
    db.getClient = origGetClient;
  }
});
