const db = require('../db');

function isBlankOrBool(value) {
  return (
    value === null ||
    value === undefined ||
    typeof value === 'boolean' ||
    (typeof value === 'string' && value.trim() === '')
  );
}

function parsePositiveInt(value) {
  if (isBlankOrBool(value)) return null;
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

function parseNonNegativeNumber(value) {
  if (isBlankOrBool(value)) return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return null;
  return num;
}

function isValidDateString(value) {
  return typeof value === 'string' && value.trim() !== '' && !Number.isNaN(Date.parse(value));
}

module.exports = {
  async index(req, res) {
    const { product_id, startDate, endDate } = req.query || {};

    try {
      const conditions = [];
      const params = [];

      if (product_id !== undefined && product_id !== '') {
        const parsedProductId = parsePositiveInt(product_id);
        if (parsedProductId === null) {
          return res.status(400).json({ error: 'Parâmetro product_id inválido.' });
        }
        params.push(parsedProductId);
        conditions.push(`se.product_id = $${params.length}`);
      }
      if (startDate !== undefined && startDate !== '') {
        if (!isValidDateString(startDate)) {
          return res.status(400).json({ error: 'Parâmetro startDate inválido.' });
        }
        params.push(startDate);
        conditions.push(`se.created_at >= $${params.length}`);
      }
      if (endDate !== undefined && endDate !== '') {
        if (!isValidDateString(endDate)) {
          return res.status(400).json({ error: 'Parâmetro endDate inválido.' });
        }
        params.push(endDate);
        conditions.push(`se.created_at <= $${params.length}`);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const result = await db.query(
        `SELECT se.id, se.product_id, p.name AS product_name, p.barcode AS product_barcode,
                se.quantity, se.unit_cost, se.supplier, se.notes, se.created_at,
                u.name AS user_name
         FROM stock_entries se
         JOIN products p ON p.id = se.product_id
         LEFT JOIN users u ON u.id = se.user_id
         ${whereClause}
         ORDER BY se.created_at DESC
         LIMIT 200`,
        params
      );

      return res.json(result.rows);
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'Erro ao buscar histórico de compras.' });
    }
  },

  async store(req, res) {
    const product_id = parsePositiveInt(req.body?.product_id);
    const quantity = parsePositiveInt(req.body?.quantity);
    const unit_cost = parseNonNegativeNumber(req.body?.unit_cost);
    const supplier = typeof req.body?.supplier === 'string' ? req.body.supplier.trim() || null : null;
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() || null : null;
    const update_cost_price = req.body?.update_cost_price !== false;

    if (product_id === null) {
      return res.status(400).json({ error: 'Selecione um produto válido.' });
    }
    if (quantity === null) {
      return res.status(400).json({ error: 'A quantidade da entrada deve ser um número inteiro maior que zero.' });
    }
    if (unit_cost === null) {
      return res.status(400).json({ error: 'Informe um preço de custo válido.' });
    }

    const client = await db.getClient();
    try {
      await client.query('BEGIN');

      const productResult = await client.query(
        'SELECT id, name, stock_quantity, cost_price, active FROM products WHERE id = $1 FOR UPDATE',
        [product_id]
      );

      if (productResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Produto não encontrado.' });
      }

      const entryResult = await client.query(
        `INSERT INTO stock_entries (product_id, quantity, unit_cost, supplier, notes, user_id)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [product_id, quantity, unit_cost, supplier, notes, req.userId || null]
      );

      const updatedProductResult = update_cost_price
        ? await client.query(
            `UPDATE products
             SET stock_quantity = stock_quantity + $1, cost_price = $2
             WHERE id = $3
             RETURNING *`,
            [quantity, unit_cost, product_id]
          )
        : await client.query(
            `UPDATE products
             SET stock_quantity = stock_quantity + $1
             WHERE id = $2
             RETURNING *`,
            [quantity, product_id]
          );

      await client.query('COMMIT');

      return res.status(201).json({
        entry: entryResult.rows[0],
        product: updatedProductResult.rows[0],
      });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error(error);
      return res.status(500).json({ error: 'Erro ao registrar entrada de compra.' });
    } finally {
      client.release();
    }
  },
};
