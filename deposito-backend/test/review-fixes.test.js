const test = require('node:test');
const assert = require('node:assert/strict');

const db = require('../src/db');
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
  };
}

test('ProductController.store rejects blank string and null numeric values with 400 (never coerces to 0)', async () => {
  const origQuery = db.query;
  db.query = async () => {
    throw new Error('Should reject invalid numeric input before hitting DB');
  };
  try {
    const blankSell = createMockRes();
    await ProductController.store(
      { body: { name: 'Heineken', cost_price: 5, sell_price: '', stock_quantity: 10, min_stock_limit: 2 } },
      blankSell
    );
    assert.equal(blankSell.statusCode, 400);

    const nullCost = createMockRes();
    await ProductController.store(
      { body: { name: 'Heineken', cost_price: null, sell_price: 8, stock_quantity: 10, min_stock_limit: 2 } },
      nullCost
    );
    assert.equal(nullCost.statusCode, 400);
  } finally {
    db.query = origQuery;
  }
});

test('StockEntryController.store rejects blank unit_cost with 400 instead of setting cost_price to 0', async () => {
  const origGetClient = db.getClient;
  db.getClient = async () => {
    throw new Error('Should reject blank unit_cost before opening DB transaction');
  };
  try {
    const res = createMockRes();
    await StockEntryController.store(
      { body: { product_id: 1, quantity: 12, unit_cost: '' } },
      res
    );
    assert.equal(res.statusCode, 400);
  } finally {
    db.getClient = origGetClient;
  }
});

test('Controllers reject non-integer :id and malformed date/product_id query params with 400', async () => {
  const origQuery = db.query;
  const origGetClient = db.getClient;
  db.query = async () => {
    throw new Error('Should reject invalid params before hitting DB');
  };
  db.getClient = async () => {
    throw new Error('Should reject invalid params before opening DB transaction');
  };

  try {
    const badProdUpdate = createMockRes();
    await ProductController.update({ params: { id: 'abc' }, body: { name: 'X' } }, badProdUpdate);
    assert.equal(badProdUpdate.statusCode, 400);

    const badProdDelete = createMockRes();
    await ProductController.delete({ params: { id: 'abc' } }, badProdDelete);
    assert.equal(badProdDelete.statusCode, 400);

    const badTabClose = createMockRes();
    await SaleController.closeTab({ params: { id: 'not-a-number' }, body: { payment_method: 'Pix' } }, badTabClose);
    assert.equal(badTabClose.statusCode, 400);

    const badTabCancel = createMockRes();
    await SaleController.cancelTab({ params: { id: '0' } }, badTabCancel);
    assert.equal(badTabCancel.statusCode, 400);

    const badSalesDate = createMockRes();
    await SaleController.index({ query: { startDate: 'not-a-date' } }, badSalesDate);
    assert.equal(badSalesDate.statusCode, 400);

    const badEntryProdId = createMockRes();
    await StockEntryController.index({ query: { product_id: 'abc' } }, badEntryProdId);
    assert.equal(badEntryProdId.statusCode, 400);
  } finally {
    db.query = origQuery;
    db.getClient = origGetClient;
  }
});
