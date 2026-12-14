import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { app } from './app.ts';
import { getDb } from './db.ts';

// Serve built frontend in production (local npm start)
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const port = Number(process.env.PORT ?? 3001);
getDb()
  .then(() => {
    app.listen(port, () => {
      console.log(`Inventory server running on http://localhost:${port}`);
    });
  })
  .catch((err) => {
    console.error('Failed to initialize database:', err);
    process.exit(1);
  });
