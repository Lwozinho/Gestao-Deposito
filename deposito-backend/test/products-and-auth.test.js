const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

const db = require('../src/db');
const AuthController = require('../src/controllers/AuthController');
const ProductController = require('../src/controllers/ProductController');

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

test('AuthController.register blocks unauthenticated registration when users already exist', async () => {
  const origQuery = db.query;
  db.query = async (sql) => {
    if (/COUNT/i.test(sql)) return { rows: [{ total: 1 }] };
    throw new Error(`Unexpected query: ${sql}`);
  };
  try {
    const req = {
      headers: {},
      body: { name: 'Intruso', email: 'intruso@test.com', password: 'secret123' },
    };
    const res = createMockRes();
    await AuthController.register(req, res);
    assert.equal(res.statusCode, 401);
  } finally {
    db.query = origQuery;
  }
});

test('AuthController.register allows bootstrap when users table is empty', async () => {
  const origQuery = db.query;
  db.query = async (sql) => {
    if (/COUNT/i.test(sql)) return { rows: [{ total: 0 }] };
    if (/SELECT .* FROM users/i.test(sql)) return { rows: [] };
    if (/INSERT INTO users/i.test(sql)) {
      return { rows: [{ id: 1, name: 'Admin', email: 'admin@joker.com' }] };
    }
    throw new Error(`Unexpected query: ${sql}`);
  };
  try {
    const req = {
      headers: {},
      body: { name: 'Admin', email: 'admin@joker.com', password: 'secret123' },
    };
    const res = createMockRes();
    await AuthController.register(req, res);
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.email, 'admin@joker.com');
  } finally {
    db.query = origQuery;
  }
});

test('AuthController.register allows authenticated user when users exist', async () => {
  const origQuery = db.query;
  const origSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret';
  const token = jwt.sign({ id: 1 }, 'test-secret');
  db.query = async (sql) => {
    if (/COUNT/i.test(sql)) return { rows: [{ total: 1 }] };
    if (/SELECT .* FROM users/i.test(sql)) return { rows: [] };
    if (/INSERT INTO users/i.test(sql)) {
      return { rows: [{ id: 2, name: 'Caixa', email: 'caixa@joker.com' }] };
    }
    throw new Error(`Unexpected query: ${sql}`);
  };
  try {
    const req = {
      headers: { authorization: `Bearer ${token}` },
      body: { name: 'Caixa', email: 'caixa@joker.com', password: 'secret123' },
    };
    const res = createMockRes();
    await AuthController.register(req, res);
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.email, 'caixa@joker.com');
  } finally {
    db.query = origQuery;
    process.env.JWT_SECRET = origSecret;
  }
});

test('ProductController.store normalizes blank barcode to null, defaults category, and rejects negative prices', async () => {
  const origQuery = db.query;
  const calls = [];
  db.query = async (sql, params) => {
    calls.push({ sql, params });
    if (/SELECT id FROM products/i.test(sql)) return { rows: [] };
    if (/INSERT INTO products/i.test(sql)) {
      return { rows: [{ id: 10, name: params[0], barcode: params[1], category: params[2] }] };
    }
    return { rows: [] };
  };
  try {
    const badRes = createMockRes();
    await ProductController.store(
      { body: { name: 'Heineken', cost_price: 5, sell_price: -1, stock_quantity: 10, min_stock_limit: 2 } },
      badRes
    );
    assert.equal(badRes.statusCode, 400);

    const okRes = createMockRes();
    await ProductController.store(
      {
        body: {
          name: '  Heineken 330ml  ',
          barcode: '   ',
          category: '',
          cost_price: 5.5,
          sell_price: 8.5,
          stock_quantity: 24,
          min_stock_limit: 6,
        },
      },
      okRes
    );
    assert.equal(okRes.statusCode, 201);
    assert.equal(okRes.body.name, 'Heineken 330ml');
    assert.equal(okRes.body.barcode, null);
    assert.equal(okRes.body.category, 'Geral');
  } finally {
    db.query = origQuery;
  }
});

test('ProductController.delete performs soft delete (active = FALSE)', async () => {
  const origQuery = db.query;
  const sqls = [];
  db.query = async (sql) => {
    sqls.push(sql);
    return { rowCount: 1, rows: [{ id: 5 }] };
  };
  try {
    const res = createMockRes();
    await ProductController.delete({ params: { id: '5' } }, res);
    assert.equal(res.statusCode, 204);
    assert.match(sqls[0], /UPDATE products SET active = FALSE/i);
  } finally {
    db.query = origQuery;
  }
});

test('ProductController.update returns 409 when reactivating a product whose barcode is already active on another product', async () => {
  const origQuery = db.query;
  db.query = async (sql) => {
    if (/SELECT \* FROM products WHERE id = \$1/i.test(sql)) {
      return {
        rows: [
          {
            id: 2,
            name: 'Skol Lata',
            barcode: '7891149103300',
            category: 'Cervejas',
            cost_price: '2.50',
            sell_price: '4.50',
            stock_quantity: 0,
            min_stock_limit: 5,
            active: false,
          },
        ],
      };
    }
    if (/barcode = \$1/i.test(sql)) {
      return { rows: [{ id: 9, name: 'Skol Nova' }] };
    }
    if (/UPDATE products/i.test(sql)) {
      throw new Error('Should not execute UPDATE on barcode conflict');
    }
    return { rows: [] };
  };
  try {
    const res = createMockRes();
    await ProductController.update({ params: { id: '2' }, body: { active: true } }, res);
    assert.equal(res.statusCode, 409);
  } finally {
    db.query = origQuery;
  }
});

test('StockEntryController.store runs inside a SQL transaction and updates stock and cost_price', async () => {
  const StockEntryController = require('../src/controllers/StockEntryController');
  const origGetClient = db.getClient;
  const queries = [];
  let released = false;
  db.getClient = async () => ({
    query: async (sql, params) => {
      queries.push({ sql, params });
      if (/SELECT .* FROM products WHERE id = \$1 FOR UPDATE/i.test(sql)) {
        return { rows: [{ id: 3, name: 'Brahma', stock_quantity: 10, cost_price: '3.00', active: true }] };
      }
      if (/INSERT INTO stock_entries/i.test(sql)) {
        return { rows: [{ id: 1, product_id: 3, quantity: 24, unit_cost: '3.20' }] };
      }
      if (/UPDATE products/i.test(sql)) {
        return { rows: [{ id: 3, name: 'Brahma', stock_quantity: 34, cost_price: '3.20' }] };
      }
      return { rows: [] };
    },
    release: () => {
      released = true;
    },
  });
  try {
    const res = createMockRes();
    await StockEntryController.store(
      {
        userId: 1,
        body: {
          product_id: 3,
          quantity: 24,
          unit_cost: 3.2,
          supplier: 'Ambev',
          notes: 'NF 123',
          update_cost_price: true,
        },
      },
      res
    );
    assert.equal(res.statusCode, 201);
    assert.equal(queries[0].sql, 'BEGIN');
    assert.equal(queries[queries.length - 1].sql, 'COMMIT');
    assert.equal(released, true);
    assert.equal(res.body.product.stock_quantity, 34);
  } finally {
    db.getClient = origGetClient;
  }
});
