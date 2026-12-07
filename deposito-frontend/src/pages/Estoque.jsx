import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Package,
  AlertTriangle,
  PackageX,
  Wallet,
  Plus,
  ArrowDownToLine,
  Search,
  ScanBarcode,
  Pencil,
  Archive,
  RotateCcw,
  History,
  Loader2,
} from 'lucide-react';
import { api } from '../api';
import { useToast } from '../hooks/useToast';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import {
  DEFAULT_CATEGORIES,
  formatCurrency,
  formatDateTime,
  formatMargin,
} from '../utils/format';
import {
  computeInventoryStats,
  filterProducts,
  shouldInterceptBarcodeEnter,
} from '../utils/estoque';

export default function Estoque() {
  const { toast } = useToast();
  const categoryInputRef = useRef(null);

  const [produtos, setProdutos] = useState([]);
  const [entradas, setEntradas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingEntries, setLoadingEntries] = useState(false);

  const [abaAtiva, setAbaAtiva] = useState('catalogo'); // 'catalogo' | 'entradas'
  const [busca, setBusca] = useState('');
  const [categoriaFiltro, setCategoriaFiltro] = useState('Todas');
  const [statusFiltro, setStatusFiltro] = useState('ativos'); // 'ativos' | 'baixo' | 'esgotado' | 'arquivados'

  // Modal Cadastro/Edição
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [editId, setEditId] = useState(null);
  const [name, setName] = useState('');
  const [barcode, setBarcode] = useState('');
  const [category, setCategory] = useState('Cervejas');
  const [costPrice, setCostPrice] = useState('');
  const [sellPrice, setSellPrice] = useState('');
  const [stockQuantity, setStockQuantity] = useState('');
  const [minStockLimit, setMinStockLimit] = useState('5');
  const [isSavingProduct, setIsSavingProduct] = useState(false);
  const [formError, setFormError] = useState('');

  // Modal Entrada de Compra
  const [isEntryModalOpen, setIsEntryModalOpen] = useState(false);
  const [entryProductId, setEntryProductId] = useState('');
  const [entryQuantity, setEntryQuantity] = useState('');
  const [entryUnitCost, setEntryUnitCost] = useState('');
  const [entryUpdateCost, setEntryUpdateCost] = useState(true);
  const [entrySupplier, setEntrySupplier] = useState('');
  const [entryNotes, setEntryNotes] = useState('');
  const [isSavingEntry, setIsSavingEntry] = useState(false);
  const [entryError, setEntryError] = useState('');

  // Arquivar produto
  const [produtoParaArquivar, setProdutoParaArquivar] = useState(null);
  const [isArchiving, setIsArchiving] = useState(false);

  const carregarProdutos = useCallback(async () => {
    try {
      const response = await api.get('/products?includeInactive=true');
      setProdutos(response.data);
    } catch (error) {
      console.error(error);
      toast.error('Erro ao carregar produtos do estoque.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  const carregarEntradas = useCallback(async () => {
    setLoadingEntries(true);
    try {
      const response = await api.get('/stock-entries');
      setEntradas(response.data);
    } catch (error) {
      console.error(error);
      toast.error('Erro ao carregar histórico de compras.');
    } finally {
      setLoadingEntries(false);
    }
  }, [toast]);

  useEffect(() => {
    let active = true;
    api
      .get('/products?includeInactive=true')
      .then((response) => {
        if (active) setProdutos(response.data);
      })
      .catch((error) => {
        if (!active) return;
        console.error(error);
        toast.error('Erro ao carregar produtos do estoque.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [toast]);

  const abrirAbaEntradas = () => {
    setAbaAtiva('entradas');
    carregarEntradas();
  };

  const stats = useMemo(() => computeInventoryStats(produtos), [produtos]);

  const categoriasDisponiveis = useMemo(() => {
    const set = new Set(DEFAULT_CATEGORIES);
    for (const p of produtos) {
      if (p.category) set.add(p.category);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [produtos]);

  const produtosAtivos = useMemo(
    () => produtos.filter((p) => p.active !== false),
    [produtos]
  );

  const produtosFiltrados = useMemo(
    () =>
      filterProducts(produtos, {
        search: busca,
        category: categoriaFiltro,
        status: statusFiltro,
      }),
    [produtos, busca, categoriaFiltro, statusFiltro]
  );

  const liveMargin = useMemo(() => formatMargin(costPrice, sellPrice), [costPrice, sellPrice]);

  const abrirModalCadastro = () => {
    setEditId(null);
    setName('');
    setBarcode('');
    setCategory('Cervejas');
    setCostPrice('');
    setSellPrice('');
    setStockQuantity('0');
    setMinStockLimit('5');
    setFormError('');
    setIsProductModalOpen(true);
  };

  const abrirModalEdicao = (produto) => {
    setEditId(produto.id);
    setName(produto.name || '');
    setBarcode(produto.barcode || '');
    setCategory(produto.category || 'Geral');
    setCostPrice(String(produto.cost_price ?? ''));
    setSellPrice(String(produto.sell_price ?? ''));
    setStockQuantity(String(produto.stock_quantity ?? '0'));
    setMinStockLimit(String(produto.min_stock_limit ?? '5'));
    setFormError('');
    setIsProductModalOpen(true);
  };

  const abrirModalEntrada = (produto = null) => {
    setEntryProductId(produto ? String(produto.id) : produtosAtivos[0] ? String(produtosAtivos[0].id) : '');
    setEntryQuantity('');
    setEntryUnitCost(
      produto
        ? String(produto.cost_price ?? '')
        : produtosAtivos[0]
          ? String(produtosAtivos[0].cost_price ?? '')
          : ''
    );
    setEntryUpdateCost(true);
    setEntrySupplier('');
    setEntryNotes('');
    setEntryError('');
    setIsEntryModalOpen(true);
  };

  const handleSelectEntryProduct = (idStr) => {
    setEntryProductId(idStr);
    const found = produtosAtivos.find((p) => String(p.id) === idStr);
    if (found) {
      setEntryUnitCost(String(found.cost_price ?? ''));
    }
  };

  const handleSalvarProduto = async (e) => {
    e.preventDefault();
    if (isSavingProduct) return;
    setFormError('');

    const payload = {
      name: name.trim(),
      barcode: barcode.trim() || null,
      category: category.trim() || 'Geral',
      cost_price: parseFloat(costPrice),
      sell_price: parseFloat(sellPrice),
      stock_quantity: parseInt(stockQuantity, 10),
      min_stock_limit: parseInt(minStockLimit, 10),
    };

    setIsSavingProduct(true);
    try {
      if (editId) {
        await api.put(`/products/${editId}`, payload);
        toast.success(`Produto "${payload.name}" atualizado!`);
      } else {
        await api.post('/products', payload);
        toast.success(`Produto "${payload.name}" cadastrado!`);
      }
      setIsProductModalOpen(false);
      carregarProdutos();
    } catch (error) {
      console.error(error);
      setFormError(error?.response?.data?.error || 'Falha ao salvar produto.');
    } finally {
      setIsSavingProduct(false);
    }
  };

  const handleSalvarEntrada = async (e) => {
    e.preventDefault();
    if (isSavingEntry) return;
    setEntryError('');

    setIsSavingEntry(true);
    try {
      await api.post('/stock-entries', {
        product_id: Number(entryProductId),
        quantity: parseInt(entryQuantity, 10),
        unit_cost: parseFloat(entryUnitCost),
        update_cost_price: entryUpdateCost,
        supplier: entrySupplier.trim() || null,
        notes: entryNotes.trim() || null,
      });
      toast.success('Entrada de compra registrada e estoque atualizado!');
      setIsEntryModalOpen(false);
      carregarProdutos();
      if (abaAtiva === 'entradas') {
        carregarEntradas();
      }
    } catch (error) {
      console.error(error);
      setEntryError(error?.response?.data?.error || 'Erro ao registrar entrada de compra.');
    } finally {
      setIsSavingEntry(false);
    }
  };

  const confirmarArquivar = async () => {
    if (!produtoParaArquivar || isArchiving) return;
    setIsArchiving(true);
    try {
      await api.delete(`/products/${produtoParaArquivar.id}`);
      toast.success(`Produto "${produtoParaArquivar.name}" arquivado.`);
      setProdutoParaArquivar(null);
      carregarProdutos();
    } catch (error) {
      console.error(error);
      toast.error(error?.response?.data?.error || 'Erro ao arquivar produto.');
    } finally {
      setIsArchiving(false);
    }
  };

  const handleReativar = async (produto) => {
    try {
      await api.put(`/products/${produto.id}`, { active: true });
      toast.success(`Produto "${produto.name}" reativado!`);
      carregarProdutos();
    } catch (error) {
      console.error(error);
      toast.error(
        error?.response?.data?.error ||
          'Não foi possível reativar este produto. Verifique se há conflito de código de barras.'
      );
    }
  };

  const produtoSelecionadoEntrada = useMemo(
    () => produtosAtivos.find((p) => String(p.id) === entryProductId) || null,
    [produtosAtivos, entryProductId]
  );

  const previewEntradaTotal = useMemo(() => {
    const q = parseInt(entryQuantity, 10) || 0;
    const c = parseFloat(entryUnitCost) || 0;
    return q * c;
  }, [entryQuantity, entryUnitCost]);

  return (
    <div className="space-y-5">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-foreground">Estoque & Compras</h1>
          <p className="text-sm text-muted-foreground">
            Controle de catálogo, códigos de barras, margens e entradas de fornecedores
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={produtosAtivos.length === 0}
            onClick={() => abrirModalEntrada()}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-border bg-surface px-4 py-2 text-sm font-bold text-foreground transition-colors hover:bg-surface-subtle disabled:opacity-50"
          >
            <ArrowDownToLine className="h-4 w-4 text-accent" aria-hidden="true" />
            <span>Entrada de Compra</span>
          </button>
          <button
            type="button"
            onClick={abrirModalCadastro}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-bold text-on-accent transition-colors hover:bg-accent-hover"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Novo Produto</span>
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => {
            setAbaAtiva('catalogo');
            setStatusFiltro('ativos');
          }}
          className="flex items-center justify-between rounded-xl border border-border bg-surface p-4 text-left transition-colors hover:border-primary/50"
        >
          <div>
            <p className="text-xs font-semibold text-muted-foreground">Produtos Ativos</p>
            <p className="mt-1 font-heading text-2xl font-bold text-foreground tabular-nums">
              {stats.activeCount}
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-surface-subtle text-primary">
            <Package className="h-5 w-5" aria-hidden="true" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setAbaAtiva('catalogo');
            setStatusFiltro('baixo');
          }}
          className="flex items-center justify-between rounded-xl border border-border bg-surface p-4 text-left transition-colors hover:border-warning/60"
        >
          <div>
            <p className="text-xs font-semibold text-muted-foreground">Estoque Baixo</p>
            <p className="mt-1 font-heading text-2xl font-bold text-warning tabular-nums">
              {stats.lowStockCount}
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-warning-bg text-warning">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setAbaAtiva('catalogo');
            setStatusFiltro('esgotado');
          }}
          className="flex items-center justify-between rounded-xl border border-border bg-surface p-4 text-left transition-colors hover:border-danger/60"
        >
          <div>
            <p className="text-xs font-semibold text-muted-foreground">Esgotados</p>
            <p className="mt-1 font-heading text-2xl font-bold text-danger tabular-nums">
              {stats.outOfStockCount}
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-danger-bg text-danger">
            <PackageX className="h-5 w-5" aria-hidden="true" />
          </div>
        </button>

        <div className="flex items-center justify-between rounded-xl border border-border bg-surface p-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-muted-foreground">Valor em Estoque</p>
            <p className="mt-1 font-heading text-xl font-bold text-foreground tabular-nums">
              {formatCurrency(stats.totalCostValue)}
            </p>
            <p className="text-[11px] font-medium text-accent tabular-nums">
              Venda est.: {formatCurrency(stats.totalSellValue)}
            </p>
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent/15 text-accent">
            <Wallet className="h-5 w-5" aria-hidden="true" />
          </div>
        </div>
      </div>

      {/* Sub-abas */}
      <div className="flex items-center gap-2 border-b border-border">
        <button
          type="button"
          onClick={() => setAbaAtiva('catalogo')}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-bold transition-colors ${
            abaAtiva === 'catalogo'
              ? 'border-accent text-foreground'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          <Package className="h-4 w-4" aria-hidden="true" />
          <span>Catálogo de Produtos</span>
        </button>
        <button
          type="button"
          onClick={abrirAbaEntradas}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-bold transition-colors ${
            abaAtiva === 'entradas'
              ? 'border-accent text-foreground'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          <History className="h-4 w-4" aria-hidden="true" />
          <span>Histórico de Compras</span>
        </button>
      </div>

      {abaAtiva === 'catalogo' ? (
        <section className="rounded-xl border border-border bg-surface">
          {/* Barra de Filtros */}
          <div className="flex flex-col gap-3 border-b border-border p-4 md:flex-row md:items-center">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                type="text"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar por nome ou código de barras..."
                aria-label="Buscar produto no estoque"
                className="w-full rounded-lg border border-border bg-bg py-2 pl-9 pr-3 text-sm text-foreground focus:border-primary focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={categoriaFiltro}
                onChange={(e) => setCategoriaFiltro(e.target.value)}
                aria-label="Filtrar por categoria"
                className="rounded-lg border border-border bg-bg px-3 py-2 text-sm font-medium text-foreground focus:border-primary focus:outline-none"
              >
                <option value="Todas">Todas as categorias</option>
                {categoriasDisponiveis.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <div className="inline-flex rounded-lg bg-surface-subtle p-1">
                {[
                  { id: 'ativos', label: 'Ativos' },
                  { id: 'baixo', label: 'Baixo' },
                  { id: 'esgotado', label: 'Esgotado' },
                  { id: 'arquivados', label: 'Arquivados' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStatusFiltro(opt.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-bold transition-colors ${
                      statusFiltro === opt.id
                        ? 'bg-surface text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Tabela Desktop + Cards Mobile */}
          {loading ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-12 animate-pulse rounded-lg bg-surface-subtle" />
              ))}
            </div>
          ) : produtosFiltrados.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Nenhum produto encontrado para os filtros selecionados.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-subtle/70 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    <th className="px-4 py-3">Produto</th>
                    <th className="px-4 py-3">Categoria</th>
                    <th className="px-4 py-3 text-right">Custo</th>
                    <th className="px-4 py-3 text-right">Venda</th>
                    <th className="px-4 py-3 text-right">Margem</th>
                    <th className="px-4 py-3 text-right">Estoque</th>
                    <th className="px-4 py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {produtosFiltrados.map((produto) => {
                    const isArchived = produto.active === false;
                    const qty = Number(produto.stock_quantity) || 0;
                    const min = Number(produto.min_stock_limit) || 0;
                    const { marginPercent } = formatMargin(produto.cost_price, produto.sell_price);

                    return (
                      <tr key={produto.id} className="transition-colors hover:bg-surface-subtle/40">
                        <td className="px-4 py-3">
                          <p className="font-bold text-foreground">{produto.name}</p>
                          <p className="font-mono text-xs text-muted-foreground">
                            {produto.barcode ? produto.barcode : `Cód. #${produto.id}`}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-md bg-surface-subtle px-2 py-1 text-xs font-semibold text-muted-foreground">
                            {produto.category || 'Geral'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                          {formatCurrency(produto.cost_price)}
                        </td>
                        <td className="px-4 py-3 text-right font-bold tabular-nums text-foreground">
                          {formatCurrency(produto.sell_price)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          <span
                            className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                              marginPercent >= 30
                                ? 'bg-accent/15 text-accent'
                                : marginPercent > 0
                                  ? 'bg-warning-bg text-warning'
                                  : 'bg-danger-bg text-danger'
                            }`}
                          >
                            {marginPercent.toFixed(1)}%
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                              qty <= 0
                                ? 'bg-danger-bg text-danger'
                                : qty <= min
                                  ? 'bg-warning-bg text-warning'
                                  : 'bg-surface-subtle text-foreground'
                            }`}
                          >
                            {qty} un.
                            {qty <= 0 ? ' · Esgotado' : qty <= min ? ' · Baixo' : ''}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {!isArchived ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => abrirModalEntrada(produto)}
                                  title="Registrar entrada de compra"
                                  className="inline-flex items-center gap-1 rounded-md border border-accent/40 bg-accent/10 px-2.5 py-1.5 text-xs font-bold text-accent transition-colors hover:bg-accent hover:text-on-accent"
                                >
                                  <ArrowDownToLine className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Entrada</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => abrirModalEdicao(produto)}
                                  aria-label={`Editar ${produto.name}`}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-surface text-foreground hover:bg-surface-subtle"
                                >
                                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setProdutoParaArquivar(produto)}
                                  aria-label={`Arquivar ${produto.name}`}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-danger/30 bg-danger-bg text-danger hover:bg-danger hover:text-on-danger"
                                >
                                  <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => abrirModalEdicao(produto)}
                                  aria-label={`Editar ${produto.name}`}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-surface text-foreground hover:bg-surface-subtle"
                                >
                                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleReativar(produto)}
                                  className="inline-flex items-center gap-1 rounded-md bg-accent px-2.5 py-1.5 text-xs font-bold text-on-accent hover:bg-accent-hover"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Reativar</span>
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        /* HISTÓRICO DE COMPRAS (ENTRADAS) */
        <section className="rounded-xl border border-border bg-surface">
          {loadingEntries ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-12 animate-pulse rounded-lg bg-surface-subtle" />
              ))}
            </div>
          ) : entradas.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Nenhuma entrada de compra registrada ainda.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-subtle/70 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    <th className="px-4 py-3">Data</th>
                    <th className="px-4 py-3">Produto</th>
                    <th className="px-4 py-3 text-right">Qtd.</th>
                    <th className="px-4 py-3 text-right">Custo Unit.</th>
                    <th className="px-4 py-3 text-right">Total Compra</th>
                    <th className="px-4 py-3">Fornecedor / Obs.</th>
                    <th className="px-4 py-3">Operador</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {entradas.map((entry) => (
                    <tr key={entry.id} className="hover:bg-surface-subtle/40">
                      <td className="px-4 py-3 whitespace-nowrap text-xs text-muted-foreground tabular-nums">
                        {formatDateTime(entry.created_at)}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-bold text-foreground">{entry.product_name}</p>
                        {entry.product_barcode && (
                          <p className="font-mono text-xs text-muted-foreground">
                            {entry.product_barcode}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-accent tabular-nums">
                        +{entry.quantity}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                        {formatCurrency(entry.unit_cost)}
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums text-foreground">
                        {formatCurrency(Number(entry.unit_cost) * Number(entry.quantity))}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {entry.supplier && <p className="font-semibold text-foreground">{entry.supplier}</p>}
                        {entry.notes && <p>{entry.notes}</p>}
                        {!entry.supplier && !entry.notes && '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {entry.user_name || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* MODAL CADASTRAR / EDITAR PRODUTO */}
      <Modal
        isOpen={isProductModalOpen}
        onClose={() => !isSavingProduct && setIsProductModalOpen(false)}
        title={editId ? 'Editar Bebida' : 'Cadastrar Nova Bebida'}
        subtitle="Você pode bipar o código de barras direto no campo correspondente"
      >
        <form id="product-form" onSubmit={handleSalvarProduto} className="space-y-4">
          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-danger/30 bg-danger-bg px-3.5 py-2.5 text-sm font-medium text-danger"
            >
              {formError}
            </div>
          )}

          <div>
            <label htmlFor="prod-name" className="mb-1 block text-xs font-bold text-foreground">
              Nome do Produto *
            </label>
            <input
              id="prod-name"
              type="text"
              required
              placeholder="Ex: Heineken Long Neck 330ml"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="prod-barcode" className="mb-1 block text-xs font-bold text-foreground">
                Código de Barras (EAN)
              </label>
              <div className="relative">
                <ScanBarcode
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <input
                  id="prod-barcode"
                  type="text"
                  placeholder="Bipe ou digite (opcional)"
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  onKeyDown={(e) => {
                    if (shouldInterceptBarcodeEnter(e.key)) {
                      e.preventDefault();
                      categoryInputRef.current?.focus();
                    }
                  }}
                  className="w-full rounded-lg border border-border bg-bg py-2 pl-9 pr-3 font-mono text-sm text-foreground focus:border-accent focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="prod-category" className="mb-1 block text-xs font-bold text-foreground">
                Categoria
              </label>
              <input
                ref={categoryInputRef}
                id="prod-category"
                list="joker-categories"
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Ex: Cervejas"
                className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
              />
              <datalist id="joker-categories">
                {categoriasDisponiveis.map((cat) => (
                  <option key={cat} value={cat} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="prod-cost" className="mb-1 block text-xs font-bold text-foreground">
                Preço de Custo (R$) *
              </label>
              <input
                id="prod-cost"
                type="number"
                step="0.01"
                min="0"
                required
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm tabular-nums text-foreground focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="prod-sell" className="mb-1 block text-xs font-bold text-foreground">
                Preço de Venda (R$) *
              </label>
              <input
                id="prod-sell"
                type="number"
                step="0.01"
                min="0"
                required
                value={sellPrice}
                onChange={(e) => setSellPrice(e.target.value)}
                className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm tabular-nums text-foreground focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          {/* Resumo ao vivo da margem */}
          {(costPrice !== '' || sellPrice !== '') && (
            <div
              className={`flex items-center justify-between rounded-lg px-3.5 py-2.5 text-xs font-bold tabular-nums ${
                liveMargin.profit < 0
                  ? 'bg-danger-bg text-danger'
                  : 'bg-surface-subtle text-foreground'
              }`}
            >
              <span>
                Lucro unitário: {formatCurrency(liveMargin.profit)}
                {liveMargin.profit < 0 ? ' (venda abaixo do custo!)' : ''}
              </span>
              <span className={liveMargin.profit >= 0 ? 'text-accent' : 'text-danger'}>
                Margem: {liveMargin.marginPercent.toFixed(1)}%
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="prod-stock" className="mb-1 block text-xs font-bold text-foreground">
                Estoque Atual *
              </label>
              <input
                id="prod-stock"
                type="number"
                min="0"
                required
                value={stockQuantity}
                onChange={(e) => setStockQuantity(e.target.value)}
                className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm tabular-nums text-foreground focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="prod-min" className="mb-1 block text-xs font-bold text-foreground">
                Alerta Estoque Mínimo *
              </label>
              <input
                id="prod-min"
                type="number"
                min="0"
                required
                value={minStockLimit}
                onChange={(e) => setMinStockLimit(e.target.value)}
                className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm tabular-nums text-foreground focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={isSavingProduct}
              onClick={() => setIsProductModalOpen(false)}
              className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-semibold text-foreground hover:bg-surface-subtle disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSavingProduct}
              className="inline-flex items-center gap-2 rounded-lg bg-accent px-5 py-2 text-sm font-bold text-on-accent hover:bg-accent-hover disabled:opacity-50"
            >
              {isSavingProduct ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Salvando...</span>
                </>
              ) : (
                <span>{editId ? 'Salvar Alterações' : 'Cadastrar Produto'}</span>
              )}
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL ENTRADA DE COMPRA */}
      <Modal
        isOpen={isEntryModalOpen}
        onClose={() => !isSavingEntry && setIsEntryModalOpen(false)}
        title="Registrar Entrada de Compra"
        subtitle="Soma as unidades recebidas ao estoque e grava o histórico da compra"
      >
        <form onSubmit={handleSalvarEntrada} className="space-y-4">
          {entryError && (
            <div
              role="alert"
              className="rounded-lg border border-danger/30 bg-danger-bg px-3.5 py-2.5 text-sm font-medium text-danger"
            >
              {entryError}
            </div>
          )}

          <div>
            <label htmlFor="entry-product" className="mb-1 block text-xs font-bold text-foreground">
              Produto *
            </label>
            <select
              id="entry-product"
              required
              value={entryProductId}
              onChange={(e) => handleSelectEntryProduct(e.target.value)}
              className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm font-medium text-foreground focus:border-primary focus:outline-none"
            >
              {produtosAtivos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (Atual: {p.stock_quantity} un.)
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="entry-qty" className="mb-1 block text-xs font-bold text-foreground">
                Quantidade Recebida *
              </label>
              <input
                id="entry-qty"
                type="number"
                min="1"
                required
                placeholder="Ex: 24"
                value={entryQuantity}
                onChange={(e) => setEntryQuantity(e.target.value)}
                className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm tabular-nums text-foreground focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="entry-cost" className="mb-1 block text-xs font-bold text-foreground">
                Custo Unitário (R$) *
              </label>
              <input
                id="entry-cost"
                type="number"
                step="0.01"
                min="0"
                required
                value={entryUnitCost}
                onChange={(e) => setEntryUnitCost(e.target.value)}
                className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm tabular-nums text-foreground focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={entryUpdateCost}
              onChange={(e) => setEntryUpdateCost(e.target.checked)}
              className="h-4 w-4 rounded border-border accent-accent"
            />
            <span>Atualizar preço de custo padrão deste produto</span>
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="entry-supplier" className="mb-1 block text-xs font-bold text-foreground">
                Fornecedor / Distribuidora
              </label>
              <input
                id="entry-supplier"
                type="text"
                placeholder="Ex: Ambev, Atacadão"
                value={entrySupplier}
                onChange={(e) => setEntrySupplier(e.target.value)}
                className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="entry-notes" className="mb-1 block text-xs font-bold text-foreground">
                Observação / Nº Nota
              </label>
              <input
                id="entry-notes"
                type="text"
                placeholder="Ex: NF 45812 · 2 fardos"
                value={entryNotes}
                onChange={(e) => setEntryNotes(e.target.value)}
                className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          {produtoSelecionadoEntrada && Number(entryQuantity) > 0 && (
            <div className="flex items-center justify-between rounded-lg bg-surface-subtle px-3.5 py-2.5 text-xs font-bold tabular-nums text-foreground">
              <span>
                Novo estoque:{' '}
                <strong className="text-accent">
                  {Number(produtoSelecionadoEntrada.stock_quantity) + parseInt(entryQuantity, 10)} un.
                </strong>
              </span>
              <span>Total da compra: {formatCurrency(previewEntradaTotal)}</span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={isSavingEntry}
              onClick={() => setIsEntryModalOpen(false)}
              className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-semibold text-foreground hover:bg-surface-subtle disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSavingEntry}
              className="inline-flex items-center gap-2 rounded-lg bg-accent px-5 py-2 text-sm font-bold text-on-accent hover:bg-accent-hover disabled:opacity-50"
            >
              {isSavingEntry ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Registrando...</span>
                </>
              ) : (
                <span>Confirmar Entrada</span>
              )}
            </button>
          </div>
        </form>
      </Modal>

      {/* CONFIRMAR ARQUIVAMENTO */}
      <ConfirmDialog
        isOpen={Boolean(produtoParaArquivar)}
        onClose={() => setProdutoParaArquivar(null)}
        onConfirm={confirmarArquivar}
        loading={isArchiving}
        title="Arquivar produto?"
        confirmLabel="Sim, arquivar"
        message={
          produtoParaArquivar
            ? `O produto "${produtoParaArquivar.name}" sairá do PDV, mas seu histórico de vendas e compras será preservado. Você pode reativá-lo a qualquer momento no filtro "Arquivados".`
            : ''
        }
      />
    </div>
  );
}