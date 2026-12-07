# Joker — Depósito de Bebidas: Redesign Completo de Balcão Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transformar o sistema do **Depósito Joker** (`deposito-backend` + `deposito-frontend`) em uma ferramenta profissional de balcão com Tailwind CSS v4 (Design System `ui-ux-pro-max`), leitura de código de barras USB, registro de compras/entradas, cupom térmico imprimível, painel financeiro com gráficos e integridade transacional no PostgreSQL.

**Architecture:** Evolução full-stack em duas camadas desacopladas por contratos REST claros: (1) `deposito-backend` ganha migrações idempotentes no boot, autenticação blindada, transações SQL com `SELECT ... FOR UPDATE`, recálculo de valores no servidor, `stock_entries` e queries sem N+1; (2) `deposito-frontend` migra para Tailwind CSS v4 + `lucide-react` + `recharts` sobre um App Shell com tema Claro/Escuro, `<ProtectedRoute>`, feedback via toasts/modais acessíveis e 4 telas otimizadas para operação rápida de balcão.

**Tech Stack:** Node.js 22 (`node:test`), Express 5, PostgreSQL (`pg`), JWT, bcryptjs | React 19, Vite 8, React Router 7, Axios, Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-react`, `recharts`.

**Spec:** [2026-12-06-redesign-balcao-design.md](file:///home/antigravity/Lwozinho/Gestao-Deposito/docs/superpowers/specs/2026-12-06-redesign-balcao-design.md)

## Global Constraints

- Marca: **Joker** (subtítulo `"Depósito de Bebidas"`, sobrescrevível via `VITE_STORE_NAME || 'Joker'`), idioma `pt-BR`, moeda `BRL` via `Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })`.
- Frontend (`deposito-frontend`): apenas `tailwindcss`, `@tailwindcss/vite`, `lucide-react` e `recharts` podem ser adicionados; zero `alert()` ou `window.confirm()`; zero emojis como ícones; contraste WCAG AA >= `4.5:1` nos temas Claro (`#F8FAFC` / `#334155` / `#047857`) e Escuro (`#0B1120` / `#E2E8F0` / `#10B981`).
- API URL no frontend: `import.meta.env.VITE_API_URL || 'https://gestao-deposito.onrender.com'`.
- Backend (`deposito-backend`): nenhuma nova dependência npm; todas as migrações SQL devem ser aditivas e idempotentes (`IF NOT EXISTS`) e rodar automaticamente no boot sem perder dados existentes; testes rodam com `node --test`.
- Preços, custos e totais de vendas/comandas são sempre calculados no backend dentro de transações SQL (`BEGIN / COMMIT / ROLLBACK`).

## Review Focus

1. **Leitor de código de barras pressionando `Enter` dentro do formulário de cadastro/edição de produto** → não deve submeter o formulário prematuramente; deve interceptar `Enter` no input de código de barras e mover foco para o próximo campo (Task 7).
2. **Cancelamento ou fechamento duplicado de comanda (`PUT /tabs/:id/cancel` ou `PUT /tabs/:id/close`)** → segunda chamada deve retornar `409 Conflict` e nunca devolver estoque em dobro (Task 3).
3. **Atalho de fardo (`+6` / `+12`) ou edição manual no carrinho excedendo saldo disponível** → quantidade no carrinho deve ser limitada ao `stock_quantity` disponível, e o backend deve rejeitar excesso com `409 Conflict` (Tasks 3 e 6).
4. **Reativação de produto arquivado cujo `barcode` já está em uso por outro produto ativo** → `PUT /products/:id` com `active: true` deve retornar `409 Conflict` explicativo sem erro `500` do índice único (Task 2).
5. **Sessão expirada (`401`) vs. senha errada em `/login`** → interceptor `401` redireciona para `/login` em rotas protegidas, mas não recarrega a página nem gera loop quando o erro `401` vem do próprio `POST /login` (Task 4).

---

## Mapa de Arquivos

### Backend (`deposito-backend/`)
- Modify: `deposito-backend/package.json` — corrigir `main`, adicionar scripts `start`, `dev`, `test`.
- Modify: `deposito-backend/src/db.js` — exportar `query` e `getClient` (e `pool`).
- Create: `deposito-backend/src/migrations.js` — migrações aditivas/idempotentes (`products`, `sales`, `sale_items`, `stock_entries`).
- Modify: `deposito-backend/src/server.js` — rodar `runMigrations()` no boot antes de `app.listen`.
- Modify: `deposito-backend/src/controllers/AuthController.js` — bootstrap seguro em `register`, validações e `me`.
- Modify: `deposito-backend/src/controllers/ProductController.js` — `barcode`, `category`, `active`, filtros, soft delete e validação de conflito na reativação.
- Create: `deposito-backend/src/controllers/StockEntryController.js` — `store` transacional e `index` de compras/entradas.
- Modify: `deposito-backend/src/controllers/SaleController.js` — `json_agg` sem N+1, filtros de data/pagamento, transações `FOR UPDATE`, recálculo no servidor, `amount_received`/`change_amount`, `unit_cost`, `closed_at`.
- Modify: `deposito-backend/src/routes.js` — registrar `/me` e `/stock-entries`.
- Create: `deposito-backend/test/migrations.test.js`, `deposito-backend/test/products-and-auth.test.js`, `deposito-backend/test/sales.test.js`.

### Frontend (`deposito-frontend/`)
- Modify: `deposito-frontend/package.json` — adicionar `tailwindcss`, `@tailwindcss/vite`, `lucide-react`, `recharts` e script `test`.
- Modify: `deposito-frontend/vite.config.js` — registrar plugin `tailwindcss()`.
- Modify: `deposito-frontend/index.html` — `lang="pt-BR"`, título `"Joker — Depósito de Bebidas"`, Google Fonts (`Rubik` e `Nunito Sans`).
- Create: `deposito-frontend/src/index.css` — `@import "tailwindcss"`, `@custom-variant dark`, tokens Claro/Escuro, `@theme`, utilitários de foco/motion e `@media print` para cupom térmico.
- Modify: `deposito-frontend/src/main.jsx` — importar `./index.css`.
- Modify: `deposito-frontend/src/api.js` — `VITE_API_URL`, interceptors de request (`Bearer`) e response (`401` seguro).
- Create: `deposito-frontend/src/utils/format.js`, `deposito-frontend/src/utils/pos.js`, `deposito-frontend/src/utils/dashboard.js`.
- Create: `deposito-frontend/src/hooks/useTheme.js`.
- Create: `deposito-frontend/src/components/ProtectedRoute.jsx`, `ToastProvider.jsx`, `Modal.jsx`, `ConfirmDialog.jsx`, `AppLayout.jsx`, `ReceiptModal.jsx`.
- Modify: `deposito-frontend/src/App.jsx`, `src/pages/Login.jsx`, `src/pages/PDV.jsx`, `src/pages/Estoque.jsx`, `src/pages/Dashboard.jsx`.
- Create: `deposito-frontend/test/format-and-auth.test.js`, `deposito-frontend/test/receipt.test.js`, `deposito-frontend/test/pos.test.js`, `deposito-frontend/test/estoque.test.js`, `deposito-frontend/test/dashboard.test.js`.

---

### Task 1: Backend DB Pool, Idempotent Migrations & Startup

**Files:**
- Modify: `deposito-backend/package.json:1-21`
- Modify: `deposito-backend/src/db.js:1-10`
- Create: `deposito-backend/src/migrations.js`
- Modify: `deposito-backend/src/server.js:1-18`
- Test: `deposito-backend/test/migrations.test.js`

**Interfaces:**
- Consumes: `pg.Pool` em `deposito-backend/src/db.js`.
- Produces:
  - `db.query(text, params)` e `db.getClient() -> Promise<PoolClient>` em `deposito-backend/src/db.js`.
  - `runMigrations(executor = db) -> Promise<void>` em `deposito-backend/src/migrations.js`.

- [ ] **Step 1: Write the failing test**

Criar `deposito-backend/test/migrations.test.js` com `node:test` e `node:assert/strict` testando `runMigrations(mockDb)`:
```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { runMigrations } = require('../src/migrations');

test('runMigrations executes idempotent additive DDL for products, sales, sale_items and stock_entries', async () => {
  const executed = [];
  const mockDb = { query: async (sql) => { executed.push(sql); return { rows: [] }; } };

  await runMigrations(mockDb);

  const combined = executed.join('\n');
  assert.match(combined, /ALTER TABLE products ADD COLUMN IF NOT EXISTS barcode VARCHAR\(64\)/i);
  assert.match(combined, /idx_products_barcode_active_unique[\s\S]*WHERE active = TRUE/i);
  assert.match(combined, /ALTER TABLE products ADD COLUMN IF NOT EXISTS category VARCHAR\(50\)/i);
  assert.match(combined, /ALTER TABLE products ADD COLUMN IF NOT EXISTS active BOOLEAN/i);
  assert.match(combined, /ALTER TABLE sales ADD COLUMN IF NOT EXISTS closed_at TIMESTAMP/i);
  assert.match(combined, /ALTER TABLE sales ADD COLUMN IF NOT EXISTS amount_received DECIMAL\(10,2\)/i);
  assert.match(combined, /ALTER TABLE sales ADD COLUMN IF NOT EXISTS change_amount DECIMAL\(10,2\)/i);
  assert.match(combined, /ALTER TABLE sale_items ADD COLUMN IF NOT EXISTS unit_cost DECIMAL\(10,2\)/i);
  assert.match(combined, /CREATE TABLE IF NOT EXISTS stock_entries/i);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/migrations.test.js` (em `deposito-backend/`)
Expected: FAIL com `Cannot find module '../src/migrations'`.

- [ ] **Step 3: Implement `db.js`, `migrations.js`, `server.js` e `package.json`**

- Atualizar `deposito-backend/package.json`: `"main": "src/server.js"`, scripts `"start": "node src/server.js"`, `"dev": "node --watch src/server.js"`, `"test": "node --test test/*.test.js"`.
- Atualizar `deposito-backend/src/db.js` para exportar `{ query, getClient: () => pool.connect(), pool }`.
- Criar `deposito-backend/src/migrations.js` exportando `runMigrations(executor = db)`: cria tabelas base se inexistentes (`users`, `products`, `sales`, `sale_items`), adiciona colunas `barcode`, `category`, `active`, índice único `idx_products_barcode_active_unique`, colunas `payment_method`, `status`, `customer_name`, `closed_at`, `amount_received`, `change_amount` em `sales`, `unit_cost` em `sale_items`, tabela `stock_entries`, e executa os backfills idempotentes de `closed_at` e `unit_cost`.
- Atualizar `deposito-backend/src/server.js` para aguardar `runMigrations()` antes de `app.listen(PORT)` (com tratamento de erro claro caso o banco não responda).

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/migrations.test.js` (em `deposito-backend/`)
Expected: PASS (1/1).

- [ ] **Step 5: Commit**

```bash
git add deposito-backend/package.json deposito-backend/src/db.js deposito-backend/src/migrations.js deposito-backend/src/server.js deposito-backend/test/migrations.test.js
git commit -m "feat(backend): add idempotent startup migrations and transactional pool client"
```

---

### Task 2: Backend Auth Hardening, Products (Barcode/Category/Soft Delete) & Stock Entries

**Files:**
- Modify: `deposito-backend/src/controllers/AuthController.js:1-65`
- Modify: `deposito-backend/src/controllers/ProductController.js:1-82`
- Create: `deposito-backend/src/controllers/StockEntryController.js`
- Modify: `deposito-backend/src/routes.js:1-32`
- Test: `deposito-backend/test/products-and-auth.test.js`

**Interfaces:**
- Consumes: `db.query`, `db.getClient` (Task 1); `authMiddleware` (`req.userId`).
- Produces:
  - `POST /register` (público apenas quando `users` está vazia; exige `Bearer` JWT quando já há usuários), `GET /me` (`{ id, name, email }`).
  - `GET /products` (`?includeInactive=true`, `?barcode=...`), `POST /products`, `PUT /products/:id` (com reativação e checagem de conflito `409`), `DELETE /products/:id` (soft delete).
  - `POST /stock-entries` (`{ product_id, quantity, unit_cost, supplier, notes, update_cost_price }`), `GET /stock-entries` (`?product_id`, `?startDate`, `?endDate`).
  - Controllers exportam funções factory ou aceitam `db` injetável (ou usam `require('../db')` substituível nos testes) para testar unitariamente sem PostgreSQL externo.

- [ ] **Step 1: Write the failing tests**

Criar `deposito-backend/test/products-and-auth.test.js` cobrindo:
1. `AuthController.register` bloqueia com `401` quando `COUNT(*) > 0` e não há `Authorization` válido; permite `201` quando `COUNT(*) === 0`.
2. `ProductController.store` normaliza `barcode: "   "` para `null`, rejeita `sell_price < 0` com `400`, e bloqueia `barcode` duplicado ativo com `400`.
3. `ProductController.delete` executa `UPDATE products SET active = FALSE` (soft delete) retornando `204`.
4. **[Review Focus #4]** `ProductController.update` ao reativar (`active: true`) produto arquivado cujo `barcode` já pertence a outro produto ativo retorna `409` sem executar `UPDATE`.
5. `StockEntryController.store` executa `BEGIN` → `FOR UPDATE` → `INSERT INTO stock_entries` → `UPDATE products SET stock_quantity = stock_quantity + $1` (atualizando `cost_price` apenas se `update_cost_price !== false`) → `COMMIT`, e executa `ROLLBACK` em caso de falha.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/products-and-auth.test.js` (em `deposito-backend/`)
Expected: FAIL nos assertions das novas regras e módulo `StockEntryController` ausente.

- [ ] **Step 3: Implement AuthController, ProductController, StockEntryController e routes.js**

- `AuthController.js`: implementar `register` com checagem de bootstrap (`SELECT COUNT(*)::int AS total FROM users`) + validação de JWT quando `total > 0`, validação de campos (`name`, `email`, `password.length >= 6`), e método `me(req, res)`.
- `ProductController.js`: implementar `index` (filtro `active = TRUE` por padrão, `includeInactive=true`, `barcode` exato, `ORDER BY name ASC`), `store` (normalização, validação numérica não-negativa, unicidade de nome/barcode entre ativos), `update` (validação + reativação com retorno `409` em conflito de barcode/nome ativo), `delete` (soft delete `active = FALSE`).
- `StockEntryController.js`: implementar `store` transacional (`BEGIN`/`COMMIT`/`ROLLBACK`, `FOR UPDATE`, valida `quantity > 0` inteiro e `unit_cost >= 0`, `update_cost_price !== false`) e `index` (`JOIN products`, `LEFT JOIN users`, filtros opcionais `product_id`, `startDate`, `endDate`, `LIMIT 200`).
- `routes.js`: registrar `GET /me`, `GET /stock-entries` e `POST /stock-entries` após `authMiddleware`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/products-and-auth.test.js` (em `deposito-backend/`)
Expected: PASS (todos os cenários verdes).

- [ ] **Step 5: Commit**

```bash
git add deposito-backend/src/controllers/AuthController.js deposito-backend/src/controllers/ProductController.js deposito-backend/src/controllers/StockEntryController.js deposito-backend/src/routes.js deposito-backend/test/products-and-auth.test.js
git commit -m "feat(backend): harden auth register, add barcode/category/soft-delete and stock entries"
```

---

### Task 3: Backend Transactional Sales & Comandas (Server Pricing, Change & No N+1)

**Files:**
- Modify: `deposito-backend/src/controllers/SaleController.js:1-164`
- Test: `deposito-backend/test/sales.test.js`

**Interfaces:**
- Consumes: `db.query`, `db.getClient` (Task 1); schema `sales` (`closed_at`, `amount_received`, `change_amount`), `sale_items` (`unit_cost`).
- Produces:
  - `GET /sales` (`?startDate`, `?endDate`, `?payment_method`) — 1 query com `json_agg`, retorna `effective_date`, `amount_received`, `change_amount`, `items: [{ product_id, name, quantity, unit_price, cost_price }]`.
  - `GET /tabs` — 1 query com `json_agg` de comandas `'aberta'`.
  - `POST /sales` — transacional, calcula `unit_price`/`unit_cost`/`total_amount`/`change_amount` no servidor, retorna `201` `{ message, sale: { ..., items } }`.
  - `POST /tabs/:id/add`, `PUT /tabs/:id/close` (com `amount_received?` e retorno com `items`), `PUT /tabs/:id/cancel`.

- [ ] **Step 1: Write the failing tests**

Criar `deposito-backend/test/sales.test.js` cobrindo:
1. `SaleController.store` ignora `total_amount`/`unit_price` manipulados do body, calcula `total_amount` a partir de `products.sell_price`, salva `unit_cost` de `products.cost_price`, calcula `change_amount = amount_received - total_amount` em `Dinheiro`, e rejeita `amount_received < total_amount` com `400`.
2. **[Review Focus #3]** `SaleController.store` rejeita com `409` e faz `ROLLBACK` quando `stock_quantity < item.quantity`.
3. **[Review Focus #2]** `SaleController.cancelTab` retorna `409` e faz `ROLLBACK` (sem devolver estoque) se `sale.status !== 'aberta'`; devolve estoque e marca `'cancelada'` quando `'aberta'`.
4. **[Review Focus #2]** `SaleController.closeTab` retorna `409` se `sale.status !== 'aberta'`; calcula `change_amount` quando `payment_method === 'Dinheiro'` e seta `closed_at`.
5. `SaleController.index` executa exatamente **1 query** (sem N+1) com `json_agg` e aplica filtros opcionais `startDate`, `endDate` e `payment_method`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/sales.test.js` (em `deposito-backend/`)
Expected: FAIL nas verificações de transação, cálculo server-side, `409` e query única.

- [ ] **Step 3: Implement refactored `SaleController.js`**

- Extrair helper interno `validatePaymentAndChange(paymentMethod, totalAmount, amountReceived)` validando métodos permitidos (`'Pix'`, `'Dinheiro'`, `'Débito'`, `'Crédito'`) e calculando `change_amount`.
- Implementar `index` e `getOpenTabs` com 1 única query SQL (`LEFT JOIN sale_items ... LEFT JOIN products ... GROUP BY s.id` com `COALESCE(json_agg(...) FILTER (WHERE si.id IS NOT NULL), '[]')`).
- Implementar `store`, `addItemsToTab`, `closeTab` e `cancelTab` usando `db.getClient()` com `BEGIN` / `COMMIT` / `ROLLBACK` e `client.release()` no `finally`, bloqueando linhas com `FOR UPDATE` (itens ordenados por `product_id` para evitar deadlock).

- [ ] **Step 4: Run full backend test suite**

Run: `npm test` (em `deposito-backend/`)
Expected: PASS em `migrations.test.js`, `products-and-auth.test.js` e `sales.test.js`.

- [ ] **Step 5: Commit**

```bash
git add deposito-backend/src/controllers/SaleController.js deposito-backend/test/sales.test.js
git commit -m "feat(backend): add transactional sales/tabs with server pricing and single-query listing"
```

---

### Task 4: Frontend Tailwind CSS v4 Design System, Theme, API Guard & Core UI Primitives

**Files:**
- Modify: `deposito-frontend/package.json`
- Modify: `deposito-frontend/vite.config.js`
- Modify: `deposito-frontend/index.html`
- Create: `deposito-frontend/src/index.css`
- Modify: `deposito-frontend/src/main.jsx`
- Modify: `deposito-frontend/src/api.js`
- Create: `deposito-frontend/src/utils/format.js`
- Create: `deposito-frontend/src/hooks/useTheme.js`
- Create: `deposito-frontend/src/components/ProtectedRoute.jsx`
- Create: `deposito-frontend/src/components/ToastProvider.jsx`
- Create: `deposito-frontend/src/components/Modal.jsx`
- Create: `deposito-frontend/src/components/ConfirmDialog.jsx`
- Create: `deposito-frontend/src/components/AppLayout.jsx`
- Modify: `deposito-frontend/src/App.jsx`
- Test: `deposito-frontend/test/format-and-auth.test.js`

**Interfaces:**
- Consumes: `react-router-dom`, `axios`, `lucide-react`, `tailwindcss`.
- Produces:
  - `formatCurrency(value) -> string` (`R$ 12,50`), `formatDateTime(iso) -> string`, `formatMargin(cost, sell) -> { profit, marginPercent }`, `STORE_NAME` (`import.meta.env?.VITE_STORE_NAME || 'Joker'`), `shouldRedirectOnUnauthorized(status, requestUrl, currentPath) -> boolean` em `src/utils/format.js`.
  - `useTheme() -> { theme, toggleTheme }` em `src/hooks/useTheme.js`.
  - `useToast() -> { toast: { success, error, info, warning } }` e `<ToastProvider>` em `src/components/ToastProvider.jsx`.
  - `<Modal isOpen onClose title size children>` em `src/components/Modal.jsx`.
  - `<ConfirmDialog isOpen onClose onConfirm title message confirmLabel variant loading>` em `src/components/ConfirmDialog.jsx`.
  - `<AppLayout>` e `<ProtectedRoute>` ligados em `src/App.jsx`.

- [ ] **Step 1: Install approved frontend packages and write failing tests**

Run: `npm install tailwindcss @tailwindcss/vite lucide-react recharts` (em `deposito-frontend/`)
Adicionar `"test": "node --test test/*.test.js"` em `deposito-frontend/package.json`.

Criar `deposito-frontend/test/format-and-auth.test.js` testando:
1. `formatCurrency(12.5)` formata moeda `pt-BR` contendo `12,50` e `R$`.
2. `formatMargin(10, 15)` retorna `{ profit: 5, marginPercent: 33.33 }` (arredondado ou preciso) e trata `sell === 0` sem `NaN`/`Infinity`.
3. **[Review Focus #5]** `shouldRedirectOnUnauthorized(401, '/products', '/')` retorna `true`; `shouldRedirectOnUnauthorized(401, '/login', '/login')` retorna `false`; `shouldRedirectOnUnauthorized(500, '/products', '/')` retorna `false`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test` (em `deposito-frontend/`)
Expected: FAIL com `Cannot find module '../src/utils/format.js'`.

- [ ] **Step 3: Configure Tailwind CSS v4, Design Tokens, API Interceptors & Core Components**

- `vite.config.js`: adicionar `tailwindcss()` de `@tailwindcss/vite` aos `plugins`.
- `index.html`: `lang="pt-BR"`, `<title>Joker — Depósito de Bebidas</title>`, link Google Fonts para `Rubik` (500, 600, 700) e `Nunito Sans` (400, 500, 600, 700).
- `src/index.css`: `@import "tailwindcss";`, `@custom-variant dark (&:where([data-theme="dark"], [data-theme="dark"] *));`, variáveis semânticas `:root` e `[data-theme="dark"]` com os exatos valores da Spec §6.1, bloco `@theme` expondo cores e fontes (`--font-heading`, `--font-body`), regra `@media (prefers-reduced-motion: reduce)` e regras `@media print` ocultando `.no-print` e exibindo apenas `.receipt-print-area`.
- `src/utils/format.js`: implementar `STORE_NAME`, `STORE_SUBTITLE`, `formatCurrency`, `formatDateTime`, `formatMargin`, `shouldRedirectOnUnauthorized`, `PAYMENT_METHODS` (`['Pix', 'Dinheiro', 'Débito', 'Crédito']`), `DEFAULT_CATEGORIES`.
- `src/api.js`: `baseURL` com `import.meta.env.VITE_API_URL || 'https://gestao-deposito.onrender.com'`, request interceptor com Bearer token, response interceptor usando `shouldRedirectOnUnauthorized` para limpar `@Deposito:token`/`@Deposito:user` e redirecionar para `/login`.
- `src/hooks/useTheme.js`: lê/salva `@Deposito:theme` no `localStorage` (padrão `'light'`), aplica `document.documentElement.setAttribute('data-theme', theme)`.
- `src/components/ToastProvider.jsx`, `Modal.jsx` (foco automático, `Esc` fecha, restaura foco), `ConfirmDialog.jsx`, `ProtectedRoute.jsx`, `AppLayout.jsx` (sidebar `240px` desktop com marca **Joker**, `NavLink` ativo, operador logado, botão tema Claro/Escuro, botão Sair; bottom nav no mobile `<= 768px`).
- `src/App.jsx` e `src/main.jsx`: importar `./index.css`, envolver rotas com `<ToastProvider>`, `<ProtectedRoute>` e `<AppLayout>`.

- [ ] **Step 4: Run tests and verify build**

Run: `npm test && npm run build` (em `deposito-frontend/`)
Expected: PASS nos testes e `vite build` concluído sem erros.

- [ ] **Step 5: Commit**

```bash
git add deposito-frontend/package.json deposito-frontend/package-lock.json deposito-frontend/vite.config.js deposito-frontend/index.html deposito-frontend/src/index.css deposito-frontend/src/main.jsx deposito-frontend/src/api.js deposito-frontend/src/App.jsx deposito-frontend/src/utils/format.js deposito-frontend/src/hooks/useTheme.js deposito-frontend/src/components/ deposito-frontend/test/format-and-auth.test.js
git commit -m "feat(frontend): setup Tailwind v4 design system, Joker layout, auth guard and UI primitives"
```

---

### Task 5: Login Page & Thermal Receipt Modal (`ReceiptModal`)

**Files:**
- Modify: `deposito-frontend/src/pages/Login.jsx:1-65`
- Create: `deposito-frontend/src/components/ReceiptModal.jsx`
- Test: `deposito-frontend/test/receipt.test.js`

**Interfaces:**
- Consumes: `api` (`POST /login`), `Modal`, `ToastProvider`, `formatCurrency`, `formatDateTime`, `STORE_NAME` (Task 4).
- Produces:
  - `buildReceiptData(sale, overrides?) -> ReceiptViewModel` exportada (ou em `src/utils/format.js`) e `<ReceiptModal isOpen onClose sale paperWidth?>` em `src/components/ReceiptModal.jsx`.
  - Tela `Login` sem `alert()`, com toggle de senha, erro inline `role="alert"`, aviso de *cold start* e redirect se já autenticado.

- [ ] **Step 1: Write the failing test**

Criar `deposito-frontend/test/receipt.test.js` testando `buildReceiptData(sale)`:
- Monta cabeçalho com `storeName === 'Joker'`, `saleId`, `items` com subtotais corretos, `total`, `paymentMethod`, e inclui `amountReceived`/`changeAmount` apenas quando `payment_method === 'Dinheiro'` e `amount_received != null`; inclui aviso `"Documento sem valor fiscal"`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/receipt.test.js` (em `deposito-frontend/`)
Expected: FAIL com função `buildReceiptData` não encontrada.

- [ ] **Step 3: Implement `buildReceiptData`, `ReceiptModal.jsx` e redesign de `Login.jsx`**

- `ReceiptModal.jsx`: renderiza cupom em fonte monoespaçada com alternador `58mm` / `80mm`, classe `.receipt-print-area` para `@media print`, itens, total, pagamento, recebido/troco quando aplicável, botão **Imprimir Cupom** (`window.print()`) e botão **Fechar**.
- `Login.jsx`: se já existir `@Deposito:token`, redireciona via `<Navigate to="/" replace />`; exibe marca **Joker — Depósito de Bebidas**, toggle de tema no canto, `<label htmlFor>` em E-mail e Senha, botão mostrar/ocultar senha (`aria-label`), erro inline `role="alert"` preservando o e-mail, estado `isSubmitting` com aviso discreto após 4s (*"Conectando ao servidor..."*).

- [ ] **Step 4: Run tests and verify build**

Run: `npm test && npm run build` (em `deposito-frontend/`)
Expected: PASS nos testes e build limpo.

- [ ] **Step 5: Commit**

```bash
git add deposito-frontend/src/pages/Login.jsx deposito-frontend/src/components/ReceiptModal.jsx deposito-frontend/src/utils/format.js deposito-frontend/test/receipt.test.js
git commit -m "feat(frontend): redesign Login page and add printable thermal ReceiptModal"
```

---

### Task 6: Counter POS (`PDV.jsx`) with Barcode Scanner, Packs, Change Calculator & Comandas

**Files:**
- Create: `deposito-frontend/src/utils/pos.js`
- Modify: `deposito-frontend/src/pages/PDV.jsx:1-343`
- Test: `deposito-frontend/test/pos.test.js`

**Interfaces:**
- Consumes: `api` (`/products`, `/tabs`, `/sales`, `/tabs/:id/add`, `/tabs/:id/close`, `/tabs/:id/cancel`), `Modal`, `ConfirmDialog`, `ReceiptModal`, `useToast`, `formatCurrency` (Tasks 3–5).
- Produces:
  - `resolveBarcodeScan(query, products) -> { status: 'exact' | 'single_match' | 'none', product? }`
  - `clampCartQuantity(desiredQty, maxStock) -> number`
  - `calculateChange(total, receivedInput) -> { received, change, isSufficient, isBlank }`
  - `calculateCartTotal(cart) -> number`
  - Página `PDV` completa de balcão.

- [ ] **Step 1: Write the failing tests**

Criar `deposito-frontend/test/pos.test.js` cobrindo:
1. `resolveBarcodeScan('7891149103300', products)` retorna `{ status: 'exact', product }` quando há match exato de `barcode`; retorna `{ status: 'single_match', product }` quando há exatamente 1 produto filtrado pelo nome; retorna `{ status: 'none' }` caso contrário.
2. **[Review Focus #3]** `clampCartQuantity(9, 3)` retorna `3`; `clampCartQuantity(0, 5)` retorna `0`; `clampCartQuantity(-2, 5)` retorna `0`.
3. `calculateChange(35.5, '50')` retorna `{ received: 50, change: 14.5, isSufficient: true, isBlank: false }`; `calculateChange(35.5, '20')` retorna `{ isSufficient: false }`; `calculateChange(35.5, '')` retorna `{ isBlank: true, isSufficient: true, change: 0 }`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/pos.test.js` (em `deposito-frontend/`)
Expected: FAIL com `Cannot find module '../src/utils/pos.js'`.

- [ ] **Step 3: Implement `src/utils/pos.js` e redesign completo de `src/pages/PDV.jsx`**

- `src/utils/pos.js`: implementar helpers puros acima.
- `src/pages/PDV.jsx`:
  - Layout 2 colunas (`lg:grid-cols-[1.45fr_1fr]`), zero inline styles, zero `alert()`/`window.confirm()`.
  - Busca + leitor USB de código de barras com atalhos de teclado `/` ou `F2` para foco e `Enter` usando `resolveBarcodeScan`; toast em caso de sem estoque ou não encontrado.
  - Pills de categoria (`Todas` + categorias dos produtos) + grid responsivo de cards de produto com badge de estoque e indicador de quantidade no carrinho.
  - Carrinho com `−` / input numérico / `+` e atalhos `+6` / `+12` (todos passando por `clampCartQuantity`), botão `Limpar` e total `tabular-nums`.
  - Abas segmentadas: `Venda Direta` (4 botões de pagamento + bloco de Troco com atalhos `Exato`, `R$ 20`, `R$ 50`, `R$ 100` quando `Dinheiro`) | `Nova Comanda` (`Nome do Cliente / Mesa`) | `Lançar em Comanda` (seletor de comandas abertas).
  - Atalho `F9` para finalizar (bloqueado durante `isSubmitting` ou se Dinheiro insuficiente).
  - Ao finalizar venda direta ou fechar comanda, abre `ReceiptModal` com o comprovante recém-retornado pelo servidor.
  - Painel de Comandas Abertas com `Detalhes` (incluindo impressão de extrato parcial), `Pagar` (com 1-clique + troco se Dinheiro) e `Cancelar` (via `ConfirmDialog`).

- [ ] **Step 4: Run tests and verify build**

Run: `npm test && npm run build` (em `deposito-frontend/`)
Expected: PASS nos testes e build limpo.

- [ ] **Step 5: Commit**

```bash
git add deposito-frontend/src/utils/pos.js deposito-frontend/src/pages/PDV.jsx deposito-frontend/test/pos.test.js
git commit -m "feat(frontend): redesign counter PDV with barcode scan, packs, change calculator and receipts"
```

---

### Task 7: Inventory & Purchase Entries (`Estoque.jsx`)

**Files:**
- Create: `deposito-frontend/src/utils/estoque.js`
- Modify: `deposito-frontend/src/pages/Estoque.jsx:1-200`
- Test: `deposito-frontend/test/estoque.test.js`

**Interfaces:**
- Consumes: `api` (`/products`, `/products?includeInactive=true`, `/stock-entries`), `Modal`, `ConfirmDialog`, `useToast`, `formatCurrency`, `formatDateTime`, `formatMargin`, `DEFAULT_CATEGORIES` (Tasks 2 e 4).
- Produces:
  - `computeInventoryStats(products) -> { activeCount, lowStockCount, outOfStockCount, totalCostValue, totalSellValue }`
  - `filterProducts(products, { search, category, status }) -> Product[]`
  - `shouldInterceptBarcodeEnter(eventKey) -> boolean`
  - Página `Estoque` com Catálogo + Histórico de Compras + Entrada de Compra + Arquivados/Reativar.

- [ ] **Step 1: Write the failing tests**

Criar `deposito-frontend/test/estoque.test.js` cobrindo:
1. `computeInventoryStats` calcula corretamente contagem de ativos, estoque baixo (`> 0 && <= min_stock_limit`), esgotados (`<= 0`), valor total a custo e a venda ignorando arquivados (`active === false`).
2. `filterProducts` busca por nome ou `barcode`, filtra por `category` e pelos status `'ativos'`, `'baixo'`, `'esgotado'`, `'arquivados'`.
3. **[Review Focus #1]** `shouldInterceptBarcodeEnter('Enter')` retorna `true` e `shouldInterceptBarcodeEnter('Tab')` retorna `false`, garantindo que o handler do campo `barcode` no modal impeça o submit acidental do leitor USB e transfira foco ao próximo campo.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/estoque.test.js` (em `deposito-frontend/`)
Expected: FAIL com `Cannot find module '../src/utils/estoque.js'`.

- [ ] **Step 3: Implement `src/utils/estoque.js` e redesign completo de `src/pages/Estoque.jsx`**

- `src/utils/estoque.js`: implementar helpers puros acima.
- `src/pages/Estoque.jsx`:
  - Cabeçalho com botões `+ Entrada de Compra` e `+ Novo Produto`.
  - 4 KPIs clicáveis (Ativos, Estoque Baixo, Esgotados, Valor em Estoque).
  - Sub-abas `Catálogo de Produtos` e `Histórico de Compras (Entradas)` (carregando `GET /stock-entries`).
  - Filtros de busca (nome/barcode), categoria e status (`Ativos`, `Estoque Baixo`, `Esgotado`, `Arquivados` — recarregando com `?includeInactive=true` quando necessário).
  - Tabela responsiva (cards no mobile) com Margem `%`, badge de estoque e ações `+ Entrada`, `Editar`, `Arquivar` (`ConfirmDialog`) ou `Reativar` (`PUT /products/:id` com `active: true`, exibindo toast claro caso haja conflito `409`).
  - Modal Cadastrar/Editar Produto com `<label htmlFor>` em todos os campos, interceptação de `Enter` no campo `barcode` movendo foco para `category`, datalist/select de categorias e cálculo ao vivo de lucro unitário + margem `%` (alerta visual se venda < custo).
  - Modal Entrada de Compra (`POST /stock-entries`) com produto, quantidade, custo unitário pré-preenchido, checkbox `Atualizar preço de custo do produto`, fornecedor, observação e prévia do novo estoque + valor total da compra.

- [ ] **Step 4: Run tests and verify build**

Run: `npm test && npm run build` (em `deposito-frontend/`)
Expected: PASS nos testes e build limpo.

- [ ] **Step 5: Commit**

```bash
git add deposito-frontend/src/utils/estoque.js deposito-frontend/src/pages/Estoque.jsx deposito-frontend/test/estoque.test.js
git commit -m "feat(frontend): redesign Estoque with barcode, categories, purchase entries and archive/reactivate"
```

---

### Task 8: Financial Dashboard (`Dashboard.jsx`) with Recharts, Period Filter & Receipt Reprints

**Files:**
- Create: `deposito-frontend/src/utils/dashboard.js`
- Modify: `deposito-frontend/src/pages/Dashboard.jsx:1-293`
- Test: `deposito-frontend/test/dashboard.test.js`

**Interfaces:**
- Consumes: `api` (`GET /sales?startDate=&endDate=`), `Modal`, `ReceiptModal`, `useToast`, `formatCurrency`, `formatDateTime`, `PAYMENT_METHODS`, `recharts` (Tasks 3–5).
- Produces:
  - `getPeriodDateRange(period, now?) -> { startDate?: string, endDate?: string }` para `'hoje' | 'semana' | 'mes' | 'tudo'`.
  - `computeDashboardMetrics(sales) -> { revenue, cost, profit, marginPercent, ticketAvg, salesCount, byPayment, topProducts }`.
  - Página `Dashboard` completa com KPIs na tela, 2 gráficos `recharts`, tabela filtrável e reimpressão de cupom.

- [ ] **Step 1: Write the failing tests**

Criar `deposito-frontend/test/dashboard.test.js` cobrindo:
1. `getPeriodDateRange('hoje', fixedDate)` retorna início do dia local em ISO; `'tudo'` retorna `{}` (sem datas).
2. `computeDashboardMetrics(sampleSales)` calcula `revenue`, `cost` (usando `item.cost_price` histórico), `profit`, `marginPercent`, `ticketAvg`, `byPayment` (todos os 4 métodos presentes mesmo zerados) e `topProducts` ordenado decrescente limitado a 8 itens.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/dashboard.test.js` (em `deposito-frontend/`)
Expected: FAIL com `Cannot find module '../src/utils/dashboard.js'`.

- [ ] **Step 3: Implement `src/utils/dashboard.js` e redesign completo de `src/pages/Dashboard.jsx`**

- `src/utils/dashboard.js`: implementar `getPeriodDateRange` e `computeDashboardMetrics`.
- `src/pages/Dashboard.jsx`:
  - Seletor global de período (`Hoje` | `Semana` | `Mês` | `Tudo`) disparando `GET /sales` com `startDate`/`endDate` (skeleton loading durante fetch).
  - 4 KPI cards direto na tela: Faturamento Bruto (+ nº de vendas), Custo dos Produtos, Lucro Bruto (+ badge Margem `%`), Ticket Médio.
  - 2 cards com gráficos responsivos (`ResponsiveContainer` + `BarChart` do `recharts`):
    1. **Faturamento por Forma de Pagamento** + tabela/lista de valores exatos em `R$` (acessível, sem depender só de cor).
    2. **Top 8 Produtos Mais Vendidos** (barras horizontais ordenadas decrescentemente).
  - Seção **Histórico de Vendas Fechadas** (do período selecionado) com busca por `#ID`/cliente e filtro por forma de pagamento; tabela limpa com `Detalhes / Cupom`.
  - Modal de detalhes da venda exibindo itens, pagamento, recebido/troco (quando persistidos) e botão **Imprimir Cupom** abrindo `ReceiptModal`.

- [ ] **Step 4: Run full verification across frontend and backend**

Run:
- `npm test` em `deposito-backend/`
- `npm test && npm run lint && npm run build` em `deposito-frontend/`
- Verificar ausência de `alert(` e `window.confirm(` em `deposito-frontend/src/`

Expected: 100% PASS em testes de backend e frontend, lint limpo, `vite build` limpo e zero ocorrências de `alert(`/`window.confirm(`.

- [ ] **Step 5: Commit**

```bash
git add deposito-frontend/src/utils/dashboard.js deposito-frontend/src/pages/Dashboard.jsx deposito-frontend/test/dashboard.test.js
git commit -m "feat(frontend): redesign financial Dashboard with period filter, charts and receipt reprints"
```
