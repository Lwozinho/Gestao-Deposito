const envStoreName =
  typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_STORE_NAME
    ? String(import.meta.env.VITE_STORE_NAME).trim()
    : '';

export const STORE_NAME = envStoreName || 'Joker';
export const STORE_SUBTITLE = 'Depósito de Bebidas';

export const PAYMENT_METHODS = ['Pix', 'Dinheiro', 'Débito', 'Crédito'];

export const DEFAULT_CATEGORIES = [
  'Cervejas',
  'Refrigerantes',
  'Destilados',
  'Águas & Gelo',
  'Energéticos',
  'Vinhos',
  'Conveniência',
  'Geral',
];

const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

export function formatCurrency(value) {
  const numeric = Number(value);
  return currencyFormatter.format(Number.isFinite(numeric) ? numeric : 0);
}

export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatMargin(costPrice, sellPrice) {
  const cost = Number(costPrice) || 0;
  const sell = Number(sellPrice) || 0;
  const profit = Math.round((sell - cost) * 100) / 100;
  const marginPercent = sell > 0 ? Math.round(((profit / sell) * 100) * 100) / 100 : 0;
  return { profit, marginPercent };
}

export function shouldRedirectOnUnauthorized(status, requestUrl = '', currentPath = '/') {
  if (status !== 401) return false;
  const normalizedUrl = String(requestUrl || '').toLowerCase();
  if (normalizedUrl.includes('/login')) return false;
  if (currentPath === '/login') return false;
  return true;
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem('@Deposito:user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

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
