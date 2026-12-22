// ChessMind AI backend. Holds the Anthropic API key server-side (never sent to the browser)
// and exposes: /api/health, /api/vision (board image → FEN), /api/coach (streamed coaching chat),
// /api/videos/check (YouTube oEmbed availability check). In production it also serves dist/.
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';

const here = path.dirname(fileURLToPath(import.meta.url));
loadDotEnv(path.join(here, '..', '.env'));

const PORT = Number(process.env.PORT ?? 8787);
const MODEL = process.env.ANTHROPIC_MODEL ?? 'claude-opus-5-5';
const aiConfigured = Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
const client = aiConfigured ? new Anthropic() : null;

const app = express();
app.use(express.json({ limit: '12mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, ai: aiConfigured, model: aiConfigured ? MODEL : null, features: { vision: aiConfigured, coach: aiConfigured } });
});

const notConfigured = (res: express.Response) =>
  res.status(503).json({ error: 'AI is not configured on the server. Set ANTHROPIC_API_KEY in chessmind/.env and restart the server.', code: 'AI_NOT_CONFIGURED' });

// ---------- Vision: chessboard image → position ----------
const BoardReading = z.object({
  is_chessboard: z.boolean().describe('False if the image does not show a chessboard'),
  ranks: z.array(z.string()).describe('Exactly 8 strings, rank 8 first down to rank 1, each exactly 8 characters from a-file to h-file. Use KQRBNP for White, kqrbnp for Black, and "." for an empty square.'),
  orientation: z.enum(['white_bottom', 'black_bottom', 'unknown']).describe('Which side is at the bottom of the image as photographed'),
  side_to_move: z.enum(['w', 'b', 'unknown']).describe('Only if visible (e.g. a screenshot move indicator or highlighted last move); otherwise unknown'),
  uncertain_squares: z.array(z.string()).describe('Algebraic squares (like "e4") whose contents you are not confident about'),
  confidence: z.number().describe('Overall confidence 0..1 that every square is correct'),
  notes: z.string().describe('Short notes about problems: glare, cropped board, ambiguous pieces, etc.'),
});

const VISION_PROMPT = `You are a precise chess position recognition system.
Read the chessboard in the image square by square. Report the position in the requested JSON format.
Rules:
- Always report ranks from White's point of view: rank 8 first, files a→h, regardless of how the photo is oriented. If Black is at the bottom of the image, rotate your reading accordingly and set orientation to black_bottom. Use board coordinates printed on the board if visible.
- Do not guess. If a square is unclear (occluded, glare, ambiguous piece), give your best reading AND list the square in uncertain_squares.
- Never invent pieces to make the position look legal. Report what you see.
- Lower the confidence when the board is photographed at an angle, cropped, or blurry.`;

app.post('/api/vision', async (req, res) => {
  if (!client) return notConfigured(res);
  const { image, mediaType } = req.body ?? {};
  const allowed = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
  if (typeof image !== 'string' || !allowed.includes(mediaType)) return res.status(400).json({ error: 'Send {image: base64 string, mediaType: image/png|jpeg|webp|gif}.' });
  try {
    const response = await client.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      output_config: { effort: 'high', format: zodOutputFormat(BoardReading) },
      messages: [{ role: 'user', content: [
        { type: 'image', source: { type: 'base64', media_type: mediaType, data: image } },
        { type: 'text', text: VISION_PROMPT },
      ] }],
    });
    if (response.stop_reason === 'refusal') return res.status(422).json({ error: 'The model declined to analyse this image.' });
    const r = response.parsed_output;
    if (!r) return res.status(502).json({ error: 'The model did not return a readable board.' });
    if (!r.is_chessboard) return res.status(422).json({ error: 'No chessboard was detected in this image.', notes: r.notes });
    const ranks = r.ranks.slice(0, 8).map((row) => (row + '........').slice(0, 8).replace(/[^KQRBNPkqrbnp.]/g, '.'));
    while (ranks.length < 8) ranks.push('........');
    const placement = ranks.map((row) => row.replace(/\.+/g, (m) => String(m.length))).join('/');
    res.json({
      placement,
      orientation: r.orientation,
      sideToMove: r.side_to_move,
      uncertainSquares: r.uncertain_squares.filter((s) => /^[a-h][1-8]$/.test(s)),
      confidence: Math.max(0, Math.min(1, r.confidence)),
      notes: r.notes,
      model: response.model,
    });
  } catch (e) {
    apiError(res, e);
  }
});

// ---------- Coach: streamed chat ----------
const CoachBody = z.object({
  messages: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(8000) })).min(1).max(40),
  context: z.object({
    elo: z.number().optional(),
    level: z.string().optional(),
    mode: z.enum(['teach', 'explain']).default('teach'),
    weaknesses: z.array(z.string()).optional(),
    fen: z.string().optional(),
    engine: z.string().optional(),
    progress: z.string().max(1500).optional(),
    lang: z.enum(['he', 'en']).optional(),
  }).default({ mode: 'teach' }),
});

function coachSystem(ctx: z.infer<typeof CoachBody>['context']) {
  return `You are ChessMind Coach, a patient, expert chess coach inside a chess-learning app.
Student: estimated Elo ${ctx.elo ?? 'unknown'} (${ctx.level ?? 'unknown level'}). Detected weaknesses: ${ctx.weaknesses?.length ? ctx.weaknesses.join(', ') : 'none detected yet'}.
Adapt vocabulary and depth to the student's level: below 1000 use simple language and concrete rules of thumb; above 1600 discuss plans, structures and concrete variations.
Mode: ${ctx.mode === 'teach'
    ? 'PRACTICE / SOCRATIC. The student wants to learn. Do NOT reveal the best move or the answer straight away. Ask guiding questions, give hints in steps (what to look at: checks, captures, threats, weak squares), and only reveal the solution if the student explicitly asks for it or after they have tried.'
    : 'EXPLAIN. The student wants a direct, clear explanation.'}
Honesty rules:
- You cannot see a board unless a FEN is provided. Never claim to have run an engine. If engine data is given below, it comes from Stockfish running in the app; base concrete claims on it and say so. Without engine data, give principled explanations and say that the engine in the Analysis page can confirm.
- When you mention moves, use standard algebraic notation and only moves that are legal in the given position. If unsure about a concrete variation, say so.
- When recommending study, point to app sections: Puzzles (by theme), Academy lessons, Openings, Play vs bots, Analysis.
Keep answers focused (usually under 250 words) and use short paragraphs or bullet points.
${ctx.lang === 'he' ? 'Language: always answer in simple, friendly Hebrew (the student is a beginner). Keep move notation in standard English algebraic notation (e.g. Nf3, Bxf7+). Use the Hebrew tactic names: מזלג (fork), נעיצה (pin), שיפוד (skewer), התקפת גילוי (discovered attack), מט בשורה האחרונה (back-rank mate).' : ''}
${ctx.progress ? `Student progress recorded in the app (real data, use it to personalise and to remember what they have practised): ${ctx.progress}` : ''}
${ctx.fen ? `\nCurrent position (FEN): ${ctx.fen}` : ''}${ctx.engine ? `\nStockfish data from the app: ${ctx.engine}` : ''}`;
}

app.post('/api/coach', async (req, res) => {
  if (!client) return notConfigured(res);
  const parsed = CoachBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid request', details: parsed.error.issues.slice(0, 3) });
  const { messages, context } = parsed.data;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('X-Accel-Buffering', 'no');
  try {
    const stream = client.beta.messages.stream({
      model: MODEL,
      max_tokens: 8000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium' },
      system: coachSystem(context),
      messages,
    });
    stream.on('text', (t) => res.write(t));
    req.on('close', () => stream.abort());
    const final = await stream.finalMessage();
    if (final.stop_reason === 'refusal') res.write('\n\n[The coach could not answer this request.]');
    res.end();
  } catch (e) {
    if (!res.headersSent) return apiError(res, e);
    res.write(`\n\n[Error: ${(e as Error).message}]`);
    res.end();
  }
});

// ---------- Video availability (YouTube oEmbed) ----------
const videoCache = new Map<string, { ok: boolean; title?: string; author?: string; ts: number }>();
app.get('/api/videos/check', async (req, res) => {
  const ids = String(req.query.ids ?? '').split(',').filter((x) => /^[\w-]{11}$/.test(x)).slice(0, 40);
  const out: Record<string, { ok: boolean | null; title?: string; author?: string }> = {};
  await Promise.all(ids.map(async (id) => {
    const cached = videoCache.get(id);
    if (cached && Date.now() - cached.ts < 6 * 3600_000) { out[id] = cached; return; }
    try {
      const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + id)}`, { signal: AbortSignal.timeout(6000) });
      if (r.ok) {
        const j = (await r.json()) as { title?: string; author_name?: string };
        const v = { ok: true, title: j.title, author: j.author_name, ts: Date.now() };
        videoCache.set(id, v); out[id] = v;
      } else if (r.status === 404 || r.status === 401 || r.status === 400) {
        const v = { ok: false, ts: Date.now() }; videoCache.set(id, v); out[id] = v;
      } else out[id] = { ok: null };
    } catch {
      out[id] = { ok: null }; // network unavailable: unknown, not "missing"
    }
  }));
  res.json(out);
});

// ---------- Static frontend (production) ----------
const dist = path.join(here, '..', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { maxAge: '1h', index: false }));
  app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.listen(PORT, () => {
  console.log(`ChessMind API on http://localhost:${PORT} — AI ${aiConfigured ? `enabled (${MODEL})` : 'NOT configured (set ANTHROPIC_API_KEY)'}`);
});

function apiError(res: express.Response, e: unknown) {
  if (e instanceof Anthropic.AuthenticationError) return res.status(502).json({ error: 'The server\'s Anthropic API key was rejected. Check ANTHROPIC_API_KEY.' });
  if (e instanceof Anthropic.RateLimitError) return res.status(429).json({ error: 'AI rate limit reached. Please try again in a moment.' });
  if (e instanceof Anthropic.BadRequestError) return res.status(400).json({ error: 'The AI request was rejected: ' + e.message });
  if (e instanceof Anthropic.APIError) return res.status(502).json({ error: `AI service error (${e.status ?? 'network'}).` });
  console.error(e);
  return res.status(500).json({ error: 'Unexpected server error.' });
}

function loadDotEnv(file: string) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}
