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

## Coach 2.0 (update)

- **Mistake notebook / spaced repetition** (`src/lib/srs.ts`): every missed or hinted puzzle returns after 1, 3, 7 and 16 days; four clean solves on different days graduate it. Derived from the attempt log, so it can't drift out of sync. Due reviews come first in the daily session; Puzzles → "מחברת טעויות".
- **Personal coach** (`src/lib/coach.ts`): deterministic diagnosis from real data only — fast misses (< 12 s), hanging-piece accuracy, calculation breaks (`failMove` ≥ 2), threat detection in thinking drills, weakest theme, and error tags from reviewed games. Each finding shows its evidence; nothing is claimed without data. A session report (what went well / main mistake / what to change / personal exercise) closes every daily session.
- **Think like a master** (`/think`): hanging pieces and checks/captures are computed with chess.js (`src/lib/scan.ts`, unit-tested); the opponent's threat (null move), the candidate move and the predicted reply are graded by Stockfish. Calculation drill: enter a whole line on a frozen board; exact solution or Stockfish-checked move by move.
- **Daily session modes**: 5 min (quick, never advances the programme day), 20 min, 30 min (adds a thinking drill and an endgame drill).
- **Endgame course** (`/endgames`, `src/data/endgames.ts`): Q, R, two-bishop and B+N mates, K+P, square, Lucena — all played against full-strength Stockfish; start positions checked as wins (depth 22–24).
- **Game analysis in Hebrew** with "find it yourself" on your three biggest mistakes (a move within 0.5 of the engine's best counts), and pieces left en prise highlighted.
- **Bot styles** (`src/lib/botstyle.ts`): aggressive / defensive / punisher change which of the engine's acceptable moves the 200–1200 bots pick.
- **90-day roadmap** (`src/data/roadmap.ts`) on the Path page: skill-based stages, marked from the rating the user enters; explicitly no rating guarantees.

## Update: chess.com-style review, friends, and 20 more features

- **Move classification**: brilliant `!!`, great `!`, best, excellent, good, book, inaccuracy, mistake, miss, blunder. These come from Stockfish analysis plus explicit rules in `review.ts → refine()`:
  - **Brilliant**: a real sacrifice. The piece is left hanging, the loss is ≤ 25cp, and the position is not already winning.
  - **Great**: the only good move. The second engine line is ≥ 150cp worse.
  - **Miss**: you missed a mate or tactic, but the position is not lost.
  - **Book**: the move follows a main line or variation in the opening database.
- **Game summary table**: accuracy for both sides, a count per class, and the opening name. A "continue from here against a bot" button (`/play?fen=`, validated).
- **Playing friends** (`/friends`), three modes:
  1. **Same device**: optional board flip, clock, agreed draw or resign, review.
  2. **Online in real time**: through the `room` capability of the claude.ai artifact (presence only). Every incoming move is validated with chess.js (`friendgame.ts → mergeMoves`): only a legal move by the opponent's colour on top of the agreed history is accepted. Requirements: both players open the app inside claude.ai while signed in, and the friend has been given access via Share. Outside claude.ai the mode shows a clear notice.
  3. **By code / WhatsApp**: correspondence play with a `CM1.` code that holds the moves. A code with an illegal move is rejected.
- **Bot games**:
  - Time controls (clock with increment).
  - Blunder guard: warns before a move that leaves a piece hanging or allows mate in one.
  - Highlighting of threatened pieces.
  - Stockfish hint.
  - Games that used aids are marked "assisted" and don't count toward achievements.
- **My games** (`/games`): history, results per opponent, re-review, copy/download PGN. Friend games are not counted in the training-level estimate.
- **Vision trainers** (`/trainers`):
  - Daily puzzle: picked deterministically by date.
  - Coordinates in 30 seconds, without coordinates on the board.
  - Knight route: the minimum is computed with BFS.
  - "What's hanging?": real positions from the verified puzzles.
- **Achievements**: 17, computed from real data only.
- **Progress backup/restore**: a JSON file, validated before it replaces anything.
- **Vibration on phones**: on capture, check and mistakes. Can be switched off.

## Update: bigger board and calmer UX

- The board fills the available space.
  - The side panel is narrower.
  - On phones the board spans the full screen width.
- You can resize the board by dragging its corner or with −/+.
- Focus mode hides the navigation and leaves a large board. Esc exits it.
- Flip the board with the button or F.
- A mute button.
- Puzzles:
  - The side panel moves below the board.
  - The action bar (hint / solution / next puzzle) sticks to the bottom of the screen, so you don't need to scroll.
  - A short result line.
  - The board enters with a short animation, and a glow appears when you solve the puzzle.
- Softer, quieter sounds, with a volume control in settings.
- Move animation: a single smooth glide instead of a jump with a ripple.

## Update: human-like bot and 703 more puzzles

- **Human-like bot** (`src/lib/humanbot.ts`). Stockfish still evaluates every candidate move; only the choice among them is "human":
  - Plays real opening theory from the app's verified lines. How deep it knows theory depends on its level.
  - Almost always recaptures, and prefers captures, checks and moving a piece that's under attack.
  - Mistakes are the kind a person at that level makes: missing a backward move, or the opponent's quiet threat. It seldom hangs the piece it just moved, unless the level is very low.
  - Strength comes from a temperature over the engine evaluations (softmax): the lower the level, the further it strays from the best move.
  - Reply time is human too: quick recaptures and theory, longer thinks in complex positions.
- **703 new puzzles from real games**, taken from the Lichess puzzle database (CC0).
  - Every one was re-verified locally with Stockfish by `scripts/import-lichess.mjs`:
    - the position is legal;
    - every one of your moves is the engine's best at depth 16 (or an equally fast mate);
    - a mate line ends in checkmate;
    - any other line ends at least +2.0 for you.
  - 15 candidates were rejected.
  - The Hebrew text for these puzzles is composed from the verified solution and the app's theme explanation. Each puzzle links to the original game.
  - Ratings are shifted down by 250 to match the app's scale; the original Lichess rating is shown.

## Update: gambit course (30 gambits) with engine verdicts

- `src/data/gambits.ts` adds 30 gambits, each with an English and a Hebrew course:
  - **White:** QGA, Evans, Smith-Morra, Danish, Scotch, Italian (Møller), Blackmar-Diemer, Vienna, Halloween, Jerome, Staunton, Milner-Barry, Wing, Göring, Cochrane, Caro-Kann Alien.
  - **Black:** King's Gambit Accepted (Fischer), Budapest, Benko, Modern Benoni, Albin, Falkbeer, Latvian, Elephant, Englund, Schliemann, Marshall, Tarrasch (Schara-Hennig), Stafford, Blumenfeld.
  - Every line is checked for legality in tests, and every trap that ends in `#` is checked to be mate.
- `scripts/eval-gambits.ts` measures each gambit with Stockfish at depth 20 and writes `src/data/gambit-evals.json`. It records three evaluations: after the offer, after acceptance, and at the end of the main line. The verdict shown in the app (sound / playable / dubious / unsound) is computed only from these numbers.
- The bot does not use gambits measured as dubious or unsound as opening theory.
- The openings page has a "Gambits" tab with an explanation and a "Recommended first" section.

## Update: full-screen game room and a 10-second bot

- **Game room** (`src/components/GameRoom.tsx`): a bot game covers the whole screen. In landscape the board takes the full height with one side panel; in portrait it takes the full width.
  - Browse earlier moves by clicking them or with the arrow keys. Undo also works while the bot is thinking.
  - Resigning needs a second tap. The result appears over the board and can be closed.
- **Bot pace** (`src/lib/activegame.ts`): 10 seconds per move by default, or 3 / 5 / 15. "Play now" skips the wait. In a clock game the bot uses at most 1/25 of its remaining time. The wait is only pacing; it doesn't make the bot stronger.
- **Unfinished games** are saved after every move and can be resumed. The saved moves are replayed and validated with chess.js.
- **Lobby** (`src/components/BotLobby.tsx`): each bot is a piece whose rank grows with its strength.

## Update: friend games in full screen

- All three friend modes use the same full-screen screen as bot games (`src/components/RoomShell.tsx`): move browsing, sound, flip, two-tap resign and draw, and the result over the board.
- Leaving or refreshing keeps the game on the device (`src/lib/friendsave.ts`); saved moves are validated with chess.js before the game is resumed.
- **Online:** the invitation code opens in its own dialog. The clocks pause while the friend is disconnected. A game that ends on the friend's move is now saved with that last move.
- **By code:** the message to send opens after your move, and the friend's reply is pasted in its own dialog.

## Deploy to Vercel

1. In Vercel: **Add New → Project** and import the repository. If the app is in a subfolder of the repository, set **Root Directory** to `chessmind`. `vercel.json` holds the build settings.
2. Optional, for the AI coach and photo-to-board: add `ANTHROPIC_API_KEY` under **Settings → Environment Variables** and redeploy. The key stays in the server function. Anyone with the site's address can then use it, so set a spending limit on the key.

Without the key everything else works, and the AI features say that they need configuration. Real-time online play needs claude.ai; on Vercel, play a friend on the same device or by code.

## Update: puzzles rebuilt

- **Full-screen puzzle room** (`src/components/PuzzleRoom.tsx`): the board fills the window; one banner says whose move it is and what happened; hint / solution / next are always on screen. Enter goes to the next puzzle.
- **One state machine** (`src/lib/usePuzzle.ts`) shared by the puzzles page, daily session, lessons and trainers. Opponent replies, engine checks and solution playback are cancelled when the player does something else, so an old move can't land on a new puzzle.
- **Judging** (`src/lib/puzzlelogic.ts`, unit-tested): a different move is checked with Stockfish on every turn, including the first. As good as the solution = accepted; clearly winning but weaker = taken back with no penalty; otherwise wrong, with the opponent's reply drawn on the board.
- "Try again" goes back one move, not to the start. The theme is hidden until a hint is requested or the puzzle ends.
- Rush and streak no longer repeat puzzles within a run; rush has no hints or solutions; the review list is fixed when a review starts.
- The easy / medium / hard cut points follow the real rating spread of the collection.

## Update: full-screen daily session

- `/today` is now a short start page; the session opens full screen (`src/components/DayRoom.tsx`, `?on=<id>`), so the back button leaves it and progress is kept.
- Every part uses one layout, `src/components/Stage.tsx`: banner, board, actions, details. The same components sit inside a normal page in Concepts, Think and Endgames.
- The top bar shows the part, its remaining time, progress per part and a skip button. Time counts only while the session is open and the tab is visible.
- Restarting or leaving a position challenge cancels the bot's pending move. The challenge bot now waits 2–3.5 seconds before moving.
- If Stockfish can't load, "Think" says so instead of claiming the player is in check.
