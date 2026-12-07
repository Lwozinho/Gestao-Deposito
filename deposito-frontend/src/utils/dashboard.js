import { PAYMENT_METHODS } from './format.js';

export function getPeriodDateRange(period, now = new Date()) {
  if (period === 'tudo') return {};

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);

  if (period === 'hoje') {
    return { startDate: startOfToday.toISOString() };
  }

  if (period === 'semana') {
    const startOfWeek = new Date(startOfToday);
    startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay());
    return { startDate: startOfWeek.toISOString() };
  }

  if (period === 'mes') {
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    return { startDate: startOfMonth.toISOString() };
  }

  return {};
}

export function computeDashboardMetrics(sales) {
  const list = Array.isArray(sales) ? sales : [];
  let revenue = 0;
  let cost = 0;

  const paymentTotals = {};
  for (const m of PAYMENT_METHODS) {
    paymentTotals[m] = 0;
  }

  const productCounts = new Map();

  for (const sale of list) {
    const saleAmount = Number(sale.total_amount) || 0;
    revenue += saleAmount;

    const method = sale.payment_method || 'Dinheiro';
    paymentTotals[method] = (paymentTotals[method] || 0) + saleAmount;

    if (Array.isArray(sale.items)) {
      for (const item of sale.items) {
        const qty = Number(item.quantity) || 0;
        const unitCost = Number(item.cost_price) || 0;
        cost += qty * unitCost;

        const prodName = item.name || 'Produto';
        productCounts.set(prodName, (productCounts.get(prodName) || 0) + qty);
      }
    }
  }

  revenue = Math.round(revenue * 100) / 100;
  cost = Math.round(cost * 100) / 100;
  const profit = Math.round((revenue - cost) * 100) / 100;
  const marginPercent = revenue > 0 ? Math.round(((profit / revenue) * 100) * 100) / 100 : 0;
  const salesCount = list.length;
  const ticketAvg = salesCount > 0 ? Math.round((revenue / salesCount) * 100) / 100 : 0;

  const byPayment = Object.entries(paymentTotals).map(([method, total]) => ({
    method,
    total: Math.round(total * 100) / 100,
  }));

  const topProducts = Array.from(productCounts.entries())
    .map(([name, quantity]) => ({ name, quantity }))
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 8);

  return {
    revenue,
    cost,
    profit,
    marginPercent,
    ticketAvg,
    salesCount,
    byPayment,
    topProducts,
  };
}
