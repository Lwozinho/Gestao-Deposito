const envStoreName =
  typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_STORE_NAME
    ? String(import.meta.env.VITE_STORE_NAME).trim()
    : '';

export const STORE_NAME = envStoreName || 'Joker';
export const STORE_SUBTITLE = 'Bebidas & Whyskeria';
export const STORE_SLOGAN = 'A cartada da sua resenha';

export const PAYMENT_METHODS = ['Pix', 'Dinheiro', 'Débito', 'Crédito'];

export const DEFAULT_CATEGORIES = [
  'Cervejas',
  'Whiskys & Destilados',
  'Combos & Gelo',
  'Refrigerantes',
  'Energéticos',
  'Churrasco & Carvão',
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
