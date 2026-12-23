# ChessMind AI

A chess academy focused on improvement: engine analysis, engine-verified puzzles, interactive lessons and openings, Stockfish bots, progress tracking and an AI coach.

## Run

```bash
npm install
cp .env.example .env      # add ANTHROPIC_API_KEY to enable the AI features
npm run dev               # web on http://localhost:5173, API on :8787
```

Production: `npm run build && npm start` (serves `dist/` and the API on PORT, default 8787).

## Training system (Hebrew, RTL)

- **Daily 20-minute session** (`/today`): 4 min tactics → 4 min animated concept → 5 min practice + quiz → 5 min position challenge against a bot → 2 min review. Autosaved; a day is passed only with ≥50% puzzle accuracy and ≥2/3 on the quiz, otherwise it is repeated with different puzzles.
- **7-day programme** (`src/lib/training.ts`), then adaptive days built from the weakest themes. The puzzle picker weights the day's themes and weak themes, targets the user's puzzle rating (lower while accuracy is low), and brings back missed puzzles (spaced repetition).
- **Concept academy** (`/concepts`, `src/data/concepts.ts`): 28 lessons with a step-by-step animated demo, a hands-on exercise, a common mistake and a quiz. Demo positions and moves are checked for legality in the tests.
- **Bots** 200–1500: 1500 uses Stockfish's `UCI_Elo`; 200–1200 use a shallow multi-PV search plus a level-based error model (mostly reasonable moves, sometimes a real mistake or blunder as judged by the engine), not random moves. Ratings are approximate.
- The dashboard separates the **self-reported real rating** from the **estimated training level** (puzzle rating blended with bot results). The app makes no promise about rating gains.

## What needs configuration

| Feature | Needs |
| --- | --- |
| Engine analysis, game review, puzzles, lessons, openings, bots, progress | Nothing: Stockfish 18 runs in the browser (WASM) |
| Board recognition from a photo, AI coach chat and explanations | `ANTHROPIC_API_KEY` in `.env` (server only; never sent to the browser). Optional `ANTHROPIC_MODEL`. |
| Video availability check | The backend must reach youtube.com (oEmbed) |

Without the key the app shows these features as "needs configuration"; nothing is simulated.

## Verification

- `npm test`: legality of every opening line, trap, lesson position, concept demo, programme challenge and puzzle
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

### Openings, puzzles and motion (update)
- 22 openings, each with a full Hebrew course (`openings-he.ts`, `openings-he-more.ts`, `openings-extra.ts`). Every line is checked for legality by the tests, and `npx tsx scripts/check-openings.ts` replays all main lines and variations through Stockfish (depth 13) and flags any move that loses more than 1.5 pawns (gambits excepted). Last run: 874 moves, 0 flagged.
- New concept lessons: x-ray, clearance, counting attackers/defenders, rule of the square, perpetual check, stalemate trick, Lucena position.
- 77 engine-verified puzzles (`node scripts/verify-puzzles.mjs`), plus a 3-minute "puzzle rush" mode.
- Board move animation (`src/components/MoveAnimator.tsx`): pieces lift and glide on an ease-out curve, knights hop in an arc, captures shrink and fade, promotions glow. Respects `prefers-reduced-motion`.
