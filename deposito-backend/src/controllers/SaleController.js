const db = require('../db');

const ALLOWED_PAYMENT_METHODS = ['Pix', 'Dinheiro', 'Débito', 'Crédito'];

function roundMoney(value) {
  return Math.round(Number(value) * 100) / 100;
}

function parsePositiveIntId(value) {
  if (
    value === null ||
    value === undefined ||
    typeof value === 'boolean' ||
    (typeof value === 'string' && value.trim() === '')
  ) {
    return null;
  }
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function isValidDateString(value) {
  return typeof value === 'string' && value.trim() !== '' && !Number.isNaN(Date.parse(value));
}

function normalizeItems(rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { error: 'Informe ao menos um item.' };
  }

  const aggregated = new Map();
  for (const item of rawItems) {
    const productId = parsePositiveIntId(item?.product_id);
    const quantity = parsePositiveIntId(item?.quantity);

    if (productId === null) {
      return { error: 'Produto inválido na lista de itens.' };
    }
    if (quantity === null) {
      return { error: 'A quantidade de cada item deve ser um número inteiro maior que zero.' };
    }

    aggregated.set(productId, (aggregated.get(productId) || 0) + quantity);
  }

  const sorted = Array.from(aggregated.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([product_id, quantity]) => ({ product_id, quantity }));

  return { items: sorted };
}

function validatePaymentAndChange(paymentMethod, totalAmount, rawAmountReceived) {
  const method = paymentMethod || 'Dinheiro';
  if (!ALLOWED_PAYMENT_METHODS.includes(method)) {
    return { error: 'Forma de pagamento inválida.' };
  }

  if (method !== 'Dinheiro' || rawAmountReceived === undefined || rawAmountReceived === null || rawAmountReceived === '') {
    return { paymentMethod: method, amountReceived: null, changeAmount: null };
  }

  const received = Number(rawAmountReceived);
  if (!Number.isFinite(received) || received < 0) {
    return { error: 'Valor recebido inválido.' };
  }

  const roundedTotal = roundMoney(totalAmount);
  const roundedReceived = roundMoney(received);
  if (roundedReceived < roundedTotal) {
    return { error: 'O valor recebido em dinheiro é menor que o total da venda.' };
  }

  return {
    paymentMethod: method,
    amountReceived: roundedReceived,
    changeAmount: roundMoney(roundedReceived - roundedTotal),
  };
}

async function lockAndPriceItems(client, items) {
  const pricedItems = [];
  let totalAmount = 0;

  for (const item of items) {
    const prodRes = await client.query(
      'SELECT id, name, sell_price, cost_price, stock_quantity, active FROM products WHERE id = $1 FOR UPDATE',
      [item.product_id]
    );

    if (prodRes.rows.length === 0) {
      return { status: 404, error: `Produto #${item.product_id} não encontrado.` };
    }

    const product = prodRes.rows[0];
    if (product.active === false) {
      return { status: 400, error: `Produto "${product.name}" está arquivado e não pode ser vendido.` };
    }
    if (Number(product.stock_quantity) < item.quantity) {
      return {
        status: 409,
        error: `Estoque insuficiente para "${product.name}" (disponível: ${product.stock_quantity}).`,
      };
    }

    const unitPrice = roundMoney(product.sell_price);
    const unitCost = roundMoney(product.cost_price);
    totalAmount = roundMoney(totalAmount + unitPrice * item.quantity);

    pricedItems.push({
      product_id: product.id,
      name: product.name,
      quantity: item.quantity,
      unit_price: unitPrice,
      unit_cost: unitCost,
    });
  }

  return { pricedItems, totalAmount };
}

module.exports = {
  async index(req, res) {
    const { startDate, endDate, payment_method } = req.query || {};

    try {
      const conditions = ["s.status = 'fechada'"];
      const params = [];

      if (startDate !== undefined && startDate !== '') {
        if (!isValidDateString(startDate)) {
          return res.status(400).json({ error: 'Parâmetro startDate inválido.' });
        }
        params.push(startDate);
        conditions.push(`COALESCE(s.closed_at, s.created_at) >= $${params.length}`);
      }
      if (endDate !== undefined && endDate !== '') {
        if (!isValidDateString(endDate)) {
          return res.status(400).json({ error: 'Parâmetro endDate inválido.' });
        }
        params.push(endDate);
        conditions.push(`COALESCE(s.closed_at, s.created_at) <= $${params.length}`);
      }
      if (payment_method && ALLOWED_PAYMENT_METHODS.includes(payment_method)) {
        params.push(payment_method);
        conditions.push(`s.payment_method = $${params.length}`);
      }

      const result = await db.query(
        `SELECT s.id,
                s.total_amount,
                s.payment_method,
                s.status,
                s.customer_name,
                s.created_at,
                s.closed_at,
                COALESCE(s.closed_at, s.created_at) AS effective_date,
                s.amount_received,
                s.change_amount,
                COALESCE(
                  json_agg(
                    json_build_object(
                      'product_id', si.product_id,
                      'quantity', si.quantity,
                      'unit_price', si.unit_price,
                      'name', p.name,
                      'cost_price', COALESCE(si.unit_cost, p.cost_price)
                    ) ORDER BY si.id ASC
                  ) FILTER (WHERE si.id IS NOT NULL),
                  '[]'::json
                ) AS items
         FROM sales s
         LEFT JOIN sale_items si ON si.sale_id = s.id
         LEFT JOIN products p ON p.id = si.product_id
         WHERE ${conditions.join(' AND ')}
         GROUP BY s.id
         ORDER BY COALESCE(s.closed_at, s.created_at) DESC`,
        params
      );

      return res.json(result.rows);
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'Erro ao buscar o histórico de vendas.' });
    }
  },

  async getOpenTabs(req, res) {
    try {
      const result = await db.query(
        `SELECT s.id,
                s.total_amount,
                s.payment_method,
                s.status,
                s.customer_name,
                s.created_at,
                COALESCE(
                  json_agg(
                    json_build_object(
                      'product_id', si.product_id,
                      'quantity', si.quantity,
                      'unit_price', si.unit_price,
                      'name', p.name
                    ) ORDER BY si.id ASC
                  ) FILTER (WHERE si.id IS NOT NULL),
                  '[]'::json
                ) AS items
         FROM sales s
         LEFT JOIN sale_items si ON si.sale_id = s.id
         LEFT JOIN products p ON p.id = si.product_id
         WHERE s.status = 'aberta'
         GROUP BY s.id
         ORDER BY s.created_at DESC`
      );

      return res.json(result.rows);
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'Erro ao buscar comandas abertas.' });
    }
  },

  async store(req, res) {
    const finalStatus = req.body?.status === 'aberta' ? 'aberta' : 'fechada';
    const customerName =
      typeof req.body?.customer_name === 'string' ? req.body.customer_name.trim() || null : null;

    if (finalStatus === 'aberta' && !customerName) {
      return res.status(400).json({ error: 'Informe o nome do cliente ou mesa para abrir uma comanda.' });
    }

    const parsed = normalizeItems(req.body?.items);
    if (parsed.error) {
      return res.status(400).json({ error: parsed.error });
    }

    const client = await db.getClient();
    try {
      await client.query('BEGIN');

      const priced = await lockAndPriceItems(client, parsed.items);
      if (priced.error) {
        await client.query('ROLLBACK');
        return res.status(priced.status).json({ error: priced.error });
      }

      let finalPayment = null;
      let amountReceived = null;
      let changeAmount = null;

      if (finalStatus === 'fechada') {
        const paymentCheck = validatePaymentAndChange(
          req.body?.payment_method,
          priced.totalAmount,
          req.body?.amount_received
        );
        if (paymentCheck.error) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: paymentCheck.error });
        }
        finalPayment = paymentCheck.paymentMethod;
        amountReceived = paymentCheck.amountReceived;
        changeAmount = paymentCheck.changeAmount;
      }

      // Evita reutilizar $3 em CASE WHEN (no PostgreSQL gera erro 42P08 entre varchar e text)
      const closedAtExpression = finalStatus === 'fechada' ? 'CURRENT_TIMESTAMP' : 'NULL';
      const saleResult = await client.query(
        `INSERT INTO sales (total_amount, payment_method, status, customer_name, amount_received, change_amount, closed_at)
         VALUES ($1, $2, $3, $4, $5, $6, ${closedAtExpression})
         RETURNING *`,
        [priced.totalAmount, finalPayment, finalStatus, customerName, amountReceived, changeAmount]
      );
      const sale = saleResult.rows[0];

      for (const item of priced.pricedItems) {
        await client.query(
          `INSERT INTO sale_items (sale_id, product_id, quantity, unit_price, unit_cost)
           VALUES ($1, $2, $3, $4, $5)`,
          [sale.id, item.product_id, item.quantity, item.unit_price, item.unit_cost]
        );
        await client.query(
          'UPDATE products SET stock_quantity = stock_quantity - $1 WHERE id = $2',
          [item.quantity, item.product_id]
        );
      }

      await client.query('COMMIT');

      return res.status(201).json({
        message: finalStatus === 'aberta' ? 'Comanda aberta com sucesso!' : 'Venda registrada com sucesso!',
        sale: { ...sale, items: priced.pricedItems },
      });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error(error);
      return res.status(500).json({ error: 'Erro ao processar operação.' });
    } finally {
      client.release();
    }
  },

  async addItemsToTab(req, res) {
    const id = parsePositiveIntId(req.params?.id);
    if (id === null) {
      return res.status(400).json({ error: 'ID de comanda inválido.' });
    }
    const parsed = normalizeItems(req.body?.items_to_add);
    if (parsed.error) {
      return res.status(400).json({ error: parsed.error });
    }

    const client = await db.getClient();
    try {
      await client.query('BEGIN');

      const tabCheck = await client.query('SELECT * FROM sales WHERE id = $1 FOR UPDATE', [id]);
      if (tabCheck.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Comanda não encontrada.' });
      }
      if (tabCheck.rows[0].status !== 'aberta') {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'Esta comanda não está mais aberta.' });
      }

      const priced = await lockAndPriceItems(client, parsed.items);
      if (priced.error) {
        await client.query('ROLLBACK');
        return res.status(priced.status).json({ error: priced.error });
      }

      for (const item of priced.pricedItems) {
        await client.query(
          `INSERT INTO sale_items (sale_id, product_id, quantity, unit_price, unit_cost)
           VALUES ($1, $2, $3, $4, $5)`,
          [id, item.product_id, item.quantity, item.unit_price, item.unit_cost]
        );
        await client.query(
          'UPDATE products SET stock_quantity = stock_quantity - $1 WHERE id = $2',
          [item.quantity, item.product_id]
        );
      }

      const updatedTab = await client.query(
        'UPDATE sales SET total_amount = total_amount + $1 WHERE id = $2 RETURNING *',
        [priced.totalAmount, id]
      );

      await client.query('COMMIT');

      return res.json({
        message: 'Itens adicionados à comanda!',
        tab: updatedTab.rows[0],
      });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error(error);
      return res.status(500).json({ error: 'Erro ao adicionar itens à comanda.' });
    } finally {
      client.release();
    }
  },

  async closeTab(req, res) {
    const id = parsePositiveIntId(req.params?.id);
    if (id === null) {
      return res.status(400).json({ error: 'ID de comanda inválido.' });
    }

    const client = await db.getClient();
    try {
      await client.query('BEGIN');

      const tabCheck = await client.query('SELECT * FROM sales WHERE id = $1 FOR UPDATE', [id]);
      if (tabCheck.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Comanda não encontrada.' });
      }
      if (tabCheck.rows[0].status !== 'aberta') {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'Comanda já foi fechada ou cancelada.' });
      }

      const tab = tabCheck.rows[0];
      const paymentCheck = validatePaymentAndChange(
        req.body?.payment_method,
        tab.total_amount,
        req.body?.amount_received
      );
      if (paymentCheck.error) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: paymentCheck.error });
      }

      const updated = await client.query(
        `UPDATE sales
         SET status = 'fechada',
             payment_method = $1,
             amount_received = $2,
             change_amount = $3,
             closed_at = CURRENT_TIMESTAMP
         WHERE id = $4 AND status = 'aberta'
         RETURNING *`,
        [paymentCheck.paymentMethod, paymentCheck.amountReceived, paymentCheck.changeAmount, id]
      );

      const itemsRes = await client.query(
        `SELECT si.product_id, si.quantity, si.unit_price, p.name
         FROM sale_items si
         JOIN products p ON p.id = si.product_id
         WHERE si.sale_id = $1
         ORDER BY si.id ASC`,
        [id]
      );

      await client.query('COMMIT');

      return res.json({
        message: 'Comanda fechada com sucesso!',
        tab: { ...updated.rows[0], items: itemsRes.rows },
      });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error(error);
      return res.status(500).json({ error: 'Erro ao fechar comanda.' });
    } finally {
      client.release();
    }
  },

  async cancelTab(req, res) {
    const id = parsePositiveIntId(req.params?.id);
    if (id === null) {
      return res.status(400).json({ error: 'ID de comanda inválido.' });
    }

    const client = await db.getClient();
    try {
      await client.query('BEGIN');

      const tabCheck = await client.query('SELECT * FROM sales WHERE id = $1 FOR UPDATE', [id]);
      if (tabCheck.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Comanda não encontrada.' });
      }
      if (tabCheck.rows[0].status !== 'aberta') {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'Esta comanda já foi fechada ou cancelada.' });
      }

      const itemsResult = await client.query(
        'SELECT product_id, quantity FROM sale_items WHERE sale_id = $1 ORDER BY product_id ASC',
        [id]
      );

      for (const item of itemsResult.rows) {
        await client.query(
          'UPDATE products SET stock_quantity = stock_quantity + $1 WHERE id = $2',
          [item.quantity, item.product_id]
        );
      }

      const result = await client.query(
        "UPDATE sales SET status = 'cancelada' WHERE id = $1 RETURNING *",
        [id]
      );

      await client.query('COMMIT');

      return res.json({
        message: 'Comanda cancelada e estoque devolvido!',
        tab: result.rows[0],
      });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error(error);
      return res.status(500).json({ error: 'Erro ao cancelar comanda.' });
    } finally {
      client.release();
    }
  },
};