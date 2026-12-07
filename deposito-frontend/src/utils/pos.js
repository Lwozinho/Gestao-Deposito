export function resolveBarcodeScan(rawQuery, products) {
  const query = String(rawQuery || '').trim();
  if (!query || !Array.isArray(products) || products.length === 0) {
    return { status: 'none' };
  }

  const exactBarcode = products.find(
    (p) => p.barcode && String(p.barcode).trim() === query
  );
  if (exactBarcode) {
    return { status: 'exact', product: exactBarcode };
  }

  const lower = query.toLowerCase();
  const matches = products.filter(
    (p) =>
      String(p.name || '').toLowerCase().includes(lower) ||
      (p.barcode && String(p.barcode).toLowerCase().includes(lower))
  );

  if (matches.length === 1) {
    return { status: 'single_match', product: matches[0] };
  }

  return { status: 'none' };
}

export function clampCartQuantity(desiredQty, maxStock) {
  const limit = Math.max(0, Math.floor(Number(maxStock) || 0));
  const desired = Math.floor(Number(desiredQty) || 0);
  if (desired <= 0) return 0;
  return Math.min(desired, limit);
}

export function calculateChange(total, receivedInput) {
  const safeTotal = Math.round((Number(total) || 0) * 100) / 100;
  const raw = receivedInput === null || receivedInput === undefined ? '' : String(receivedInput).trim();

  if (raw === '') {
    return {
      isBlank: true,
      received: null,
      change: 0,
      isSufficient: true,
    };
  }

  const normalized = Number(raw.replace(',', '.'));
  if (!Number.isFinite(normalized) || normalized < 0) {
    return {
      isBlank: false,
      received: null,
      change: 0,
      isSufficient: false,
    };
  }

  const received = Math.round(normalized * 100) / 100;
  const isSufficient = received >= safeTotal;
  const change = isSufficient ? Math.round((received - safeTotal) * 100) / 100 : 0;

  return {
    isBlank: false,
    received,
    change,
    isSufficient,
  };
}

export function calculateCartTotal(cart) {
  if (!Array.isArray(cart)) return 0;
  const raw = cart.reduce(
    (acc, item) => acc + (Number(item.sell_price) || 0) * (Number(item.quantidade) || 0),
    0
  );
  return Math.round(raw * 100) / 100;
}

export function getLatestProductStock(productOrCartItem, products) {
  if (!productOrCartItem) return 0;
  const fresh = Array.isArray(products)
    ? products.find((p) => p.id === productOrCartItem.id)
    : null;
  return Number((fresh ?? productOrCartItem).stock_quantity) || 0;
}
