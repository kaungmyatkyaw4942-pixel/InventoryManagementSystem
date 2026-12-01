import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { db, hashPassword, initDatabase, verifyPassword } from './db.ts';
import { createSession, requireAdmin, requireAuth, type AuthedRequest } from './auth.ts';

initDatabase();

const app = express();
app.use(express.json());

// Auth routes (Login only; no public self-registration)
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body ?? {};
  if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
    res.status(400).json({ error: 'Username and password are required' });
    return;
  }

  const user = db
    .prepare('SELECT id, username, full_name, password_hash, role FROM users WHERE username = ?')
    .get(username.trim()) as
    | { id: number; username: string; full_name: string; password_hash: string; role: 'admin' | 'seller' }
    | undefined;

  if (!user || !verifyPassword(password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid username or password' });
    return;
  }

  const token = createSession(user.id);
  res.json({
    token,
    user: {
      id: user.id,
      username: user.username,
      full_name: user.full_name,
      role: user.role,
    },
  });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
  if (req.token) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(req.token);
  }
  res.json({ ok: true });
});

// Admin-only Account Management (Register + View + Delete)
app.get('/api/admin/users', requireAuth, requireAdmin, (_req, res) => {
  const users = db
    .prepare(
      `SELECT u.id, u.username, u.full_name, u.role, u.created_at,
              c.username AS created_by_username
       FROM users u
       LEFT JOIN users c ON c.id = u.created_by
       ORDER BY u.id ASC`
    )
    .all();
  res.json({ users });
});

app.post('/api/admin/users', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const { username, full_name, password, role } = req.body ?? {};
  if (
    typeof username !== 'string' ||
    typeof full_name !== 'string' ||
    typeof password !== 'string' ||
    !username.trim() ||
    !full_name.trim() ||
    password.length < 4
  ) {
    res.status(400).json({ error: 'Username, full name, and password (min 4 chars) are required' });
    return;
  }

  const validRole = role === 'admin' ? 'admin' : 'seller';
  const cleanUsername = username.trim();

  const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(cleanUsername);
  if (exists) {
    res.status(409).json({ error: 'Username already exists' });
    return;
  }

  const now = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO users (username, full_name, password_hash, role, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(cleanUsername, full_name.trim(), hashPassword(password), validRole, req.user!.id, now);

  const created = db
    .prepare(
      `SELECT u.id, u.username, u.full_name, u.role, u.created_at,
              c.username AS created_by_username
       FROM users u
       LEFT JOIN users c ON c.id = u.created_by
       WHERE u.id = ?`
    )
    .get(Number(result.lastInsertRowid));

  res.status(201).json({ user: created });
});

app.delete('/api/admin/users/:id', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const targetId = Number(req.params.id);
  if (!Number.isInteger(targetId) || targetId <= 0) {
    res.status(400).json({ error: 'Invalid user id' });
    return;
  }

  if (targetId === req.user!.id) {
    res.status(400).json({ error: 'You cannot delete your own active admin account' });
    return;
  }

  const target = db.prepare('SELECT id, role FROM users WHERE id = ?').get(targetId) as
    | { id: number; role: string }
    | undefined;
  if (!target) {
    res.status(404).json({ error: 'Account not found' });
    return;
  }

  db.prepare('DELETE FROM users WHERE id = ?').run(targetId);
  res.json({ ok: true });
});

// Use Case: See Inventory (Input Product) & Add New Product to Inventory
app.get('/api/products', requireAuth, (_req, res) => {
  const products = db
    .prepare(
      `SELECT p.*, u.username AS created_by_username
       FROM products p
       LEFT JOIN users u ON u.id = p.created_by
       ORDER BY p.id DESC`
    )
    .all();
  res.json({ products });
});

app.post('/api/products', requireAuth, (req: AuthedRequest, res) => {
  const { name, sku, category, quantity, investment, sale_price, date } = req.body ?? {};
  const qty = Number(quantity);
  const inv = Number(investment);
  const sp = Number(sale_price);

  if (
    typeof name !== 'string' ||
    !name.trim() ||
    !Number.isInteger(qty) ||
    qty < 0 ||
    !Number.isFinite(inv) ||
    inv < 0 ||
    !Number.isFinite(sp) ||
    sp < 0
  ) {
    res.status(400).json({ error: 'Valid product name, quantity, investment, and sale price are required' });
    return;
  }

  const cleanSku =
    typeof sku === 'string' && sku.trim()
      ? sku.trim().toUpperCase()
      : `SKU-${Date.now().toString(36).toUpperCase()}`;

  const existingSku = db.prepare('SELECT id FROM products WHERE sku = ?').get(cleanSku);
  if (existingSku) {
    res.status(409).json({ error: 'Product SKU already exists' });
    return;
  }

  const unitCost = qty > 0 ? inv / qty : inv;
  const timestamp =
    typeof date === 'string' && date.trim() ? new Date(date).toISOString() : new Date().toISOString();

  db.exec('BEGIN');
  try {
    const insertResult = db
      .prepare(
        `INSERT INTO products (name, sku, category, quantity, investment_unit_cost, total_investment, sale_price, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        name.trim(),
        cleanSku,
        typeof category === 'string' && category.trim() ? category.trim() : 'General',
        qty,
        unitCost,
        inv,
        sp,
        req.user!.id,
        timestamp,
        timestamp
      );

    const productId = Number(insertResult.lastInsertRowid);
    if (qty > 0 || inv > 0) {
      db.prepare(
        `INSERT INTO inventory_movements (product_id, movement_type, quantity, unit_price, total_amount, note, created_by, created_at)
         VALUES (?, 'initial', ?, ?, ?, 'Initial input product', ?, ?)`
      ).run(productId, qty, unitCost, inv, req.user!.id, timestamp);
    }
    db.exec('COMMIT');

    const product = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
    res.status(201).json({ product });
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
});

// Use Case: Sale (includes Home Money & Total)
app.get('/api/sales', requireAuth, (_req, res) => {
  const sales = db
    .prepare(
      `SELECT s.*, p.name AS product_name, p.sku AS product_sku, u.username AS sold_by_username
       FROM sales s
       JOIN products p ON p.id = s.product_id
       LEFT JOIN users u ON u.id = s.sold_by
       ORDER BY s.sale_date DESC, s.id DESC`
    )
    .all();
  res.json({ sales });
});

app.post('/api/sales', requireAuth, (req: AuthedRequest, res) => {
  const { product_id, quantity, sale_price, home_money, note, sale_date } = req.body ?? {};
  const pid = Number(product_id);
  const qty = Number(quantity);
  const sp = Number(sale_price);
  const hm = Number(home_money ?? 0);

  if (
    !Number.isInteger(pid) ||
    pid <= 0 ||
    !Number.isInteger(qty) ||
    qty <= 0 ||
    !Number.isFinite(sp) ||
    sp < 0 ||
    !Number.isFinite(hm) ||
    hm < 0
  ) {
    res.status(400).json({ error: 'Valid product, positive quantity, sale price, and home money are required' });
    return;
  }

  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(pid) as
    | { id: number; quantity: number; name: string }
    | undefined;

  if (!product) {
    res.status(404).json({ error: 'Product not found' });
    return;
  }

  if (product.quantity < qty) {
    res.status(400).json({ error: `Insufficient stock. Available: ${product.quantity}` });
    return;
  }

  const subtotal = qty * sp;
  const total = subtotal - hm;
  const timestamp =
    typeof sale_date === 'string' && sale_date.trim()
      ? new Date(sale_date).toISOString()
      : new Date().toISOString();

  db.exec('BEGIN');
  try {
    const saleRes = db
      .prepare(
        `INSERT INTO sales (product_id, quantity, sale_price, subtotal, home_money, total, note, sold_by, sale_date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        pid,
        qty,
        sp,
        subtotal,
        hm,
        total,
        typeof note === 'string' ? note.trim() : '',
        req.user!.id,
        timestamp
      );

    const saleId = Number(saleRes.lastInsertRowid);

    db.prepare('UPDATE products SET quantity = quantity - ?, updated_at = ? WHERE id = ?').run(
      qty,
      timestamp,
      pid
    );

    db.prepare(
      `INSERT INTO inventory_movements (product_id, movement_type, quantity, unit_price, total_amount, sale_id, note, created_by, created_at)
       VALUES (?, 'sold', ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      pid,
      qty,
      sp,
      subtotal,
      saleId,
      typeof note === 'string' && note.trim() ? note.trim() : 'Sale transaction',
      req.user!.id,
      timestamp
    );

    db.exec('COMMIT');
    const createdSale = db
      .prepare(
        `SELECT s.*, p.name AS product_name, p.sku AS product_sku, u.username AS sold_by_username
         FROM sales s
         JOIN products p ON p.id = s.product_id
         LEFT JOIN users u ON u.id = s.sold_by
         WHERE s.id = ?`
      )
      .get(saleId);
    res.status(201).json({ sale: createdSale });
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
});

// Use Case: update Inventory (extends Added & Sold with Sold Price)
app.get('/api/inventory/movements', requireAuth, (_req, res) => {
  const movements = db
    .prepare(
      `SELECT m.*, p.name AS product_name, p.sku AS product_sku, u.username AS created_by_username
       FROM inventory_movements m
       JOIN products p ON p.id = m.product_id
       LEFT JOIN users u ON u.id = m.created_by
       ORDER BY m.created_at DESC, m.id DESC`
    )
    .all();
  res.json({ movements });
});

app.post('/api/inventory/update', requireAuth, (req: AuthedRequest, res) => {
  const { product_id, action, quantity, unit_price, note, date } = req.body ?? {};
  const pid = Number(product_id);
  const qty = Number(quantity);
  const price = Number(unit_price ?? 0);

  if (
    !Number.isInteger(pid) ||
    pid <= 0 ||
    (action !== 'added' && action !== 'sold') ||
    !Number.isInteger(qty) ||
    qty <= 0 ||
    !Number.isFinite(price) ||
    price < 0
  ) {
    res.status(400).json({ error: 'Valid product, action (added/sold), positive quantity, and price are required' });
    return;
  }

  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(pid) as
    | { id: number; quantity: number; total_investment: number; investment_unit_cost: number }
    | undefined;

  if (!product) {
    res.status(404).json({ error: 'Product not found' });
    return;
  }

  if (action === 'sold' && product.quantity < qty) {
    res.status(400).json({ error: `Insufficient stock to mark sold. Available: ${product.quantity}` });
    return;
  }

  const totalAmount = qty * price;
  const timestamp =
    typeof date === 'string' && date.trim() ? new Date(date).toISOString() : new Date().toISOString();
  const cleanNote = typeof note === 'string' ? note.trim() : '';

  db.exec('BEGIN');
  try {
    if (action === 'added') {
      const newQty = product.quantity + qty;
      const newTotalInvestment = product.total_investment + totalAmount;
      const newUnitCost =
        newQty > 0 ? (product.quantity * product.investment_unit_cost + totalAmount) / newQty : price;

      db.prepare(
        `UPDATE products
         SET quantity = ?, total_investment = ?, investment_unit_cost = ?, updated_at = ?
         WHERE id = ?`
      ).run(newQty, newTotalInvestment, newUnitCost, timestamp, pid);

      db.prepare(
        `INSERT INTO inventory_movements (product_id, movement_type, quantity, unit_price, total_amount, note, created_by, created_at)
         VALUES (?, 'added', ?, ?, ?, ?, ?, ?)`
      ).run(pid, qty, price, totalAmount, cleanNote || 'Stock added', req.user!.id, timestamp);
    } else {
      const saleRes = db
        .prepare(
          `INSERT INTO sales (product_id, quantity, sale_price, subtotal, home_money, total, note, sold_by, sale_date)
           VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?)`
        )
        .run(pid, qty, price, totalAmount, totalAmount, cleanNote || 'Inventory update (Sold)', req.user!.id, timestamp);

      const saleId = Number(saleRes.lastInsertRowid);

      db.prepare('UPDATE products SET quantity = quantity - ?, updated_at = ? WHERE id = ?').run(
        qty,
        timestamp,
        pid
      );

      db.prepare(
        `INSERT INTO inventory_movements (product_id, movement_type, quantity, unit_price, total_amount, sale_id, note, created_by, created_at)
         VALUES (?, 'sold', ?, ?, ?, ?, ?, ?, ?)`
      ).run(pid, qty, price, totalAmount, saleId, cleanNote || 'Inventory update (Sold)', req.user!.id, timestamp);
    }

    db.exec('COMMIT');
    const updatedProduct = db.prepare('SELECT * FROM products WHERE id = ?').get(pid);
    res.json({ product: updatedProduct });
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
});

// Use Case: Calculate Profit
app.get('/api/reports/profit', requireAuth, (_req, res) => {
  const perProduct = db
    .prepare(
      `SELECT
         p.id,
         p.name,
         p.sku,
         p.quantity AS current_stock,
         p.investment_unit_cost,
         p.total_investment,
         p.sale_price,
         COALESCE((SELECT SUM(s.quantity) FROM sales s WHERE s.product_id = p.id), 0) AS units_sold,
         COALESCE((SELECT SUM(s.subtotal) FROM sales s WHERE s.product_id = p.id), 0) AS gross_revenue,
         COALESCE((SELECT SUM(s.home_money) FROM sales s WHERE s.product_id = p.id), 0) AS total_home_money,
         COALESCE((SELECT SUM(s.total) FROM sales s WHERE s.product_id = p.id), 0) AS net_sales_total
       FROM products p
       ORDER BY p.id DESC`
    )
    .all() as Array<{
    id: number;
    name: string;
    sku: string;
    current_stock: number;
    investment_unit_cost: number;
    total_investment: number;
    sale_price: number;
    units_sold: number;
    gross_revenue: number;
    total_home_money: number;
    net_sales_total: number;
  }>;

  const items = perProduct.map((p) => {
    const cogs = p.units_sold * p.investment_unit_cost;
    const grossProfit = p.gross_revenue - cogs;
    const netProfitAfterHome = grossProfit - p.total_home_money;
    return {
      ...p,
      cogs,
      gross_profit: grossProfit,
      net_profit_after_home: netProfitAfterHome,
    };
  });

  const summary = items.reduce(
    (acc, item) => {
      acc.total_investment += item.total_investment;
      acc.total_cogs += item.cogs;
      acc.total_gross_revenue += item.gross_revenue;
      acc.total_home_money += item.total_home_money;
      acc.total_net_sales += item.net_sales_total;
      acc.total_gross_profit += item.gross_profit;
      acc.total_net_profit_after_home += item.net_profit_after_home;
      acc.total_units_sold += item.units_sold;
      return acc;
    },
    {
      total_investment: 0,
      total_cogs: 0,
      total_gross_revenue: 0,
      total_home_money: 0,
      total_net_sales: 0,
      total_gross_profit: 0,
      total_net_profit_after_home: 0,
      total_units_sold: 0,
    }
  );

  res.json({ summary, items });
});

// Use Case: Monthly Report
app.get('/api/reports/monthly', requireAuth, (req, res) => {
  const now = new Date();
  const yearMonth =
    typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month)
      ? req.query.month
      : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const sales = db
    .prepare(
      `SELECT s.*, p.name AS product_name, p.sku AS product_sku, p.investment_unit_cost, u.username AS sold_by_username
       FROM sales s
       JOIN products p ON p.id = s.product_id
       LEFT JOIN users u ON u.id = s.sold_by
       WHERE substr(s.sale_date, 1, 7) = ?
       ORDER BY s.sale_date DESC, s.id DESC`
    )
    .all(yearMonth) as Array<{
    id: number;
    product_id: number;
    product_name: string;
    product_sku: string;
    quantity: number;
    sale_price: number;
    subtotal: number;
    home_money: number;
    total: number;
    investment_unit_cost: number;
    sale_date: string;
    sold_by_username: string | null;
    note: string;
  }>;

  const addedMovements = db
    .prepare(
      `SELECT m.*, p.name AS product_name, p.sku AS product_sku
       FROM inventory_movements m
       JOIN products p ON p.id = m.product_id
       WHERE m.movement_type IN ('initial', 'added') AND substr(m.created_at, 1, 7) = ?
       ORDER BY m.created_at DESC`
    )
    .all(yearMonth) as Array<{
    id: number;
    product_name: string;
    product_sku: string;
    movement_type: string;
    quantity: number;
    unit_price: number;
    total_amount: number;
    created_at: string;
  }>;

  const summary = {
    month: yearMonth,
    total_sales_count: sales.length,
    total_units_sold: sales.reduce((s, r) => s + r.quantity, 0),
    total_gross_revenue: sales.reduce((s, r) => s + r.subtotal, 0),
    total_home_money: sales.reduce((s, r) => s + r.home_money, 0),
    total_net_sales: sales.reduce((s, r) => s + r.total, 0),
    total_cogs: sales.reduce((s, r) => s + r.quantity * r.investment_unit_cost, 0),
    total_investment_added: addedMovements.reduce((s, r) => s + r.total_amount, 0),
    total_units_added: addedMovements.reduce((s, r) => s + r.quantity, 0),
    estimated_profit: 0,
  };
  summary.estimated_profit = summary.total_gross_revenue - summary.total_cogs;

  res.json({ summary, sales, added_movements: addedMovements });
});

// Use Case: Yearly Report
app.get('/api/reports/yearly', requireAuth, (req, res) => {
  const now = new Date();
  const year =
    typeof req.query.year === 'string' && /^\d{4}$/.test(req.query.year)
      ? req.query.year
      : String(now.getFullYear());

  const salesRows = db
    .prepare(
      `SELECT
         substr(s.sale_date, 1, 7) AS month,
         COUNT(*) AS sales_count,
         SUM(s.quantity) AS units_sold,
         SUM(s.subtotal) AS gross_revenue,
         SUM(s.home_money) AS home_money,
         SUM(s.total) AS net_sales,
         SUM(s.quantity * p.investment_unit_cost) AS cogs
       FROM sales s
       JOIN products p ON p.id = s.product_id
       WHERE substr(s.sale_date, 1, 4) = ?
       GROUP BY substr(s.sale_date, 1, 7)`
    )
    .all(year) as Array<{
    month: string;
    sales_count: number;
    units_sold: number;
    gross_revenue: number;
    home_money: number;
    net_sales: number;
    cogs: number;
  }>;

  const invRows = db
    .prepare(
      `SELECT
         substr(created_at, 1, 7) AS month,
         SUM(quantity) AS units_added,
         SUM(total_amount) AS investment_added
       FROM inventory_movements
       WHERE movement_type IN ('initial', 'added') AND substr(created_at, 1, 4) = ?
       GROUP BY substr(created_at, 1, 7)`
    )
    .all(year) as Array<{
    month: string;
    units_added: number;
    investment_added: number;
  }>;

  const salesByMonth = new Map(salesRows.map((r) => [r.month, r]));
  const invByMonth = new Map(invRows.map((r) => [r.month, r]));

  const months = Array.from({ length: 12 }, (_, idx) => {
    const mKey = `${year}-${String(idx + 1).padStart(2, '0')}`;
    const s = salesByMonth.get(mKey);
    const inv = invByMonth.get(mKey);
    const gross = s?.gross_revenue ?? 0;
    const cogs = s?.cogs ?? 0;
    return {
      month: mKey,
      sales_count: s?.sales_count ?? 0,
      units_sold: s?.units_sold ?? 0,
      gross_revenue: gross,
      home_money: s?.home_money ?? 0,
      net_sales: s?.net_sales ?? 0,
      cogs,
      profit: gross - cogs,
      units_added: inv?.units_added ?? 0,
      investment_added: inv?.investment_added ?? 0,
    };
  });

  const summary = months.reduce(
    (acc, m) => {
      acc.sales_count += m.sales_count;
      acc.units_sold += m.units_sold;
      acc.gross_revenue += m.gross_revenue;
      acc.home_money += m.home_money;
      acc.net_sales += m.net_sales;
      acc.cogs += m.cogs;
      acc.profit += m.profit;
      acc.units_added += m.units_added;
      acc.investment_added += m.investment_added;
      return acc;
    },
    {
      year,
      sales_count: 0,
      units_sold: 0,
      gross_revenue: 0,
      home_money: 0,
      net_sales: 0,
      cogs: 0,
      profit: 0,
      units_added: 0,
      investment_added: 0,
    }
  );

  res.json({ summary, months });
});

// Serve built frontend in production
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const port = Number(process.env.PORT ?? 3001);
app.listen(port, () => {
  console.log(`Inventory server running on http://localhost:${port}`);
});
