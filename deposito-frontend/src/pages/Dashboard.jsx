import { useEffect, useMemo, useState } from 'react';
import {
  DollarSign,
  TrendingUp,
  Package,
  Receipt,
  Search,
  Printer,
  Eye,
  BarChart3,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import { api } from '../api';
import { useToast } from '../hooks/useToast';
import Modal from '../components/Modal';
import ReceiptModal from '../components/ReceiptModal';
import { formatCurrency, formatDateTime, PAYMENT_METHODS } from '../utils/format';
import { getPeriodDateRange, computeDashboardMetrics } from '../utils/dashboard';

const PERIODS = [
  { id: 'hoje', label: 'Hoje' },
  { id: 'semana', label: 'Semana' },
  { id: 'mes', label: 'Mês' },
  { id: 'tudo', label: 'Tudo' },
];

const PAYMENT_BAR_COLORS = {
  Pix: '#047857',
  Dinheiro: '#334155',
  Débito: '#0369A1',
  Crédito: '#B45309',
};

export default function Dashboard() {
  const { toast } = useToast();

  const [periodo, setPeriodo] = useState('hoje');
  const [vendas, setVendas] = useState([]);
  const [loading, setLoading] = useState(true);

  const [busca, setBusca] = useState('');
  const [pagamentoFiltro, setPagamentoFiltro] = useState('Todas');

  const [vendaDetalhe, setVendaDetalhe] = useState(null);
  const [cupomVenda, setCupomVenda] = useState(null);

  useEffect(() => {
    let active = true;
    const range = getPeriodDateRange(periodo);
    api
      .get('/sales', { params: range })
      .then((response) => {
        if (active) setVendas(response.data);
      })
      .catch((error) => {
        if (!active) return;
        console.error(error);
        toast.error('Erro ao carregar dados financeiros.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [periodo, toast]);

  const handleSelectPeriodo = (nextPeriod) => {
    if (nextPeriod === periodo) return;
    setLoading(true);
    setPeriodo(nextPeriod);
  };

  const metrics = useMemo(() => computeDashboardMetrics(vendas), [vendas]);

  const vendasFiltradas = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return vendas.filter((v) => {
      if (pagamentoFiltro !== 'Todas' && (v.payment_method || 'Dinheiro') !== pagamentoFiltro) {
        return false;
      }
      if (!q) return true;
      const idStr = `#${v.id}`;
      const customer = String(v.customer_name || 'venda direta').toLowerCase();
      return idStr.includes(q) || String(v.id).includes(q) || customer.includes(q);
    });
  }, [vendas, busca, pagamentoFiltro]);

  return (
    <div className="space-y-5">
      {/* Cabeçalho + Seletor Global de Período */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-foreground">Painel Financeiro</h1>
          <p className="text-sm text-muted-foreground">
            Faturamento, margem de lucro, formas de pagamento e histórico de vendas fechadas
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Período de análise"
          className="inline-flex rounded-lg border border-border bg-surface p-1"
        >
          {PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={periodo === p.id}
              onClick={() => handleSelectPeriodo(p.id)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-bold transition-colors ${
                periodo === p.id
                  ? 'bg-primary text-on-primary'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Faixa de 4 KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-border bg-surface p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-muted-foreground">Faturamento Bruto</p>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent/15 text-accent">
              <DollarSign className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <p className="mt-2 font-heading text-2xl font-bold text-foreground tabular-nums">
            {loading ? '—' : formatCurrency(metrics.revenue)}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
            {metrics.salesCount} {metrics.salesCount === 1 ? 'venda fechada' : 'vendas fechadas'}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-surface p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-muted-foreground">Custo dos Produtos</p>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-warning-bg text-warning">
              <Package className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <p className="mt-2 font-heading text-2xl font-bold text-foreground tabular-nums">
            {loading ? '—' : formatCurrency(metrics.cost)}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">Baseado no custo histórico de venda</p>
        </div>

        <div className="rounded-xl border border-border bg-surface p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-muted-foreground">Lucro Bruto</p>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent/15 text-accent">
              <TrendingUp className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <p className="mt-2 font-heading text-2xl font-bold text-accent tabular-nums">
            {loading ? '—' : formatCurrency(metrics.profit)}
          </p>
          <p className="mt-0.5 text-xs font-bold tabular-nums text-muted-foreground">
            Margem média:{' '}
            <span className={metrics.marginPercent >= 30 ? 'text-accent' : 'text-warning'}>
              {metrics.marginPercent.toFixed(1)}%
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-border bg-surface p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-muted-foreground">Ticket Médio</p>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface-subtle text-primary">
              <Receipt className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <p className="mt-2 font-heading text-2xl font-bold text-foreground tabular-nums">
            {loading ? '—' : formatCurrency(metrics.ticketAvg)}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">Média por atendimento concluído</p>
        </div>
      </div>

      {/* Gráficos Recharts */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* Gráfico 1: Formas de Pagamento */}
        <section className="rounded-xl border border-border bg-surface p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="font-heading text-base font-bold text-foreground">
                Entradas por Forma de Pagamento
              </h2>
              <p className="text-xs text-muted-foreground">Distribuição do faturamento no período</p>
            </div>
            <BarChart3 className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.byPayment} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                <XAxis
                  dataKey="method"
                  tick={{ fill: 'var(--color-text-muted)', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: 'var(--color-text-muted)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `R$ ${v}`}
                />
                <Tooltip
                  formatter={(value) => [formatCurrency(value), 'Total']}
                  contentStyle={{
                    backgroundColor: 'var(--color-surface)',
                    borderColor: 'var(--color-border)',
                    borderRadius: '8px',
                    color: 'var(--color-text)',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="total" radius={[6, 6, 0, 0]}>
                  {metrics.byPayment.map((entry) => (
                    <Cell
                      key={entry.method}
                      fill={PAYMENT_BAR_COLORS[entry.method] || '#334155'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Legenda acessível com valores exatos */}
          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border pt-3 sm:grid-cols-4">
            {metrics.byPayment.map((item) => (
              <div key={item.method} className="rounded-lg bg-surface-subtle px-2.5 py-2">
                <p className="text-[11px] font-semibold text-muted-foreground">{item.method}</p>
                <p className="font-heading text-sm font-bold text-foreground tabular-nums">
                  {formatCurrency(item.total)}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Gráfico 2: Top 8 Produtos Mais Vendidos */}
        <section className="rounded-xl border border-border bg-surface p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="font-heading text-base font-bold text-foreground">
                Top Produtos Mais Vendidos
              </h2>
              <p className="text-xs text-muted-foreground">Ranking por unidades vendidas no período</p>
            </div>
            <TrendingUp className="h-4 w-4 text-accent" aria-hidden="true" />
          </div>

          {metrics.topProducts.length === 0 ? (
            <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-border text-sm text-muted-foreground">
              Nenhum produto vendido neste período.
            </div>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={metrics.topProducts}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 8, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" horizontal={false} />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fill: 'var(--color-text-muted)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={130}
                    tick={{ fill: 'var(--color-text)', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value) => [`${value} un.`, 'Vendidos']}
                    contentStyle={{
                      backgroundColor: 'var(--color-surface)',
                      borderColor: 'var(--color-border)',
                      borderRadius: '8px',
                      color: 'var(--color-text)',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="quantity" fill="#047857" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Histórico de Vendas Fechadas */}
      <section className="rounded-xl border border-border bg-surface">
        <div className="flex flex-col gap-3 border-b border-border p-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="font-heading text-base font-bold text-foreground">
              Histórico de Vendas Fechadas
            </h2>
            <p className="text-xs text-muted-foreground">
              Exibindo {vendasFiltradas.length} de {vendas.length} vendas no período selecionado
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                type="text"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar #ID ou cliente..."
                aria-label="Buscar venda por ID ou cliente"
                className="w-52 rounded-lg border border-border bg-bg py-2 pl-9 pr-3 text-sm text-foreground focus:border-primary focus:outline-none"
              />
            </div>

            <select
              value={pagamentoFiltro}
              onChange={(e) => setPagamentoFiltro(e.target.value)}
              aria-label="Filtrar por forma de pagamento"
              className="rounded-lg border border-border bg-bg px-3 py-2 text-sm font-medium text-foreground focus:border-primary focus:outline-none"
            >
              <option value="Todas">Todos pagamentos</option>
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-12 animate-pulse rounded-lg bg-surface-subtle" />
            ))}
          </div>
        ) : vendasFiltradas.length === 0 ? (
          <div className="py-12 text-center text-sm text-muted-foreground">
            Nenhuma venda registrada para este período ou filtro.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-subtle/70 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Data e Hora</th>
                  <th className="px-4 py-3">Origem</th>
                  <th className="px-4 py-3">Pagamento</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {vendasFiltradas.map((venda) => (
                  <tr key={venda.id} className="hover:bg-surface-subtle/40">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-foreground">
                      #{venda.id}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-xs text-muted-foreground tabular-nums">
                      {formatDateTime(venda.effective_date || venda.closed_at || venda.created_at)}
                    </td>
                    <td className="px-4 py-3 text-sm font-semibold text-foreground">
                      {venda.customer_name ? `Comanda: ${venda.customer_name}` : 'Venda Direta'}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-md bg-surface-subtle px-2.5 py-1 text-xs font-bold text-foreground">
                        {venda.payment_method || 'Dinheiro'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-heading font-bold text-foreground tabular-nums">
                      {formatCurrency(venda.total_amount)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setVendaDetalhe(venda)}
                          className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-surface-subtle"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Detalhes</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setCupomVenda(venda)}
                          aria-label={`Reimprimir cupom da venda #${venda.id}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-surface text-foreground hover:bg-surface-subtle"
                        >
                          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* MODAL DETALHES DA VENDA */}
      <Modal
        isOpen={Boolean(vendaDetalhe)}
        onClose={() => setVendaDetalhe(null)}
        title={vendaDetalhe ? `Venda #${vendaDetalhe.id}` : ''}
        subtitle={
          vendaDetalhe
            ? formatDateTime(
                vendaDetalhe.effective_date || vendaDetalhe.closed_at || vendaDetalhe.created_at
              )
            : ''
        }
        footer={
          vendaDetalhe && (
            <>
              <button
                type="button"
                onClick={() => setVendaDetalhe(null)}
                className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-semibold text-foreground hover:bg-surface-subtle"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = vendaDetalhe;
                  setVendaDetalhe(null);
                  setCupomVenda(target);
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-bold text-on-accent hover:bg-accent-hover"
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                <span>Imprimir Cupom</span>
              </button>
            </>
          )
        }
      >
        {vendaDetalhe && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-lg bg-surface-subtle p-3.5 text-sm">
              <div>
                <p className="text-xs font-semibold text-muted-foreground">Pagamento</p>
                <p className="font-bold text-foreground">
                  {vendaDetalhe.payment_method || 'Dinheiro'}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs font-semibold text-muted-foreground">Total Pago</p>
                <p className="font-heading text-lg font-bold text-accent tabular-nums">
                  {formatCurrency(vendaDetalhe.total_amount)}
                </p>
              </div>
              {vendaDetalhe.customer_name && (
                <div className="col-span-2 border-t border-border pt-2">
                  <p className="text-xs font-semibold text-muted-foreground">Comanda / Cliente</p>
                  <p className="font-bold text-foreground">{vendaDetalhe.customer_name}</p>
                </div>
              )}
              {vendaDetalhe.payment_method === 'Dinheiro' && vendaDetalhe.amount_received != null && (
                <div className="col-span-2 flex items-center justify-between border-t border-border pt-2 text-xs tabular-nums">
                  <span>
                    Recebido: <strong>{formatCurrency(vendaDetalhe.amount_received)}</strong>
                  </span>
                  <span>
                    Troco: <strong>{formatCurrency(vendaDetalhe.change_amount || 0)}</strong>
                  </span>
                </div>
              )}
            </div>

            <div>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                Itens da Venda
              </h3>
              <ul className="divide-y divide-border rounded-lg border border-border">
                {vendaDetalhe.items?.map((item, idx) => (
                  <li
                    key={`${item.product_id || item.name}-${idx}`}
                    className="flex items-center justify-between px-3.5 py-2.5 text-sm"
                  >
                    <span>
                      <strong className="tabular-nums">{item.quantity}x</strong> {item.name}
                    </span>
                    <span className="font-semibold tabular-nums">
                      {formatCurrency(Number(item.unit_price) * item.quantity)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </Modal>

      {/* CUPOM TÉRMICO REIMPRESSÃO */}
      <ReceiptModal
        isOpen={Boolean(cupomVenda)}
        onClose={() => setCupomVenda(null)}
        sale={cupomVenda}
        title="Reimpressão de Cupom"
      />
    </div>
  );
}