// server/app.ts
import express from "express";

// server/db.ts
import crypto from "node:crypto";
import path from "node:path";
import fs from "node:fs";
import pg from "pg";
var { Pool } = pg;
function normalizeParams(params) {
  return params.map((p) => {
    if (p === void 0) return null;
    if (typeof p === "boolean") return p ? 1 : 0;
    return p;
  });
}
function toPgSql(sql) {
  let index = 0;
  let inSingleQuote = false;
  let out = "";
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      if (inSingleQuote && sql[i + 1] === "'") {
        out += "''";
        i++;
        continue;
      }
      inSingleQuote = !inSingleQuote;
      out += ch;
    } else if (ch === "?" && !inSingleQuote) {
      index++;
      out += `$${index}`;
    } else {
      out += ch;
    }
  }
  return out;
}
function makePgExecutor(client) {
  return {
    async all(sql, ...params) {
      const res = await client.query(toPgSql(sql), normalizeParams(params));
      return res.rows;
    },
    async get(sql, ...params) {
      const res = await client.query(toPgSql(sql), normalizeParams(params));
      return res.rows[0];
    },
    async run(sql, ...params) {
      let pgSql = toPgSql(sql);
      const isInsertWithId = /^\s*INSERT\s+INTO\s+/i.test(pgSql) && !/^\s*INSERT\s+INTO\s+sessions\b/i.test(pgSql) && !/\bRETURNING\b/i.test(pgSql);
      if (isInsertWithId) {
        pgSql = `${pgSql.replace(/;\s*$/, "")} RETURNING id`;
      }
      const res = await client.query(pgSql, normalizeParams(params));
      const insertedId = res.rows[0] && typeof res.rows[0].id !== "undefined" ? Number(res.rows[0].id) : 0;
      return {
        lastInsertRowid: insertedId,
        changes: res.rowCount ?? 0
      };
    },
    async exec(sql) {
      await client.query(sql);
    }
  };
}
function createPostgresAdapter(connectionString) {
  const isLocal = connectionString.includes("localhost") || connectionString.includes("127.0.0.1");
  const pool = new Pool({
    connectionString,
    ssl: isLocal ? void 0 : { rejectUnauthorized: false }
  });
  const base = makePgExecutor(pool);
  return {
    isPostgres: true,
    ...base,
    async transaction(fn) {
      const client = await pool.connect();
      const txExec = makePgExecutor(client);
      try {
        await client.query("BEGIN");
        const result = await fn(txExec);
        await client.query("COMMIT");
        return result;
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }
    }
  };
}
async function createSqliteAdapter() {
  const sqliteModuleName = "node:sqlite";
  const { DatabaseSync } = await import(sqliteModuleName);
  const dataDir = path.resolve(process.cwd(), "data");
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const dbPath = path.join(dataDir, "inventory.db");
  const sqlite = new DatabaseSync(dbPath);
  sqlite.exec("PRAGMA foreign_keys = ON;");
  const execImpl = {
    async all(sql, ...params) {
      return sqlite.prepare(sql).all(...normalizeParams(params));
    },
    async get(sql, ...params) {
      return sqlite.prepare(sql).get(...normalizeParams(params));
    },
    async run(sql, ...params) {
      const info = sqlite.prepare(sql).run(...normalizeParams(params));
      return {
        lastInsertRowid: Number(info.lastInsertRowid ?? 0),
        changes: Number(info.changes ?? 0)
      };
    },
    async exec(sql) {
      sqlite.exec(sql);
    }
  };
  return {
    isPostgres: false,
    ...execImpl,
    async transaction(fn) {
      sqlite.exec("BEGIN");
      try {
        const result = await fn(execImpl);
        sqlite.exec("COMMIT");
        return result;
      } catch (err) {
        sqlite.exec("ROLLBACK");
        throw err;
      }
    }
  };
}
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 }).toString("hex");
  return `${salt}:${hash}`;
}
function verifyPassword(password, stored) {
  const [salt, originalHash] = stored.split(":");
  if (!salt || !originalHash) return false;
  const hashBuffer = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  const originalBuffer = Buffer.from(originalHash, "hex");
  if (hashBuffer.length !== originalBuffer.length) return false;
  return crypto.timingSafeEqual(hashBuffer, originalBuffer);
}
function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}
var dbInstance = null;
var initPromise = null;
async function initializeSchema(adapter) {
  if (adapter.isPostgres) {
    await adapter.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        full_name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('admin', 'seller')),
        created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS purchases (
        id SERIAL PRIMARY KEY,
        purchase_date TEXT NOT NULL,
        item_name TEXT NOT NULL,
        price_per_viss DOUBLE PRECISION NOT NULL,
        qty_viss DOUBLE PRECISION NOT NULL,
        total_cost DOUBLE PRECISION NOT NULL,
        note TEXT NOT NULL DEFAULT '',
        created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS daily_sales (
        id SERIAL PRIMARY KEY,
        sale_date TEXT NOT NULL,
        extra_pack_start INTEGER NOT NULL DEFAULT 0,
        change_taken DOUBLE PRECISION NOT NULL DEFAULT 0,
        cash_returned DOUBLE PRECISION,
        extra_pack_left INTEGER,
        net_sales_revenue DOUBLE PRECISION NOT NULL DEFAULT 0,
        expected_total_cash DOUBLE PRECISION,
        leftovers_recorded INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'out' CHECK(status IN ('out', 'returned')),
        note TEXT NOT NULL DEFAULT '',
        created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS daily_sale_items (
        id SERIAL PRIMARY KEY,
        daily_sale_id INTEGER NOT NULL REFERENCES daily_sales(id) ON DELETE CASCADE,
        item_name TEXT NOT NULL,
        starting_qty DOUBLE PRECISION NOT NULL,
        unit_price DOUBLE PRECISION NOT NULL DEFAULT 900,
        ending_qty DOUBLE PRECISION,
        sold_qty DOUBLE PRECISION,
        sales_amount DOUBLE PRECISION
      );

      CREATE TABLE IF NOT EXISTS inventory_updates (
        id SERIAL PRIMARY KEY,
        update_date TEXT NOT NULL,
        update_time TEXT NOT NULL,
        updater_name TEXT NOT NULL,
        updater_username TEXT NOT NULL,
        extra_pack_left INTEGER NOT NULL DEFAULT 0,
        daily_sale_id INTEGER REFERENCES daily_sales(id) ON DELETE SET NULL,
        note TEXT NOT NULL DEFAULT '',
        created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS inventory_update_items (
        id SERIAL PRIMARY KEY,
        update_id INTEGER NOT NULL REFERENCES inventory_updates(id) ON DELETE CASCADE,
        item_name TEXT NOT NULL,
        current_left DOUBLE PRECISION NOT NULL
      );
    `);
  } else {
    await adapter.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        full_name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('admin', 'seller')),
        created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS purchases (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        purchase_date TEXT NOT NULL,
        item_name TEXT NOT NULL,
        price_per_viss REAL NOT NULL,
        qty_viss REAL NOT NULL,
        total_cost REAL NOT NULL,
        note TEXT NOT NULL DEFAULT '',
        created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS daily_sales (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        sale_date TEXT NOT NULL,
        extra_pack_start INTEGER NOT NULL DEFAULT 0,
        change_taken REAL NOT NULL DEFAULT 0,
        cash_returned REAL,
        extra_pack_left INTEGER,
        net_sales_revenue REAL NOT NULL DEFAULT 0,
        expected_total_cash REAL,
        leftovers_recorded INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'out' CHECK(status IN ('out', 'returned')),
        note TEXT NOT NULL DEFAULT '',
        created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS daily_sale_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        daily_sale_id INTEGER NOT NULL REFERENCES daily_sales(id) ON DELETE CASCADE,
        item_name TEXT NOT NULL,
        starting_qty REAL NOT NULL,
        unit_price REAL NOT NULL DEFAULT 900,
        ending_qty REAL,
        sold_qty REAL,
        sales_amount REAL
      );

      CREATE TABLE IF NOT EXISTS inventory_updates (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        update_date TEXT NOT NULL,
        update_time TEXT NOT NULL,
        updater_name TEXT NOT NULL,
        updater_username TEXT NOT NULL,
        extra_pack_left INTEGER NOT NULL DEFAULT 0,
        daily_sale_id INTEGER REFERENCES daily_sales(id) ON DELETE SET NULL,
        note TEXT NOT NULL DEFAULT '',
        created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS inventory_update_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        update_id INTEGER NOT NULL REFERENCES inventory_updates(id) ON DELETE CASCADE,
        item_name TEXT NOT NULL,
        current_left REAL NOT NULL
      );
    `);
  }
  const adminRow = await adapter.get(
    "SELECT COUNT(*) AS count FROM users WHERE role = 'admin'"
  );
  if (Number(adminRow?.count ?? 0) === 0) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const initialPassword = process.env.ADMIN_INIT_PASSWORD?.trim() || "admin123";
    await adapter.run(
      `INSERT INTO users (username, full_name, password_hash, role, created_by, created_at)
       VALUES (?, ?, ?, 'admin', NULL, ?)`,
      "admin",
      "System Admin",
      hashPassword(initialPassword),
      now
    );
  }
}
async function getDb() {
  if (dbInstance) return dbInstance;
  if (!initPromise) {
    initPromise = (async () => {
      const connectionString = process.env.DATABASE_URL?.trim() || process.env.POSTGRES_URL?.trim() || "";
      if (!connectionString && process.env.VERCEL) {
        throw new Error(
          "DATABASE_URL is not configured in Vercel Environment Variables. Please add your Neon PostgreSQL connection string and redeploy."
        );
      }
      const adapter = connectionString ? createPostgresAdapter(connectionString) : await createSqliteAdapter();
      await initializeSchema(adapter);
      dbInstance = adapter;
      return adapter;
    })();
  }
  return initPromise;
}

// server/auth.ts
import crypto2 from "node:crypto";
async function createSession(userId) {
  const db = await getDb();
  const token = crypto2.randomBytes(32).toString("hex");
  const tokenHash = hashToken(token);
  const now = /* @__PURE__ */ new Date();
  const expires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1e3);
  await db.run(
    "INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
    tokenHash,
    userId,
    now.toISOString(),
    expires.toISOString()
  );
  return token;
}
async function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  try {
    const db = await getDb();
    const tokenHash = hashToken(token);
    const row = await db.get(
      `SELECT u.id, u.username, u.full_name, u.role, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`,
      tokenHash
    );
    if (!row) {
      res.status(401).json({ error: "Invalid or expired session" });
      return;
    }
    if (new Date(row.expires_at).getTime() < Date.now()) {
      await db.run("DELETE FROM sessions WHERE token = ?", tokenHash);
      res.status(401).json({ error: "Session expired" });
      return;
    }
    req.user = {
      id: Number(row.id),
      username: row.username,
      full_name: row.full_name,
      role: row.role
    };
    req.token = token;
    req.tokenHash = tokenHash;
    next();
  } catch (err) {
    next(err);
  }
}
function requireAdmin(req, res, next) {
  if (!req.user) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  if (req.user.role !== "admin") {
    res.status(403).json({ error: "Admin access required" });
    return;
  }
  next();
}

// server/app.ts
var app = express();
app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  next();
});
app.use(express.json());
var loginAttempts = /* @__PURE__ */ new Map();
var LOGIN_WINDOW_MS = 15 * 60 * 1e3;
var MAX_FAILED_LOGINS = 10;
function getLoginAttemptKey(req, username) {
  const forwarded = req.headers["x-forwarded-for"];
  const ip = typeof forwarded === "string" ? forwarded.split(",")[0].trim() : req.ip || "local";
  return `${ip}:${username.toLowerCase()}`;
}
function normalizeSaleRow(row) {
  return {
    ...row,
    id: Number(row.id),
    extra_pack_start: Number(row.extra_pack_start),
    change_taken: Number(row.change_taken),
    cash_returned: row.cash_returned !== null ? Number(row.cash_returned) : null,
    extra_pack_left: row.extra_pack_left !== null ? Number(row.extra_pack_left) : null,
    net_sales_revenue: Number(row.net_sales_revenue),
    expected_total_cash: row.expected_total_cash !== null ? Number(row.expected_total_cash) : null,
    leftovers_recorded: Number(row.leftovers_recorded)
  };
}
function normalizeSaleItemRow(item) {
  return {
    ...item,
    id: Number(item.id),
    daily_sale_id: Number(item.daily_sale_id),
    starting_qty: Number(item.starting_qty),
    unit_price: Number(item.unit_price),
    ending_qty: item.ending_qty !== null ? Number(item.ending_qty) : null,
    sold_qty: item.sold_qty !== null ? Number(item.sold_qty) : null,
    sales_amount: item.sales_amount !== null ? Number(item.sales_amount) : null
  };
}
async function attachItemsToSessions(db, sessions) {
  if (sessions.length === 0) return [];
  const normalized = sessions.map(normalizeSaleRow);
  const ids = normalized.map((s) => s.id);
  const placeholders = ids.map(() => "?").join(", ");
  const items = await db.all(
    `SELECT * FROM daily_sale_items WHERE daily_sale_id IN (${placeholders}) ORDER BY id ASC`,
    ...ids
  );
  const map = /* @__PURE__ */ new Map();
  for (const rawItem of items) {
    const item = normalizeSaleItemRow(rawItem);
    const arr = map.get(item.daily_sale_id) ?? [];
    arr.push(item);
    map.set(item.daily_sale_id, arr);
  }
  return normalized.map((s) => ({
    ...s,
    items: map.get(s.id) ?? []
  }));
}
async function getDailySaleById(db, id) {
  const row = await db.get(
    `SELECT d.*, u.username AS created_by_username
     FROM daily_sales d
     LEFT JOIN users u ON u.id = d.created_by
     WHERE d.id = ?`,
    id
  );
  if (!row) return null;
  const enriched = await attachItemsToSessions(db, [row]);
  return enriched[0] ?? null;
}
async function applySessionLeftovers(db, sessionId, changeTaken, itemsInput) {
  const existingItems = await db.all(
    "SELECT * FROM daily_sale_items WHERE daily_sale_id = ? ORDER BY id ASC",
    sessionId
  );
  const inputMap = /* @__PURE__ */ new Map();
  for (const entry of itemsInput) {
    const itemId = Number(entry.id);
    const endingQty = Number(entry.ending_qty);
    if (Number.isInteger(itemId) && Number.isFinite(endingQty) && endingQty >= 0) {
      inputMap.set(itemId, endingQty);
    }
  }
  let totalItemSales = 0;
  for (const rawItem of existingItems) {
    const item = normalizeSaleItemRow(rawItem);
    const endingQty = inputMap.has(item.id) ? inputMap.get(item.id) : item.ending_qty;
    if (endingQty === null || endingQty === void 0) {
      continue;
    }
    const soldQty = item.starting_qty - endingQty;
    const salesAmount = soldQty * item.unit_price;
    totalItemSales += salesAmount;
    await db.run(
      "UPDATE daily_sale_items SET ending_qty = ?, sold_qty = ?, sales_amount = ? WHERE id = ? AND daily_sale_id = ?",
      endingQty,
      soldQty,
      salesAmount,
      item.id,
      sessionId
    );
  }
  return totalItemSales + changeTaken;
}
app.get("/api/health", (_req, res) => {
  const hasDatabaseUrl = Boolean(
    process.env.DATABASE_URL?.trim() || process.env.POSTGRES_URL?.trim()
  );
  res.json({
    ok: true,
    mode: hasDatabaseUrl ? "postgres" : "sqlite",
    vercel: Boolean(process.env.VERCEL)
  });
});
app.post("/api/auth/login", async (req, res) => {
  const { username, password } = req.body ?? {};
  if (typeof username !== "string" || typeof password !== "string" || !username.trim() || !password) {
    res.status(400).json({ error: "Username and password are required" });
    return;
  }
  const cleanUsername = username.trim();
  const attemptKey = getLoginAttemptKey(req, cleanUsername);
  const nowMs = Date.now();
  const currentAttempt = loginAttempts.get(attemptKey);
  if (currentAttempt && currentAttempt.resetAt > nowMs && currentAttempt.count >= MAX_FAILED_LOGINS) {
    res.status(429).json({
      error: "Too many failed login attempts. Please try again in 15 minutes."
    });
    return;
  }
  const db = await getDb();
  const user = await db.get(
    "SELECT id, username, full_name, password_hash, role FROM users WHERE username = ?",
    cleanUsername
  );
  if (!user || !verifyPassword(password, user.password_hash)) {
    const nextCount = currentAttempt && currentAttempt.resetAt > nowMs ? currentAttempt.count + 1 : 1;
    loginAttempts.set(attemptKey, {
      count: nextCount,
      resetAt: currentAttempt && currentAttempt.resetAt > nowMs ? currentAttempt.resetAt : nowMs + LOGIN_WINDOW_MS
    });
    res.status(401).json({ error: "Invalid username or password" });
    return;
  }
  loginAttempts.delete(attemptKey);
  const token = await createSession(Number(user.id));
  res.json({
    token,
    user: {
      id: Number(user.id),
      username: user.username,
      full_name: user.full_name,
      role: user.role
    }
  });
});
app.get("/api/auth/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});
app.post("/api/auth/change-password", requireAuth, async (req, res) => {
  const { current_password, new_password } = req.body ?? {};
  if (typeof current_password !== "string" || typeof new_password !== "string" || new_password.length < 6) {
    res.status(400).json({ error: "Current password and new password (min 6 chars) are required" });
    return;
  }
  const db = await getDb();
  const user = await db.get(
    "SELECT id, password_hash FROM users WHERE id = ?",
    req.user.id
  );
  if (!user || !verifyPassword(current_password, user.password_hash)) {
    res.status(401).json({ error: "Current password is incorrect" });
    return;
  }
  await db.run(
    "UPDATE users SET password_hash = ? WHERE id = ?",
    hashPassword(new_password),
    req.user.id
  );
  if (req.tokenHash) {
    await db.run(
      "DELETE FROM sessions WHERE user_id = ? AND token != ?",
      req.user.id,
      req.tokenHash
    );
  }
  res.json({ ok: true });
});
app.post("/api/auth/logout", requireAuth, async (req, res) => {
  if (req.tokenHash) {
    const db = await getDb();
    await db.run("DELETE FROM sessions WHERE token = ?", req.tokenHash);
  }
  res.json({ ok: true });
});
app.get("/api/admin/users", requireAuth, requireAdmin, async (_req, res) => {
  const db = await getDb();
  const users = await db.all(
    `SELECT u.id, u.username, u.full_name, u.role, u.created_at,
            c.username AS created_by_username
     FROM users u
     LEFT JOIN users c ON c.id = u.created_by
     ORDER BY u.id ASC`
  );
  res.json({ users });
});
app.post("/api/admin/users", requireAuth, requireAdmin, async (req, res) => {
  const { username, full_name, password, role } = req.body ?? {};
  if (typeof username !== "string" || typeof full_name !== "string" || typeof password !== "string" || !username.trim() || !full_name.trim() || password.length < 6) {
    res.status(400).json({ error: "Username, full name, and password (min 6 chars) are required" });
    return;
  }
  const db = await getDb();
  const validRole = role === "admin" ? "admin" : "seller";
  const cleanUsername = username.trim();
  const exists = await db.get("SELECT id FROM users WHERE username = ?", cleanUsername);
  if (exists) {
    res.status(409).json({ error: "Username already exists" });
    return;
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const result = await db.run(
    `INSERT INTO users (username, full_name, password_hash, role, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    cleanUsername,
    full_name.trim(),
    hashPassword(password),
    validRole,
    req.user.id,
    now
  );
  const created = await db.get(
    `SELECT u.id, u.username, u.full_name, u.role, u.created_at,
            c.username AS created_by_username
     FROM users u
     LEFT JOIN users c ON c.id = u.created_by
     WHERE u.id = ?`,
    result.lastInsertRowid
  );
  res.status(201).json({ user: created });
});
app.delete("/api/admin/users/:id", requireAuth, requireAdmin, async (req, res) => {
  const targetId = Number(req.params.id);
  if (!Number.isInteger(targetId) || targetId <= 0) {
    res.status(400).json({ error: "Invalid user id" });
    return;
  }
  if (targetId === req.user.id) {
    res.status(400).json({ error: "You cannot delete your own active admin account" });
    return;
  }
  const db = await getDb();
  const target = await db.get(
    "SELECT id, role FROM users WHERE id = ?",
    targetId
  );
  if (!target) {
    res.status(404).json({ error: "Account not found" });
    return;
  }
  await db.run("DELETE FROM users WHERE id = ?", targetId);
  res.json({ ok: true });
});
app.get("/api/items/names", requireAuth, async (_req, res) => {
  const db = await getDb();
  const rows = await db.all(
    `SELECT DISTINCT item_name FROM (
       SELECT item_name FROM purchases
       UNION
       SELECT item_name FROM daily_sale_items
       UNION
       SELECT item_name FROM inventory_update_items
     ) AS all_items
     ORDER BY LOWER(item_name) ASC`
  );
  res.json({ names: rows.map((r) => r.item_name) });
});
app.get("/api/purchases", requireAuth, async (_req, res) => {
  const db = await getDb();
  const rows = await db.all(
    `SELECT p.*, u.username AS created_by_username
     FROM purchases p
     LEFT JOIN users u ON u.id = p.created_by
     ORDER BY p.purchase_date DESC, p.id DESC`
  );
  res.json({
    purchases: rows.map((p) => ({
      ...p,
      id: Number(p.id),
      price_per_viss: Number(p.price_per_viss),
      qty_viss: Number(p.qty_viss),
      total_cost: Number(p.total_cost)
    }))
  });
});
app.post("/api/purchases", requireAuth, async (req, res) => {
  const { purchase_date, items } = req.body ?? {};
  const cleanDate = typeof purchase_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(purchase_date.trim()) ? purchase_date.trim() : (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  if (!Array.isArray(items) || items.length === 0) {
    res.status(400).json({ error: "At least one purchase item is required" });
    return;
  }
  const parsedItems = [];
  for (const row of items) {
    const itemName = typeof row?.item_name === "string" ? row.item_name.trim() : "";
    const price = Number(row?.price_per_viss);
    const qty = Number(row?.qty_viss);
    const note = typeof row?.note === "string" ? row.note.trim() : "";
    if (!itemName || !Number.isFinite(price) || price < 0 || !Number.isFinite(qty) || qty <= 0) {
      res.status(400).json({
        error: "Each item requires an item name, non-negative price (per Viss), and positive qty (Viss)"
      });
      return;
    }
    parsedItems.push({ item_name: itemName, price_per_viss: price, qty_viss: qty, note });
  }
  const db = await getDb();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const insertedIds = await db.transaction(async (tx) => {
    const ids = [];
    for (const item of parsedItems) {
      const totalCost = item.price_per_viss * item.qty_viss;
      const result = await tx.run(
        `INSERT INTO purchases (purchase_date, item_name, price_per_viss, qty_viss, total_cost, note, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        cleanDate,
        item.item_name,
        item.price_per_viss,
        item.qty_viss,
        totalCost,
        item.note,
        req.user.id,
        now,
        now
      );
      ids.push(result.lastInsertRowid);
    }
    return ids;
  });
  const placeholders = insertedIds.map(() => "?").join(", ");
  const created = await db.all(
    `SELECT p.*, u.username AS created_by_username
     FROM purchases p
     LEFT JOIN users u ON u.id = p.created_by
     WHERE p.id IN (${placeholders})
     ORDER BY p.id ASC`,
    ...insertedIds
  );
  res.status(201).json({ purchases: created });
});
app.put("/api/purchases/:id", requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: "Invalid purchase id" });
    return;
  }
  const db = await getDb();
  const existing = await db.get("SELECT id FROM purchases WHERE id = ?", id);
  if (!existing) {
    res.status(404).json({ error: "Purchase entry not found" });
    return;
  }
  const { purchase_date, item_name, price_per_viss, qty_viss, note } = req.body ?? {};
  const cleanDate = typeof purchase_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(purchase_date.trim()) ? purchase_date.trim() : "";
  const cleanName = typeof item_name === "string" ? item_name.trim() : "";
  const price = Number(price_per_viss);
  const qty = Number(qty_viss);
  const cleanNote = typeof note === "string" ? note.trim() : "";
  if (!cleanDate || !cleanName || !Number.isFinite(price) || price < 0 || !Number.isFinite(qty) || qty <= 0) {
    res.status(400).json({
      error: "Valid date, item name, price per Viss, and positive qty (Viss) are required"
    });
    return;
  }
  const totalCost = price * qty;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await db.run(
    `UPDATE purchases
     SET purchase_date = ?, item_name = ?, price_per_viss = ?, qty_viss = ?, total_cost = ?, note = ?, updated_at = ?
     WHERE id = ?`,
    cleanDate,
    cleanName,
    price,
    qty,
    totalCost,
    cleanNote,
    now,
    id
  );
  const updated = await db.get(
    `SELECT p.*, u.username AS created_by_username
     FROM purchases p
     LEFT JOIN users u ON u.id = p.created_by
     WHERE p.id = ?`,
    id
  );
  res.json({ purchase: updated });
});
app.delete("/api/purchases/:id", requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: "Invalid purchase id" });
    return;
  }
  const db = await getDb();
  const info = await db.run("DELETE FROM purchases WHERE id = ?", id);
  if (info.changes === 0) {
    res.status(404).json({ error: "Purchase entry not found" });
    return;
  }
  res.json({ ok: true });
});
app.get("/api/daily-sales", requireAuth, async (_req, res) => {
  const db = await getDb();
  const rows = await db.all(
    `SELECT d.*, u.username AS created_by_username
     FROM daily_sales d
     LEFT JOIN users u ON u.id = d.created_by
     ORDER BY d.sale_date DESC, d.id DESC`
  );
  res.json({ sessions: await attachItemsToSessions(db, rows) });
});
app.post("/api/daily-sales", requireAuth, async (req, res) => {
  const { sale_date, extra_pack_start, change_taken, note, items } = req.body ?? {};
  const cleanDate = typeof sale_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sale_date.trim()) ? sale_date.trim() : (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const extraStart = Number(extra_pack_start ?? 0);
  const change = Number(change_taken ?? 0);
  const cleanNote = typeof note === "string" ? note.trim() : "";
  if (!Number.isFinite(extraStart) || extraStart < 0 || !Number.isFinite(change) || change < 0) {
    res.status(400).json({ error: "Extra pack and change taken must be valid non-negative numbers" });
    return;
  }
  if (!Array.isArray(items) || items.length === 0) {
    res.status(400).json({ error: "At least one sale item is required" });
    return;
  }
  const parsedItems = [];
  for (const row of items) {
    const itemName = typeof row?.item_name === "string" ? row.item_name.trim() : "";
    const startQty = Number(row?.starting_qty);
    const unitPrice = Number(row?.unit_price ?? 900);
    if (!itemName || !Number.isFinite(startQty) || startQty <= 0 || !Number.isFinite(unitPrice) || unitPrice < 0) {
      res.status(400).json({
        error: "Each item requires item name, positive current item count, and valid selling price"
      });
      return;
    }
    parsedItems.push({ item_name: itemName, starting_qty: startQty, unit_price: unitPrice });
  }
  const db = await getDb();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const sessionId = await db.transaction(async (tx) => {
    const saleRes = await tx.run(
      `INSERT INTO daily_sales (
         sale_date, extra_pack_start, change_taken, cash_returned, extra_pack_left,
         net_sales_revenue, expected_total_cash, leftovers_recorded, status, note, created_by, created_at, updated_at
       )
       VALUES (?, ?, ?, NULL, NULL, 0, NULL, 0, 'out', ?, ?, ?, ?)`,
      cleanDate,
      Math.round(extraStart),
      change,
      cleanNote,
      req.user.id,
      now,
      now
    );
    const sid = saleRes.lastInsertRowid;
    for (const item of parsedItems) {
      await tx.run(
        `INSERT INTO daily_sale_items (daily_sale_id, item_name, starting_qty, unit_price)
         VALUES (?, ?, ?, ?)`,
        sid,
        item.item_name,
        item.starting_qty,
        item.unit_price
      );
    }
    return sid;
  });
  res.status(201).json({ session: await getDailySaleById(db, sessionId) });
});
app.post("/api/daily-sales/:id/return", requireAuth, async (req, res) => {
  const sessionId = Number(req.params.id);
  if (!Number.isInteger(sessionId) || sessionId <= 0) {
    res.status(400).json({ error: "Invalid daily sale id" });
    return;
  }
  const db = await getDb();
  const session = await db.get("SELECT * FROM daily_sales WHERE id = ?", sessionId);
  if (!session) {
    res.status(404).json({ error: "Daily sale session not found" });
    return;
  }
  const { cash_returned, extra_pack_left, items, note } = req.body ?? {};
  const cashReturned = Number(cash_returned);
  if (!Number.isFinite(cashReturned) || cashReturned < 0) {
    res.status(400).json({ error: "Valid cash returned amount is required" });
    return;
  }
  const hasExtraLeft = extra_pack_left !== null && extra_pack_left !== void 0 && String(extra_pack_left).trim() !== "";
  const extraLeftNum = hasExtraLeft ? Number(extra_pack_left) : null;
  if (extraLeftNum !== null && (!Number.isFinite(extraLeftNum) || extraLeftNum < 0)) {
    res.status(400).json({ error: "Extra pack left must be a valid non-negative number" });
    return;
  }
  const validLeftovers = Array.isArray(items) && items.some(
    (i) => i?.ending_qty !== null && i?.ending_qty !== void 0 && String(i.ending_qty).trim() !== "" && Number.isFinite(Number(i.ending_qty))
  );
  const changeTaken = Number(session.change_taken);
  const netSalesRevenue = cashReturned - changeTaken;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const cleanNote = typeof note === "string" && note.trim() ? note.trim() : session.note;
  await db.transaction(async (tx) => {
    let expectedTotalCash = null;
    let leftoversRecorded = 0;
    if (validLeftovers) {
      expectedTotalCash = await applySessionLeftovers(tx, sessionId, changeTaken, items);
      leftoversRecorded = 1;
    }
    await tx.run(
      `UPDATE daily_sales
       SET cash_returned = ?, extra_pack_left = ?, net_sales_revenue = ?,
           expected_total_cash = ?, leftovers_recorded = ?, status = 'returned',
           note = ?, updated_at = ?
       WHERE id = ?`,
      cashReturned,
      extraLeftNum !== null ? Math.round(extraLeftNum) : null,
      netSalesRevenue,
      expectedTotalCash,
      leftoversRecorded,
      cleanNote,
      now,
      sessionId
    );
  });
  res.json({ session: await getDailySaleById(db, sessionId) });
});
app.put("/api/daily-sales/:id/inventory", requireAuth, async (req, res) => {
  const sessionId = Number(req.params.id);
  if (!Number.isInteger(sessionId) || sessionId <= 0) {
    res.status(400).json({ error: "Invalid daily sale id" });
    return;
  }
  const db = await getDb();
  const session = await db.get("SELECT * FROM daily_sales WHERE id = ?", sessionId);
  if (!session) {
    res.status(404).json({ error: "Daily sale session not found" });
    return;
  }
  const { items, extra_pack_left, cash_returned } = req.body ?? {};
  if (!Array.isArray(items) || items.length === 0) {
    res.status(400).json({ error: "Item leftover counts are required" });
    return;
  }
  const hasExtraLeft = extra_pack_left !== null && extra_pack_left !== void 0 && String(extra_pack_left).trim() !== "";
  const extraLeftNum = hasExtraLeft ? Number(extra_pack_left) : session.extra_pack_left !== null ? Number(session.extra_pack_left) : null;
  if (extraLeftNum !== null && (!Number.isFinite(extraLeftNum) || extraLeftNum < 0)) {
    res.status(400).json({ error: "Extra pack left must be a non-negative number" });
    return;
  }
  const hasCash = cash_returned !== null && cash_returned !== void 0 && String(cash_returned).trim() !== "";
  const nextCashReturned = hasCash ? Number(cash_returned) : session.cash_returned !== null ? Number(session.cash_returned) : null;
  if (nextCashReturned !== null && (!Number.isFinite(nextCashReturned) || nextCashReturned < 0)) {
    res.status(400).json({ error: "Cash returned must be a non-negative number" });
    return;
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const changeTaken = Number(session.change_taken);
  await db.transaction(async (tx) => {
    const expectedTotalCash = await applySessionLeftovers(tx, sessionId, changeTaken, items);
    const nextNetSales = nextCashReturned !== null ? nextCashReturned - changeTaken : Number(session.net_sales_revenue);
    const nextStatus = nextCashReturned !== null ? "returned" : session.status;
    await tx.run(
      `UPDATE daily_sales
       SET extra_pack_left = ?, cash_returned = ?, net_sales_revenue = ?,
           expected_total_cash = ?, leftovers_recorded = 1, status = ?, updated_at = ?
       WHERE id = ?`,
      extraLeftNum !== null ? Math.round(extraLeftNum) : null,
      nextCashReturned,
      nextNetSales,
      expectedTotalCash,
      nextStatus,
      now,
      sessionId
    );
  });
  res.json({ session: await getDailySaleById(db, sessionId) });
});
app.delete("/api/daily-sales/:id", requireAuth, async (req, res) => {
  const sessionId = Number(req.params.id);
  if (!Number.isInteger(sessionId) || sessionId <= 0) {
    res.status(400).json({ error: "Invalid daily sale id" });
    return;
  }
  const db = await getDb();
  const info = await db.run("DELETE FROM daily_sales WHERE id = ?", sessionId);
  if (info.changes === 0) {
    res.status(404).json({ error: "Daily sale session not found" });
    return;
  }
  res.json({ ok: true });
});
app.get("/api/inventory/updates", requireAuth, async (_req, res) => {
  const db = await getDb();
  const updates = await db.all(
    `SELECT u.*, ds.sale_date AS linked_sale_date
     FROM inventory_updates u
     LEFT JOIN daily_sales ds ON ds.id = u.daily_sale_id
     ORDER BY u.update_date DESC, u.update_time DESC, u.id DESC`
  );
  if (updates.length === 0) {
    res.json({ updates: [] });
    return;
  }
  const ids = updates.map((u) => Number(u.id));
  const placeholders = ids.map(() => "?").join(", ");
  const itemRows = await db.all(
    `SELECT * FROM inventory_update_items WHERE update_id IN (${placeholders}) ORDER BY id ASC`,
    ...ids
  );
  const itemMap = /* @__PURE__ */ new Map();
  for (const row of itemRows) {
    const uid = Number(row.update_id);
    const arr = itemMap.get(uid) ?? [];
    arr.push({
      ...row,
      id: Number(row.id),
      update_id: uid,
      current_left: Number(row.current_left)
    });
    itemMap.set(uid, arr);
  }
  res.json({
    updates: updates.map((u) => ({
      ...u,
      id: Number(u.id),
      extra_pack_left: Number(u.extra_pack_left),
      daily_sale_id: u.daily_sale_id !== null ? Number(u.daily_sale_id) : null,
      items: itemMap.get(Number(u.id)) ?? []
    }))
  });
});
app.post("/api/inventory/updates", requireAuth, async (req, res) => {
  const { update_date, update_time, updater_name, extra_pack_left, daily_sale_id, note, items } = req.body ?? {};
  const nowDate = /* @__PURE__ */ new Date();
  const cleanDate = typeof update_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(update_date.trim()) ? update_date.trim() : nowDate.toISOString().slice(0, 10);
  const cleanTime = typeof update_time === "string" && update_time.trim() ? update_time.trim() : nowDate.toTimeString().slice(0, 5);
  const cleanUpdaterName = typeof updater_name === "string" && updater_name.trim() ? updater_name.trim() : req.user.full_name;
  const extraLeft = Number(extra_pack_left ?? 0);
  const cleanNote = typeof note === "string" ? note.trim() : "";
  if (!Number.isFinite(extraLeft) || extraLeft < 0) {
    res.status(400).json({ error: "Extra pack left must be a non-negative number" });
    return;
  }
  if (!Array.isArray(items) || items.length === 0) {
    res.status(400).json({ error: "At least one item with current item left is required" });
    return;
  }
  const parsedItems = [];
  for (const row of items) {
    const itemName = typeof row?.item_name === "string" ? row.item_name.trim() : "";
    const leftVal = Number(row?.current_left);
    if (!itemName || !Number.isFinite(leftVal) || leftVal < 0) {
      res.status(400).json({
        error: "Each item requires an item name and valid non-negative current item left count"
      });
      return;
    }
    parsedItems.push({ item_name: itemName, current_left: leftVal });
  }
  const db = await getDb();
  const linkedSaleId = daily_sale_id !== null && daily_sale_id !== void 0 && String(daily_sale_id).trim() !== "" ? Number(daily_sale_id) : null;
  let linkedSession;
  if (linkedSaleId !== null) {
    if (!Number.isInteger(linkedSaleId) || linkedSaleId <= 0) {
      res.status(400).json({ error: "Invalid daily sale session id" });
      return;
    }
    linkedSession = await db.get(
      "SELECT * FROM daily_sales WHERE id = ?",
      linkedSaleId
    );
    if (!linkedSession) {
      res.status(404).json({ error: "Linked daily sale session not found" });
      return;
    }
  }
  const nowIso = nowDate.toISOString();
  const updateId = await db.transaction(async (tx) => {
    const insertRes = await tx.run(
      `INSERT INTO inventory_updates (
         update_date, update_time, updater_name, updater_username,
         extra_pack_left, daily_sale_id, note, created_by, created_at
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      cleanDate,
      cleanTime,
      cleanUpdaterName,
      req.user.username,
      Math.round(extraLeft),
      linkedSaleId,
      cleanNote,
      req.user.id,
      nowIso
    );
    const uid = insertRes.lastInsertRowid;
    for (const item of parsedItems) {
      await tx.run(
        "INSERT INTO inventory_update_items (update_id, item_name, current_left) VALUES (?, ?, ?)",
        uid,
        item.item_name,
        item.current_left
      );
    }
    if (linkedSession) {
      const sessionItems = await tx.all(
        "SELECT * FROM daily_sale_items WHERE daily_sale_id = ?",
        Number(linkedSession.id)
      );
      const leftByName = new Map(
        parsedItems.map((i) => [i.item_name.toLowerCase(), i.current_left])
      );
      const syncItems = [];
      for (const sItem of sessionItems) {
        const matchedLeft = leftByName.get(sItem.item_name.toLowerCase());
        if (matchedLeft !== void 0) {
          syncItems.push({ id: Number(sItem.id), ending_qty: matchedLeft });
        }
      }
      if (syncItems.length > 0) {
        const expectedTotalCash = await applySessionLeftovers(
          tx,
          Number(linkedSession.id),
          Number(linkedSession.change_taken),
          syncItems
        );
        await tx.run(
          `UPDATE daily_sales
           SET extra_pack_left = ?, expected_total_cash = ?, leftovers_recorded = 1, updated_at = ?
           WHERE id = ?`,
          Math.round(extraLeft),
          expectedTotalCash,
          nowIso,
          Number(linkedSession.id)
        );
      }
    }
    return uid;
  });
  const created = await db.get(
    `SELECT u.*, ds.sale_date AS linked_sale_date
     FROM inventory_updates u
     LEFT JOIN daily_sales ds ON ds.id = u.daily_sale_id
     WHERE u.id = ?`,
    updateId
  );
  const createdItems = await db.all(
    "SELECT * FROM inventory_update_items WHERE update_id = ? ORDER BY id ASC",
    updateId
  );
  res.status(201).json({ update: { ...created, items: createdItems } });
});
app.delete("/api/inventory/updates/:id", requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: "Invalid inventory update id" });
    return;
  }
  const db = await getDb();
  const info = await db.run("DELETE FROM inventory_updates WHERE id = ?", id);
  if (info.changes === 0) {
    res.status(404).json({ error: "Inventory update record not found" });
    return;
  }
  res.json({ ok: true });
});
app.get("/api/inventory/summary", requireAuth, async (_req, res) => {
  const db = await getDb();
  const purchaseRows = await db.all(
    `SELECT
       item_name,
       SUM(qty_viss) AS total_purchased_viss,
       SUM(total_cost) AS total_purchase_cost,
       COUNT(*) AS purchase_count,
       MAX(purchase_date) AS last_purchase_date
     FROM purchases
     GROUP BY item_name`
  );
  const saleRows = await db.all(
    `SELECT
       dsi.item_name,
       SUM(dsi.starting_qty) AS total_units_taken,
       SUM(COALESCE(dsi.sold_qty, 0)) AS total_units_sold,
       SUM(COALESCE(dsi.sales_amount, 0)) AS total_item_sales_revenue,
       MAX(ds.sale_date) AS last_sale_date
     FROM daily_sale_items dsi
     JOIN daily_sales ds ON ds.id = dsi.daily_sale_id
     GROUP BY dsi.item_name`
  );
  const latestUpdateRows = await db.all(
    `SELECT iui.item_name, iui.current_left
     FROM inventory_update_items iui
     JOIN inventory_updates iu ON iu.id = iui.update_id
     ORDER BY iu.update_date DESC, iu.update_time DESC, iui.id DESC`
  );
  const latestLeftRows = await db.all(
    `SELECT dsi.item_name, dsi.ending_qty
     FROM daily_sale_items dsi
     JOIN daily_sales ds ON ds.id = dsi.daily_sale_id
     WHERE dsi.ending_qty IS NOT NULL
     ORDER BY ds.sale_date DESC, dsi.id DESC`
  );
  const latestLeftMap = /* @__PURE__ */ new Map();
  for (const row of latestUpdateRows) {
    if (!latestLeftMap.has(row.item_name)) {
      latestLeftMap.set(row.item_name, Number(row.current_left));
    }
  }
  for (const row of latestLeftRows) {
    if (!latestLeftMap.has(row.item_name)) {
      latestLeftMap.set(row.item_name, Number(row.ending_qty));
    }
  }
  const purchaseMap = new Map(purchaseRows.map((r) => [r.item_name, r]));
  const saleMap = new Map(saleRows.map((r) => [r.item_name, r]));
  const allNames = Array.from(
    /* @__PURE__ */ new Set([...purchaseMap.keys(), ...saleMap.keys(), ...latestLeftMap.keys()])
  ).sort((a, b) => a.localeCompare(b));
  const items = allNames.map((name) => {
    const p = purchaseMap.get(name);
    const s = saleMap.get(name);
    const totalViss = Number(p?.total_purchased_viss ?? 0);
    const totalCost = Number(p?.total_purchase_cost ?? 0);
    return {
      item_name: name,
      total_purchased_viss: totalViss,
      total_purchase_cost: totalCost,
      avg_price_per_viss: totalViss > 0 ? totalCost / totalViss : 0,
      purchase_count: Number(p?.purchase_count ?? 0),
      last_purchase_date: p?.last_purchase_date ?? null,
      total_units_taken: Number(s?.total_units_taken ?? 0),
      total_units_sold: Number(s?.total_units_sold ?? 0),
      latest_units_left: latestLeftMap.get(name) ?? null,
      total_item_sales_revenue: Number(s?.total_item_sales_revenue ?? 0),
      last_sale_date: s?.last_sale_date ?? null
    };
  });
  const extraRow = await db.get(
    `SELECT
       COALESCE(SUM(extra_pack_start), 0) AS total_extra_pack_start,
       COALESCE(SUM(COALESCE(extra_pack_left, 0)), 0) AS total_extra_pack_left,
       COUNT(*) AS sessions_count
     FROM daily_sales`
  );
  const latestUpdateMeta = await db.get(
    `SELECT u.*, ds.sale_date AS linked_sale_date
     FROM inventory_updates u
     LEFT JOIN daily_sales ds ON ds.id = u.daily_sale_id
     ORDER BY u.update_date DESC, u.update_time DESC, u.id DESC
     LIMIT 1`
  );
  let latestInventoryUpdate = null;
  if (latestUpdateMeta) {
    const latestItems = await db.all(
      "SELECT * FROM inventory_update_items WHERE update_id = ? ORDER BY id ASC",
      Number(latestUpdateMeta.id)
    );
    latestInventoryUpdate = {
      ...latestUpdateMeta,
      id: Number(latestUpdateMeta.id),
      extra_pack_left: Number(latestUpdateMeta.extra_pack_left),
      daily_sale_id: latestUpdateMeta.daily_sale_id !== null ? Number(latestUpdateMeta.daily_sale_id) : null,
      items: latestItems.map((i) => ({
        ...i,
        id: Number(i.id),
        update_id: Number(i.update_id),
        current_left: Number(i.current_left)
      }))
    };
  }
  res.json({
    items,
    latest_inventory_update: latestInventoryUpdate,
    extra_pack_summary: {
      total_extra_pack_start: Number(extraRow?.total_extra_pack_start ?? 0),
      total_extra_pack_left: Number(extraRow?.total_extra_pack_left ?? 0),
      sessions_count: Number(extraRow?.sessions_count ?? 0)
    }
  });
});
app.get("/api/reports/monthly", requireAuth, async (req, res) => {
  const db = await getDb();
  const now = /* @__PURE__ */ new Date();
  const yearMonth = typeof req.query.month === "string" && /^\d{4}-\d{2}$/.test(req.query.month) ? req.query.month : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const rawPurchases = await db.all(
    `SELECT p.*, u.username AS created_by_username
     FROM purchases p
     LEFT JOIN users u ON u.id = p.created_by
     WHERE substr(p.purchase_date, 1, 7) = ?
     ORDER BY p.purchase_date DESC, p.id DESC`,
    yearMonth
  );
  const purchases = rawPurchases.map((p) => ({
    ...p,
    id: Number(p.id),
    price_per_viss: Number(p.price_per_viss),
    qty_viss: Number(p.qty_viss),
    total_cost: Number(p.total_cost)
  }));
  const sessionRows = await db.all(
    `SELECT d.*, u.username AS created_by_username
     FROM daily_sales d
     LEFT JOIN users u ON u.id = d.created_by
     WHERE substr(d.sale_date, 1, 7) = ?
     ORDER BY d.sale_date DESC, d.id DESC`,
    yearMonth
  );
  const dailySales = await attachItemsToSessions(db, sessionRows);
  const itemStats = /* @__PURE__ */ new Map();
  function getOrCreate(name) {
    let row = itemStats.get(name);
    if (!row) {
      row = {
        item_name: name,
        purchased_viss: 0,
        total_purchase_cost: 0,
        units_taken: 0,
        units_sold: 0,
        units_left: 0,
        item_sales_revenue: 0
      };
      itemStats.set(name, row);
    }
    return row;
  }
  for (const p of purchases) {
    const row = getOrCreate(p.item_name);
    row.purchased_viss += p.qty_viss;
    row.total_purchase_cost += p.total_cost;
  }
  for (const s of dailySales) {
    for (const item of s.items) {
      const row = getOrCreate(item.item_name);
      row.units_taken += item.starting_qty;
      row.units_sold += item.sold_qty ?? 0;
      row.units_left += item.ending_qty ?? 0;
      row.item_sales_revenue += item.sales_amount ?? 0;
    }
  }
  const perItem = Array.from(itemStats.values()).sort((a, b) => a.item_name.localeCompare(b.item_name)).map((r) => ({
    ...r,
    net_difference: r.item_sales_revenue - r.total_purchase_cost
  }));
  const totalPurchaseCost = purchases.reduce((sum, p) => sum + p.total_cost, 0);
  const totalPurchasedViss = purchases.reduce((sum, p) => sum + p.qty_viss, 0);
  const totalCashReturned = dailySales.reduce((sum, s) => sum + (s.cash_returned ?? 0), 0);
  const totalChangeTaken = dailySales.reduce((sum, s) => sum + s.change_taken, 0);
  const totalNetSalesRevenue = dailySales.reduce(
    (sum, s) => sum + (s.status === "returned" ? s.net_sales_revenue : 0),
    0
  );
  const totalItemizedSalesRevenue = perItem.reduce((sum, r) => sum + r.item_sales_revenue, 0);
  const totalExtraStart = dailySales.reduce((sum, s) => sum + s.extra_pack_start, 0);
  const totalExtraLeft = dailySales.reduce((sum, s) => sum + (s.extra_pack_left ?? 0), 0);
  const pendingLeftoverSessions = dailySales.filter((s) => s.leftovers_recorded === 0).length;
  res.json({
    summary: {
      month: yearMonth,
      total_purchase_cost: totalPurchaseCost,
      total_purchased_viss: totalPurchasedViss,
      purchase_entries_count: purchases.length,
      total_cash_returned: totalCashReturned,
      total_change_taken: totalChangeTaken,
      total_net_sales_revenue: totalNetSalesRevenue,
      total_itemized_sales_revenue: totalItemizedSalesRevenue,
      total_extra_pack_start: totalExtraStart,
      total_extra_pack_left: totalExtraLeft,
      sale_sessions_count: dailySales.length,
      pending_leftover_sessions: pendingLeftoverSessions,
      monthly_profit: totalNetSalesRevenue - totalPurchaseCost
    },
    per_item: perItem,
    purchases,
    daily_sales: dailySales
  });
});
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "API endpoint not found" });
});
app.use((err, _req, res, _next) => {
  console.error(err);
  const message = err instanceof Error ? err.message : "Internal server error";
  res.status(500).json({ error: message });
});

// server/vercel.ts
var vercel_default = app;
export {
  vercel_default as default
};
