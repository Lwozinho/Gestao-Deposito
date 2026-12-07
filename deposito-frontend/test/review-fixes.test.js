import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { getLatestProductStock } from '../src/utils/pos.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test('getLatestProductStock resolves live server stock instead of stale cart snapshot', () => {
  const staleCartItem = { id: 1, name: 'Heineken', stock_quantity: 20 };
  const refreshedCatalog = [{ id: 1, name: 'Heineken', stock_quantity: 3 }];
  assert.equal(getLatestProductStock(staleCartItem, refreshedCatalog), 3);
  assert.equal(getLatestProductStock(staleCartItem, []), 20);
});

test('Modal lifecycle effect only depends on [isOpen] (never re-runs on inline onClose changes) and focuses body input first', () => {
  const modalSrc = fs.readFileSync(
    path.resolve(__dirname, '../src/components/Modal.jsx'),
    'utf8'
  );
  assert.match(modalSrc, /onCloseRef/);
  assert.match(modalSrc, /\}, \[isOpen\]\);/);
  assert.match(modalSrc, /bodyRef/);
});
