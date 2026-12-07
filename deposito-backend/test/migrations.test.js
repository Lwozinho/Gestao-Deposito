const test = require('node:test');
const assert = require('node:assert/strict');
const { runMigrations } = require('../src/migrations');

test('runMigrations executes idempotent additive DDL for products, sales, sale_items and stock_entries', async () => {
  const executed = [];
  const mockDb = {
    query: async (sql) => {
      executed.push(sql);
      return { rows: [] };
    },
  };

  await runMigrations(mockDb);

  const combined = executed.join('\n');
  assert.match(combined, /ALTER TABLE products ADD COLUMN IF NOT EXISTS barcode VARCHAR\(64\)/i);
  assert.match(combined, /idx_products_barcode_active_unique[\s\S]*WHERE active = TRUE/i);
  assert.match(combined, /ALTER TABLE products ADD COLUMN IF NOT EXISTS category VARCHAR\(50\)/i);
  assert.match(combined, /ALTER TABLE products ADD COLUMN IF NOT EXISTS active BOOLEAN/i);
  assert.match(combined, /ALTER TABLE sales ADD COLUMN IF NOT EXISTS closed_at TIMESTAMP/i);
  assert.match(combined, /ALTER TABLE sales ADD COLUMN IF NOT EXISTS amount_received DECIMAL\(10,2\)/i);
  assert.match(combined, /ALTER TABLE sales ADD COLUMN IF NOT EXISTS change_amount DECIMAL\(10,2\)/i);
  assert.match(combined, /ALTER TABLE sale_items ADD COLUMN IF NOT EXISTS unit_cost DECIMAL\(10,2\)/i);
  assert.match(combined, /CREATE TABLE IF NOT EXISTS stock_entries/i);
  assert.match(combined, /UPDATE sales SET closed_at = created_at/i);
  assert.match(combined, /UPDATE sale_items/i);
});
