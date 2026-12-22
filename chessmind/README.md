# ChessMind AI

A chess academy focused on improvement: engine analysis, engine-verified puzzles, interactive lessons and openings, Stockfish bots, progress tracking and an AI coach.

## Run

```bash
npm install
cp .env.example .env      # add ANTHROPIC_API_KEY to enable the AI features
npm run dev               # web on http://localhost:5173, API on :8787
```

Production: `npm run build && npm start` (serves `dist/` and the API on PORT, default 8787).

## What needs configuration

| Feature | Needs |
| --- | --- |
| Engine analysis, game review, puzzles, lessons, openings, bots, progress | Nothing: Stockfish 18 runs in the browser (WASM) |
| Board recognition from a photo, AI coach chat and explanations | `ANTHROPIC_API_KEY` in `.env` (server only; never sent to the browser). Optional `ANTHROPIC_MODEL`. |
| Video availability check | The backend must reach youtube.com (oEmbed) |

Without the key the app shows these features as "needs configuration"; nothing is simulated.

## Verification

- `npm test`: legality of every opening line, trap, lesson position and puzzle (62 tests)
- `npm run verify:puzzles`: re-verifies every puzzle with Stockfish (depth 20) and regenerates `src/data/puzzles.json`
- `npm run verify:lessons`: checks tactic exercises against the engine

Progress is saved in the browser's localStorage (`chessmind-progress-v1`).

## Piece artwork

| Set | Author | Licence |
| --- | --- | --- |
| Staunty (default) | sadsnake1, via the lichess project | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) — non-commercial use only |
| Chessnut | [Alexis Luengas](https://github.com/LexLuengas/chessnut-pieces) | Apache 2.0 |
| Classic | built into react-chessboard (Colin M.L. Burnett) | GPLv2+ |

If you use ChessMind commercially, switch the default piece set to Chessnut or Classic (`pieceSet` in `src/store/progress.ts`).
