const express = require('express');
const cors = require('cors');
const routes = require('./routes');
const { runMigrations } = require('./migrations');
require('dotenv').config();

const app = express();

app.use(cors());
app.use(express.json());
app.use(routes);

const PORT = process.env.PORT || 3333;

async function startServer() {
  try {
    await runMigrations();
    console.log('Migrações verificadas/aplicadas com sucesso.');
    app.listen(PORT, () => {
      console.log(`Servidor rodando na porta ${PORT}`);
    });
  } catch (error) {
    console.error('Falha ao inicializar banco de dados/migrações:', error);
    process.exit(1);
  }
}

if (require.main === module) {
  startServer();
}

module.exports = { app, startServer };