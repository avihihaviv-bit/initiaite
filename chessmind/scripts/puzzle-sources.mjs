// Source definitions for puzzles. Every entry is verified by scripts/verify-puzzles.mjs:
// legal position, engine-confirmed solution line, and (for non-mate puzzles) a clear margin
// between the best move and the second-best move. The verifier writes src/data/puzzles.json.
// `first` is the intended first move in SAN; the verifier fails if the engine disagrees.
// `moves` (instead of `fen`) builds the position from the initial position (opening traps).

export const sources = [
  // ---------------- Mate in 1 ----------------
  { id: 'm1-back-rank', title: 'The Back Rank', themes: ['mateIn1', 'backRank'], fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', first: 'Rd8#',
    hint: 'Black\'s king is boxed in by its own pawns.', explanation: 'Rd8# — the pawns on f7, g7 and h7 take away every escape square. Always give your king "luft" (an escape square) to avoid this.' },
  { id: 'm1-smothered', title: 'Smothered', themes: ['mateIn1', 'smotheredMate'], fen: '6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1', first: 'Nf7#',
    hint: 'Which piece can check a king that is surrounded by its own army?', explanation: 'Nf7# is a smothered mate: the king is surrounded by its own rook and pawns, and a knight check cannot be blocked.' },
  { id: 'm1-scholars', title: 'Scholar\'s Mate', themes: ['mateIn1', 'opening'], fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', first: 'Qxf7#',
    hint: 'f7 is only defended by the king.', explanation: 'Qxf7# — the queen is protected by the bishop on c4, so the king cannot capture it. f7 (f2 for White) is the weakest square in the opening.' },
  { id: 'm1-f2-attack', title: 'Punishing the Open Diagonal', themes: ['mateIn1', 'opening'], fen: 'r1b1k1nr/pppp1ppp/2n5/2b1p3/2B1P2q/5N2/PPPP1PPP/RNBQK2R b KQkq - 0 1', first: 'Qxf2#',
    hint: 'The bishop on c5 and the queen both aim at the same square.', explanation: 'Qxf2# — the queen is defended by the bishop on c5 and the white king has no flight squares.' },
  { id: 'm1-fools', title: 'Fool\'s Mate', themes: ['mateIn1', 'opening'], moves: ['f3', 'e5', 'g4'], first: 'Qh4#',
    hint: 'White has weakened the e1–h4 diagonal.', explanation: 'Qh4# — the fastest possible checkmate. Moving the f- and g-pawns early opens the diagonal to your king.' },
  { id: 'm1-budapest', title: 'Kieninger Trap', themes: ['mateIn1', 'smotheredMate', 'opening'], moves: ['d4', 'Nf6', 'c4', 'e5', 'dxe5', 'Ng4', 'Bf4', 'Nc6', 'Nf3', 'Bb4+', 'Nbd2', 'Qe7', 'a3', 'Ngxe5', 'axb4'], first: 'Nd3#',
    hint: 'The white king is surrounded by its own pieces.', explanation: 'Nd3# — a smothered mate: the pawn on e2, the queen on d1 and the knight on d2 block every escape, and the knight check cannot be blocked or captured (the e2-pawn is pinned by the queen on e7).' },

  // ---------------- Mate in 2 ----------------
  { id: 'm2-philidor', title: 'Philidor\'s Legacy', themes: ['mateIn2', 'smotheredMate', 'sacrifice'], fen: '3r3k/6pp/7N/8/8/1Q6/8/6K1 w - - 0 1', first: 'Qg8+',
    hint: 'Force the rook onto g8, then use the knight.', explanation: '1.Qg8+! Rxg8 (the king cannot take because of the knight on h6) 2.Nf7#. The queen sacrifice forces Black to smother his own king.' },
  { id: 'm2-ladder', title: 'Rook Roller', themes: ['mateIn2', 'endgame'], fen: '6k1/8/8/8/8/8/R7/1R4K1 w - - 0 1', first: 'Rb7',
    hint: 'Use one rook to cut off a rank, the other delivers mate.', explanation: 'The two rooks work like a ladder: one rook controls the 7th rank, the other mates on the 8th. 1.Rb7 Kf8 2.Ra8# (1.Ra7 also works).' },
  { id: 'm2-queen-sac-back-rank', title: 'Back Rank Breakthrough', themes: ['mateIn2', 'backRank', 'deflection'], fen: 'r6k/6pp/8/8/8/8/4QPPP/4R1K1 w - - 0 1', first: 'Qe8+',
    hint: 'The rook on a8 is the only defender of the 8th rank.', explanation: '1.Qe8+! Rxe8 2.Rxe8#. The queen deflects the only defender of the back rank.' },
  { id: 'm2-f7-weakness', title: 'Attack on f7', themes: ['mateIn2', 'kingsideAttack'], fen: '6k1/pp3p1p/6p1/8/8/1B6/PP3QPP/6K1 w - - 0 1', first: 'Qxf7+',
    hint: 'The bishop on b3 is aiming at f7.', explanation: '1.Qxf7+ Kh8 2.Qf8#. The bishop on b3 supports the capture on f7, and the king is driven into the corner.' },
  { id: 'm2-deflect-promotion', title: 'Promotion by Deflection', themes: ['mateIn2', 'deflection', 'promotion'], fen: '1r4k1/1P3ppp/8/8/8/8/5PPP/2R3K1 w - - 0 1', first: 'Rc8+',
    hint: 'The rook on b8 stops the pawn. Can you lure it away with check?', explanation: '1.Rc8+! Rxc8 2.bxc8=Q#. The rook check deflects the blocker and the pawn promotes with mate on a weak back rank.' },

  { id: 'm2-interference', title: 'Overloaded Queen', themes: ['interference', 'mateIn2', 'backRank', 'deflection'], fen: '2r3k1/5ppp/p7/1p6/3q4/1B6/PP3PPP/2RQ2K1 w - - 0 1', first: 'Rxc8+',
    hint: 'Black\'s queen cannot guard both the d-file and the back rank.', explanation: '1.Rxc8+! Qd8 (forced) 2.Rxd8#. Note that 1.Qxd4?? would allow 1...Rxc1+ — always look at forcing moves first.' },

  // ---------------- Mate in 3 ----------------
  { id: 'm3-philidor-full', title: 'The Full Smothered Mate', themes: ['mateIn3', 'smotheredMate', 'sacrifice'], fen: '3r2k1/5Npp/8/8/8/1Q6/8/6K1 w - - 0 1', first: 'Nh6+',
    hint: 'Start with a double check.', explanation: '1.Nh6+ (double check from knight and queen) Kh8 2.Qg8+!! Rxg8 3.Nf7#.' },
  { id: 'm3-anastasia', title: 'Knight and Queen Storm', themes: ['mateIn3', 'sacrifice', 'kingsideAttack'], fen: '5rk1/5ppp/8/3N3Q/8/4R3/5PPP/6K1 w - - 0 1', first: 'Ne7+',
    hint: 'Drive the king into the corner, then open the h-file.', explanation: '1.Ne7+ Kh8 2.Qxh7+! Kxh7 3.Rh3#. The knight on e7 covers g8 and g6, so the rook mates on the open h-file.' },
  { id: 'm3-remove-defender', title: 'Remove the Guard', themes: ['mateIn3', 'removingTheDefender', 'sacrifice'], fen: '7k/pp4pp/5n2/8/7Q/3B4/PP4PP/5RK1 w - - 0 1', first: 'Rxf6',
    hint: 'The knight on f6 is the only piece defending h7.', explanation: '1.Rxf6! removes the only defender of h7. After 1...gxf6 2.Qxh7#. The toughest defence is 1...g6, but 2.Qh6! (threatening Qxh7# and Rf8#) mates next move.' },

  // ---------------- Forks ----------------
  { id: 'fork-royal', title: 'Royal Fork', themes: ['fork', 'doubleAttack'], fen: '6k1/3q1p1p/8/3N4/8/8/5PPP/6K1 w - - 0 1', first: 'Nf6+',
    hint: 'Find a knight check that also attacks the queen.', explanation: 'Nf6+ forks the king on g8 and the queen on d7. After the king moves, White plays Nxd7 and wins the queen.' },
  { id: 'fork-family', title: 'King and Rook Fork', themes: ['fork'], fen: 'r3k3/pp3ppp/8/1N5b/8/8/5PPP/R5K1 w - - 0 1', first: 'Nc7+',
    hint: 'The c7 square is undefended.', explanation: 'Nc7+ attacks the king on e8 and the rook on a8 at the same time. The king must move and White wins the rook.' },

  { id: 'fork-pawn', title: 'Pawn Fork', themes: ['fork', 'doubleAttack'], fen: '6k1/pp3ppp/2n1b3/8/3P4/2N2B2/PP3PPP/6K1 w - - 0 1', first: 'd5',
    hint: 'The humblest piece can attack two at once.', explanation: 'd5! forks the knight on c6 and the bishop on e6. The pawn is protected by the knight and bishop, so Black must lose a piece.' },

  // ---------------- Pins ----------------
  { id: 'pin-queen-diagonal', title: 'Pinned to the King', themes: ['pin'], fen: '6k1/6pp/4q3/8/8/1P6/6PP/5BK1 w - - 0 1', first: 'Bc4',
    hint: 'The queen and king are on the same diagonal.', explanation: 'Bc4 pins the queen to the king. The queen can only capture the bishop, and after Qxc4 bxc4 White has won the queen for a bishop.' },
  { id: 'pin-long-diagonal', title: 'Long Diagonal Pin', themes: ['pin'], fen: '7k/7p/5qp1/8/8/8/1P3PPP/4B1K1 w - - 0 1', first: 'Bc3',
    hint: 'Look at the a1–h8 diagonal.', explanation: 'Bc3 pins the queen on f6 against the king on h8. The b2-pawn protects the bishop, so Black loses the queen.' },
  { id: 'pin-englund', title: 'Englund Gambit Trap', themes: ['pin', 'opening'], moves: ['d4', 'e5', 'dxe5', 'Nc6', 'Nf3', 'Qe7', 'Bf4', 'Qb4+', 'Bd2', 'Qxb2', 'Bc3'], first: 'Bb4',
    hint: 'The bishop on c3 is protecting the rook on a1, but it is also in front of the queen.', explanation: '...Bb4! pins the c3-bishop to the queen on d1. After Qd2 Bxc3 Qxc3 Qc1+ Qd1 Qxd1#, or White simply loses the rook on a1.' },

  // ---------------- Skewers ----------------
  { id: 'skewer-bishop', title: 'Diagonal Skewer', themes: ['skewer'], fen: '8/7B/4k3/8/8/8/q5PP/7K w - - 0 1', first: 'Bg8+',
    hint: 'Check the king so that the queen behind it is exposed.', explanation: 'Bg8+ checks the king on the a2–g8 diagonal. When the king steps aside, Bxa2 wins the queen.' },
  { id: 'skewer-rook-file', title: 'File Skewer', themes: ['skewer', 'endgame'], fen: '3r4/8/8/8/3k4/8/6PK/6R1 w - - 0 1', first: 'Rd1+',
    hint: 'The king and rook stand on the same file.', explanation: 'Rd1+ forces the king off the d-file, then Rxd8 wins the rook. A skewer attacks the more valuable piece first.' },
  { id: 'skewer-rook-rank', title: 'Rank Skewer', themes: ['skewer', 'endgame'], fen: '8/8/2k4r/8/8/8/5PPP/R5K1 w - - 0 1', first: 'Ra6+',
    hint: 'King and rook are both on the 6th rank.', explanation: 'Ra6+ drives the king off the 6th rank and Rxh6 wins the rook.' },

  // ---------------- Discovered attacks ----------------
  { id: 'disc-bishop-check', title: 'Discovered Attack on the Queen', themes: ['discoveredAttack'], fen: '3q2k1/1b3ppp/8/8/8/3B4/5PPP/3Q2K1 w - - 0 1', first: 'Bxh7+',
    hint: 'The bishop is blocking your queen. Move it with tempo.', explanation: 'Bxh7+! The bishop moves with check, uncovering the d1-queen\'s attack on d8. After Kxh7 Qxd8, White wins the queen.' },
  { id: 'disc-knight-check', title: 'Discovered Check', themes: ['discoveredAttack', 'discoveredCheck'], fen: '4k3/pppq1ppp/8/4N3/8/8/PPP2PPP/4R1K1 w - - 0 1', first: 'Nxd7+',
    hint: 'Any knight move gives check. Which one gains the most?', explanation: 'Nxd7+ captures the queen while uncovering a check from the rook on e1. Black has no time to recapture favourably.' },
  { id: 'disc-black-knight', title: 'Knight Unmasks the Rook', themes: ['discoveredAttack'], fen: '3r2k1/5ppp/8/8/3n4/8/4PPPK/3Q4 b - - 0 1', first: 'Nf3+',
    hint: 'Your rook and the white queen are on the same file.', explanation: '...Nf3+! checks the king and uncovers the d8-rook against the queen on d1. After gxf3 (or exf3) Rxd1, Black wins the queen.' },

  // ---------------- Double attacks ----------------
  { id: 'double-qgd-trap', title: 'Queen\'s Gambit Accepted Trap', themes: ['doubleAttack', 'opening'], moves: ['d4', 'd5', 'c4', 'dxc4', 'e3', 'b5', 'a4', 'c6', 'axb5', 'cxb5'], first: 'Qf3',
    hint: 'The rook on a8 and the knight on b8 are both only loosely protected.', explanation: 'Qf3! hits the rook on a8 along the long diagonal, and the rook is also attacked by the rook on a1. If 6...Nc6 blocks, 7.Qxc6+ picks up the knight instead.' },

  // ---------------- Deflection ----------------
  { id: 'deflect-elephant', title: 'Elephant Trap', themes: ['deflection', 'pin', 'opening'], moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Nbd7', 'cxd5', 'exd5', 'Nxd5'], first: 'Nxd5',
    hint: 'The knight on f6 only looks pinned.', explanation: '...Nxd5! It looks like White can win the queen with 7.Bxd8 — but then 7...Bb4+! 8.Qd2 Bxd2+ 9.Kxd2 Kxd8 and Black is a whole piece up. The "pin" on f6 was only relative.',
    followUp: { after: 1, moves: ['Bxd8', 'Bb4+', 'Qd2', 'Bxd2+', 'Kxd2', 'Kxd8'], label: 'What if White takes the queen?' } },

  // ---------------- Beginner bootcamp (300–700) ----------------
  { id: 'b-hang-rook', rating: 350, title: 'Free Rook', themes: ['hangingPiece'], fen: 'r3k3/8/8/8/8/8/8/R3K3 w - - 0 1', first: 'Rxa8+',
    hint: 'Both rooks are on the same file. Who moves first?', explanation: 'Rxa8+ — the black rook is undefended. Whoever moves first wins the rook: always check what you can capture.' },
  { id: 'b-hang-knight', rating: 380, title: 'Lonely Knight', themes: ['hangingPiece'], fen: '4k3/7p/8/3n4/8/1B6/6PP/4K3 w - - 0 1', first: 'Bxd5',
    hint: 'Follow the bishop\'s diagonal.', explanation: 'Bxd5 — the knight on d5 has no defender. Look along every diagonal, file and rank for free pieces.' },
  { id: 'b-hang-queen', rating: 420, title: 'Knight Grabs the Queen', themes: ['hangingPiece'], fen: '4k3/7p/8/8/3Q4/8/2n3PP/6K1 b - - 0 1', first: 'Nxd4',
    hint: 'Knights attack in an L-shape — count the jumps from c2.', explanation: '...Nxd4 — the knight on c2 attacks d4. Knight attacks are the easiest to miss, so check every knight jump.' },
  { id: 'b-m1-rook-ladder', rating: 360, title: 'Rook Ladder', themes: ['mateIn1', 'backRank'], fen: '6k1/R7/8/8/8/8/8/1R4K1 w - - 0 1', first: 'Rb8#',
    hint: 'One rook already guards the 7th rank.', explanation: 'Rb8# — the rook on a7 takes away the 7th rank and the other rook checks on the 8th. This "ladder" (or "lawnmower") mate is a must-know.' },
  { id: 'b-m1-rook-king', rating: 400, title: 'King and Rook Mate', themes: ['mateIn1', 'endgame'], fen: 'k7/8/1K6/8/8/8/8/7R w - - 0 1', first: 'Rh8#',
    hint: 'Your king already covers a7 and b7.', explanation: 'Rh8# — the white king takes a7 and b7, the rook checks along the 8th rank. This is the final picture of every king-and-rook mate.' },
  { id: 'b-m1-queen-king', rating: 420, title: 'King and Queen Mate', themes: ['mateIn1', 'endgame'], fen: '7k/8/6K1/8/8/8/Q7/8 w - - 0 1', first: 'Qa8#',
    hint: 'Check along the edge, where the king cannot escape.', explanation: 'Qa8# (Qg7# also works) — the king on g6 covers g7 and h7, so a check on the back rank is mate.' },
  { id: 'b-m1-black-back-rank', rating: 400, title: 'Back Rank for Black', themes: ['mateIn1', 'backRank'], fen: '3r2k1/8/8/8/8/8/5PPP/6K1 b - - 0 1', first: 'Rd1#',
    hint: 'White\'s king has no escape squares.', explanation: '...Rd1# — White never moved a pawn to make "luft", so the back rank is deadly.' },
  { id: 'b-fork-knight', rating: 480, title: 'Knight Fork', themes: ['fork'], fen: 'r3k3/7p/8/1N6/8/8/6PP/4K3 w - - 0 1', first: 'Nc7+',
    hint: 'Find a check that also attacks the rook.', explanation: 'Nc7+ attacks the king and the rook on a8 at the same time. After the king moves, Nxa8 wins the rook.' },
  { id: 'b-fork-pawn', rating: 520, title: 'Pawn Fork', themes: ['fork'], fen: '4k3/pp4pp/2n1b3/8/3P4/8/PP4PP/3RK3 w - - 0 1', first: 'd5',
    hint: 'The humblest piece can attack two pieces at once.', explanation: 'd5! attacks the knight and the bishop. If ...Bxd5 Rxd5, White wins a piece either way.' },
  { id: 'b-fork-queen', rating: 560, title: 'Queen Fork', themes: ['fork', 'doubleAttack'], fen: 'r3k3/5ppp/8/8/8/8/6PP/1Q4K1 w - - 0 1', first: 'Qe4+',
    hint: 'Give a check that also hits the loose rook.', explanation: 'Qe4+ checks the king along the e-file and attacks the rook on a8 along the long diagonal. Next move Qxa8.' },
  { id: 'b-pin-bishop', rating: 560, title: 'Pin the Queen', themes: ['pin'], fen: '4k3/3q2pp/8/8/P7/8/6PP/4KB2 w - - 0 1', first: 'Bb5',
    hint: 'The queen and the king are on the same diagonal.', explanation: 'Bb5! pins the queen to the king — it cannot move away. Black can only give it up with ...Qxb5 axb5.' },
  { id: 'b-pin-rook', rating: 580, title: 'Pin on the File', themes: ['pin'], fen: '4k3/8/8/4q3/8/8/5PPP/R4K2 w - - 0 1', first: 'Re1',
    hint: 'Put your rook on the same file as the queen and king.', explanation: 'Re1! pins the queen to the king. The best Black can do is ...Qxe1+ Kxe1, losing the queen for a rook.' },
  { id: 'b-skewer-rook', rating: 600, title: 'Rook Skewer', themes: ['skewer'], fen: '8/2k4q/8/8/8/8/8/R5K1 w - - 0 1', first: 'Ra7+',
    hint: 'Check the king — what is standing behind it?', explanation: 'Ra7+! The king must move out of check, and then Rxh7 wins the queen behind it. That is a skewer.' },
  { id: 'b-disc-check', rating: 650, title: 'Discovered Check', themes: ['discoveredCheck', 'discoveredAttack'], fen: '4k3/8/8/8/q7/8/4N3/4R2K w - - 0 1', first: 'Nc3+',
    hint: 'Move the knight out of the rook\'s way — to a square that attacks something.', explanation: 'Nc3+! The rook gives check, and the knight attacks the queen on a4. Black must deal with the check and loses the queen.' },

  { id: 'zw-1', title: 'Check Before Recapturing', themes: ['zwischenzug', 'backRank'], fen: '4r1k1/5pp1/7p/8/8/2N4P/5PPK/3qR3 w - - 0 1', first: 'Rxe8+',
    hint: 'Black just took your queen. Is recapturing really your best move?', explanation: 'Rxe8+! — an in-between move: take the rook with check first. After ...Kh7, Nxd1 wins the queen back and White is a whole rook up. 1.Nxd1? Rxe1+ only trades.' },
  // ---------------- Mating patterns ----------------
  { id: 'arabian-1', title: 'Arabian Mate', themes: ['arabianMate', 'mateIn1'], fen: '7k/1R6/5N2/8/8/8/6PP/6K1 w - - 0 1', first: 'Rh7#',
    hint: 'The knight already guards h7 and g8.', explanation: 'Rh7# — the Arabian mate: the rook checks from h7, protected by the knight on f6, which also covers g8. One of the oldest known mating patterns.' },
  { id: 'arabian-2', title: 'Arabian Mate (Black)', themes: ['arabianMate', 'mateIn1'], fen: '6k1/pp6/8/8/8/5n2/1r6/7K b - - 0 1', first: 'Rh2#',
    hint: 'Your knight on f3 controls h2 and g1.', explanation: '...Rh2# — the rook is protected by the knight, the knight covers g1 and the rook covers g2.' },
  { id: 'anastasia-1', title: 'Anastasia\'s Mate in One', themes: ['anastasiaMate', 'mateIn1'], fen: '8/4N1pk/8/8/8/R7/6PP/6K1 w - - 0 1', first: 'Rh3#',
    hint: 'The knight on e7 takes away g8 and g6.', explanation: 'Rh3# — Anastasia\'s mate: the knight on e7 covers g6 and g8, the black pawn on g7 blocks its own king, and the rook mates along the h-file.' },
  { id: 'boden-1', title: 'Boden\'s Mate', themes: ['bodenMate', 'mateIn1'], fen: '2kr4/p2p4/2p5/8/5B2/8/4B1PP/6K1 w - - 0 1', first: 'Ba6#',
    hint: 'Two bishops on crossing diagonals.', explanation: 'Ba6# — Boden\'s mate: the bishop on f4 covers b8 and c7, the bishop on a6 checks along a6–c8, and Black\'s own rook and d7-pawn block the rest.' },
  { id: 'epaulette-1', title: 'Epaulette Mate', themes: ['epauletteMate', 'mateIn1'], fen: '3rkr2/p6p/8/8/2Q5/8/6PP/6K1 w - - 0 1', first: 'Qe6#',
    hint: 'The king\'s own rooks sit on its shoulders like epaulettes.', explanation: 'Qe6# — the epaulette mate: the rooks on d8 and f8 block the king\'s sideways escape, and the queen covers d7, e7 and f7.' },

  // ---------------- Double check ----------------
  { id: 'dcheck-1', title: 'Double Check Mate', themes: ['doubleCheck', 'discoveredCheck', 'mateIn1'], fen: '3qkb2/3p1p2/4N3/8/8/8/6PP/4R1K1 w - - 0 1', first: 'Nc7#',
    hint: 'If the knight moves, the rook on e1 checks too.', explanation: 'Nc7# (or Ng7#) is a double check: both the knight and the rook give check. Against a double check the only defence is a king move — and here the king has no squares.' },
  { id: 'dcheck-reti', title: 'Réti–Tartakower, 1910', themes: ['doubleCheck', 'sacrifice', 'opening', 'mateIn3'], moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Nf6', 'Qd3', 'e5', 'dxe5', 'Qa5+', 'Bd2', 'Qxe5', 'O-O-O', 'Nxe4'], first: 'Qd8+',
    hint: 'Sacrifice the queen to bring the king onto the d-file.', explanation: '9.Qd8+!! Kxd8 10.Bg5+ (double check from the bishop and the rook on d1) Kc7 11.Bd8# — or 10...Ke8 11.Rd8#. One of the most famous miniatures ever played.' },

  // ---------------- Decoy, overloading, hanging and trapped pieces ----------------
  { id: 'decoy-1', title: 'Lure the King', themes: ['decoy', 'fork', 'sacrifice'], fen: '3q2k1/5pp1/8/6N1/8/7R/5PP1/6K1 w - - 0 1', first: 'Rh8+',
    hint: 'Where would you like the black king to stand so the knight can fork it?', explanation: '1.Rh8+! Kxh8 2.Nxf7+ — the decoy sacrifice drags the king to h8, where the knight forks king and queen. After 3.Nxd8 White is a piece up.' },
  { id: 'overload-1', title: 'One Rook, Two Jobs', themes: ['overloading', 'backRank'], fen: '3r2k1/q4ppp/8/3n4/8/8/3Q1PPP/4R1K1 w - - 0 1', first: 'Qxd5',
    hint: 'The rook on d8 defends the knight — and what else?', explanation: '1.Qxd5! wins back the piece: the rook on d8 is overloaded. If 1...Rxd5?? 2.Re8# — it cannot guard both the knight and the back rank.' },
  { id: 'hanging-queen', title: 'Free Queen', themes: ['hangingPiece', 'opening'], moves: ['e4', 'e5', 'Nf3', 'Qh4'], first: 'Nxh4',
    hint: 'Look at every capture first.', explanation: 'Nxh4 — the queen on h4 is undefended and attacked by the knight. Always ask "what is attacked and what is defended?" after your opponent\'s move.' },
  { id: 'hanging-rook', title: 'Undefended Rook', themes: ['hangingPiece'], fen: 'r5k1/5ppp/1r6/8/8/4B2P/5PP1/6K1 w - - 0 1', first: 'Bxb6',
    hint: 'One black rook is not protected by anything.', explanation: 'Bxb6 — the rook on b6 has no defender, so take it! Every other move leaves White two rooks against a bishop. Hanging (undefended) pieces are the most common source of lost material at every level.' },
  { id: 'trapped-noah', title: 'Noah\'s Ark Trap', themes: ['trappedPiece', 'opening'], moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'd6', 'd4', 'b5', 'Bb3', 'Nxd4', 'Nxd4', 'exd4', 'Qxd4'], first: 'c5',
    hint: 'The bishop on b3 is running out of squares.', explanation: '8...c5! The queen must move (9.Qc3 or 9.Qd5 Be6 10.Qc6+ Bd7 11.Qd5), and then ...c4 traps the bishop on b3 behind the pawn chain a6–b5–c4 — the "Noah\'s Ark". Black wins a piece.' },
  { id: 'trapped-queen', title: 'Greedy Queen', themes: ['trappedPiece', 'opening'], moves: ['d4', 'e5', 'dxe5', 'Nc6', 'Nf3', 'Qe7', 'Bf4', 'Qb4+', 'Bd2', 'Qxb2'], first: 'Nc3',
    hint: 'Cut off the queen\'s escape routes before chasing it.', explanation: '6.Nc3! The queen on b2 has very few squares; White threatens Rb1 and the queen is in danger of being trapped. Grabbing the b2-pawn with the queen is a classic risk.' },

  // ---------------- Perpetual check ----------------
  { id: 'perpetual-1', title: 'Saved by Perpetual Check', themes: ['perpetualCheck', 'defensiveMove'], fen: '5r1k/5p1p/Q7/8/8/1q6/r4PPP/6K1 w - - 0 1', first: 'Qf6+', userMoves: 2,
    hint: 'Black threatens ...Qb1#. You are far behind in material — can you give check forever?', explanation: '1.Qf6+ Kg8 2.Qg5+ Kh8 3.Qf6+ — a perpetual check. Black cannot escape the checks, so the game is drawn by repetition. When you are lost, look for a perpetual.' },

  // ---------------- Removing the defender ----------------
  { id: 'remove-bishop-guard', title: 'Capture the Protector', themes: ['removingTheDefender'], fen: '6k1/pp3ppp/5n2/3b2B1/8/8/PP3PPP/3R2K1 w - - 0 1', first: 'Bxf6',
    hint: 'What is defending the bishop on d5?', explanation: 'Bxf6! removes the only defender of the d5-bishop. After gxf6 Rxd5 White wins a piece.' },

  // ---------------- Defensive ----------------
  { id: 'def-stalemate', title: 'Desperado Rook', themes: ['defensiveMove', 'stalemate', 'endgame'], fen: '6k1/4R1p1/8/8/8/7p/5q1P/7K w - - 0 1', first: 'Rxg7+',
    hint: 'Your king has no legal moves. Can you get rid of your last piece?', explanation: 'Rxg7+! If Kxg7 it is stalemate. If the king runs, the rook keeps checking (Rg8+, Rg7+) — a "desperado" rook that saves the half point.' },
  { id: 'def-opposition', title: 'Hold the Opposition', themes: ['defensiveMove', 'endgame', 'opposition'], fen: '8/8/8/8/4k3/8/4PK2/8 b - - 0 1', first: 'Kf4',
    hint: 'Keep your king in front of the pawn and take the opposition.', explanation: '...Kf4! takes the opposition. Any other king move lets White\'s king advance in front of the pawn and win.' },
  { id: 'def-albin-lasker', title: 'Lasker Trap', themes: ['defensiveMove', 'underPromotion', 'opening'], moves: ['d4', 'd5', 'c4', 'e5', 'dxe5', 'd4', 'e3', 'Bb4+', 'Bd2', 'dxe3', 'Bxb4', 'exf2+', 'Ke2'], first: 'fxg1=N+',
    hint: 'Promoting to a queen is not the best here.', explanation: '...fxg1=N+! An under-promotion with check: after Ke1 Qh4+ (or Rxg1 Bg4+ winning the queen) Black wins decisive material.' },

  // ---------------- Endgames ----------------
  { id: 'end-opposition-win', title: 'Take the Opposition', themes: ['endgame', 'opposition'], fen: '4k3/8/3K4/4P3/8/8/8/8 w - - 0 1', first: 'Ke6',
    hint: 'Kings facing each other with one square between them: who has to give way?', explanation: 'Ke6! takes the opposition; Black must give way and the pawn promotes. 1.e6? or 1.Kc6? only draw.' },
  { id: 'end-breakthrough', title: 'Pawn Breakthrough', themes: ['endgame', 'sacrifice'], fen: '6k1/ppp5/8/PPP5/8/8/8/6K1 w - - 0 1', first: 'b6',
    hint: 'Three pawns against three — sacrifice to create a passed pawn.', explanation: '1.b6! axb6 (1...cxb6 2.a6! bxa6 3.c6) 2.c6! bxc6 3.a6 and the a-pawn queens. The black king is too far away.' },

  // ---------------- Beginner set (added for the 300→ programme) ----------------
  { id: 'b-m1-queen-corner', title: 'Queen in the Corner', themes: ['mateIn1', 'endgame'], fen: 'k7/8/1K6/8/8/8/7Q/8 w - - 0 1', first: 'Qh8#',
    hint: 'Your king already covers a7 and b7.', explanation: 'Qh8# (Qb8# also works) — the white king takes a7 and b7, the queen covers the whole 8th rank.' },
  { id: 'b-m1-queen-g7', title: 'Kiss of Death', themes: ['mateIn1', 'endgame'], fen: '7k/8/5K2/8/8/8/8/6Q1 w - - 0 1', first: 'Qg7#',
    hint: 'The queen can stand right next to the king if your king protects her.', explanation: 'Qg7# — the queen is protected by the king on f6, so Black cannot take her, and every escape square is covered.' },
  { id: 'b-m1-king-rook', title: 'Rook and King', themes: ['mateIn1', 'endgame', 'backRank'], fen: '6k1/8/6K1/8/8/8/8/R7 w - - 0 1', first: 'Ra8#',
    hint: 'Your king takes the 7th rank away from Black.', explanation: 'Ra8# — the king on g6 covers f7, g7 and h7; the rook checks along the 8th rank.' },
  { id: 'b-m1-black-b1', title: 'Black Strikes on the Back Rank', themes: ['mateIn1', 'backRank'], fen: '1r4k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1', first: 'Rb1#',
    hint: 'White\'s king has no escape square.', explanation: '...Rb1# — the white pawns on f2, g2 and h2 lock their own king in. The same pattern works for both colours.' },
  { id: 'b-hang-queen-knight', title: 'A Free Queen', themes: ['hangingPiece'], fen: '4k3/pp3ppp/8/3q4/8/4N3/PP3PPP/4K3 w - - 0 1', first: 'Nxd5',
    hint: 'Look at every square your knight attacks.', explanation: 'Nxd5 — the black queen on d5 is not defended. Always check what your knights attack: their L-jump is easy to miss.' },
  { id: 'b-hang-black-bishop', title: 'Black Takes the Gift', themes: ['hangingPiece'], fen: '4k3/pp3ppp/8/2b5/8/4Q3/PP3PPP/4K3 b - - 0 1', first: 'Bxe3',
    hint: 'Follow the bishop\'s diagonal.', explanation: '...Bxe3 — the white queen stands on the c5–g1 diagonal with no protection.' },
  { id: 'b-fork-royal', title: 'Royal Fork', themes: ['fork'], fen: 'q3k3/pp3ppp/8/3N4/8/8/PP3PPP/4K3 w - - 0 1', first: 'Nc7+',
    hint: 'One knight jump can check the king and attack the queen.', explanation: 'Nc7+! forks the king on e8 and the queen on a8. After the king moves, Nxa8 wins the queen.' },
  { id: 'b-skewer-bishop', title: 'Bishop Skewer', themes: ['skewer'], fen: '8/1q6/8/3k4/8/8/PP2B3/6K1 w - - 0 1', first: 'Bf3+',
    hint: 'Check the king on the long diagonal — what stands behind it?', explanation: 'Bf3+! The king must step off the diagonal and Bxb7 wins the queen standing behind it. A skewer is a pin in reverse: the more valuable piece is in front.' },
  { id: 'b-discovered-bishop', title: 'Open the e-File', themes: ['discoveredAttack', 'discoveredCheck'], fen: '4q1k1/5ppp/8/8/4B3/8/5PPP/4R1K1 w - - 0 1', first: 'Bxh7+',
    hint: 'Your rook is aiming at the queen — only your own bishop is in the way.', explanation: 'Bxh7+! The bishop moves with check and opens the e-file: after Kxh7 Rxe8 wins the queen.' },
  { id: 'xray-queen-trade', title: 'X-Ray Through the Queen', themes: ['xRayAttack'], fen: '3r2k1/5ppp/8/3q4/8/3Q4/5PPP/3R2K1 w - - 0 1', first: 'Qxd5',
    hint: 'Your rook on d1 protects d5 through your own queen.', explanation: 'Qxd5! Rxd5 Rxd5 — the rook on d1 "sees through" the queen (an x-ray) and recaptures. White wins a whole rook.' },
  { id: 'clearance-knight-check', title: 'Clear the Diagonal', themes: ['clearance', 'mateIn2', 'kingsideAttack'], fen: 'r4rk1/pp3ppp/8/q7/4N3/3Q4/PP3PPP/1B3RK1 w - - 0 1', first: 'Nf6+',
    hint: 'The queen and bishop aim at h7, but your knight on e4 blocks them.', explanation: '1.Nf6+! moves the knight away with check and clears the b1–h7 diagonal: 1...gxf6 (or 1...Kh8) 2.Qxh7#.' },
  { id: 'clearance-rook-a8', title: 'Make Way for the Pawn', themes: ['clearance', 'skewer', 'endgame'], fen: 'R7/P4k2/8/8/8/6K1/8/r7 w - - 0 1', first: 'Rh8', userMoves: 1,
    hint: 'Your own rook stands on the promotion square. Move it with a hidden threat.', explanation: 'Rh8! clears a8 for the pawn. If ...Rxa7, Rh7+ skewers the king and wins the rook; otherwise a8=Q.' },
  { id: 'pawn-race-square', title: 'Rule of the Square', themes: ['endgame', 'promotion'], fen: '8/8/8/P3k3/8/8/8/6K1 w - - 0 1', first: 'a6',
    hint: 'Can the black king reach the pawn\'s square in time?', explanation: 'a6! — draw a square from the pawn to the promotion rank (a6–c6–c8–a8). The black king on e5 cannot step inside it, so the pawn promotes.' },
];
