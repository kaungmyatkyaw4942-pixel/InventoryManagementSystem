import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { getDb, hashToken } from './db.ts';

export interface AuthUser {
  id: number;
  username: string;
  full_name: string;
  role: 'admin' | 'seller';
}

export interface AuthedRequest extends Request {
  user?: AuthUser;
  token?: string;
  tokenHash?: string;
}

export async function createSession(userId: number): Promise<string> {
  const db = await getDb();
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);
  const now = new Date();
  const expires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  await db.run(
    'INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
    tokenHash,
    userId,
    now.toISOString(),
    expires.toISOString()
  );
  return token;
}

export async function requireAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : '';

  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  try {
    const db = await getDb();
    const tokenHash = hashToken(token);
    const row = await db.get<AuthUser & { expires_at: string }>(
      `SELECT u.id, u.username, u.full_name, u.role, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`,
      tokenHash
    );

    if (!row) {
      res.status(401).json({ error: 'Invalid or expired session' });
      return;
    }

    if (new Date(row.expires_at).getTime() < Date.now()) {
      await db.run('DELETE FROM sessions WHERE token = ?', tokenHash);
      res.status(401).json({ error: 'Session expired' });
      return;
    }

    req.user = {
      id: Number(row.id),
      username: row.username,
      full_name: row.full_name,
      role: row.role,
    };
    req.token = token;
    req.tokenHash = tokenHash;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  if (req.user.role !== 'admin') {
    res.status(403).json({ error: 'Admin access required' });
    return;
  }
  next();
}
