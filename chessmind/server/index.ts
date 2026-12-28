// Runs the backend as a normal Node server. In production it also serves dist/.
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { app, aiConfigured, MODEL } from './app.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 8787);

// ---------- Static frontend (production) ----------
const dist = path.join(here, '..', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { maxAge: '1h', index: false }));
  app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.listen(PORT, () => {
  console.log(`ChessMind API on http://localhost:${PORT} — AI ${aiConfigured ? `enabled (${MODEL})` : 'NOT configured (set ANTHROPIC_API_KEY)'}`);
});
