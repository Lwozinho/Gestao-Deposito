const db = require('../db');

function isBlankOrBool(value) {
  return (
    value === null ||
    value === undefined ||
    typeof value === 'boolean' ||
    (typeof value === 'string' && value.trim() === '')
  );
}

function parseNonNegativeNumber(value) {
  if (isBlankOrBool(value)) return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return null;
  return num;
}

function parseNonNegativeInt(value) {
  if (isBlankOrBool(value)) return null;
  const num = Number(value);
  if (!Number.isInteger(num) || num < 0) return null;
  return num;
}

function parsePositiveIntId(value) {
  if (isBlankOrBool(value)) return null;
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

function normalizeBarcode(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeCategory(value) {
  if (typeof value !== 'string') return 'Geral';
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : 'Geral';
}

module.exports = {
  async index(req, res) {
    const includeInactive = req.query?.includeInactive === 'true';
    const barcode = normalizeBarcode(req.query?.barcode);

    try {
      const conditions = [];
      const params = [];

      if (!includeInactive) {
        conditions.push('active = TRUE');
      }

      if (barcode) {
        params.push(barcode);
        conditions.push(`barcode = $${params.length}`);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const result = await db.query(
        `SELECT * FROM products ${whereClause} ORDER BY name ASC`,
        params
      );
      return res.json(result.rows);
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'Erro ao buscar produtos.' });
    }
  },

  async store(req, res) {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const barcode = normalizeBarcode(req.body?.barcode);
    const category = normalizeCategory(req.body?.category);
    const cost_price = parseNonNegativeNumber(req.body?.cost_price);
    const sell_price = parseNonNegativeNumber(req.body?.sell_price);
    const stock_quantity = parseNonNegativeInt(req.body?.stock_quantity ?? 0);
    const min_stock_limit = parseNonNegativeInt(req.body?.min_stock_limit ?? 5);

    if (!name) {
      return res.status(400).json({ error: 'Informe o nome do produto.' });
    }
    if (cost_price === null || sell_price === null || stock_quantity === null || min_stock_limit === null) {
      return res.status(400).json({
        error: 'Preços e quantidades de estoque devem ser valores numéricos não negativos.',
      });
    }

    try {
      const checkName = await db.query(
        'SELECT id FROM products WHERE LOWER(name) = LOWER($1) AND active = TRUE',
        [name]
      );
      if (checkName.rows.length > 0) {
        return res.status(400).json({ error: 'Já existe um produto ativo com este nome.' });
      }

      if (barcode) {
        const checkBarcode = await db.query(
          'SELECT id FROM products WHERE barcode = $1 AND active = TRUE',
          [barcode]
        );
        if (checkBarcode.rows.length > 0) {
          return res.status(400).json({ error: 'Código de barras já cadastrado em outro produto ativo.' });
        }
      }

      const result = await db.query(
        `INSERT INTO products
         (name, barcode, category, cost_price, sell_price, stock_quantity, min_stock_limit, active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)
         RETURNING *`,
        [name, barcode, category, cost_price, sell_price, stock_quantity, min_stock_limit]
      );

      return res.status(201).json(result.rows[0]);
    } catch (error) {
      console.error(error);
      if (error.code === '23505') {
        return res.status(409).json({ error: 'Código de barras já cadastrado em outro produto ativo.' });
      }
      return res.status(500).json({ error: 'Erro ao cadastrar produto.' });
    }
  },

  async update(req, res) {
    const id = parsePositiveIntId(req.params?.id);
    if (id === null) {
      return res.status(400).json({ error: 'ID de produto inválido.' });
    }

    try {
      const existingResult = await db.query('SELECT * FROM products WHERE id = $1', [id]);
      if (existingResult.rows.length === 0) {
        return res.status(404).json({ error: 'Produto não encontrado.' });
      }
      const existing = existingResult.rows[0];

      const name =
        req.body?.name !== undefined
          ? typeof req.body.name === 'string'
            ? req.body.name.trim()
            : ''
          : existing.name;
      const barcode =
        req.body?.barcode !== undefined ? normalizeBarcode(req.body.barcode) : existing.barcode;
      const category =
        req.body?.category !== undefined ? normalizeCategory(req.body.category) : existing.category || 'Geral';
      const cost_price =
        req.body?.cost_price !== undefined
          ? parseNonNegativeNumber(req.body.cost_price)
          : parseNonNegativeNumber(existing.cost_price);
      const sell_price =
        req.body?.sell_price !== undefined
          ? parseNonNegativeNumber(req.body.sell_price)
          : parseNonNegativeNumber(existing.sell_price);
      const stock_quantity =
        req.body?.stock_quantity !== undefined
          ? parseNonNegativeInt(req.body.stock_quantity)
          : parseNonNegativeInt(existing.stock_quantity);
      const min_stock_limit =
        req.body?.min_stock_limit !== undefined
          ? parseNonNegativeInt(req.body.min_stock_limit)
          : parseNonNegativeInt(existing.min_stock_limit);
      const active = req.body?.active !== undefined ? Boolean(req.body.active) : existing.active !== false;

      if (!name) {
        return res.status(400).json({ error: 'Informe o nome do produto.' });
      }
      if (cost_price === null || sell_price === null || stock_quantity === null || min_stock_limit === null) {
        return res.status(400).json({
          error: 'Preços e quantidades de estoque devem ser valores numéricos não negativos.',
        });
      }

      if (active) {
        const dupName = await db.query(
          'SELECT id FROM products WHERE LOWER(name) = LOWER($1) AND active = TRUE AND id <> $2',
          [name, id]
        );
        if (dupName.rows.length > 0) {
          return res.status(409).json({
            error: 'Já existe outro produto ativo com este nome.',
          });
        }

        if (barcode) {
          const dupBarcode = await db.query(
            'SELECT id, name FROM products WHERE barcode = $1 AND active = TRUE AND id <> $2',
            [barcode, id]
          );
          if (dupBarcode.rows.length > 0) {
            return res.status(409).json({
              error: `Código de barras já está em uso pelo produto ativo "${dupBarcode.rows[0].name}". Edite o código antes de salvar/reativar.`,
            });
          }
        }
      }

      const result = await db.query(
        `UPDATE products
         SET name = $1, barcode = $2, category = $3, cost_price = $4, sell_price = $5,
             stock_quantity = $6, min_stock_limit = $7, active = $8
         WHERE id = $9
         RETURNING *`,
        [name, barcode, category, cost_price, sell_price, stock_quantity, min_stock_limit, active, id]
      );

      return res.json(result.rows[0]);
    } catch (error) {
      console.error(error);
      if (error.code === '23505') {
        return res.status(409).json({ error: 'Código de barras já cadastrado em outro produto ativo.' });
      }
      return res.status(500).json({ error: 'Erro ao atualizar produto.' });
    }
  },

  async delete(req, res) {
    const id = parsePositiveIntId(req.params?.id);
    if (id === null) {
      return res.status(400).json({ error: 'ID de produto inválido.' });
    }

    try {
      const result = await db.query(
        'UPDATE products SET active = FALSE WHERE id = $1 RETURNING id',
        [id]
      );

      if (result.rowCount === 0) {
        return res.status(404).json({ error: 'Produto não encontrado.' });
      }

      return res.status(204).send();
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'Erro ao arquivar produto.' });
    }
  },
};