const { Router } = require('express');
const ProductController = require('./controllers/ProductController');
const SaleController = require('./controllers/SaleController');
const AuthController = require('./controllers/AuthController');
const StockEntryController = require('./controllers/StockEntryController');
const authMiddleware = require('./middlewares/auth');

const routes = Router();

// Rotas públicas (/register só é aberto quando ainda não existe usuário cadastrado)
routes.post('/register', AuthController.register);
routes.post('/login', AuthController.login);

// Rotas protegidas por JWT
routes.use(authMiddleware);

routes.get('/me', AuthController.me);

// Estoque e Compras
routes.get('/products', ProductController.index);
routes.post('/products', ProductController.store);
routes.put('/products/:id', ProductController.update);
routes.delete('/products/:id', ProductController.delete);

routes.get('/stock-entries', StockEntryController.index);
routes.post('/stock-entries', StockEntryController.store);

// Vendas e Dashboard Financeiro
routes.get('/sales', SaleController.index);
routes.post('/sales', SaleController.store);

// Comandas
routes.get('/tabs', SaleController.getOpenTabs);
routes.post('/tabs/:id/add', SaleController.addItemsToTab);
routes.put('/tabs/:id/close', SaleController.closeTab);
routes.put('/tabs/:id/cancel', SaleController.cancelTab);

module.exports = routes;