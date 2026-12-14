import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import pg, { type Pool as PgPool, type PoolClient } from 'pg';

const { Pool } = pg;

export type SqlParam = string | number | null;

export interface RunResult {
  lastInsertRowid: number;
  changes: number;
}

export interface DbExecutor {
  all<T = Record<string, unknown>>(sql: string, ...params: SqlParam[]): Promise<T[]>;
  get<T = Record<string, unknown>>(sql: string, ...params: SqlParam[]): Promise<T | undefined>;
  run(sql: string, ...params: SqlParam[]): Promise<RunResult>;
  exec(sql: string): Promise<void>;
}

export interface DbAdapter extends DbExecutor {
  isPostgres: boolean;
  transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T>;
}

function normalizeParams(params: unknown[]): Array<string | number | null> {
  return params.map((p) => {
    if (p === undefined) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    return p as string | number | null;
  });
}

function toPgSql(sql: string): string {
  let index = 0;
  let inSingleQuote = false;
  let out = '';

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
    } else if (ch === '?' && !inSingleQuote) {
      index++;
      out += `$${index}`;
    } else {
      out += ch;
    }
  }
  return out;
}

function makePgExecutor(client: PgPool | PoolClient): DbExecutor {
  return {
    async all<T = Record<string, unknown>>(sql: string, ...params: SqlParam[]): Promise<T[]> {
      const res = await client.query(toPgSql(sql), normalizeParams(params));
      return res.rows as T[];
    },
    async get<T = Record<string, unknown>>(sql: string, ...params: SqlParam[]): Promise<T | undefined> {
      const res = await client.query(toPgSql(sql), normalizeParams(params));
      return res.rows[0] as T | undefined;
    },
    async run(sql: string, ...params: SqlParam[]): Promise<RunResult> {
      let pgSql = toPgSql(sql);
      const isInsertWithId =
        /^\s*INSERT\s+INTO\s+/i.test(pgSql) &&
        !/^\s*INSERT\s+INTO\s+sessions\b/i.test(pgSql) &&
        !/\bRETURNING\b/i.test(pgSql);

      if (isInsertWithId) {
        pgSql = `${pgSql.replace(/;\s*$/, '')} RETURNING id`;
      }
      const res = await client.query(pgSql, normalizeParams(params));
      const insertedId =
        res.rows[0] && typeof res.rows[0].id !== 'undefined' ? Number(res.rows[0].id) : 0;
      return {
        lastInsertRowid: insertedId,
        changes: res.rowCount ?? 0,
      };
    },
    async exec(sql: string): Promise<void> {
      await client.query(sql);
    },
  };
}

function createPostgresAdapter(connectionString: string): DbAdapter {
  const isLocal =
    connectionString.includes('localhost') || connectionString.includes('127.0.0.1');
  const pool = new Pool({
    connectionString,
    ssl: isLocal ? undefined : { rejectUnauthorized: false },
  });
  const base = makePgExecutor(pool);

  return {
    isPostgres: true,
    ...base,
    async transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
      const client = await pool.connect();
      const txExec = makePgExecutor(client);
      try {
        await client.query('BEGIN');
        const result = await fn(txExec);
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },
  };
}

async function createSqliteAdapter(): Promise<DbAdapter> {
  const sqliteModuleName = 'node:' + 'sqlite';
  const { DatabaseSync } = (await import(sqliteModuleName)) as typeof import('node:sqlite');
  const dataDir = path.resolve(process.cwd(), 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const dbPath = path.join(dataDir, 'inventory.db');
  const sqlite = new DatabaseSync(dbPath);
  sqlite.exec('PRAGMA foreign_keys = ON;');

  const execImpl: DbExecutor = {
    async all<T = Record<string, unknown>>(sql: string, ...params: SqlParam[]): Promise<T[]> {
      return sqlite.prepare(sql).all(...normalizeParams(params)) as T[];
    },
    async get<T = Record<string, unknown>>(sql: string, ...params: SqlParam[]): Promise<T | undefined> {
      return sqlite.prepare(sql).get(...normalizeParams(params)) as T | undefined;
    },
    async run(sql: string, ...params: SqlParam[]): Promise<RunResult> {
      const info = sqlite.prepare(sql).run(...normalizeParams(params));
      return {
        lastInsertRowid: Number(info.lastInsertRowid ?? 0),
        changes: Number(info.changes ?? 0),
      };
    },
    async exec(sql: string): Promise<void> {
      sqlite.exec(sql);
    },
  };

  return {
    isPostgres: false,
    ...execImpl,
    async transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
      sqlite.exec('BEGIN');
      try {
        const result = await fn(execImpl);
        sqlite.exec('COMMIT');
        return result;
      } catch (err) {
        sqlite.exec('ROLLBACK');
        throw err;
      }
    },
  };
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, originalHash] = stored.split(':');
  if (!salt || !originalHash) return false;
  const hashBuffer = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  const originalBuffer = Buffer.from(originalHash, 'hex');
  if (hashBuffer.length !== originalBuffer.length) return false;
  return crypto.timingSafeEqual(hashBuffer, originalBuffer);
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

let dbInstance: DbAdapter | null = null;
let initPromise: Promise<DbAdapter> | null = null;

async function initializeSchema(adapter: DbAdapter): Promise<void> {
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

  const adminRow = await adapter.get<{ count: number | string }>(
    "SELECT COUNT(*) AS count FROM users WHERE role = 'admin'"
  );
  if (Number(adminRow?.count ?? 0) === 0) {
    const now = new Date().toISOString();
    const initialPassword = process.env.ADMIN_INIT_PASSWORD?.trim() || 'admin123';
    await adapter.run(
      `INSERT INTO users (username, full_name, password_hash, role, created_by, created_at)
       VALUES (?, ?, ?, 'admin', NULL, ?)`,
      'admin',
      'System Admin',
      hashPassword(initialPassword),
      now
    );
  }
}

export async function getDb(): Promise<DbAdapter> {
  if (dbInstance) return dbInstance;
  if (!initPromise) {
    initPromise = (async () => {
      const connectionString =
        process.env.DATABASE_URL?.trim() || process.env.POSTGRES_URL?.trim() || '';
      if (!connectionString && process.env.VERCEL) {
        throw new Error(
          'DATABASE_URL is not configured in Vercel Environment Variables. Please add your Neon PostgreSQL connection string and redeploy.'
        );
      }
      const adapter = connectionString
        ? createPostgresAdapter(connectionString)
        : await createSqliteAdapter();
      await initializeSchema(adapter);
      dbInstance = adapter;
      return adapter;
    })();
  }
  return initPromise;
}
