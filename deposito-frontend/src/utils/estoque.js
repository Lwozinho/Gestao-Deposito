export function computeInventoryStats(products) {
  const list = Array.isArray(products) ? products : [];
  let activeCount = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  let totalCostValue = 0;
  let totalSellValue = 0;

  for (const p of list) {
    if (p.active === false) continue;
    activeCount += 1;
    const qty = Number(p.stock_quantity) || 0;
    const min = Number(p.min_stock_limit) || 0;
    const cost = Number(p.cost_price) || 0;
    const sell = Number(p.sell_price) || 0;

    if (qty <= 0) {
      outOfStockCount += 1;
    } else if (qty <= min) {
      lowStockCount += 1;
    }

    if (qty > 0) {
      totalCostValue += qty * cost;
      totalSellValue += qty * sell;
    }
  }

  return {
    activeCount,
    lowStockCount,
    outOfStockCount,
    totalCostValue: Math.round(totalCostValue * 100) / 100,
    totalSellValue: Math.round(totalSellValue * 100) / 100,
  };
}

export function filterProducts(products, { search = '', category = 'Todas', status = 'ativos' } = {}) {
  const list = Array.isArray(products) ? products : [];
  const q = String(search || '').trim().toLowerCase();

  return list.filter((p) => {
    const isActive = p.active !== false;
    const qty = Number(p.stock_quantity) || 0;
    const min = Number(p.min_stock_limit) || 0;

    if (status === 'arquivados') {
      if (isActive) return false;
    } else {
      if (!isActive) return false;
      if (status === 'baixo' && !(qty > 0 && qty <= min)) return false;
      if (status === 'esgotado' && qty > 0) return false;
    }

    if (category && category !== 'Todas') {
      if ((p.category || 'Geral') !== category) return false;
    }

    if (q) {
      const matchName = String(p.name || '').toLowerCase().includes(q);
      const matchBarcode = p.barcode && String(p.barcode).toLowerCase().includes(q);
      if (!matchName && !matchBarcode) return false;
    }

    return true;
  });
}

export function shouldInterceptBarcodeEnter(key) {
  return key === 'Enter';
}
