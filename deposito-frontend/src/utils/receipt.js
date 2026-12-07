import { STORE_NAME, STORE_SUBTITLE, STORE_SLOGAN } from './format.js';

export function buildReceiptData(sale, overrides = {}) {
  if (!sale) return null;

  const items = Array.isArray(sale.items)
    ? sale.items.map((item) => {
        const qty = Number(item.quantity) || 0;
        const unitPrice = Number(item.unit_price ?? item.sell_price) || 0;
        return {
          name: item.name || 'Produto',
          quantity: qty,
          unitPrice,
          subtotal: Math.round(qty * unitPrice * 100) / 100,
        };
      })
    : [];

  const total = Number(sale.total_amount) || items.reduce((acc, i) => acc + i.subtotal, 0);
  const paymentMethod = overrides.paymentMethod ?? sale.payment_method ?? null;
  const rawReceived = overrides.amountReceived ?? sale.amount_received;
  const rawChange = overrides.changeAmount ?? sale.change_amount;

  const isCashWithTender =
    paymentMethod === 'Dinheiro' &&
    rawReceived !== null &&
    rawReceived !== undefined &&
    rawReceived !== '';

  const amountReceived = isCashWithTender ? Number(rawReceived) : null;
  const changeAmount = isCashWithTender
    ? rawChange !== null && rawChange !== undefined
      ? Number(rawChange)
      : Math.max(0, Math.round((amountReceived - total) * 100) / 100)
    : null;

  return {
    storeName: overrides.storeName || STORE_NAME,
    storeSubtitle: overrides.storeSubtitle || STORE_SUBTITLE,
    storeSlogan: overrides.storeSlogan || STORE_SLOGAN,
    saleId: sale.id,
    status: sale.status || 'fechada',
    customerName: sale.customer_name || null,
    date: sale.effective_date || sale.closed_at || sale.created_at || new Date().toISOString(),
    items,
    total: Math.round(total * 100) / 100,
    paymentMethod,
    amountReceived,
    changeAmount,
    footerNotice: 'Documento sem valor fiscal',
  };
}
