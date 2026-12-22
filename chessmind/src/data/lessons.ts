// Academy lessons. Positions/moves are validated by content.test.ts (legality) and
// exercises of kind 'tactic' are additionally checked against Stockfish by scripts/verify-lessons.mjs.
export type Arrow = [string, string];
export interface LessonSection { heading: string; text: string; beginner?: string; advanced?: string; fen?: string; arrows?: Arrow[]; highlights?: string[] }
export interface LessonExample { title: string; fen?: string; moves: string[]; caption: string }
export interface LessonExercise { prompt: string; fen: string; accept: string[]; kind: 'tactic' | 'concept'; hint: string; explanation: string }
export interface QuizQuestion { q: string; options: string[]; answer: number; why: string }
export interface Lesson {
  id: string; title: string; category: 'Opening' | 'Tactics' | 'Strategy' | 'Calculation' | 'Endgame';
  level: 'Beginner' | 'Intermediate' | 'Advanced'; minutes: number; summary: string;
  sections: LessonSection[]; examples: LessonExample[]; exercises: LessonExercise[]; quiz: QuizQuestion[];
  related: { puzzleThemes: string[]; openings: string[] };
}

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const LESSONS: Lesson[] = [
  {
    id: 'opening-principles', title: 'Opening Principles', category: 'Opening', level: 'Beginner', minutes: 10,
    summary: 'The three golden rules of the opening: control the centre, develop your pieces, castle your king.',
    sections: [
      { heading: 'Why the centre matters', text: 'Pieces in the centre control more squares and can reach either side of the board quickly. A knight on e4 attacks eight squares; a knight on h1 attacks only two.', beginner: 'Think of the centre as the high ground: whoever controls it sees and reaches everything first.', advanced: 'Centre control can be occupation (pawns on e4/d4) or influence from a distance (fianchettoed bishops, flank pawns like c4) — the hypermodern approach.', fen: START, arrows: [['e2', 'e4'], ['d2', 'd4']], highlights: ['d4', 'e4', 'd5', 'e5'] },
      { heading: 'Develop pieces, not pawns', text: 'In the first ten moves, bring out knights and bishops before moving the same piece twice. Each move should bring a new piece into play.', beginner: 'Every piece sitting on its starting square is a soldier who has not joined the battle yet.', advanced: 'Tempo counts: a gambit gives up material to gain development. Count developed pieces when deciding whether to open the position.' },
      { heading: 'Castle early', text: 'Castling tucks the king away behind pawns and connects your rooks. Most strong players castle within the first ten moves.', beginner: 'Your king is safest in the corner, behind a wall of pawns.', advanced: 'Delay castling only with a reason: unclear where the opponent\'s attack will come from, or when the king is safe in a closed centre.' },
    ],
    examples: [
      { title: 'A model start', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O', 'Nf6'], caption: 'Both sides grab the centre, develop knights before bishops and White castles on move four.' },
      { title: 'What not to do', moves: ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'g6', 'Qf3', 'Nf6'], caption: 'An early queen attack is easily repelled; Black develops with tempo while the white queen moves twice.' },
    ],
    exercises: [
      { prompt: 'White to move. Make a move that fights for the centre.', fen: START, accept: ['e4', 'd4', 'c4', 'Nf3'], kind: 'concept', hint: 'Pawns on e4 or d4 occupy the centre; c4 and Nf3 control it.', explanation: 'e4 and d4 occupy the centre directly; c4 and Nf3 influence d5/e5. All four are among the most popular first moves.' },
      { prompt: 'White to move after 1.e4 e5. Develop a piece toward the centre.', fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', accept: ['Nf3', 'Nc3', 'Bc4'], kind: 'concept', hint: 'Knights before bishops is a good rule of thumb.', explanation: 'Nf3 develops and attacks e5; Nc3 and Bc4 also develop toward the centre.' },
    ],
    quiz: [
      { q: 'Which squares form the centre?', options: ['a1, h1, a8, h8', 'd4, e4, d5, e5', 'c3, f3, c6, f6', 'The 4th rank'], answer: 1, why: 'The four central squares are d4, e4, d5 and e5.' },
      { q: 'What is usually the biggest problem with an early queen move?', options: ['The queen is too weak', 'It can be attacked by developing moves, losing time', 'It is illegal before move 5', 'It blocks castling'], answer: 1, why: 'The opponent develops pieces with tempo by attacking the queen.' },
      { q: 'Why do we castle?', options: ['To win a pawn', 'King safety and rook connection', 'To attack the opponent\'s king', 'It is mandatory'], answer: 1, why: 'Castling protects the king and activates the rook.' },
    ],
    related: { puzzleThemes: ['opening'], openings: ['italian', 'london'] },
  },
  {
    id: 'piece-development', title: 'Piece Development', category: 'Opening', level: 'Beginner', minutes: 10,
    summary: 'Where each piece belongs in the opening and how to avoid blocking your own pieces.',
    sections: [
      { heading: 'Knights before bishops', text: 'Knights have fewer good squares (usually f3/c3 for White), while bishops have many options. Developing knights first keeps your bishop choices flexible.', fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p3/4P3/2N2N2/PPPP1PPP/R1BQKB1R w KQkq - 4 4', highlights: ['c3', 'f3', 'c6', 'f6'] },
      { heading: 'Do not block your pieces', text: 'Avoid moves like d3 before developing the c1-bishop or putting a knight on d2 in front of the queen\'s bishop when it has no other route.', beginner: 'Before moving, check: does this move close the door for another piece?', advanced: 'Sometimes "bad" squares are fine if the piece reroutes later (Nbd2–f1–g3 in the Italian/Spanish).' },
      { heading: 'Connect your rooks', text: 'Development is complete when your minor pieces are out, the king has castled and the queen has stepped off the back rank so the rooks see each other.' },
    ],
    examples: [
      { title: 'Full development in eight moves', moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O', 'Nf3', 'Nbd7'], caption: 'Both sides develop every minor piece and Black castles. Each move brings a new piece into play.' },
    ],
    exercises: [
      { prompt: 'White to move after 1.e4 e5 2.Nf3 Nc6. Develop your light-squared bishop actively.', fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', accept: ['Bc4', 'Bb5'], kind: 'concept', hint: 'The bishop can aim at f7 or at the knight defending e5.', explanation: 'Bc4 (Italian) targets f7; Bb5 (Ruy López) pressures the defender of e5. Both develop and prepare castling.' },
      { prompt: 'White to move. Your minor pieces are out — complete your development.', fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 6 5', accept: ['O-O', 'd3'], kind: 'concept', hint: 'Your king is still in the centre.', explanation: 'Castling (O-O) is the natural move: it protects the king and brings the rook to f1. d3 is also fine, opening the c1-bishop.' },
    ],
    quiz: [
      { q: 'Which move blocks White\'s c1-bishop?', options: ['Nf3', 'e4', 'd3 with a pawn on e3 too', 'Nc3'], answer: 2, why: 'Pawns on both d3 and e3 shut in the c1-bishop.' },
      { q: 'When is development "complete"?', options: ['After moving all pawns', 'When the rooks are connected', 'After the first capture', 'After 20 moves'], answer: 1, why: 'Connected rooks mean the minor pieces, king and queen have left the back rank.' },
      { q: 'Why develop knights before bishops?', options: ['Knights are stronger', 'Knights have fewer good squares, so committing them first keeps bishop options open', 'Bishops cannot move early', 'It is a rule'], answer: 1, why: 'Flexibility: you choose the bishop\'s square once you see the opponent\'s setup.' },
    ],
    related: { puzzleThemes: ['opening'], openings: ['italian', 'queens-gambit'] },
  },
  {
    id: 'center-control', title: 'Center Control', category: 'Strategy', level: 'Beginner', minutes: 12,
    summary: 'Occupying vs. controlling the centre, pawn breaks and what to do when your opponent grabs space.',
    sections: [
      { heading: 'Occupy or control', text: 'You can occupy the centre with pawns (e4/d4) or control it with pieces from a distance. Both strategies are valid.', fen: 'rnbqkb1r/pppppp1p/5np1/8/2PP4/2N5/PP2PPPP/R1BQKBNR b KQkq - 1 3', highlights: ['d4', 'c4'], advanced: 'The King\'s Indian lets White build a big centre and then attacks it with ...e5 or ...c5.' },
      { heading: 'Pawn breaks', text: 'A pawn break is a pawn move that challenges the opponent\'s centre (for example ...c5 against d4). Breaks open lines for your pieces.', beginner: 'If your opponent has a strong pawn in the centre, attack it with one of your pawns.' },
      { heading: 'Don\'t give up the centre for free', text: 'Trading a central pawn for a wing pawn (like ...cxd4 in the Sicilian) is usually good for the side keeping the central pawn.' },
    ],
    examples: [
      { title: 'Striking back with ...d5', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4', 'exd4', 'cxd4', 'Bb4+', 'Bd2', 'Bxd2+', 'Nbxd2', 'd5'], caption: 'White builds a big centre; Black immediately hits it with ...d5 to avoid being squeezed.' },
    ],
    exercises: [
      { prompt: 'Black to move after 1.d4 Nf6 2.c4 g6 3.Nc3 Bg7 4.e4 d6 5.Nf3 O-O 6.Be2. Strike at White\'s centre.', fen: 'rnbq1rk1/ppp1ppbp/3p1np1/8/2PPP3/2N2N2/PP2BPPP/R1BQK2R b KQ - 3 6', accept: ['e5', 'c5'], kind: 'concept', hint: 'A pawn move that attacks d4.', explanation: '...e5 (the main line) or ...c5 challenge the d4 pawn, the heart of White\'s centre.' },
      { prompt: 'White to move. Occupy the centre with tempo.', fen: 'rnbqkb1r/pppppppp/5n2/8/3P4/8/PPP1PPPP/RNBQKBNR w KQkq - 1 2', accept: ['c4', 'Nf3', 'Bf4', 'Nc3'], kind: 'concept', hint: 'The knight on f6 prevents e4 for now.', explanation: 'c4 grabs space and controls d5; Nf3, Nc3 and Bf4 develop while keeping central control. e4 here would simply drop a pawn.' },
    ],
    quiz: [
      { q: 'What is a "pawn break"?', options: ['A pawn that cannot move', 'A pawn move that challenges the opponent\'s pawn structure', 'Losing a pawn', 'Promoting a pawn'], answer: 1, why: 'Breaks like ...c5 or f4 attack the opponent\'s pawns and open lines.' },
      { q: 'Which approach is called "hypermodern"?', options: ['Occupying the centre with all pawns', 'Controlling the centre from a distance, then attacking it', 'Ignoring the centre', 'Only playing on the flanks'], answer: 1, why: 'Hypermodern openings like the King\'s Indian control the centre with pieces and strike later.' },
      { q: 'After 1.e4 c5 2.Nf3 d6 3.d4 cxd4, what did Black gain?', options: ['Nothing', 'A central pawn majority (traded c-pawn for d-pawn)', 'A queen', 'Castling rights'], answer: 1, why: 'Black traded a wing pawn for White\'s central d-pawn.' },
    ],
    related: { puzzleThemes: [], openings: ['kings-indian', 'sicilian-najdorf'] },
  },
  {
    id: 'king-safety', title: 'King Safety', category: 'Strategy', level: 'Beginner', minutes: 12,
    summary: 'Pawn shields, back-rank weaknesses, and how to keep your king out of trouble.',
    sections: [
      { heading: 'The pawn shield', text: 'After castling, the pawns in front of your king (f2, g2, h2) are its shield. Every pawn move there creates weak squares.', fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', highlights: ['f7', 'g7', 'h7'] },
      { heading: 'The back rank', text: 'A king with no escape squares can be mated on the back rank. Making "luft" (h3 or g3) at a quiet moment often prevents disaster.', beginner: 'Give your king a little window to escape through — just one pawn move.', advanced: 'Luft is not free: h3 can become a target (sacrifices on h3, g4 pawn levers). Choose the moment and the pawn carefully.', fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', arrows: [['d1', 'd8']] },
      { heading: 'Keep the king out of the open centre', text: 'A king on e1/e8 with the e- and d-files open is exposed to rook and queen checks. Castle before the centre opens.' },
    ],
    examples: [
      { title: 'Back-rank mate', fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', moves: ['Rd8#'], caption: 'Black\'s own pawns trap the king.' },
    ],
    exercises: [
      { prompt: 'Black to move. White threatens Rd8#. Prevent it.', fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 b - - 0 1', accept: ['h6', 'g6', 'f6', 'Kf8', 'h5', 'g5', 'f5'], kind: 'concept', hint: 'Give your king an escape square, or bring it toward the centre.', explanation: 'Any of ...h6, ...g6, ...f6 creates luft; ...Kf8 also stops the mate. ...h6 is the most common, because it weakens the king the least.' },
      { prompt: 'White to move: find the checkmate on f7.', fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', accept: ['Qxf7#'], kind: 'tactic', hint: 'f7 is defended only by the king.', explanation: 'Qxf7# — Scholar\'s Mate. The queen is protected by the bishop on c4.' },
    ],
    quiz: [
      { q: 'What is "luft"?', options: ['A type of gambit', 'An escape square for the king', 'A rook manoeuvre', 'An opening'], answer: 1, why: 'German for "air": a flight square, usually made with h3/h6.' },
      { q: 'Which is the most dangerous for a king that has not castled?', options: ['A closed centre', 'Open central files', 'Many minor pieces on the board', 'A queen trade'], answer: 1, why: 'Open d/e-files let rooks and queens attack the king directly.' },
      { q: 'Why are pawn moves in front of the castled king risky?', options: ['They are illegal', 'They create weak squares and open lines', 'They lose material', 'They block your rooks'], answer: 1, why: 'Pawns cannot move backwards; weaknesses are permanent.' },
    ],
    related: { puzzleThemes: ['backRank', 'mateIn1'], openings: [] },
  },
  {
    id: 'tactical-patterns', title: 'Tactical Patterns', category: 'Tactics', level: 'Beginner', minutes: 15,
    summary: 'Forks, pins, skewers and discovered attacks — the building blocks of every combination.',
    sections: [
      { heading: 'The fork', text: 'One piece attacks two or more enemy pieces at once. Knights are the most famous forkers because their attack cannot be blocked.', fen: '6k1/3q1p1p/8/3N4/8/8/5PPP/6K1 w - - 0 1', arrows: [['d5', 'f6']], highlights: ['g8', 'd7'] },
      { heading: 'The pin', text: 'A piece cannot move (or should not) because a more valuable piece stands behind it. An absolute pin (against the king) makes moving illegal.', fen: '6k1/6pp/4q3/8/8/1P6/6PP/5BK1 w - - 0 1', arrows: [['f1', 'c4']], highlights: ['e6', 'g8'] },
      { heading: 'The skewer', text: 'A "reverse pin": the more valuable piece is in front. When it moves away, the piece behind it is captured.', fen: '8/7B/4k3/8/8/8/q5PP/7K w - - 0 1', arrows: [['h7', 'g8']], highlights: ['e6', 'a2'] },
      { heading: 'Discovered attack', text: 'Moving one piece uncovers an attack by another. If the moving piece also gives check, the opponent cannot deal with both threats.', fen: '3q2k1/1b3ppp/8/8/8/3B4/5PPP/3Q2K1 w - - 0 1', arrows: [['d3', 'h7'], ['d1', 'd8']] },
    ],
    examples: [
      { title: 'Royal fork', fen: '6k1/3q1p1p/8/3N4/8/8/5PPP/6K1 w - - 0 1', moves: ['Nf6+', 'Kf8', 'Nxd7+'], caption: 'The knight checks the king and attacks the queen.' },
    ],
    exercises: [
      { prompt: 'White to move: fork the king and queen.', fen: '6k1/3q1p1p/8/3N4/8/8/5PPP/6K1 w - - 0 1', accept: ['Nf6+'], kind: 'tactic', hint: 'Look for a knight check.', explanation: 'Nf6+ forks Kg8 and Qd7.' },
      { prompt: 'White to move: pin and win the queen.', fen: '6k1/6pp/4q3/8/8/1P6/6PP/5BK1 w - - 0 1', accept: ['Bc4'], kind: 'tactic', hint: 'Queen and king share a diagonal.', explanation: 'Bc4 pins the queen; Qxc4 bxc4 wins it for a bishop.' },
      { prompt: 'White to move: skewer the king and queen.', fen: '8/7B/4k3/8/8/8/q5PP/7K w - - 0 1', accept: ['Bg8+'], kind: 'tactic', hint: 'Check along the a2–g8 diagonal.', explanation: 'Bg8+ and Bxa2 next.' },
    ],
    quiz: [
      { q: 'In a skewer, which piece is in front?', options: ['The less valuable one', 'The more valuable one', 'Always a pawn', 'It does not matter'], answer: 1, why: 'The valuable piece must move away, exposing the one behind.' },
      { q: 'An absolute pin is a pin against…', options: ['The queen', 'A rook', 'The king', 'A pawn'], answer: 2, why: 'A piece pinned to its king cannot legally move off the line.' },
      { q: 'Why is a discovered check so strong?', options: ['It is always mate', 'The moving piece can do damage while the opponent must answer the check', 'It wins the queen automatically', 'It cannot be blocked'], answer: 1, why: 'Two threats at once: the check and whatever the moving piece does.' },
    ],
    related: { puzzleThemes: ['fork', 'pin', 'skewer', 'discoveredAttack'], openings: [] },
  },
  {
    id: 'positional-play', title: 'Positional Play', category: 'Strategy', level: 'Intermediate', minutes: 15,
    summary: 'Good and bad pieces, outposts, weak squares and how to improve your position when there are no tactics.',
    sections: [
      { heading: 'Weak squares and outposts', text: 'An outpost is a square that can no longer be attacked by enemy pawns. A knight on an outpost in the opponent\'s half is often worth more than a rook.', fen: '6k1/pp3ppp/3p4/2pP4/2P5/2N5/PP3PPP/6K1 w - - 0 1', highlights: ['e4', 'b5'], beginner: 'Find a square where enemy pawns can never chase your knight away.' },
      { heading: 'Good bishop, bad bishop', text: 'A bishop is "bad" when its own pawns stand on squares of its colour, blocking it. Put your pawns on the opposite colour of your bishop.', advanced: 'A bad bishop can still be a good defender. Trade your bad bishop or reroute it outside the pawn chain (...Bd7–e8–h5 in the French).' },
      { heading: 'Improve your worst piece', text: 'When nothing is happening, find your least active piece and give it a better square. This simple question guides most quiet moves of strong players.' },
    ],
    examples: [
      { title: 'Knight heading to the outpost', fen: '6k1/pp3ppp/3p4/2pP4/2P5/2N5/PP3PPP/6K1 w - - 0 1', moves: ['Ne4', 'Kf8', 'Kf1'], caption: 'The knight on e4 attacks d6 and c5. Only a later ...f5 can challenge it.' },
    ],
    exercises: [
      { prompt: 'White to move. Bring the knight to a strong central square.', fen: '6k1/pp3ppp/3p4/2pP4/2P5/2N5/PP3PPP/6K1 w - - 0 1', accept: ['Ne4', 'Nb5'], kind: 'concept', hint: 'Which squares can the knight reach that attack the d6-pawn?', explanation: 'Ne4 centralises and hits d6 and c5. Nb5 attacks d6 and a7, although ...a6 can kick it away.' },
      { prompt: 'White to move. Your rook is passive — put it on the open file.', fen: '6k1/pp3ppp/2p5/8/8/2P5/PP3PPP/R5K1 w - - 0 1', accept: ['Rd1', 'Re1'], kind: 'concept', hint: 'Which files have no pawns at all?', explanation: 'The d- and e-files are open. Rooks belong on open files, where they can later invade the 7th rank.' },
    ],
    quiz: [
      { q: 'What makes a square an "outpost"?', options: ['It is in the centre', 'Enemy pawns can no longer attack it', 'It is protected by the queen', 'It is on the 8th rank'], answer: 1, why: 'Without enemy pawns able to kick it, a piece there is very stable.' },
      { q: 'A "bad" bishop is one that…', options: ['Is pinned', 'Is blocked by its own pawns on its colour', 'Has been captured', 'Is on the back rank'], answer: 1, why: 'Own pawns on the bishop\'s colour restrict it.' },
      { q: 'What should you do in a quiet position?', options: ['Attack immediately', 'Improve your least active piece', 'Push all pawns', 'Offer a draw'], answer: 1, why: 'Piece improvement is the core of positional play.' },
    ],
    related: { puzzleThemes: [], openings: ['french', 'caro-kann'] },
  },
  {
    id: 'pawn-structures', title: 'Pawn Structures', category: 'Strategy', level: 'Intermediate', minutes: 15,
    summary: 'Isolated, doubled, backward and passed pawns — the skeleton of every position.',
    sections: [
      { heading: 'Passed pawns', text: 'A passed pawn has no enemy pawns in front of it or on neighbouring files. "Passed pawns must be pushed."', fen: '6k1/ppp5/8/PPP5/8/8/8/6K1 w - - 0 1', highlights: ['a5', 'b5', 'c5'] },
      { heading: 'Isolated pawns', text: 'An isolated pawn has no friendly pawns on adjacent files. It can be a weakness (it needs piece protection) but also gives open lines and outposts for its owner.', advanced: 'The isolated queen\'s pawn (IQP): in the middlegame it supports e5/c5 outposts and attacking chances; in the endgame it tends to be weak. Trade pieces against it.' },
      { heading: 'Doubled and backward pawns', text: 'Doubled pawns cannot protect each other. A backward pawn cannot advance safely and the square in front of it is often a great outpost for the opponent.' },
    ],
    examples: [
      { title: 'Creating a passed pawn by breakthrough', fen: '6k1/ppp5/8/PPP5/8/8/8/6K1 w - - 0 1', moves: ['b6', 'axb6', 'c6', 'bxc6', 'a6'], caption: 'Three pawns against three: two sacrifices create an unstoppable passer.' },
    ],
    exercises: [
      { prompt: 'White to move and win: break through!', fen: '6k1/ppp5/8/PPP5/8/8/8/6K1 w - - 0 1', accept: ['b6'], kind: 'tactic', hint: 'Sacrifice the middle pawn.', explanation: '1.b6! cxb6 2.a6! or 1...axb6 2.c6! — one pawn always gets through.' },
      { prompt: 'White to move. Which pawn move creates a passed pawn immediately?', fen: '6k1/5ppp/8/1p6/PP6/8/5PPP/6K1 w - - 0 1', accept: ['axb5'], kind: 'concept', hint: 'Captures can change the structure.', explanation: 'axb5 leaves White with a passed b-pawn: no black pawns remain on the a-, b- or c-files.' },
    ],
    quiz: [
      { q: 'A passed pawn has…', options: ['Already moved twice', 'No enemy pawns ahead on its own or adjacent files', 'A rook behind it', 'Reached the 7th rank'], answer: 1, why: 'Nothing can stop it with a pawn.' },
      { q: 'What is the main drawback of an isolated pawn?', options: ['It cannot move', 'It cannot be defended by other pawns', 'It is always lost', 'It blocks the king'], answer: 1, why: 'Pieces must defend it, which makes them passive.' },
      { q: 'Doubled pawns are weak mainly because…', options: ['They cannot protect each other', 'They move backward', 'They count as one pawn', 'They block the queen'], answer: 0, why: 'Pawns protect diagonally; doubled pawns on one file can\'t do so.' },
    ],
    related: { puzzleThemes: ['endgame'], openings: ['queens-gambit'] },
  },
  {
    id: 'piece-activity', title: 'Piece Activity', category: 'Strategy', level: 'Intermediate', minutes: 12,
    summary: 'Rooks on open files and the 7th rank, centralised knights, and why activity often beats material.',
    sections: [
      { heading: 'Rooks on open files', text: 'A rook belongs on an open file (no pawns) or half-open file (only enemy pawns). From there it can invade the opponent\'s camp.', fen: '6k1/pp3ppp/2p5/8/8/2P5/PP3PPP/R5K1 w - - 0 1', arrows: [['a1', 'd1']] },
      { heading: 'The 7th rank', text: 'A rook on the 7th (2nd for Black) attacks pawns that are still on their starting squares and confines the enemy king.' },
      { heading: 'Activity vs. material', text: 'An active position can be worth a pawn or more. Before grabbing material, ask whether your pieces will become passive.', advanced: 'Rook endgames: an active rook (attacking pawns, cutting off the king) is often worth a full pawn — passive defence usually loses.' },
    ],
    examples: [
      { title: 'Open file, then invasion', fen: '6k1/pp3ppp/2p5/8/8/2P5/PP3PPP/R5K1 w - - 0 1', moves: ['Rd1', 'Kf8', 'Rd7', 'b5', 'Rxa7'], caption: 'The rook takes the open file and invades the 7th rank.' },
    ],
    exercises: [
      { prompt: 'White to move. Activate the rook.', fen: '6k1/pp3ppp/2p5/8/8/2P5/PP3PPP/R5K1 w - - 0 1', accept: ['Rd1', 'Re1'], kind: 'concept', hint: 'Open files only.', explanation: 'Rd1 or Re1 seizes an open file, preparing Rd7/Re7.' },
      { prompt: 'White to move: use your active pieces to win the queen.', fen: '4k3/pppq1ppp/8/4N3/8/8/PPP2PPP/4R1K1 w - - 0 1', accept: ['Nxd7+'], kind: 'tactic', hint: 'The knight is shielding the e-file.', explanation: 'Nxd7+ — the knight takes the queen with discovered check from the e1-rook.' },
    ],
    quiz: [
      { q: 'Where is a rook usually strongest?', options: ['In the corner', 'On an open file or the 7th rank', 'Behind its own pawns', 'Next to the king'], answer: 1, why: 'Open lines give rooks their scope.' },
      { q: 'A half-open file has…', options: ['No pawns', 'Only enemy pawns (from your perspective)', 'Only your pawns', 'One pawn of each side'], answer: 1, why: 'Your rook can attack the enemy pawn on it.' },
      { q: 'In rook endgames, which is usually better?', options: ['A passive rook defending pawns', 'An active rook attacking and cutting off the king', 'Keeping the rook on the back rank', 'Trading rooks at any cost'], answer: 1, why: 'Activity is the key principle of rook endgames.' },
    ],
    related: { puzzleThemes: ['discoveredAttack'], openings: [] },
  },
  {
    id: 'calculation', title: 'Calculation', category: 'Calculation', level: 'Intermediate', minutes: 15,
    summary: 'How to calculate forcing lines accurately: checks, captures and threats, and seeing to the end.',
    sections: [
      { heading: 'Forcing moves first', text: 'Checks, captures and threats limit the opponent\'s replies, so they are the easiest to calculate. Look at them first — for both sides.', beginner: 'Before every move, ask: what are all my checks? all my captures? all my threats?' },
      { heading: 'Calculate to a quiet position', text: 'Do not stop calculating in the middle of an exchange. Continue until no more forcing moves remain, then evaluate.', advanced: 'Use "blunder check" at the end: in the final position, what is the opponent\'s best forcing reply?' },
      { heading: 'Visualise', text: 'Train by solving puzzles without moving the pieces. Picture the board after each move in the line.', fen: '3r3k/6pp/7N/8/8/1Q6/8/6K1 w - - 0 1', arrows: [['b3', 'g8']] },
    ],
    examples: [
      { title: 'Philidor\'s Legacy', fen: '3r2k1/5Npp/8/8/8/1Q6/8/6K1 w - - 0 1', moves: ['Nh6+', 'Kh8', 'Qg8+', 'Rxg8', 'Nf7#'], caption: 'Every move is forcing: double check, queen sacrifice, smothered mate.' },
    ],
    exercises: [
      { prompt: 'White to move: mate in 2 starting with a sacrifice.', fen: '3r3k/6pp/7N/8/8/1Q6/8/6K1 w - - 0 1', accept: ['Qg8+'], kind: 'tactic', hint: 'Force the rook to block its own king.', explanation: '1.Qg8+! Rxg8 2.Nf7#.' },
      { prompt: 'White to move: mate in 3. Calculate it all before you move.', fen: '3r2k1/5Npp/8/8/8/1Q6/8/6K1 w - - 0 1', accept: ['Nh6+'], kind: 'tactic', hint: 'Start with a double check.', explanation: '1.Nh6+ Kh8 2.Qg8+ Rxg8 3.Nf7#.' },
    ],
    quiz: [
      { q: 'What does "CCT" stand for?', options: ['Castle, Centre, Tempo', 'Checks, Captures, Threats', 'Calculate, Check, Take', 'Count, Compare, Trade'], answer: 1, why: 'The forcing moves to examine first.' },
      { q: 'When should you stop calculating a line?', options: ['After two moves', 'When a quiet position is reached', 'When you find a capture', 'Never'], answer: 1, why: 'Stopping mid-exchange leads to miscounting material.' },
      { q: 'A double check can only be answered by…', options: ['Capturing a checking piece', 'Blocking', 'Moving the king', 'Any move'], answer: 2, why: 'Two attackers cannot both be captured or blocked in one move.' },
    ],
    related: { puzzleThemes: ['mateIn2', 'mateIn3', 'sacrifice'], openings: [] },
  },
  {
    id: 'candidate-moves', title: 'Candidate Moves', category: 'Calculation', level: 'Intermediate', minutes: 12,
    summary: 'A structured thinking process: list several candidate moves before calculating any of them.',
    sections: [
      { heading: 'Don\'t fall in love with the first move', text: 'Strong players list two to four candidate moves before calculating. The first idea you see is often not the best.' },
      { heading: 'A thinking checklist', text: '1) What did my opponent\'s last move do? 2) What are my forcing moves? 3) What is my plan? 4) List candidates. 5) Calculate and compare. 6) Blunder-check the chosen move.', beginner: 'Before you touch a piece, look for your opponent\'s threat — then look for yours.' },
      { heading: 'Compare by final positions', text: 'After calculating each candidate, compare the positions you reach, not the moves themselves.', fen: '2r3k1/5ppp/p7/1p6/3q4/1B6/PP3PPP/2RQ2K1 w - - 0 1', arrows: [['c1', 'c8'], ['d1', 'd4']] },
    ],
    examples: [
      { title: 'Two captures, very different results', fen: '2r3k1/5ppp/p7/1p6/3q4/1B6/PP3PPP/2RQ2K1 w - - 0 1', moves: ['Rxc8+', 'Qd8', 'Rxd8#'], caption: 'Qxd4?? allows ...Rxc1+, but Rxc8+ mates. Comparing candidates finds it.' },
    ],
    exercises: [
      { prompt: 'White to move. Two captures look possible — pick the right one.', fen: '2r3k1/5ppp/p7/1p6/3q4/1B6/PP3PPP/2RQ2K1 w - - 0 1', accept: ['Rxc8+'], kind: 'tactic', hint: 'Which capture comes with check?', explanation: 'Rxc8+! Qd8 Rxd8#. The tempting Qxd4?? loses to ...Rxc1+.' },
      { prompt: 'White to move. Compare the bishop moves — which one wins the queen?', fen: '3q2k1/1b3ppp/8/8/8/3B4/5PPP/3Q2K1 w - - 0 1', accept: ['Bxh7+'], kind: 'tactic', hint: 'Only one bishop move comes with check.', explanation: 'Bxh7+ uncovers the queen on d8 with check; other bishop moves allow ...Qxd1+.' },
    ],
    quiz: [
      { q: 'How many candidate moves should you usually consider?', options: ['Only one', 'Two to four', 'All legal moves', 'At least ten'], answer: 1, why: 'Enough to avoid tunnel vision, few enough to calculate.' },
      { q: 'What is the first question of the thinking checklist?', options: ['Can I castle?', 'What did my opponent\'s last move do?', 'Which pawn can I push?', 'How much time do I have?'], answer: 1, why: 'Most blunders come from missing the opponent\'s threat.' },
      { q: 'A "blunder check" means…', options: ['Checking the king', 'Looking at the opponent\'s forcing replies to your chosen move', 'Asking an engine', 'Re-checking the clock'], answer: 1, why: 'A last look before moving.' },
    ],
    related: { puzzleThemes: ['backRank', 'discoveredAttack'], openings: [] },
  },
  {
    id: 'planning', title: 'Planning', category: 'Strategy', level: 'Advanced', minutes: 15,
    summary: 'How to form a plan from the pawn structure, piece placement and king positions.',
    sections: [
      { heading: 'Plans come from the structure', text: 'The pawn structure tells you where to play. Attack on the side where you have more space — usually the direction your pawn chain points.', advanced: 'In closed King\'s Indian structures (pawns d5/e4 vs d6/e5), White plays on the queenside (c5) and Black on the kingside (...f5).' },
      { heading: 'Weaknesses and targets', text: 'Find a weakness (a backward pawn, a weak square, an exposed king), attack it with more pieces than the opponent can defend it with.' },
      { heading: 'The principle of two weaknesses', text: 'One weakness can often be defended. Create a second weakness on the other side of the board to overstretch the defence.' },
    ],
    examples: [
      { title: 'Opposite-side castling: the pawn race', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O'], caption: 'In the Dragon both sides know the plan: White storms with h4–h5, Black counters on the c-file.' },
    ],
    exercises: [
      { prompt: 'White to move in a king and pawn ending. Bring your king in front of the pawn.', fen: '8/8/4k3/8/8/4P3/8/4K3 w - - 0 1', accept: ['Kd2', 'Ke2', 'Kf2'], kind: 'concept', hint: 'In endgames the king becomes an attacking piece.', explanation: 'The plan is to get the king in front of the pawn (to e4/d4/f4). Any king step toward it starts the plan.' },
      { prompt: 'Black to move in the Mar del Plata structure. Start the typical kingside plan.', fen: 'r1bq1rk1/pppnnpbp/3p2p1/3Pp3/2P1P3/2N5/PP2BPPP/R1BQNRK1 b - - 2 10', accept: ['f5'], kind: 'concept', hint: 'Black attacks on the side his pawn chain points to.', explanation: '...f5! is the thematic plan in the King\'s Indian: a kingside pawn storm.' },
    ],
    quiz: [
      { q: 'Where should you usually attack?', options: ['Where you have more space', 'Always on the queenside', 'Wherever the opponent attacks', 'In the centre only'], answer: 0, why: 'More space means more room for your pieces.' },
      { q: 'The "principle of two weaknesses" says…', options: ['Never have two weaknesses', 'Create a second target to overstretch the defence', 'Trade two pieces', 'Push two pawns'], answer: 1, why: 'The defender cannot cover both sides at once.' },
      { q: 'With opposite-side castling, the key factor is usually…', options: ['Material', 'Speed of the pawn storms', 'Queen trades', 'Castling rights'], answer: 1, why: 'Whoever opens lines against the king first usually wins.' },
    ],
    related: { puzzleThemes: [], openings: ['kings-indian', 'sicilian-najdorf'] },
  },
  {
    id: 'endgame-fundamentals', title: 'Endgame Fundamentals', category: 'Endgame', level: 'Beginner', minutes: 12,
    summary: 'Active king, the rule of the square, and how material is converted in the endgame.',
    sections: [
      { heading: 'Activate your king', text: 'In the endgame the king is a strong piece. Bring it to the centre and toward the pawns.' },
      { heading: 'The rule of the square', text: 'Draw a square from the pawn to its promotion rank. If the defending king can step into the square, it catches the pawn.', fen: '8/8/8/8/1P6/8/8/K5k1 b - - 0 1', highlights: ['b4', 'b8', 'f8', 'f4'] },
      { heading: 'Trade pieces when ahead', text: 'When you are up material, trade pieces (not pawns). Fewer pieces means fewer chances for counterplay.' },
    ],
    examples: [
      { title: 'Breakthrough', fen: '6k1/ppp5/8/PPP5/8/8/8/6K1 w - - 0 1', moves: ['b6', 'cxb6', 'a6', 'bxa6', 'c6'], caption: 'Pawn sacrifices create a passed pawn the king cannot catch.' },
    ],
    exercises: [
      { prompt: 'White to move: win with the pawn breakthrough.', fen: '6k1/ppp5/8/PPP5/8/8/8/6K1 w - - 0 1', accept: ['b6'], kind: 'tactic', hint: 'The middle pawn goes first.', explanation: '1.b6! wins by force.' },
      { prompt: 'White to move: take the opposition and win.', fen: '4k3/8/3K4/4P3/8/8/8/8 w - - 0 1', accept: ['Ke6'], kind: 'tactic', hint: 'Face the enemy king with one square between.', explanation: 'Ke6! — Black must give way and the pawn promotes.' },
    ],
    quiz: [
      { q: 'In the endgame, the king should usually…', options: ['Stay in the corner', 'Become active and centralised', 'Hide behind pawns', 'Never move'], answer: 1, why: 'Few pieces remain to attack it.' },
      { q: 'When ahead in material, you should trade…', options: ['Pawns', 'Pieces', 'Nothing', 'Only queens'], answer: 1, why: 'Pawns are needed to win; pieces give counterplay.' },
      { q: 'The rule of the square helps you decide…', options: ['Whether a king catches a passed pawn', 'Where to castle', 'Which piece to trade', 'How to mate'], answer: 0, why: 'A quick visual calculation of pawn races.' },
    ],
    related: { puzzleThemes: ['endgame', 'opposition'], openings: [] },
  },
  {
    id: 'king-pawn-endgames', title: 'King and Pawn Endgames', category: 'Endgame', level: 'Intermediate', minutes: 15,
    summary: 'Opposition, key squares and the basic positions every player must know.',
    sections: [
      { heading: 'The opposition', text: 'Kings face each other with one square between them. The side NOT to move "has the opposition" and the other king must give way.', fen: '4k3/8/3K4/4P3/8/8/8/8 w - - 0 1', highlights: ['e6', 'e8'] },
      { heading: 'Key squares', text: 'For a pawn on the 5th rank, the key squares are the three squares two ranks in front of it. If the attacking king reaches one, the pawn promotes.', advanced: 'For a pawn on the 2nd–4th ranks, key squares are two ranks ahead of it on the same and adjacent files; rook pawns are drawn if the defender reaches the corner.' },
      { heading: 'Defend from in front', text: 'The defender must keep the king in front of the pawn and take the opposition when the attacking king approaches.' },
    ],
    examples: [
      { title: 'Opposition wins', fen: '4k3/8/3K4/4P3/8/8/8/8 w - - 0 1', moves: ['Ke6', 'Kf8', 'Kd7', 'Kf7', 'e6+'], caption: 'White takes the opposition, then outflanks and escorts the pawn.' },
    ],
    exercises: [
      { prompt: 'White to move and win.', fen: '4k3/8/3K4/4P3/8/8/8/8 w - - 0 1', accept: ['Ke6'], kind: 'tactic', hint: 'Not the pawn move.', explanation: 'Ke6! takes the opposition. 1.e6? Kd8 is only a draw.' },
      { prompt: 'Black to move and draw.', fen: '8/8/8/8/4k3/8/4PK2/8 b - - 0 1', accept: ['Kf4'], kind: 'tactic', hint: 'Keep blocking the pawn\'s path with the opposition.', explanation: '...Kf4! keeps the opposition; other king moves let White\'s king advance.' },
    ],
    quiz: [
      { q: 'Who "has the opposition"?', options: ['The side to move', 'The side NOT to move', 'Whoever has more pawns', 'White always'], answer: 1, why: 'The side to move must give way.' },
      { q: 'King + rook pawn vs king in the corner is usually…', options: ['A win', 'A draw', 'A loss for the pawn side', 'Mate in 3'], answer: 1, why: 'The defending king can\'t be driven out of the corner.' },
      { q: 'Where should the defending king stand?', options: ['Behind the pawn', 'In front of the pawn', 'Far away', 'Beside the attacking king'], answer: 1, why: 'Blocking the pawn\'s path is the only defence.' },
    ],
    related: { puzzleThemes: ['opposition', 'endgame'], openings: [] },
  },
  {
    id: 'rook-endgames', title: 'Rook Endgames', category: 'Endgame', level: 'Advanced', minutes: 15,
    summary: 'The Lucena and Philidor positions, rooks behind passed pawns and active defence.',
    sections: [
      { heading: 'Rooks belong behind passed pawns', text: 'Tarrasch\'s rule: place your rook behind passed pawns — yours (to push them) or the opponent\'s (to stop them).' },
      { heading: 'The Lucena position: building a bridge', text: 'With the king in front of its pawn on the 7th, the winning method is to check the enemy king away, then use the rook as a shield ("bridge") against checks.', fen: '1K6/1P1k4/8/8/8/8/r7/2R5 w - - 0 1', arrows: [['c1', 'd1']] },
      { heading: 'The Philidor defence', text: 'The defender keeps the rook on the 3rd rank (6th from his side) to stop the king advancing; when the pawn advances, the rook goes behind and checks from distance.', advanced: 'Philidor: rook on the 6th rank until the pawn reaches it, then checks from behind. Most rook-and-pawn vs rook endings with the defending king in front are drawn.' },
    ],
    examples: [
      { title: 'Lucena: bridge building', fen: '1K6/1P1k4/8/8/8/8/r7/2R5 w - - 0 1', moves: ['Rd1+', 'Ke7', 'Rd4', 'Rb2', 'Kc7', 'Rc2+', 'Kb6', 'Rb2+', 'Kc6', 'Rc2+', 'Kb5', 'Rb2+', 'Rb4'], caption: 'Check the king away, place the rook on the 4th rank, then block the checks with it.' },
    ],
    exercises: [
      { prompt: 'White to move: start the Lucena winning method.', fen: '1K6/1P1k4/8/8/8/8/r7/2R5 w - - 0 1', accept: ['Rd1+', 'Rc7+'], kind: 'tactic', hint: 'First cut the black king off from the pawn.', explanation: 'Rd1+ (the textbook move) drives the king further away; then Rd4 builds the bridge. Rc7+ also wins.' },
      { prompt: 'White to move: skewer the king and rook.', fen: '3r4/8/8/8/3k4/8/6PK/6R1 w - - 0 1', accept: ['Rd1+'], kind: 'tactic', hint: 'King and rook share the d-file.', explanation: 'Rd1+ and Rxd8 wins the rook.' },
    ],
    quiz: [
      { q: 'Where should a rook usually stand relative to a passed pawn?', options: ['In front of it', 'Behind it', 'Beside it', 'On the back rank'], answer: 1, why: 'Tarrasch\'s rule.' },
      { q: 'The Lucena technique is called…', options: ['Building a bridge', 'The ladder', 'The windmill', 'The zwischenzug'], answer: 0, why: 'The rook shields the king from checks.' },
      { q: 'In the Philidor position, the defender\'s rook first stands on…', options: ['The 1st rank', 'The 3rd rank (from the attacker\'s side)', 'The 7th rank', 'Next to the pawn'], answer: 1, why: 'It cuts off the attacking king from advancing.' },
    ],
    related: { puzzleThemes: ['skewer', 'endgame'], openings: [] },
  },
  {
    id: 'checkmating-techniques', title: 'Checkmating Techniques', category: 'Tactics', level: 'Beginner', minutes: 12,
    summary: 'Basic mates (queen, two rooks), back-rank and smothered mates, and mating patterns.',
    sections: [
      { heading: 'The ladder (two rooks)', text: 'Two rooks take turns cutting off ranks, pushing the king to the edge, then mate.', fen: '6k1/8/8/8/8/8/R7/1R4K1 w - - 0 1', arrows: [['b1', 'b7']] },
      { heading: 'King and queen vs king', text: 'Use the queen to box the king in (a knight\'s move away), then bring your own king to support the mate. Beware of stalemate!', fen: 'k7/2K5/8/8/8/8/8/6Q1 w - - 0 1', arrows: [['g1', 'a1']] },
      { heading: 'Mating patterns', text: 'Back-rank mate, smothered mate, Anastasia\'s mate and Philidor\'s legacy appear again and again. Recognising the pattern lets you find the mate instantly.' },
    ],
    examples: [
      { title: 'Rook roller', fen: '6k1/8/8/8/8/8/R7/1R4K1 w - - 0 1', moves: ['Rb7', 'Kf8', 'Ra8#'], caption: 'One rook guards the 7th rank, the other mates on the 8th.' },
    ],
    exercises: [
      { prompt: 'White to move: mate in 1 with the queen.', fen: 'k7/2K5/8/8/8/8/8/6Q1 w - - 0 1', accept: ['Qa1#'], kind: 'tactic', hint: 'Check along the a-file.', explanation: 'Qa1# — the white king covers a7, b7 and b8.' },
      { prompt: 'White to move: mate in 2 with the rooks.', fen: '6k1/8/8/8/8/8/R7/1R4K1 w - - 0 1', accept: ['Rb7', 'Ra7'], kind: 'tactic', hint: 'Cut off the 7th rank first.', explanation: '1.Rb7 (or Ra7) and mate on the 8th rank next.' },
    ],
    quiz: [
      { q: 'What is the main danger when mating with K+Q vs K?', options: ['Losing the queen', 'Stalemate', 'Perpetual check', 'Running out of time only'], answer: 1, why: 'Boxing the king too tightly with no check is stalemate.' },
      { q: 'A smothered mate is delivered by…', options: ['A queen', 'A knight', 'A rook', 'A pawn'], answer: 1, why: 'The king is surrounded by its own pieces; only a knight check can\'t be blocked.' },
      { q: 'The two-rook mate works by…', options: ['Checking from the same side', 'Alternating rooks to cut off ranks', 'Bringing the king first', 'Sacrificing a rook'], answer: 1, why: 'The "ladder" method.' },
    ],
    related: { puzzleThemes: ['mateIn1', 'mateIn2', 'smotheredMate', 'backRank'], openings: [] },
  },
];

export const lessonById = (id: string) => LESSONS.find((l) => l.id === id);
