# Design Spec — Redesign Completo de Balcão (Joker — Depósito de Bebidas)

**Data:** 2026-12-06
**Abordagem escolhida:** Abordagem A — Redesign Full-Stack focado em Balcão
**Marca / Depósito:** **Joker** (Depósito de Bebidas)
**Repositório:** `Lwozinho/Gestao-Deposito` (`deposito-frontend` + `deposito-backend`)

---

## 1. Intenção e Contexto

O sistema do **Depósito Joker** é utilizado por um funcionário atrás do balcão de um depósito de bebidas, em computador (teclado, mouse e leitor USB de código de barras), para registrar a movimentação diária de **compras (entradas de mercadoria)** e **vendas (venda direta e comandas de mesa/cliente)**.

Hoje as quatro telas principais (Login, PDV, Estoque e Painel Financeiro) funcionam com estilos inline sem identidade visual, sem suporte a código de barras, sem registro de compras, usando `alert()`/`window.confirm()`, e com lacunas de segurança e consistência transacional no backend.

O objetivo deste redesign é transformar o sistema em uma **ferramenta profissional de balcão**: rápida, limpa, legível, confiável em estoque e preparada para impressão de comprovante térmico — preservando 100% dos dados já existentes no PostgreSQL em produção.

---

## 2. Objetivos, Não-Objetivos e Anti-Objetivos

### Objetivos (Goals)
1. **Design System consistente (UI/UX Pro Max + Tailwind CSS v4):** App Shell com sidebar responsiva, tema **Claro** (padrão) e **Escuro** (alternável), tokens semânticos via Tailwind CSS v4 (`@theme` + variáveis CSS), tipografia **Rubik + Nunito Sans**, ícones SVG (`lucide-react`), moeda `pt-BR` (`tabular-nums`), toasts não-bloqueantes e modais acessíveis (`Esc`, gerenciamento de foco).
2. **PDV de alta velocidade no balcão:**
   - Busca e bipagem via **leitor USB de código de barras** (leitor tipo teclado: digita EAN + `Enter` → adiciona ao carrinho automaticamente).
   - Controles `− / +`, edição direta de quantidade e atalhos rápidos de fardo (`+6`, `+12`).
   - Fluxo explícito por abas no carrinho: `Venda Direta` | `Nova Comanda` | `Lançar em Comanda`.
   - Seleção de pagamento em 1 clique (**Pix**, **Dinheiro**, **Débito**, **Crédito**) + **calculadora de troco** para Dinheiro.
   - **Cupom Não-Fiscal imprimível** otimizado para impressoras térmicas (58mm/80mm) via `@media print`.
3. **Estoque + Movimentação de Compras:**
   - Cadastro de produto com **código de barras** e **categoria**.
   - **Entrada de Compra (Reposição)** somando estoque e salvando histórico de compras (quantidade, custo unitário, fornecedor e observação).
   - KPIs de estoque crítico, cálculo de margem `%` ao vivo no formulário e na tabela, e **soft delete** (arquivamento) para não quebrar histórico de vendas.
4. **Painel Financeiro Estratégico:**
   - KPIs (Faturamento, Custo, Lucro Bruto, Margem `%`, Ticket Médio) diretamente na tela com seletor de período (`Hoje`, `Semana`, `Mês`, `Tudo`).
   - Gráficos (`recharts`) para faturamento por forma de pagamento e top produtos mais vendidos.
   - Histórico de vendas filtrável com visualização de detalhes e reimpressão de cupom.
5. **Blindagem técnica e integridade de dados:**
   - Rotas protegidas no React (`<ProtectedRoute>`) + interceptor `401` automático.
   - Proteção de `POST /register` (aberto apenas no bootstrap quando não existe usuário; depois exige autenticação).
   - Transações SQL (`BEGIN / COMMIT / ROLLBACK`) em todas as operações que alteram vendas/comandas e estoque, cálculo de preços/totais no servidor, proteção contra estoque negativo e cancelamento duplicado.
   - Custo histórico por item (`unit_cost`), data real de fechamento (`closed_at`) e eliminação de queries N+1.

### Não-Objetivos (Non-Goals — ficam para etapa futura)
- Emissão oficial de Nota Fiscal (NFC-e / NF-e) integrada à SEFAZ (exige CNPJ, Certificado Digital A1/A3 e provedor fiscal contratado pelo cliente).
- Integração direta via API/TEF com maquininha de cartão/Pix (exige definição da maquininha/adquirente pelo cliente).
- Controle de múltiplos caixas/turnos com abertura, sangria e suprimento.
- Gestão multi-filial ou níveis granulares de permissão por perfil (`admin` vs. `caixa`).

### Anti-Objetivos (O que caracterizaria falha)
- Apagar ou corromper dados existentes no PostgreSQL de produção (Render).
- Quebrar o deploy atual na Vercel caso `VITE_API_URL` ainda não esteja configurada.
- Deixar qualquer `alert()` ou `window.confirm()` nativo no código.
- Permitir duplo clique que duplique venda ou devolva estoque duas vezes ao cancelar comanda.
- Interface carregada de decorações/sombras pesadas que reduzam legibilidade ou lentidão no balcão.

---

## 3. Restrições Técnicas

- **Stack mantida e aprovada:**
  - Frontend (`deposito-frontend`): React 19, Vite 8, React Router 7, Axios.
  - Novas dependências aprovadas no frontend: **Tailwind CSS v4** (`tailwindcss` + `@tailwindcss/vite`), `lucide-react` (ícones SVG) e `recharts` (gráficos).
  - Backend (`deposito-backend`): Node.js, Express 5, `pg`, `bcryptjs`, `jsonwebtoken`, `cors`, `dotenv`. Nenhuma nova dependência obrigatória no backend.
- **Deploy e Migrações:**
  - Todas as alterações no PostgreSQL devem ser **aditivas e idempotentes** (`CREATE TABLE IF NOT EXISTS`, `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`).
  - As migrações rodam automaticamente na inicialização do backend (módulo `src/migrations.js`) para que o deploy no Render aplique o schema sem intervenção manual, mantendo também compatibilidade caso rode localmente.
- **Configuração de API no Frontend:**
  - `src/api.js` usa `import.meta.env.VITE_API_URL || 'https://gestao-deposito.onrender.com'`.
- **Locale:** Português do Brasil (`pt-BR`), moeda `BRL` via `Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })`.

---

## 4. Abordagens Consideradas

| Abordagem | Resumo | Trade-offs | Decisão |
| :--- | :--- | :--- | :--- |
| **A — Redesign Full-Stack de Balcão** | Evolui frontend + backend + migrações aditivas no PostgreSQL | Exige deploy de frontend (Vercel) e backend (Render), mas entrega código de barras persistido, compras/entradas, cupom térmico e blindagem de estoque | **Escolhida** |
| **B — Somente Frontend** | Refaz apenas o React mantendo backend intacto | Zero alteração no Render/banco, mas impede salvar código de barras, histórico de compras e mantém bugs de transação/N+1 | Descartada |
| **C — Full-Stack + Base Fiscal/Maquininha** | Tudo de A + tela de configurações fiscais e camada de provedores de pagamento | Adiciona abstrações especulativas antes de o cliente escolher maquininha/emissor fiscal | Descartada |

---

## 5. Especificação de Dados e Backend (`deposito-backend`)

### 5.1. Evolução do Banco de Dados (`src/migrations.js`)
Executada automaticamente no boot de `src/server.js` (antes de iniciar o `app.listen`, ou garantindo conclusão antes de atender rotas):

1. **Tabela `products` (alterações aditivas):**
   - `barcode VARCHAR(64)` com índice único parcial restrito a produtos ativos: `CREATE UNIQUE INDEX IF NOT EXISTS idx_products_barcode_active_unique ON products (barcode) WHERE active = TRUE AND barcode IS NOT NULL AND barcode <> '';`
   - `category VARCHAR(50) NOT NULL DEFAULT 'Geral'`
   - `active BOOLEAN NOT NULL DEFAULT TRUE`
2. **Tabela `sales` (alterações aditivas):**
   - `closed_at TIMESTAMP`
   - `amount_received DECIMAL(10,2)` (opcional; preenchido em vendas em `Dinheiro` quando informado)
   - `change_amount DECIMAL(10,2)` (opcional; calculado no servidor como `amount_received - total_amount`)
   - Backfill idempotente: `UPDATE sales SET closed_at = created_at WHERE status = 'fechada' AND closed_at IS NULL;`
3. **Tabela `sale_items` (alterações aditivas):**
   - `unit_cost DECIMAL(10,2)`
   - Backfill idempotente: `UPDATE sale_items si SET unit_cost = p.cost_price FROM products p WHERE si.product_id = p.id AND si.unit_cost IS NULL;`
4. **Nova tabela `stock_entries` (movimentação de compras/entradas):**
   ```sql
   CREATE TABLE IF NOT EXISTS stock_entries (
     id SERIAL PRIMARY KEY,
     product_id INTEGER NOT NULL REFERENCES products(id),
     quantity INTEGER NOT NULL CHECK (quantity > 0),
     unit_cost DECIMAL(10,2) NOT NULL CHECK (unit_cost >= 0),
     supplier VARCHAR(120),
     notes VARCHAR(255),
     user_id INTEGER REFERENCES users(id),
     created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
   );
   ```
5. **`db.js`:** Exportar `query` e `getClient: () => pool.connect()` (ou `pool`) para suporte a transações SQL explícitas (`BEGIN` / `COMMIT` / `ROLLBACK`).

### 5.2. Contratos de API e Regras de Negócio

#### Autenticação (`AuthController` + `routes.js`)
- `POST /login`: permanece pública; valida `email` e `password` não vazios; retorna `{ user: { id, name, email }, token }` (JWT `1d`).
- `POST /register` *(decisão de design proposta)*:
  - Verifica se já existe ao menos 1 usuário na tabela `users`.
  - Se `count === 0`, permite criar o primeiro usuário livremente (bootstrap).
  - Se `count > 0`, exige header `Authorization: Bearer <token>` válido (validado via JWT); sem token válido retorna `401`.
  - Valida `name`, `email` e `password` (mínimo 6 caracteres).
- `GET /me` (autenticada): retorna dados básicos do usuário autenticado (`id`, `name`, `email`) para validação de sessão no frontend, se necessário.

#### Produtos e Compras (`ProductController` + `StockEntryController`)
- `GET /products`:
  - Por padrão retorna apenas `WHERE active = TRUE ORDER BY name ASC`.
  - Se `?includeInactive=true`, inclui arquivados (usado pelo filtro `Arquivados` em `/estoque`).
  - Se `?barcode=XXXX`, retorna match exato (ativo) ou array filtrado.
- `POST /products`:
  - Body: `{ name, barcode, category, cost_price, sell_price, stock_quantity, min_stock_limit }`.
  - Normaliza `name = name.trim()`, `barcode = barcode?.trim() || null`, `category = category?.trim() || 'Geral'`.
  - Valida números finitos e não-negativos (`cost_price >= 0`, `sell_price >= 0`, `stock_quantity >= 0`, `min_stock_limit >= 0`).
  - Verifica duplicidade de `name` (case-insensitive entre produtos ativos) e `barcode` (entre produtos ativos, quando informado), retornando `400` com mensagem clara em português.
- `PUT /products/:id`:
  - Mesmas validações e normalizações de `POST /products`, checando duplicidade de `name`/`barcode` em `id <> $current AND active = TRUE`.
  - Permite também reativar produto (`active: true`): ao reativar, valida se outro produto ativo não assumiu o mesmo `barcode` (retorna `409` orientando a editar o código caso haja conflito).
- `DELETE /products/:id`:
  - **Soft delete:** `UPDATE products SET active = FALSE WHERE id = $1 RETURNING id`.
  - Não remove registro físico, evitando erro de FK em `sale_items` e `stock_entries`.
- `POST /stock-entries` (registro de compra/reposição):
  - Body: `{ product_id, quantity, unit_cost, supplier, notes, update_cost_price }`.
  - Valida `quantity > 0` (inteiro) e `unit_cost >= 0`.
  - Executa em **transação SQL**:
    1. `SELECT id, active FROM products WHERE id = $1 FOR UPDATE` (erro `404` se inexistente).
    2. Insere em `stock_entries` com `user_id = req.userId`.
    3. Atualiza `products`: `stock_quantity = stock_quantity + $quantity`, e se `update_cost_price !== false`, atualiza `cost_price = $unit_cost`.
    4. Retorna `201` com a entrada criada e o produto atualizado.
- `GET /stock-entries`:
  - Lista as últimas 200 entradas com `JOIN products` e `LEFT JOIN users`, ordenadas por `created_at DESC`, aceitando `?product_id=` e `?startDate=`/`?endDate=`.

#### Vendas e Comandas (`SaleController`)
Todas as mutações usam transação SQL (`BEGIN` / `COMMIT` / `ROLLBACK`) com `client.release()` garantido no `finally`.

- `POST /sales`:
  - Body: `{ status: 'fechada' | 'aberta', payment_method?, customer_name?, amount_received?, items: [{ product_id, quantity }] }`.
  - Valida `items` não vazio, quantidades inteiras `> 0`. Se `status === 'aberta'`, exige `customer_name` não vazio.
  - Para cada item (ordenado por `product_id` para evitar deadlock):
    - `SELECT id, name, sell_price, cost_price, stock_quantity, active FROM products WHERE id = $1 FOR UPDATE`.
    - Se não encontrado ou inativo → `404`/`400`.
    - Se `stock_quantity < item.quantity` → `409 Conflict` informando o nome do produto e o saldo disponível.
  - **O servidor calcula `unit_price = product.sell_price`, `unit_cost = product.cost_price` e `total_amount`** (soma de `unit_price * quantity`), ignorando valores financeiros manipuláveis do body.
  - Se `status === 'fechada'`, `payment_method === 'Dinheiro'` e `amount_received` for informado (não nulo/vazio): valida `amount_received >= total_amount` (`400` se insuficiente) e calcula `change_amount = amount_received - total_amount`. Se não informado, salva `amount_received = NULL` e `change_amount = NULL` (pagamento exato).
  - Insere em `sales` (`closed_at = CURRENT_TIMESTAMP` se `status === 'fechada'`, senão `NULL`), insere `sale_items` com `unit_price` e `unit_cost`, e decrementa `products.stock_quantity`.
  - Retorna `201` com `{ message, sale: { ...sale, items } }` (incluindo os nomes dos produtos para geração imediata do cupom no frontend).
- `POST /tabs/:id/add`:
  - Body: `{ items_to_add: [{ product_id, quantity }] }`.
  - Bloqueia a comanda (`SELECT * FROM sales WHERE id = $1 FOR UPDATE`). Se não existir → `404`; se `status !== 'aberta'` → `409` ("Comanda não está mais aberta").
  - Valida/bloqueia estoque de cada item, calcula `additional_amount` no servidor, insere `sale_items` com `unit_price` e `unit_cost`, baixa estoque e soma `total_amount`.
  - Retorna `200` com a comanda atualizada e seus itens.
- `PUT /tabs/:id/close`:
  - Body: `{ payment_method, amount_received? }` (método validado entre `'Pix'`, `'Dinheiro'`, `'Débito'`, `'Crédito'`).
  - Em transação SQL: bloqueia `SELECT * FROM sales WHERE id = $1 FOR UPDATE`. Se `status !== 'aberta'` → `409` ("Comanda já foi fechada, cancelada ou não existe").
  - Se `payment_method === 'Dinheiro'` e `amount_received` for informado: valida `amount_received >= total_amount` (`400` se insuficiente) e calcula `change_amount = amount_received - total_amount`.
  - Atualiza `status = 'fechada'`, `payment_method`, `amount_received`, `change_amount`, `closed_at = CURRENT_TIMESTAMP`.
  - Retorna a venda fechada com seus itens (para impressão imediata do cupom).
- `PUT /tabs/:id/cancel`:
  - Em transação SQL: bloqueia `SELECT * FROM sales WHERE id = $1 FOR UPDATE`.
  - Se não encontrada → `404`; se `status !== 'aberta'` → `409` (impede devolução duplicada de estoque).
  - Busca `sale_items` da comanda, devolve cada `quantity` em `products.stock_quantity`, e atualiza `status = 'cancelada'`.
- `GET /sales` e `GET /tabs`:
  - **Uma única query SQL** usando `LEFT JOIN` + `COALESCE(json_agg(...), '[]')` (elimina o problema N+1).
  - `GET /sales` filtra `s.status = 'fechada'`, retorna `COALESCE(s.closed_at, s.created_at) AS effective_date`, `s.amount_received`, `s.change_amount`, `COALESCE(si.unit_cost, p.cost_price) AS cost_price`, ordena por `effective_date DESC`, e aceita filtros opcionais `?startDate=`, `?endDate=`, `?payment_method=`.
  - `GET /tabs` filtra `s.status = 'aberta'`, ordena por `s.created_at DESC`, retornando itens agregados.

### 5.3. Scripts do Backend (`deposito-backend/package.json`)
- Corrigir `"main": "src/server.js"`.
- Adicionar `"start": "node src/server.js"` e `"dev": "node --watch src/server.js"`.

---

## 6. Design System e Frontend (`deposito-frontend`)

### 6.1. Design System (Tailwind CSS v4 + `ui-ux-pro-max`, densidade 8/10)
- **Estilização:** **Tailwind CSS v4** (`@tailwindcss/vite` + `@import "tailwindcss";` em `src/index.css`) com `@theme` mapeando tokens semânticos (`bg-surface`, `text-foreground`, `border-border`, `bg-accent`, etc.) ligados a CSS Custom Properties alternáveis por `[data-theme="dark"]` (`@custom-variant dark (&:where([data-theme="dark"], [data-theme="dark"] *));`).
- **Padrão de Layout:** `App Shell` (Sidebar fixa `240px` no desktop `>= 1024px`, recolhida/menu ou barra inferior no mobile `<= 768px`).
- **Estilo:** Flat Design industrial limpo — bordas sutis (`1px`), sem gradientes pesados ou sombras exageradas, foco em escaneabilidade rápida de números.
- **Paleta Semântica (WCAG AA >= 4.5:1):**
  - **Tema Claro (padrão):**
    - `--color-bg`: `#F8FAFC` | `--color-surface`: `#FFFFFF` | `--color-surface-subtle`: `#F1F5F9`
    - `--color-text`: `#0F172A` | `--color-text-muted`: `#475569`
    - `--color-primary`: `#334155` (`--color-on-primary`: `#FFFFFF`)
    - `--color-accent`: `#047857` (`--color-on-accent`: `#FFFFFF`, contraste `5.2:1`) — ações de venda/confirmação
    - `--color-info`: `#0369A1` | `--color-warning`: `#B45309` (`--color-warning-bg`: `#FEF3C7`) | `--color-danger`: `#DC2626` (`--color-on-danger`: `#FFFFFF`)
    - `--color-border`: `#E2E8F0`
  - **Tema Escuro (`[data-theme="dark"]`, salvo em `localStorage`):**
    - `--color-bg`: `#0B1120` | `--color-surface`: `#131C31` | `--color-surface-subtle`: `#1E293B`
    - `--color-text`: `#F8FAFC` | `--color-text-muted`: `#94A3B8`
    - `--color-primary`: `#E2E8F0` (`--color-on-primary`: `#0F172A`)
    - `--color-accent`: `#10B981` (`--color-on-accent`: `#052E16`, contraste `> 6.5:1`)
    - `--color-warning`: `#FBBF24` (`--color-warning-bg`: `#451A03`) | `--color-danger`: `#DC2626`
    - `--color-border`: `#1E293B`
- **Tipografia:**
  - `Rubik` para títulos, KPIs e valores monetários (`tabular-nums`).
  - `Nunito Sans` para interface, tabelas, rótulos e botões.
  - Carregadas em `index.html` (`lang="pt-BR"`, `<title>Joker — Depósito de Bebidas</title>`).
- **Acessibilidade e Ergonomia:**
  - Nenhum emoji como ícone (100% `lucide-react`).
  - Alvos clicáveis >= `40–44px` no PDV.
  - Anel de foco visível (`focus-visible:ring-2`) em todos os controles.
  - Respeito a `@media (prefers-reduced-motion: reduce)`.
  - Modais fecham com `Esc`, clicando no backdrop e gerenciam foco adequadamente.
  - Formulários com `<label htmlFor>` visíveis e mensagens de erro inline (`role="alert"`) sem limpar os campos preenchidos em caso de erro.

### 6.2. Infraestrutura Frontend
- **`src/api.js`:**
  - `baseURL: import.meta.env.VITE_API_URL || 'https://gestao-deposito.onrender.com'`.
  - Interceptor de request anexa `Bearer <token>`.
  - Interceptor de response: em `401` (exceto na rota `/login`), limpa `@Deposito:token` e `@Deposito:user` e redireciona para `/login`.
- **Proteção de Rotas (`ProtectedRoute`):**
  - Bloqueia `/`, `/estoque` e `/dashboard` se não houver token em `localStorage`, redirecionando para `/login`.
  - Na rota `/login`, se já houver token, redireciona para `/`.
- **Feedback Global (`ToastProvider` + `ConfirmDialog`):**
  - Substitui 100% dos `alert()` e `window.confirm()`.
  - Toasts empilháveis no canto superior direito com auto-dismiss (3.5s) e `role="status"` / `role="alert"`.
- **Impressão de Cupom (`ReceiptModal` + `@media print` em `src/index.css`):**
  - Renderiza comprovante não-fiscal estilizado em fonte monoespaçada (largura `58mm`/`80mm` com seletor ou layout fluido até `80mm`), contendo: nome do depósito (padrão **"Joker — Depósito de Bebidas"**, configurável via `VITE_STORE_NAME`), número da venda, data/hora, cliente/mesa (se comanda), tabela de itens (`Qtd x Nome — Subtotal`), total, forma de pagamento, valor recebido e troco (quando Dinheiro) e aviso *"Documento sem valor fiscal"*.
  - Botão **Imprimir** aciona `window.print()` com `@media print` ocultando o App Shell e imprimindo exclusivamente o cupom.

### 6.3. Especificação das 4 Telas

#### 1. Login (`/login`)
- Layout limpo centralizado com card de alto contraste, marca **Joker** e subtítulo **"Depósito de Bebidas — Sistema de Balcão"**.
- Campos `E-mail` e `Senha` com `<label>` visível e botão para alternar visibilidade da senha.
- Erro inline com `role="alert"` preservando o e-mail digitado.
- Botão `Entrar` com spinner/texto `"Entrando..."` e `disabled` durante a requisição (incluindo aviso amigável se a API no Render demorar no *cold start*).

#### 2. Frente de Caixa — PDV (`/`)
- **Layout Desktop:** 2 colunas (`~60%` Catálogo à esquerda | `~40%` Carrinho + Comandas à direita).
- **Coluna Esquerda (Catálogo + Bipagem):**
  - Campo de busca / leitor de código de barras sempre acessível (atalho `/` ou `F2` foca o input; ícone de código de barras + indicador de atalho).
  - **Comportamento do Leitor USB:** ao pressionar `Enter` no input de busca:
    1. Se houver produto ativo cujo `barcode` corresponda exatamente ao valor digitado: adiciona `1` unidade ao carrinho (se houver estoque), limpa o input e exibe toast discreto `"Adicionado: <Nome>"`. Se estoque for `0`, exibe toast de erro `"Sem estoque para <Nome>"`.
    2. Se não houver match de `barcode`, mas houver exatamente 1 produto filtrado pelo nome, adiciona esse produto ao carrinho e limpa a busca.
  - Barra horizontal de **filtros por categoria** (`Todas` + categorias existentes).
  - Grade responsiva de cards de produto mostrando: Nome, Categoria, Código de barras (discreto se existir), Preço formatado (`R\$`) e Badge de estoque (`Disponível`, `Baixo`, `Esgotado`), com contador visual caso o item já esteja no carrinho.
  - Estados de *skeleton loading* e *empty state*.
- **Coluna Direita (Carrinho + Comandas Abertas):**
  - **Carrinho:**
    - Lista de itens com controles `−` / input numérico / `+`, atalhos rápidos `+6` e `+12` (respeitando saldo em estoque), subtotal e botão remover.
    - Botão `"Limpar"` no cabeçalho do carrinho.
    - Total em destaque (`tabular-nums`).
    - **Abas de Modo de Operação:**
      - `Venda Direta`: 4 botões grandes de pagamento (**Pix**, **Dinheiro**, **Débito**, **Crédito**). Quando **Dinheiro**, exibe bloco de **Troco** com input "Valor recebido", atalhos (`Exato`, `R\$ 20`, `R\$ 50`, `R\$ 100`) e cálculo automático de troco (ou alerta de valor insuficiente).
      - `Nova Comanda`: input obrigatório `"Nome do Cliente / Mesa"`.
      - `Lançar em Comanda`: seletor com as comandas abertas mostrando nome e saldo atual.
    - Botão principal de ação com estado `isSubmitting` (`disabled`) + atalho de teclado `F9` para concluir.
    - Ao concluir **Venda Direta**, abre toast de sucesso e oferece/exibe o **Cupom Imprimível** (com botão rápido "Imprimir Cupom" ou abertura direta do modal de cupom com opção fechar/imprimir).
  - **Comandas em Aberto:**
    - Lista compacta com badge de quantidade aberta, nome do cliente/mesa, horário de abertura, total parcial e botões `Detalhes`, `Pagar` e `Cancelar` (este usando `ConfirmDialog`).
    - Modal de **Detalhes da Comanda**: lista itens consumidos, permite imprimir extrato parcial, pagar ou cancelar.
    - Modal de **Pagamento da Comanda**: seleção em 1 clique do método de pagamento + calculadora de troco quando **Dinheiro** → ao confirmar, fecha a comanda e abre opção de **Cupom Imprimível**.

#### 3. Estoque & Compras (`/estoque`)
- **Cabeçalho:** Título + botões `+ Entrada de Compra` (secundário/destaque) e `+ Novo Produto` (primário).
- **Faixa de KPIs:** 4 cards — Total de Produtos Ativos, Estoque Baixo (clicável para filtrar), Esgotados (clicável para filtrar), Valor em Estoque (custo e potencial de venda).
- **Sub-abas:**
  - **Catálogo de Produtos:**
    - Barra de busca (por nome ou código de barras) + filtro de Categoria + filtro de Status (`Ativos`, `Estoque Baixo`, `Esgotado`, `Arquivados`).
    - Quando o filtro `Arquivados` está selecionado, busca via `GET /products?includeInactive=true` e exibe a ação `Reativar` (enviando `PUT /products/:id` com `active: true`).
    - Tabela limpa e responsiva com colunas: Produto (nome + código de barras), Categoria, Custo, Venda, Margem `%`, Estoque (com badge visual) e Ações (`+ Entrada`, `Editar`, `Arquivar` ou `Reativar`).
  - **Histórico de Compras (Entradas):**
    - Tabela das entradas registradas em `stock_entries`: Data/Hora, Produto, Quantidade (`+N`), Custo Unit., Total da Compra, Fornecedor, Observação e Responsável.
- **Modal Cadastrar / Editar Produto:**
  - Campos com `<label>`: Nome, Código de Barras (trata `Enter` do leitor sem submeter o formulário prematuramente, movendo foco para o próximo campo), Categoria (select/datalist com sugestões `Cervejas`, `Refrigerantes`, `Destilados`, `Águas & Gelo`, `Energéticos`, `Vinhos`, `Conveniência`, `Geral`), Preço de Custo, Preço de Venda, Estoque Atual, Estoque Mínimo.
  - Resumo ao vivo dentro do modal: **Lucro Unitário (R\$)** e **Margem (%)** com alerta se venda < custo.
- **Modal Entrada de Compra (`+ Entrada`):**
  - Produto selecionado (ou dropdown se aberto pelo botão global), Quantidade recebida (`> 0`), Custo Unitário (pré-preenchido com o custo atual), checkbox `"Atualizar preço de custo do produto"`, Fornecedor (opcional) e Observação (opcional). Exibe prévia do novo estoque e valor total da entrada.

#### 4. Painel Financeiro (`/dashboard`)
- **Cabeçalho + Filtro Global de Período:** Segmented control `Hoje` | `Semana` | `Mês` | `Tudo` que controla **toda a tela** (KPIs, gráficos e tabela de Histórico de Vendas), consultando `GET /sales?startDate=...&endDate=...` conforme o período selecionado (`Tudo` omite datas para consultar todo o histórico).
- **Faixa de 4 KPIs (direto na tela, sem precisar abrir modal):**
  1. Faturamento Bruto (com quantidade de vendas no período)
  2. Custo dos Produtos
  3. Lucro Bruto (com badge de Margem `%`)
  4. Ticket Médio
- **Seção de Gráficos (`recharts`):**
  - Card 1: **Faturamento por Forma de Pagamento** (gráfico de barras + valores exatos em `R\$` para Pix, Dinheiro, Débito, Crédito — sem depender só de cor).
  - Card 2: **Top Produtos Mais Vendidos** (gráfico de barras horizontais com top 8 itens do período por quantidade vendida).
- **Histórico de Vendas Fechadas (do período selecionado):**
  - Filtros locais complementares: busca por `#ID` ou nome de cliente/comanda + filtro por forma de pagamento (`Todas`, `Pix`, `Dinheiro`, `Débito`, `Crédito`).
  - Tabela limpa: `#ID`, Data/Hora de fechamento, Origem (`Venda Direta` ou `Comanda: <Nome>`), Forma de Pagamento (badge), Valor Total e botão `Detalhes / Cupom`.
  - Modal de **Detalhes da Venda**: itens vendidos, pagamento, total, valor recebido/troco (quando registrados em Dinheiro) e botão **Imprimir Cupom**.

---

## 7. Decisões Tomadas pelo Arquiteto (sujeitas à revisão do usuário)

1. **Tema padrão Claro com botão para Modo Escuro** (salvo em `localStorage`): facilita leitura em ambientes iluminados e atende operação noturna com 1 clique.
2. **Proteção de `/register` com bootstrap automático:** permite criar o primeiro usuário se a tabela `users` estiver vazia; a partir daí, exige usuário autenticado.
3. **Recálculo de preços/totais no backend:** protege contra manipulação de preços e garante consistência mesmo se o preço mudar entre carregar o PDV e finalizar a venda.
4. **Soft delete + filtro `Arquivados` com `Reativar` em `/estoque`:** evita erro 500 de chave estrangeira ao arquivar bebidas; o índice único de `barcode` vale apenas para produtos ativos (permitindo reuso se necessário e validando conflito ao reativar).
5. **Persistência opcional de `amount_received` e `change_amount` em `sales`:** vendas em Dinheiro guardam valor recebido e troco para que a reimpressão do cupom no Dashboard exiba os mesmos dados do balcão.
6. **Filtro global de período no Dashboard (`Hoje | Semana | Mês | Tudo`) aplicado também à tabela de vendas:** mantém KPIs, gráficos e lista de transações sempre alinhados e evita baixar todo o histórico em toda abertura da página.
7. **Nome do estabelecimento:** **"Joker"** (subtítulo `"Depósito de Bebidas"`, sobrescrevível via `VITE_STORE_NAME`), aplicado na sidebar, tela de login, título da aba e cabeçalho do cupom térmico.

---

## 8. O que Fica a Critério do Implementador (Builder)

- Organização interna de utilitários/hooks no frontend (`src/utils/format.js`, `src/hooks/useTheme.js`, classes utilitárias Tailwind v4).
- Detalhes finos de micro-interações (`150–200ms` ease) e espaçamentos responsivos dentro dos tokens definidos.
- Estratégia de testes unitários/integração para helpers de cálculo (troco, margem, agrupamento) e endpoints/migrações do backend.
