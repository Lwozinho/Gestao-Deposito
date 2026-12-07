const defaultDb = require('./db');

const MIGRATION_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS products (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    cost_price DECIMAL(10,2) NOT NULL,
    sell_price DECIMAL(10,2) NOT NULL,
    stock_quantity INTEGER NOT NULL DEFAULT 0,
    min_stock_limit INTEGER NOT NULL DEFAULT 5
  )`,
  `CREATE TABLE IF NOT EXISTS sales (
    id SERIAL PRIMARY KEY,
    total_amount DECIMAL(10,2) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS sale_items (
    id SERIAL PRIMARY KEY,
    sale_id INTEGER REFERENCES sales(id),
    product_id INTEGER REFERENCES products(id),
    quantity INTEGER NOT NULL,
    unit_price DECIMAL(10,2) NOT NULL
  )`,
  `ALTER TABLE products ADD COLUMN IF NOT EXISTS barcode VARCHAR(64)`,
  `ALTER TABLE products ADD COLUMN IF NOT EXISTS category VARCHAR(50) NOT NULL DEFAULT 'Geral'`,
  `ALTER TABLE products ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT TRUE`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_products_barcode_active_unique
   ON products (barcode)
   WHERE active = TRUE AND barcode IS NOT NULL AND barcode <> ''`,
  `ALTER TABLE sales ADD COLUMN IF NOT EXISTS payment_method VARCHAR(50) DEFAULT 'Dinheiro'`,
  `ALTER TABLE sales ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'fechada'`,
  `ALTER TABLE sales ADD COLUMN IF NOT EXISTS customer_name VARCHAR(100)`,
  `ALTER TABLE sales ADD COLUMN IF NOT EXISTS closed_at TIMESTAMP`,
  `ALTER TABLE sales ADD COLUMN IF NOT EXISTS amount_received DECIMAL(10,2)`,
  `ALTER TABLE sales ADD COLUMN IF NOT EXISTS change_amount DECIMAL(10,2)`,
  `UPDATE sales SET closed_at = created_at WHERE status = 'fechada' AND closed_at IS NULL`,
  `ALTER TABLE sale_items ADD COLUMN IF NOT EXISTS unit_cost DECIMAL(10,2)`,
  `UPDATE sale_items si
   SET unit_cost = p.cost_price
   FROM products p
   WHERE si.product_id = p.id AND si.unit_cost IS NULL`,
  `CREATE TABLE IF NOT EXISTS stock_entries (
    id SERIAL PRIMARY KEY,
    product_id INTEGER NOT NULL REFERENCES products(id),
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_cost DECIMAL(10,2) NOT NULL CHECK (unit_cost >= 0),
    supplier VARCHAR(120),
    notes VARCHAR(255),
    user_id INTEGER REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
];

async function runMigrations(executor = defaultDb) {
  for (const sql of MIGRATION_STATEMENTS) {
    await executor.query(sql);
  }
}

module.exports = { runMigrations, MIGRATION_STATEMENTS };
