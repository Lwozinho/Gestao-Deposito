import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ScanBarcode,
  Search,
  ShoppingCart,
  Trash2,
  Plus,
  Minus,
  QrCode,
  Banknote,
  CreditCard,
  Receipt,
  ClipboardList,
  CheckCircle2,
  XCircle,
  Eye,
  Loader2,
  PackageX,
} from 'lucide-react';
import { api } from '../api';
import { useToast } from '../hooks/useToast';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import ReceiptModal from '../components/ReceiptModal';
import { formatCurrency, formatDateTime, PAYMENT_METHODS } from '../utils/format';
import {
  resolveBarcodeScan,
  clampCartQuantity,
  calculateChange,
  calculateCartTotal,
  getLatestProductStock,
} from '../utils/pos';

const PAYMENT_ICONS = {
  Pix: QrCode,
  Dinheiro: Banknote,
  Débito: CreditCard,
  Crédito: CreditCard,
};

const QUICK_CASH_VALUES = [20, 50, 100];

export default function PDV() {
  const { toast } = useToast();
  const searchInputRef = useRef(null);

  const [produtos, setProdutos] = useState([]);
  const [comandas, setComandas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState('');
  const [categoriaAtiva, setCategoriaAtiva] = useState('Todas');

  const [carrinho, setCarrinho] = useState([]);
  const [modoOperacao, setModoOperacao] = useState('direta'); // 'direta' | 'nova_comanda' | 'lancar_comanda'
  const [formaPagamento, setFormaPagamento] = useState('Pix');
  const [valorRecebido, setValorRecebido] = useState('');
  const [nomeCliente, setNomeCliente] = useState('');
  const [comandaSelecionadaId, setComandaSelecionadaId] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modais de Comandas e Cupom
  const [comandaDetalhe, setComandaDetalhe] = useState(null);
  const [comandaParaPagar, setComandaParaPagar] = useState(null);
  const [metodoPagamentoComanda, setMetodoPagamentoComanda] = useState('Pix');
  const [valorRecebidoComanda, setValorRecebidoComanda] = useState('');
  const [isPayingTab, setIsPayingTab] = useState(false);

  const [comandaParaCancelar, setComandaParaCancelar] = useState(null);
  const [isCancelingTab, setIsCancelingTab] = useState(false);

  const [cupomVenda, setCupomVenda] = useState(null);

  const carregarDados = useCallback(async () => {
    try {
      const [prodRes, tabsRes] = await Promise.all([api.get('/products'), api.get('/tabs')]);
      setProdutos(prodRes.data);
      setComandas(tabsRes.data);
    } catch (error) {
      console.error(error);
      toast.error('Erro ao carregar catálogo e comandas.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    let active = true;
    Promise.all([api.get('/products'), api.get('/tabs')])
      .then(([prodRes, tabsRes]) => {
        if (!active) return;
        setProdutos(prodRes.data);
        setComandas(tabsRes.data);
      })
      .catch((error) => {
        if (!active) return;
        console.error(error);
        toast.error('Erro ao carregar catálogo e comandas.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [toast]);

  const categorias = useMemo(() => {
    const set = new Set(produtos.map((p) => p.category || 'Geral'));
    return ['Todas', ...Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'))];
  }, [produtos]);

  const cartQtyById = useMemo(() => {
    const map = new Map();
    for (const item of carrinho) {
      map.set(item.id, item.quantidade);
    }
    return map;
  }, [carrinho]);

  const produtosFiltrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return produtos.filter((p) => {
      const cat = p.category || 'Geral';
      if (categoriaAtiva !== 'Todas' && cat !== categoriaAtiva) return false;
      if (!q) return true;
      return (
        String(p.name || '').toLowerCase().includes(q) ||
        (p.barcode && String(p.barcode).toLowerCase().includes(q))
      );
    });
  }, [produtos, busca, categoriaAtiva]);

  const totalVenda = useMemo(() => calculateCartTotal(carrinho), [carrinho]);
  const trocoVenda = useMemo(
    () => (formaPagamento === 'Dinheiro' ? calculateChange(totalVenda, valorRecebido) : null),
    [formaPagamento, totalVenda, valorRecebido]
  );

  const trocoComanda = useMemo(() => {
    if (!comandaParaPagar || metodoPagamentoComanda !== 'Dinheiro') return null;
    return calculateChange(Number(comandaParaPagar.total_amount), valorRecebidoComanda);
  }, [comandaParaPagar, metodoPagamentoComanda, valorRecebidoComanda]);

  const alterarQuantidadeCarrinho = useCallback(
    (produto, deltaOrAbsolute, isAbsolute = false) => {
      const maxStock = getLatestProductStock(produto, produtos);
      if (maxStock <= 0) {
        toast.warning(`Sem estoque disponível para "${produto.name}".`);
        return false;
      }

      const existing = carrinho.find((item) => item.id === produto.id);
      const currentQty = existing ? existing.quantidade : 0;
      const desiredQty = isAbsolute ? deltaOrAbsolute : currentQty + deltaOrAbsolute;
      const clamped = clampCartQuantity(desiredQty, maxStock);

      if (!isAbsolute && deltaOrAbsolute > 0 && clamped === currentQty) {
        toast.warning(`Limite de estoque atingido para "${produto.name}" (${maxStock} un.).`);
        return false;
      }

      if (clamped <= 0) {
        setCarrinho((prev) => prev.filter((item) => item.id !== produto.id));
        return true;
      }

      if (existing) {
        setCarrinho((prev) =>
          prev.map((item) =>
            item.id === produto.id ? { ...item, stock_quantity: maxStock, quantidade: clamped } : item
          )
        );
      } else {
        setCarrinho((prev) => [...prev, { ...produto, stock_quantity: maxStock, quantidade: clamped }]);
      }

      if (desiredQty > maxStock) {
        toast.info(`Ajustado para o máximo em estoque: ${maxStock} un.`);
      }
      return true;
    },
    [carrinho, produtos, toast]
  );

  const removerDoCarrinho = (idProduto) => {
    setCarrinho((prev) => prev.filter((item) => item.id !== idProduto));
  };

  const handleSearchKeyDown = (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const match = resolveBarcodeScan(busca, produtos);
    if (match.status === 'exact' || match.status === 'single_match') {
      const added = alterarQuantidadeCarrinho(match.product, 1);
      if (added) {
        toast.success(`+1 ${match.product.name}`, 1800);
      }
      setBusca('');
    } else if (busca.trim()) {
      toast.warning('Nenhum produto único encontrado para este código ou busca.');
    }
  };

  const processarAcaoCarrinho = useCallback(async () => {
    if (isSubmitting) return;
    if (carrinho.length === 0) {
      toast.warning('Adicione ao menos um produto ao carrinho.');
      return;
    }

    if (modoOperacao === 'nova_comanda' && !nomeCliente.trim()) {
      toast.warning('Informe o nome do cliente ou número da mesa.');
      return;
    }

    if (modoOperacao === 'lancar_comanda' && !comandaSelecionadaId) {
      toast.warning('Selecione uma comanda aberta para lançar os itens.');
      return;
    }

    if (modoOperacao === 'direta' && formaPagamento === 'Dinheiro' && trocoVenda && !trocoVenda.isSufficient) {
      toast.error('O valor recebido em dinheiro é menor que o total da venda.');
      return;
    }

    const itensMapeados = carrinho.map((item) => ({
      product_id: item.id,
      quantity: item.quantidade,
    }));

    setIsSubmitting(true);
    try {
      if (modoOperacao === 'lancar_comanda') {
        await api.post(`/tabs/${comandaSelecionadaId}/add`, {
          items_to_add: itensMapeados,
        });
        toast.success('Itens lançados na comanda!');
      } else if (modoOperacao === 'nova_comanda') {
        await api.post('/sales', {
          status: 'aberta',
          customer_name: nomeCliente.trim(),
          items: itensMapeados,
        });
        toast.success(`Comanda "${nomeCliente.trim()}" aberta!`);
      } else {
        const payload = {
          status: 'fechada',
          payment_method: formaPagamento,
          items: itensMapeados,
        };
        if (formaPagamento === 'Dinheiro' && trocoVenda && !trocoVenda.isBlank) {
          payload.amount_received = trocoVenda.received;
        }
        const response = await api.post('/sales', payload);
        toast.success('Venda finalizada com sucesso!');
        if (response.data?.sale) {
          setCupomVenda(response.data.sale);
        }
      }

      setCarrinho([]);
      setNomeCliente('');
      setComandaSelecionadaId('');
      setValorRecebido('');
      setFormaPagamento('Pix');
    } catch (error) {
      console.error(error);
      toast.error(error?.response?.data?.error || 'Erro ao processar a operação.');
    } finally {
      setIsSubmitting(false);
      carregarDados();
    }
  }, [
    isSubmitting,
    carrinho,
    modoOperacao,
    nomeCliente,
    comandaSelecionadaId,
    formaPagamento,
    trocoVenda,
    toast,
    carregarDados,
  ]);

  // Atalhos de teclado do balcão: / ou F2 foca busca, F9 finaliza
  useEffect(() => {
    const anyModalOpen = Boolean(
      comandaDetalhe || comandaParaPagar || comandaParaCancelar || cupomVenda
    );
    const handleGlobalKey = (e) => {
      if (anyModalOpen) return;

      if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if (e.key === 'F9') {
        e.preventDefault();
        processarAcaoCarrinho();
      }
    };

    window.addEventListener('keydown', handleGlobalKey);
    return () => window.removeEventListener('keydown', handleGlobalKey);
  }, [comandaDetalhe, comandaParaPagar, comandaParaCancelar, cupomVenda, processarAcaoCarrinho]);

  const abrirModalPagamento = (comanda) => {
    setComandaParaPagar(comanda);
    setMetodoPagamentoComanda('Pix');
    setValorRecebidoComanda('');
  };

  const confirmarPagamentoComanda = async () => {
    if (!comandaParaPagar || isPayingTab) return;
    if (metodoPagamentoComanda === 'Dinheiro' && trocoComanda && !trocoComanda.isSufficient) {
      toast.error('O valor recebido em dinheiro é menor que o total da comanda.');
      return;
    }

    setIsPayingTab(true);
    try {
      const payload = { payment_method: metodoPagamentoComanda };
      if (metodoPagamentoComanda === 'Dinheiro' && trocoComanda && !trocoComanda.isBlank) {
        payload.amount_received = trocoComanda.received;
      }
      const res = await api.put(`/tabs/${comandaParaPagar.id}/close`, payload);
      toast.success(`Comanda "${comandaParaPagar.customer_name}" fechada!`);
      const closedTab = res.data?.tab || {
        ...comandaParaPagar,
        status: 'fechada',
        payment_method: metodoPagamentoComanda,
        amount_received: payload.amount_received ?? null,
      };
      setComandaParaPagar(null);
      if (comandaDetalhe?.id === comandaParaPagar.id) {
        setComandaDetalhe(null);
      }
      setCupomVenda(closedTab);
      carregarDados();
    } catch (error) {
      console.error(error);
      toast.error(error?.response?.data?.error || 'Erro ao fechar comanda.');
    } finally {
      setIsPayingTab(false);
    }
  };

  const confirmarCancelamentoComanda = async () => {
    if (!comandaParaCancelar || isCancelingTab) return;
    setIsCancelingTab(true);
    try {
      await api.put(`/tabs/${comandaParaCancelar.id}/cancel`);
      toast.success(`Comanda "${comandaParaCancelar.customer_name}" cancelada e estoque devolvido.`);
      if (comandaDetalhe?.id === comandaParaCancelar.id) {
        setComandaDetalhe(null);
      }
      setComandaParaCancelar(null);
      carregarDados();
    } catch (error) {
      console.error(error);
      toast.error(error?.response?.data?.error || 'Erro ao cancelar comanda.');
    } finally {
      setIsCancelingTab(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="font-heading text-2xl font-bold text-foreground">Frente de Caixa</h1>
          <p className="text-sm text-muted-foreground">
            Bipe o código de barras ou selecione os produtos · Atalhos:{' '}
            <kbd className="rounded border border-border bg-surface px-1.5 py-0.5 text-xs font-semibold">
              F2
            </kbd>{' '}
            buscar ·{' '}
            <kbd className="rounded border border-border bg-surface px-1.5 py-0.5 text-xs font-semibold">
              F9
            </kbd>{' '}
            concluir
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.45fr_1fr] lg:items-start">
        {/* COLUNA ESQUERDA: CATÁLOGO + LEITOR DE CÓDIGO DE BARRAS */}
        <section className="rounded-xl border border-border bg-surface p-4">
          <div className="relative mb-3">
            <ScanBarcode
              className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-accent"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="text"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Bipar código de barras ou buscar bebida pelo nome... (Enter adiciona)"
              aria-label="Buscar produto ou bipar código de barras"
              className="w-full rounded-lg border border-border bg-bg py-3 pl-11 pr-10 text-sm font-medium text-foreground placeholder:text-muted-foreground/75 transition-colors focus:border-accent focus:outline-none"
            />
            <Search
              className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
          </div>

          {/* Pills de Categoria */}
          <div className="mb-4 flex items-center gap-1.5 overflow-x-auto pb-1">
            {categorias.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoriaAtiva(cat)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                  categoriaAtiva === cat
                    ? 'bg-primary text-on-primary'
                    : 'border border-border bg-surface-subtle text-muted-foreground hover:text-foreground'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Grade de Produtos */}
          {loading ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="h-28 animate-pulse rounded-lg border border-border bg-surface-subtle"
                />
              ))}
            </div>
          ) : produtosFiltrados.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border py-12 text-center">
              <PackageX className="mb-2 h-8 w-8 text-muted-foreground" aria-hidden="true" />
              <p className="text-sm font-semibold text-foreground">Nenhum produto encontrado</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Tente limpar o filtro ou cadastrar a bebida na aba Estoque.
              </p>
            </div>
          ) : (
            <div className="grid max-h-[68vh] grid-cols-2 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-3 xl:grid-cols-4">
              {produtosFiltrados.map((produto) => {
                const inCart = cartQtyById.get(produto.id) || 0;
                const available = Math.max(0, Number(produto.stock_quantity) - inCart);
                const isOut = available <= 0;
                const isLow = !isOut && available <= Number(produto.min_stock_limit);

                return (
                  <button
                    key={produto.id}
                    type="button"
                    disabled={isOut}
                    onClick={() => alterarQuantidadeCarrinho(produto, 1)}
                    className={`group relative flex min-h-[116px] flex-col justify-between rounded-lg border p-3 text-left transition-colors ${
                      isOut
                        ? 'cursor-not-allowed border-danger/30 bg-danger-bg/40 opacity-65'
                        : inCart > 0
                          ? 'border-accent bg-accent/5 hover:bg-accent/10'
                          : 'border-border bg-bg/50 hover:border-primary/50 hover:bg-surface-subtle'
                    }`}
                  >
                    {inCart > 0 && (
                      <span className="absolute -top-2 -right-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-accent px-1.5 font-heading text-xs font-bold text-on-accent shadow-sm tabular-nums">
                        {inCart}
                      </span>
                    )}

                    <div>
                      <span className="inline-block rounded bg-surface-subtle px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        {produto.category || 'Geral'}
                      </span>
                      <p className="mt-1 line-clamp-2 text-sm font-bold leading-tight text-foreground">
                        {produto.name}
                      </p>
                      {produto.barcode && (
                        <p className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground">
                          {produto.barcode}
                        </p>
                      )}
                    </div>

                    <div className="mt-2 flex items-end justify-between gap-1 pt-1">
                      <span className="font-heading text-base font-bold text-accent tabular-nums">
                        {formatCurrency(produto.sell_price)}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                          isOut
                            ? 'bg-danger-bg text-danger'
                            : isLow
                              ? 'bg-warning-bg text-warning'
                              : 'bg-surface-subtle text-muted-foreground'
                        }`}
                      >
                        {isOut ? 'Esgotado' : `${available} un`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* COLUNA DIREITA: CARRINHO + COMANDAS ABERTAS */}
        <div className="space-y-4">
          {/* CARRINHO */}
          <section className="rounded-xl border border-border bg-surface p-4">
            <div className="mb-3 flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <ShoppingCart className="h-5 w-5 text-primary" aria-hidden="true" />
                <h2 className="font-heading text-lg font-bold text-foreground">Carrinho</h2>
                <span className="rounded-full bg-surface-subtle px-2 py-0.5 text-xs font-bold text-muted-foreground tabular-nums">
                  {carrinho.reduce((acc, i) => acc + i.quantidade, 0)} itens
                </span>
              </div>
              {carrinho.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCarrinho([])}
                  className="text-xs font-semibold text-danger hover:underline"
                >
                  Limpar
                </button>
              )}
            </div>

            {carrinho.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border py-6 text-center text-sm text-muted-foreground">
                Nenhum item selecionado. Clique ou bipe um produto.
              </div>
            ) : (
              <ul className="max-h-64 space-y-2.5 overflow-y-auto pr-1">
                {carrinho.map((item) => {
                  const latestStock = getLatestProductStock(item, produtos);
                  return (
                  <li
                    key={item.id}
                    className="rounded-lg border border-border bg-bg/60 p-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-foreground">{item.name}</p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {formatCurrency(item.sell_price)} un. · Estoque: {latestStock}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-heading text-sm font-bold text-foreground tabular-nums">
                          {formatCurrency(item.quantidade * Number(item.sell_price))}
                        </span>
                        <button
                          type="button"
                          onClick={() => removerDoCarrinho(item.id)}
                          aria-label={`Remover ${item.name} do carrinho`}
                          className="rounded p-1 text-muted-foreground hover:bg-danger-bg hover:text-danger"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex items-center rounded-lg border border-border bg-surface">
                        <button
                          type="button"
                          onClick={() => alterarQuantidadeCarrinho(item, -1)}
                          aria-label={`Diminuir quantidade de ${item.name}`}
                          className="flex h-8 w-8 items-center justify-center text-foreground hover:bg-surface-subtle rounded-l-lg"
                        >
                          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <input
                          type="number"
                          min="1"
                          max={latestStock}
                          value={item.quantidade}
                          aria-label={`Quantidade de ${item.name}`}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10);
                            if (Number.isNaN(val)) return;
                            alterarQuantidadeCarrinho(item, val, true);
                          }}
                          className="h-8 w-12 border-x border-border bg-transparent text-center text-sm font-bold text-foreground tabular-nums focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => alterarQuantidadeCarrinho(item, 1)}
                          aria-label={`Aumentar quantidade de ${item.name}`}
                          className="flex h-8 w-8 items-center justify-center text-foreground hover:bg-surface-subtle rounded-r-lg"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        {[6, 12].map((pack) => (
                          <button
                            key={pack}
                            type="button"
                            onClick={() => alterarQuantidadeCarrinho(item, pack)}
                            className="rounded-md border border-border bg-surface px-2 py-1 text-xs font-bold text-muted-foreground transition-colors hover:border-primary hover:text-foreground"
                          >
                            +{pack}
                          </button>
                        ))}
                      </div>
                    </div>
                  </li>
                  );
                })}
              </ul>
            )}

            {/* Total */}
            <div className="mt-4 flex items-baseline justify-between border-t border-border pt-3">
              <span className="text-sm font-semibold text-muted-foreground">Total</span>
              <span className="font-heading text-2xl font-bold text-foreground tabular-nums">
                {formatCurrency(totalVenda)}
              </span>
            </div>

            {/* Abas de Modo de Operação */}
            <div
              role="tablist"
              aria-label="Tipo de operação"
              className="mt-4 grid grid-cols-3 gap-1 rounded-lg bg-surface-subtle p-1"
            >
              {[
                { id: 'direta', label: 'Venda Direta' },
                { id: 'nova_comanda', label: 'Nova Comanda' },
                { id: 'lancar_comanda', label: 'Em Comanda' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={modoOperacao === tab.id}
                  onClick={() => setModoOperacao(tab.id)}
                  className={`rounded-md px-2 py-2 text-xs font-bold transition-colors ${
                    modoOperacao === tab.id
                      ? 'bg-surface text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Conteúdo do Modo */}
            <div className="mt-3 space-y-3">
              {modoOperacao === 'direta' && (
                <>
                  <div>
                    <p className="mb-1.5 text-xs font-semibold text-muted-foreground">
                      Forma de Pagamento
                    </p>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {PAYMENT_METHODS.map((metodo) => {
                        const Icon = PAYMENT_ICONS[metodo] || CreditCard;
                        const active = formaPagamento === metodo;
                        return (
                          <button
                            key={metodo}
                            type="button"
                            onClick={() => {
                              setFormaPagamento(metodo);
                              if (metodo !== 'Dinheiro') setValorRecebido('');
                            }}
                            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-bold transition-colors ${
                              active
                                ? 'border-accent bg-accent text-on-accent'
                                : 'border-border bg-bg text-foreground hover:bg-surface-subtle'
                            }`}
                          >
                            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>{metodo}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {formaPagamento === 'Dinheiro' && (
                    <div className="rounded-lg border border-border bg-surface-subtle/70 p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="pdv-cash-received"
                          className="text-xs font-bold text-foreground"
                        >
                          Valor Recebido (R$)
                        </label>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setValorRecebido(totalVenda > 0 ? totalVenda.toFixed(2) : '')}
                            className="rounded border border-border bg-surface px-2 py-0.5 text-[11px] font-semibold text-foreground hover:bg-bg"
                          >
                            Exato
                          </button>
                          {QUICK_CASH_VALUES.map((val) => (
                            <button
                              key={val}
                              type="button"
                              onClick={() => setValorRecebido(String(val))}
                              className="rounded border border-border bg-surface px-2 py-0.5 text-[11px] font-semibold text-foreground hover:bg-bg tabular-nums"
                            >
                              R$ {val}
                            </button>
                          ))}
                        </div>
                      </div>

                      <input
                        id="pdv-cash-received"
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="Opcional (vazio = valor exato)"
                        value={valorRecebido}
                        onChange={(e) => setValorRecebido(e.target.value)}
                        className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm font-bold text-foreground tabular-nums focus:border-accent focus:outline-none"
                      />

                      {trocoVenda && !trocoVenda.isBlank && (
                        <div
                          role={trocoVenda.isSufficient ? 'status' : 'alert'}
                          className={`flex items-center justify-between rounded-md px-3 py-2 text-sm font-bold tabular-nums ${
                            trocoVenda.isSufficient
                              ? 'bg-accent/15 text-accent'
                              : 'bg-danger-bg text-danger'
                          }`}
                        >
                          <span>
                            {trocoVenda.isSufficient ? 'Troco a devolver' : 'Valor insuficiente'}
                          </span>
                          <span>
                            {trocoVenda.isSufficient
                              ? formatCurrency(trocoVenda.change)
                              : `Faltam ${formatCurrency(totalVenda - (trocoVenda.received || 0))}`}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}

              {modoOperacao === 'nova_comanda' && (
                <div>
                  <label
                    htmlFor="pdv-customer-name"
                    className="mb-1.5 block text-xs font-semibold text-muted-foreground"
                  >
                    Nome do Cliente ou Mesa
                  </label>
                  <input
                    id="pdv-customer-name"
                    type="text"
                    placeholder="Ex: Mesa 04 ou João Silva"
                    value={nomeCliente}
                    onChange={(e) => setNomeCliente(e.target.value)}
                    className="w-full rounded-lg border border-border bg-bg px-3 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
              )}

              {modoOperacao === 'lancar_comanda' && (
                <div>
                  <label
                    htmlFor="pdv-select-tab"
                    className="mb-1.5 block text-xs font-semibold text-muted-foreground"
                  >
                    Selecionar Comanda Aberta
                  </label>
                  <select
                    id="pdv-select-tab"
                    value={comandaSelecionadaId}
                    onChange={(e) => setComandaSelecionadaId(e.target.value)}
                    className="w-full rounded-lg border border-border bg-bg px-3 py-2.5 text-sm font-medium text-foreground focus:border-primary focus:outline-none"
                  >
                    <option value="">-- Escolha a comanda --</option>
                    {comandas.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.customer_name} (Atual: {formatCurrency(c.total_amount)})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <button
                type="button"
                disabled={
                  isSubmitting ||
                  carrinho.length === 0 ||
                  (modoOperacao === 'direta' &&
                    formaPagamento === 'Dinheiro' &&
                    trocoVenda &&
                    !trocoVenda.isSufficient)
                }
                onClick={processarAcaoCarrinho}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-3 font-heading text-sm font-bold uppercase tracking-wide text-on-accent transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Processando...</span>
                  </>
                ) : modoOperacao === 'lancar_comanda' ? (
                  <span>Lançar na Comanda (F9)</span>
                ) : modoOperacao === 'nova_comanda' ? (
                  <span>Abrir Nova Comanda (F9)</span>
                ) : (
                  <span>Finalizar Venda (F9)</span>
                )}
              </button>
            </div>
          </section>

          {/* COMANDAS EM ABERTO */}
          <section className="rounded-xl border border-border bg-surface p-4">
            <div className="mb-3 flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <ClipboardList className="h-5 w-5 text-primary" aria-hidden="true" />
                <h2 className="font-heading text-lg font-bold text-foreground">
                  Comandas em Aberto
                </h2>
              </div>
              <span className="rounded-full bg-surface-subtle px-2.5 py-0.5 text-xs font-bold text-foreground tabular-nums">
                {comandas.length}
              </span>
            </div>

            {comandas.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">
                Nenhuma comanda aberta no momento.
              </p>
            ) : (
              <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
                {comandas.map((comanda) => (
                  <div
                    key={comanda.id}
                    className="rounded-lg border border-border bg-bg/60 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-heading text-base font-bold text-foreground">
                          {comanda.customer_name}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          #{comanda.id} · Aberta em {formatDateTime(comanda.created_at)}
                        </p>
                      </div>
                      <span className="font-heading text-base font-bold text-accent tabular-nums">
                        {formatCurrency(comanda.total_amount)}
                      </span>
                    </div>

                    <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setComandaDetalhe(comanda)}
                        className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-md border border-border bg-surface px-2 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-surface-subtle"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Detalhes</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => abrirModalPagamento(comanda)}
                        className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-md bg-accent px-2 py-1.5 text-xs font-bold text-on-accent transition-colors hover:bg-accent-hover"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Pagar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setComandaParaCancelar(comanda)}
                        className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-md border border-danger/30 bg-danger-bg px-2 py-1.5 text-xs font-semibold text-danger transition-colors hover:bg-danger hover:text-on-danger"
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Cancelar</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* MODAL DETALHES DA COMANDA */}
      <Modal
        isOpen={Boolean(comandaDetalhe)}
        onClose={() => setComandaDetalhe(null)}
        title={comandaDetalhe ? `Comanda: ${comandaDetalhe.customer_name}` : ''}
        subtitle={
          comandaDetalhe
            ? `Pedido #${comandaDetalhe.id} · Aberta em ${formatDateTime(comandaDetalhe.created_at)}`
            : ''
        }
        footer={
          comandaDetalhe && (
            <>
              <button
                type="button"
                onClick={() => {
                  const target = comandaDetalhe;
                  setComandaDetalhe(null);
                  setCupomVenda(target);
                }}
                className="mr-auto inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-foreground hover:bg-surface-subtle"
              >
                <Receipt className="h-4 w-4" aria-hidden="true" />
                <span>Extrato</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = comandaDetalhe;
                  setComandaDetalhe(null);
                  setComandaParaCancelar(target);
                }}
                className="rounded-lg border border-danger/30 bg-danger-bg px-3 py-2 text-xs font-semibold text-danger hover:bg-danger hover:text-on-danger"
              >
                Cancelar Comanda
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = comandaDetalhe;
                  setComandaDetalhe(null);
                  abrirModalPagamento(target);
                }}
                className="rounded-lg bg-accent px-4 py-2 text-xs font-bold text-on-accent hover:bg-accent-hover"
              >
                Pagar Conta
              </button>
            </>
          )
        }
      >
        {comandaDetalhe && (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-lg bg-surface-subtle px-4 py-3">
              <span className="text-sm font-semibold text-muted-foreground">Total Parcial</span>
              <span className="font-heading text-xl font-bold text-accent tabular-nums">
                {formatCurrency(comandaDetalhe.total_amount)}
              </span>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                Itens Consumidos
              </h3>
              <ul className="divide-y divide-border rounded-lg border border-border">
                {comandaDetalhe.items?.length > 0 ? (
                  comandaDetalhe.items.map((item, index) => (
                    <li
                      key={`${item.product_id}-${index}`}
                      className="flex items-center justify-between px-3.5 py-2.5 text-sm"
                    >
                      <span>
                        <strong className="tabular-nums">{item.quantity}x</strong> {item.name}
                      </span>
                      <span className="font-semibold tabular-nums">
                        {formatCurrency(Number(item.unit_price) * item.quantity)}
                      </span>
                    </li>
                  ))
                ) : (
                  <li className="px-3.5 py-4 text-center text-sm text-muted-foreground">
                    Nenhum item lançado.
                  </li>
                )}
              </ul>
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL PAGAMENTO DE COMANDA */}
      <Modal
        isOpen={Boolean(comandaParaPagar)}
        onClose={() => !isPayingTab && setComandaParaPagar(null)}
        title="Fechar e Pagar Comanda"
        subtitle={
          comandaParaPagar
            ? `${comandaParaPagar.customer_name} · Total ${formatCurrency(comandaParaPagar.total_amount)}`
            : ''
        }
        size="sm"
        footer={
          <>
            <button
              type="button"
              disabled={isPayingTab}
              onClick={() => setComandaParaPagar(null)}
              className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-semibold text-foreground hover:bg-surface-subtle disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={
                isPayingTab ||
                (metodoPagamentoComanda === 'Dinheiro' && trocoComanda && !trocoComanda.isSufficient)
              }
              onClick={confirmarPagamentoComanda}
              className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-bold text-on-accent hover:bg-accent-hover disabled:opacity-50"
            >
              {isPayingTab ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Fechando...</span>
                </>
              ) : (
                <span>Confirmar Pagamento</span>
              )}
            </button>
          </>
        }
      >
        {comandaParaPagar && (
          <div className="space-y-4">
            <div className="rounded-lg bg-surface-subtle px-4 py-3 text-center">
              <p className="text-xs font-semibold text-muted-foreground">Valor Total a Receber</p>
              <p className="font-heading text-2xl font-bold text-foreground tabular-nums">
                {formatCurrency(comandaParaPagar.total_amount)}
              </p>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold text-muted-foreground">
                Forma de Pagamento
              </p>
              <div className="grid grid-cols-2 gap-2">
                {PAYMENT_METHODS.map((metodo) => {
                  const Icon = PAYMENT_ICONS[metodo] || CreditCard;
                  const active = metodoPagamentoComanda === metodo;
                  return (
                    <button
                      key={metodo}
                      type="button"
                      onClick={() => {
                        setMetodoPagamentoComanda(metodo);
                        if (metodo !== 'Dinheiro') setValorRecebidoComanda('');
                      }}
                      className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-bold transition-colors ${
                        active
                          ? 'border-accent bg-accent text-on-accent'
                          : 'border-border bg-bg text-foreground hover:bg-surface-subtle'
                      }`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                      <span>{metodo}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {metodoPagamentoComanda === 'Dinheiro' && (
              <div className="space-y-2 rounded-lg border border-border bg-surface-subtle/70 p-3">
                <label
                  htmlFor="tab-cash-received"
                  className="block text-xs font-bold text-foreground"
                >
                  Valor Recebido (R$)
                </label>
                <input
                  id="tab-cash-received"
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Opcional (vazio = valor exato)"
                  value={valorRecebidoComanda}
                  onChange={(e) => setValorRecebidoComanda(e.target.value)}
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm font-bold text-foreground tabular-nums focus:border-accent focus:outline-none"
                />
                {trocoComanda && !trocoComanda.isBlank && (
                  <div
                    role={trocoComanda.isSufficient ? 'status' : 'alert'}
                    className={`flex items-center justify-between rounded-md px-3 py-2 text-sm font-bold tabular-nums ${
                      trocoComanda.isSufficient
                        ? 'bg-accent/15 text-accent'
                        : 'bg-danger-bg text-danger'
                    }`}
                  >
                    <span>{trocoComanda.isSufficient ? 'Troco' : 'Valor insuficiente'}</span>
                    <span>
                      {trocoComanda.isSufficient
                        ? formatCurrency(trocoComanda.change)
                        : `Faltam ${formatCurrency(
                            Number(comandaParaPagar.total_amount) - (trocoComanda.received || 0)
                          )}`}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* DIALOG DE CONFIRMAÇÃO DE CANCELAMENTO */}
      <ConfirmDialog
        isOpen={Boolean(comandaParaCancelar)}
        onClose={() => setComandaParaCancelar(null)}
        onConfirm={confirmarCancelamentoComanda}
        loading={isCancelingTab}
        title="Cancelar comanda?"
        confirmLabel="Sim, cancelar comanda"
        message={
          comandaParaCancelar
            ? `Tem certeza que deseja cancelar a comanda de "${comandaParaCancelar.customer_name}"?\nTodos os itens lançados serão devolvidos automaticamente ao estoque.`
            : ''
        }
      />

      {/* CUPOM TÉRMICO IMPRIMÍVEL */}
      <ReceiptModal
        isOpen={Boolean(cupomVenda)}
        onClose={() => setCupomVenda(null)}
        sale={cupomVenda}
      />
    </div>
  );
}