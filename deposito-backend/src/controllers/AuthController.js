const db = require('../db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
require('dotenv').config();

function verifyOptionalAuth(req) {
  const authHeader = req.headers?.authorization;
  if (!authHeader) return null;
  const [, token] = authHeader.split(' ');
  if (!token) return null;
  try {
    return jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return null;
  }
}

module.exports = {
  async register(req, res) {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    try {
      const countResult = await db.query('SELECT COUNT(*)::int AS total FROM users');
      const userCount = Number(countResult.rows[0]?.total || 0);

      if (userCount > 0) {
        const decoded = verifyOptionalAuth(req);
        if (!decoded) {
          return res.status(401).json({
            error: 'Acesso negado: é necessário estar autenticado para cadastrar novos operadores.',
          });
        }
      }

      if (!name || !email || password.length < 6) {
        return res.status(400).json({
          error: 'Informe nome, e-mail válido e senha com pelo menos 6 caracteres.',
        });
      }

      const userExists = await db.query('SELECT id FROM users WHERE LOWER(email) = LOWER($1)', [email]);
      if (userExists.rows.length > 0) {
        return res.status(400).json({ error: 'E-mail já cadastrado.' });
      }

      const salt = await bcrypt.genSalt(10);
      const password_hash = await bcrypt.hash(password, salt);

      const result = await db.query(
        'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email',
        [name, email, password_hash]
      );

      return res.status(201).json(result.rows[0]);
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'Erro ao registrar usuário.' });
    }
  },

  async login(req, res) {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      return res.status(400).json({ error: 'Informe e-mail e senha.' });
    }

    try {
      const result = await db.query('SELECT * FROM users WHERE LOWER(email) = LOWER($1)', [email]);
      if (result.rows.length === 0) {
        return res.status(401).json({ error: 'Credenciais inválidas.' });
      }

      const user = result.rows[0];
      const isValidPassword = await bcrypt.compare(password, user.password_hash);
      if (!isValidPassword) {
        return res.status(401).json({ error: 'Credenciais inválidas.' });
      }

      const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET, {
        expiresIn: '1d',
      });

      return res.json({
        user: { id: user.id, name: user.name, email: user.email },
        token,
      });
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'Erro ao fazer login.' });
    }
  },

  async me(req, res) {
    try {
      const result = await db.query('SELECT id, name, email FROM users WHERE id = $1', [req.userId]);
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Usuário não encontrado.' });
      }
      return res.json(result.rows[0]);
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'Erro ao buscar usuário autenticado.' });
    }
  },
};