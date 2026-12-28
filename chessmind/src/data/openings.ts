// Opening repertoire. Every move sequence here is validated by src/data/content.test.ts with chess.js.
export interface OpeningLine { name: string; moves: string[]; idea: string }
export interface Opening {
  id: string;
  name: string;
  eco: string;
  side: 'w' | 'b'; // the side the student practises
  family: 'Open games' | 'Semi-open' | 'Closed games' | 'Indian systems' | 'Flank';
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  summary: string;
  main: { moves: string[]; notes: Record<number, string> }; // notes keyed by ply index (0 = first move)
  variations: OpeningLine[];
  traps: OpeningLine[];
  ideas: string[];
  mistakes: string[];
  plans: string[];
}

import { OPENINGS_EXTRA } from './openings-extra';
import { GAMBITS } from './gambits';

const BASE_OPENINGS: Opening[] = [
  {
    id: 'italian', name: 'Italian Game (Giuoco Piano)', eco: 'C50–C54', side: 'w', family: 'Open games', level: 'Beginner',
    summary: 'White develops quickly, aims the bishop at f7 and prepares d4 with c3. A classical opening that teaches every key principle.',
    main: {
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3', 'd6', 'O-O', 'O-O', 'Re1', 'a6', 'Bb3', 'Ba7', 'h3'],
      notes: { 0: 'Occupy the centre and open lines for the queen and bishop.', 2: 'Develop with tempo: the knight attacks e5.', 4: 'The Italian bishop eyes f7, the weakest point in Black\'s camp.', 6: 'Prepares d4 and gives the bishop a retreat to c2.', 8: 'The modern slow approach ("Giuoco Pianissimo"): solid, flexible.', 10: 'King safety first.', 12: 'The rook supports e4 and a future d4.', 14: 'Keeping the bishop on the a2–g8 diagonal.', 16: 'Stops ...Bg4 and ...Ng4, preparing Nbd2–f1–g3.' },
    },
    variations: [
      { name: 'Main line with 5.d4', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4', 'exd4', 'cxd4', 'Bb4+', 'Bd2', 'Bxd2+', 'Nbxd2', 'd5'], idea: 'White builds a big centre; Black strikes back with ...d5 to free the position.' },
      { name: 'Evans Gambit', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'b4', 'Bxb4', 'c3', 'Ba5', 'd4', 'exd4', 'O-O'], idea: 'White sacrifices a pawn for rapid development and central control.' },
      { name: 'Two Knights Defence', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Na5', 'Bb5+', 'c6', 'dxc6', 'bxc6', 'Be2', 'h6', 'Nf3', 'e4', 'Ne5'], idea: 'White grabs a pawn; Black gets fast development and attacking chances.' },
    ],
    traps: [
      { name: 'Fried Liver Attack', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5', 'Nxf7', 'Kxf7', 'Qf3+', 'Ke6', 'Nc3'], idea: 'After 5...Nxd5?! White sacrifices on f7 and the black king is dragged into the centre. (5...Na5 is the main line.)' },
      { name: 'Légal\'s Mate', moves: ['e4', 'e5', 'Nf3', 'd6', 'Bc4', 'Bg4', 'Nc3', 'g6', 'Nxe5', 'Bxd1', 'Bxf7+', 'Ke7', 'Nd5#'], idea: 'The "pinned" knight moves anyway: if Black grabs the queen, the minor pieces deliver mate.' },
    ],
    ideas: ['Fast development of the kingside pieces and early castling.', 'Pressure on f7 with Bc4 and sometimes Ng5.', 'Prepare the central break d4 with c3.', 'In slow lines, reroute the queen\'s knight via d2–f1–g3.'],
    mistakes: ['Moving the queen early (e.g. Qh5) instead of developing.', 'Playing Ng5 before castling without a concrete follow-up.', 'Forgetting that ...Bxf2+ tactics exist when the king is still on e1.', 'Allowing ...Na5 to trade off the strong Italian bishop for free.'],
    plans: ['Kingside play with Nbd2–f1–g3, h3 and sometimes g4.', 'Queenside expansion with a4 and b4 against the bishop on c5.', 'Central break d3–d4 at the right moment.'],
  },
  {
    id: 'ruy-lopez', name: 'Ruy López (Spanish Opening)', eco: 'C60–C99', side: 'w', family: 'Open games', level: 'Intermediate',
    summary: 'White pressures the defender of e5 with Bb5. One of the oldest and deepest openings, played at every level.',
    main: {
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6', 'c3', 'O-O', 'h3'],
      notes: { 4: 'The Spanish bishop attacks the knight that defends e5.', 5: 'The Morphy Defence: Black asks the bishop a question.', 6: 'Keeping the pin alive; Bxc6 is the Exchange Variation.', 8: 'White can castle because e4 is indirectly defended.', 10: 'Now e4 is really defended and White threatens Bxc6 and Nxe5.', 12: 'The bishop retreats to its ideal diagonal.', 14: 'Preparing d4 and a retreat square on c2.', 16: 'The Closed Ruy López: prevents ...Bg4 before d4.' },
    },
    variations: [
      { name: 'Berlin Defence', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'O-O', 'Nxe4', 'd4', 'Nd6', 'Bxc6', 'dxc6', 'dxe5', 'Nf5', 'Qxd8+', 'Kxd8'], idea: 'The "Berlin Wall": an early queenless middlegame. Very solid for Black.' },
      { name: 'Exchange Variation', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bxc6', 'dxc6', 'O-O', 'f6', 'd4', 'exd4', 'Nxd4'], idea: 'White gives up the bishop pair to damage Black\'s pawns, aiming for a better endgame.' },
      { name: 'Marshall Attack', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'O-O', 'c3', 'd5', 'exd5', 'Nxd5', 'Nxe5', 'Nxe5', 'Rxe5', 'c6'], idea: 'Black sacrifices a pawn for a dangerous kingside initiative.' },
    ],
    traps: [
      { name: 'Noah\'s Ark Trap', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'd6', 'd4', 'b5', 'Bb3', 'Nxd4', 'Nxd4', 'exd4', 'Qxd4', 'c5', 'Qd5', 'Be6', 'Qc6+', 'Bd7', 'Qd5', 'c4'], idea: 'White grabs d4 with the queen and the Spanish bishop is trapped by the pawns on b5 and c4.' },
    ],
    ideas: ['Pressure on e5 by attacking its defender.', 'Slow manoeuvring: Nbd2–f1–g3, preparing d4.', 'The bishop on b3/c2 often becomes a monster on the b1–h7 diagonal.'],
    mistakes: ['Taking on e5 too early (5.Bxc6 dxc6 6.Nxe5? Qd4!).', 'Forgetting about the Noah\'s Ark trap with the bishop on b3.', 'Playing d4 before h3, allowing ...Bg4 pressure.'],
    plans: ['Central break d4 supported by c3 and Re1.', 'Kingside attack with Nf1–g3–f5.', 'Queenside play with a4 against ...b5.'],
  },
  {
    id: 'queens-gambit', name: 'Queen\'s Gambit Declined', eco: 'D30–D69', side: 'w', family: 'Closed games', level: 'Intermediate',
    summary: 'White offers the c-pawn to deflect Black\'s d-pawn from the centre. Black declines with ...e6, keeping a rock-solid position.',
    main: {
      moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O', 'Nf3', 'Nbd7', 'Rc1', 'c6', 'Bd3', 'dxc4', 'Bxc4', 'Nd5'],
      notes: { 2: 'Not a real gambit: if ...dxc4, White usually regains the pawn.', 3: 'The Queen\'s Gambit Declined: solid but blocks the c8-bishop.', 6: 'Pinning the knight increases pressure on d5.', 12: 'The rook prepares play on the half-open c-file.', 15: 'Black gives up the centre to free his position.', 17: 'Capablanca\'s freeing manoeuvre: trade pieces to ease the cramp.' },
    },
    variations: [
      { name: 'Queen\'s Gambit Accepted', moves: ['d4', 'd5', 'c4', 'dxc4', 'Nf3', 'Nf6', 'e3', 'e6', 'Bxc4', 'c5', 'O-O', 'a6'], idea: 'Black takes the pawn and returns it, aiming for active piece play against the isolated pawn White often gets.' },
      { name: 'Slav Defence', moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'dxc4', 'a4', 'Bf5'], idea: 'Black supports d5 with the c-pawn so the light-squared bishop can develop to f5.' },
      { name: 'Exchange Variation', moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'cxd5', 'exd5', 'Bg5', 'c6', 'e3', 'Be7', 'Bd3', 'Nbd7', 'Qc2'], idea: 'White fixes the pawn structure and plays the "minority attack" with b4–b5.' },
    ],
    traps: [
      { name: 'Elephant Trap', moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Nbd7', 'cxd5', 'exd5', 'Nxd5', 'Nxd5', 'Bxd8', 'Bb4+', 'Qd2', 'Bxd2+', 'Kxd2', 'Kxd8'], idea: 'The knight on f6 is not really pinned: grabbing d5 loses a piece.' },
      { name: 'QGA: holding the pawn with ...b5', moves: ['d4', 'd5', 'c4', 'dxc4', 'e3', 'b5', 'a4', 'c6', 'axb5', 'cxb5', 'Qf3'], idea: 'Trying to keep the extra pawn backfires: the long diagonal and the a-file open, and the rook on a8 falls.' },
    ],
    ideas: ['Pressure on d5 and the half-open c-file.', 'The "minority attack" (b4–b5) in the Exchange Variation.', 'Black\'s key freeing breaks are ...c5 and ...e5.'],
    mistakes: ['Black: developing the c8-bishop is a long-term problem — plan ...b6/...Bb7 or ...dxc4 and ...e5.', 'White: falling for the Elephant Trap with Nxd5.', 'Black: greedily holding the c4-pawn in the Accepted.'],
    plans: ['Minority attack on the queenside.', 'Central break e3–e4 after full development.', 'Kingside attack when Black castles short and the bishop on d3 points at h7.'],
  },
  {
    id: 'london', name: 'London System', eco: 'D02 / A46', side: 'w', family: 'Closed games', level: 'Beginner',
    summary: 'A system opening: White places pieces on the same squares almost regardless of Black\'s moves — d4, Bf4, e3, Nf3, c3, Bd3, Nbd2.',
    main: {
      moves: ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'e6', 'Nf3', 'c5', 'c3', 'Nc6', 'Nbd2', 'Bd6', 'Bg3', 'O-O', 'Bd3'],
      notes: { 2: 'The bishop is developed before e3 so it does not get locked in.', 4: 'A solid pawn triangle c3–d4–e3.', 7: 'Black\'s most principled plan: challenge d4.', 8: 'The London pyramid keeps the centre stable.', 11: 'Black offers to trade the London bishop.', 12: 'Retreating keeps the bishop; hxg3 would open the h-file for White if Black takes.', 14: 'Aiming at h7 — the start of kingside attacking ideas like Ne5 and Qf3/h4.' },
    },
    variations: [
      { name: 'Against the King\'s Indian setup', moves: ['d4', 'Nf6', 'Bf4', 'g6', 'e3', 'Bg7', 'Nf3', 'O-O', 'Be2', 'd6', 'h3'], idea: 'Keep the bishop safe from ...Nh5 with h3, and prepare O-O and c4 or c3.' },
      { name: 'Early ...c5 and ...Qb6', moves: ['d4', 'd5', 'Bf4', 'c5', 'e3', 'Nc6', 'c3', 'Qb6', 'Qb3'], idea: 'Black hits b2. White offers a queen trade that would open the a-file for the rook.' },
      { name: 'Jobava London', moves: ['d4', 'd5', 'Nc3', 'Nf6', 'Bf4', 'e6', 'Nb5', 'Na6', 'e3'], idea: 'An aggressive version with Nc3, targeting c7.' },
    ],
    traps: [],
    ideas: ['Same setup against almost everything — easy to learn.', 'Kingside attacks with Ne5, Qf3, g4 or the h-pawn.', 'Solid pawn structure with very few weaknesses.'],
    mistakes: ['Playing e3 before Bf4 and locking the bishop in.', 'Ignoring ...Qb6 attacks on b2.', 'Moving on autopilot when Black plays ...Nh5 to trap or trade the bishop.'],
    plans: ['Ne5 + f4 (Stonewall-style) and a kingside attack.', 'Central break e3–e4 when Black castles short.', 'Queenside space with a4 and b4 against ...c5 setups.'],
  },
  {
    id: 'sicilian-najdorf', name: 'Sicilian Defence (Najdorf)', eco: 'B90–B99', side: 'b', family: 'Semi-open', level: 'Advanced',
    summary: 'Black answers 1.e4 with 1...c5, creating an unbalanced position. The Najdorf\'s 5...a6 is the most respected fighting line.',
    main: {
      moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Be3', 'e5', 'Nb3', 'Be6', 'f3', 'Be7', 'Qd2', 'O-O', 'O-O-O', 'Nbd7'],
      notes: { 1: 'Fighting for d4 without mirroring White. Unbalanced from move one.', 5: 'Black trades a wing pawn for a central pawn.', 9: 'The Najdorf: controls b5 and prepares ...e5 or ...b5.', 11: 'Gaining space and kicking the d4-knight.', 13: 'The bishop controls d5 and c4.', 18: 'The English Attack: opposite-side castling means a race of pawn storms.' },
    },
    variations: [
      { name: 'Dragon Variation', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O'], idea: 'Black fianchettoes the bishop on the long diagonal; the Yugoslav Attack is a sharp race.' },
      { name: 'Alapin (2.c3)', moves: ['e4', 'c5', 'c3', 'Nf6', 'e5', 'Nd5', 'd4', 'cxd4', 'Nf3', 'Nc6', 'cxd4', 'd6'], idea: 'White prepares d4 with c3 to avoid the open Sicilian main lines.' },
      { name: 'Sveshnikov', moves: ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'e5', 'Ndb5', 'd6', 'Bg5', 'a6', 'Na3', 'b5'], idea: 'Black accepts a hole on d5 in exchange for very active pieces.' },
    ],
    traps: [
      { name: 'Siberian Trap (Smith–Morra)', moves: ['e4', 'c5', 'd4', 'cxd4', 'c3', 'dxc3', 'Nxc3', 'Nc6', 'Nf3', 'e6', 'Bc4', 'Qc7', 'O-O', 'Nf6', 'Qe2', 'Ng4', 'h3', 'Nd4'], idea: 'If 10.Nxd4?? Qh2#. The knight on d4 attacks the queen and the queen/knight battery hits h2.' },
    ],
    ideas: ['Black owns the half-open c-file and a central pawn majority.', 'Typical Black breaks: ...b5–b4, ...d5.', 'Opposite-side castling leads to pawn storms — speed matters.'],
    mistakes: ['Playing ...e5 without controlling d5 (the hole can become fatal).', 'Passive defence in the English Attack — Black must counter-attack.', 'Forgetting Nd5 sacrifices and e4–e5 breaks.'],
    plans: ['Queenside minority play: ...b5, ...Rc8, ...Nbd7–b6.', 'Central break ...d5 when it works tactically.', 'Exchange sacrifice ...Rxc3 to wreck White\'s king cover.'],
  },
  {
    id: 'french', name: 'French Defence', eco: 'C00–C19', side: 'b', family: 'Semi-open', level: 'Intermediate',
    summary: 'Black meets 1.e4 with 1...e6 and 2...d5, building a solid but slightly cramped position and counter-attacking White\'s centre.',
    main: {
      moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e5', 'Nfd7', 'Bxe7', 'Qxe7', 'f4', 'O-O', 'Nf3', 'c5'],
      notes: { 1: 'Preparing ...d5 with pawn support.', 3: 'Challenging e4 immediately.', 5: 'The Classical French.', 9: 'White gains space; Black prepares ...c5 and ...f6.', 15: 'The key French break: attack the base of White\'s pawn chain.' },
    },
    variations: [
      { name: 'Advance Variation', moves: ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6', 'Nf3', 'Qb6', 'a3'], idea: 'White locks the centre. Black attacks d4 with ...c5, ...Nc6 and ...Qb6.' },
      { name: 'Winawer Variation', moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4', 'e5', 'c5', 'a3', 'Bxc3+', 'bxc3', 'Ne7'], idea: 'Black pins the knight and gives up the bishop pair to damage White\'s pawns.' },
      { name: 'Tarrasch Variation', moves: ['e4', 'e6', 'd4', 'd5', 'Nd2', 'c5', 'exd5', 'Qxd5', 'Ngf3', 'cxd4', 'Bc4', 'Qd6'], idea: 'White avoids the Winawer pin; Black often accepts an isolated pawn or plays with a mobile queen.' },
    ],
    traps: [
      { name: 'Advance French: ...Nxd4?? pitfall', moves: ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6', 'Nf3', 'Qb6', 'Bd3', 'cxd4', 'cxd4', 'Nxd4', 'Nxd4', 'Qxd4', 'Bb5+'], idea: 'Grabbing the second pawn with the queen allows a discovered attack: Bb5+ uncovers the queen on d1 against d4.' },
    ],
    ideas: ['Attack the pawn chain at its base with ...c5 (and later ...f6).', 'The "bad" French bishop on c8 often goes to d7, b7 or a6.', 'Counter-play on the queenside while White attacks on the kingside.'],
    mistakes: ['Neglecting ...c5 and getting slowly squeezed.', 'Playing ...f6 too early and weakening e6.', 'Ignoring Bxh7+ (Greek gift) sacrifices against a castled king.'],
    plans: ['Pressure on d4 with ...c5, ...Nc6, ...Qb6.', 'Break with ...f6 to undermine e5.', 'Queenside expansion with ...a6–...b5.'],
  },
  {
    id: 'caro-kann', name: 'Caro-Kann Defence', eco: 'B10–B19', side: 'b', family: 'Semi-open', level: 'Beginner',
    summary: 'Black supports ...d5 with 1...c6. Solid like the French, but the light-squared bishop can develop to f5 or g4.',
    main: {
      moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5', 'Ng3', 'Bg6', 'h4', 'h6', 'Nf3', 'Nd7', 'h5', 'Bh7', 'Bd3', 'Bxd3', 'Qxd3', 'e6'],
      notes: { 1: 'Preparing ...d5 without blocking the c8-bishop.', 7: 'The Classical Caro-Kann: the bishop develops actively before ...e6.', 10: 'White gains space and harasses the bishop.', 13: 'Preparing ...Ngf6 without allowing Ne5 annoyances.', 19: 'A rock-solid structure; Black plans ...Ngf6, ...Be7/...Bd6 and ...c5.' },
    },
    variations: [
      { name: 'Advance Variation', moves: ['e4', 'c6', 'd4', 'd5', 'e5', 'Bf5', 'Nf3', 'e6', 'Be2', 'c5'], idea: 'White gains space; Black develops the bishop outside the pawn chain, then strikes with ...c5.' },
      { name: 'Exchange Variation', moves: ['e4', 'c6', 'd4', 'd5', 'exd5', 'cxd5', 'Bd3', 'Nc6', 'c3', 'Nf6', 'Bf4', 'Bg4'], idea: 'A symmetrical structure. White aims for a kingside attack, Black for a minority attack.' },
      { name: 'Panov–Botvinnik Attack', moves: ['e4', 'c6', 'd4', 'd5', 'exd5', 'cxd5', 'c4', 'Nf6', 'Nc3', 'e6', 'Nf3', 'Bb4'], idea: 'White accepts an isolated d-pawn in return for active pieces.' },
    ],
    traps: [
      { name: 'Smothered mate on d6', moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Nd7', 'Qe2', 'Ngf6', 'Nd6#'], idea: 'After 5.Qe2 the natural ...Ngf6?? walks into Nd6#: the e7-pawn is pinned by the queen on e2.' },
    ],
    ideas: ['Develop the c8-bishop before playing ...e6.', 'Solid pawn structure — few weaknesses.', 'Freeing breaks ...c5 and ...e5.'],
    mistakes: ['Playing ...e6 before developing the bishop (it becomes a "French" bishop).', 'Falling for Nd6# with ...Ngf6 when the queen is on e2.', 'Being too passive — Black needs a timely ...c5.'],
    plans: ['Queenside castling and ...c5 in the Classical.', 'Minority attack ...b5–b4 in the Exchange structure.', 'Pressure on White\'s isolated pawn in the Panov.'],
  },
  {
    id: 'kings-indian', name: 'King\'s Indian Defence', eco: 'E60–E99', side: 'b', family: 'Indian systems', level: 'Advanced',
    summary: 'Black lets White build a big centre, then attacks it with ...e5 or ...c5. Leads to dynamic, double-edged middlegames.',
    main: {
      moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5', 'O-O', 'Nc6', 'd5', 'Ne7', 'Ne1', 'Nd7'],
      notes: { 3: 'Preparing the kingside fianchetto.', 7: 'Black allows White a broad centre.', 11: 'The thematic counter-strike in the centre.', 14: 'White closes the centre: both sides now attack on opposite wings.', 17: 'The Mar del Plata: Black prepares ...f5 and a kingside pawn storm.' },
    },
    variations: [
      { name: 'Sämisch Variation', moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'f3', 'O-O', 'Be3', 'e5', 'd5'], idea: 'White supports e4 with f3 and often castles queenside for a direct attack.' },
      { name: 'Four Pawns Attack', moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'f4', 'O-O', 'Nf3', 'c5', 'd5', 'e6'], idea: 'White grabs maximum space; Black must undermine it quickly.' },
      { name: 'Fianchetto Variation', moves: ['d4', 'Nf6', 'c4', 'g6', 'Nf3', 'Bg7', 'g3', 'O-O', 'Bg2', 'd6', 'O-O', 'Nbd7', 'Nc3', 'e5'], idea: 'A calmer line where White neutralises the g7-bishop.' },
    ],
    traps: [],
    ideas: ['Hypermodern: control the centre from a distance, then strike.', 'After d5, Black attacks on the kingside with ...f5–f4–g5.', 'The g7-bishop is Black\'s best piece — keep it.'],
    mistakes: ['Being too slow with ...f5 in closed structures.', 'Trading the g7-bishop cheaply.', 'Opening the centre while behind in development.'],
    plans: ['Kingside pawn storm ...f5, ...f4, ...g5, ...g4.', 'Queenside play with ...c5/...a5 in Benoni-type structures.', 'Piece pressure on e4 and d4 in open lines.'],
  },
  {
    id: 'scandinavian', name: 'Scandinavian Defence', eco: 'B01', side: 'b', family: 'Semi-open', level: 'Beginner',
    summary: 'Black challenges e4 at once with 1...d5. Simple to learn: Black gets a solid Caro-Kann-like structure.',
    main: {
      moves: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5', 'd4', 'Nf6', 'Nf3', 'c6', 'Bc4', 'Bf5', 'Bd2', 'e6'],
      notes: { 1: 'Immediately challenging the centre.', 5: 'The main retreat: active and out of the way of White\'s pieces.', 9: 'Giving the queen a retreat square and controlling b5/d5.', 11: 'Bishop outside the pawn chain before ...e6.' },
    },
    variations: [
      { name: '3...Qd6 line', moves: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qd6', 'd4', 'Nf6', 'Nf3', 'a6'], idea: 'A modern, flexible retreat; the queen covers e5 and b4.' },
      { name: 'Modern 2...Nf6', moves: ['e4', 'd5', 'exd5', 'Nf6', 'd4', 'Nxd5', 'Nf3', 'g6'], idea: 'Black recaptures with the knight instead of the queen.' },
    ],
    traps: [],
    ideas: ['Black loses a tempo with the queen but gets easy development.', 'Light-squared bishop goes to f5 or g4 before ...e6.'],
    mistakes: ['Leaving the queen on d5 to be hit by Nc3.', 'Forgetting about Bd2 + Nd5 discovered attacks on the queen on a5.'],
    plans: ['Solid development and ...c6, ...e6, ...Nbd7.', 'Queenside castling in some lines for active play.'],
  },
  {
    id: 'english', name: 'English Opening', eco: 'A10–A39', side: 'w', family: 'Flank', level: 'Intermediate',
    summary: 'White starts with 1.c4, controlling d5 from the side. It often becomes a reversed Sicilian with an extra tempo.',
    main: {
      moves: ['c4', 'e5', 'Nc3', 'Nf6', 'Nf3', 'Nc6', 'g3', 'd5', 'cxd5', 'Nxd5', 'Bg2', 'Nb6', 'O-O', 'Be7'],
      notes: { 0: 'Flank control of d5.', 1: 'Black takes the centre — a "reversed Sicilian".', 6: 'The bishop on g2 will dominate the long diagonal.', 8: 'Just like an open Sicilian, but with colours reversed and an extra tempo for White.' },
    },
    variations: [
      { name: 'Symmetrical English', moves: ['c4', 'c5', 'Nc3', 'Nc6', 'g3', 'g6', 'Bg2', 'Bg7'], idea: 'Both sides fianchetto; a strategic battle for d5 and the long diagonal.' },
    ],
    traps: [],
    ideas: ['Pressure on the long diagonal with Bg2.', 'Queenside expansion with a3, b4.', 'Transpositions to d4 openings are common.'],
    mistakes: ['Neglecting central play — Black can grab space with ...e5 and ...d5.', 'Playing too passively without a pawn break (b4 or d4).'],
    plans: ['Queenside minority play with Rb1, a3, b4–b5.', 'Central break d2–d4 at the right moment.'],
  },
  {
    id: 'scotch', name: 'Scotch Game', eco: 'C45', side: 'w', family: 'Open games', level: 'Beginner',
    summary: 'White opens the centre at once with 3.d4. Clear, active play with fewer forced lines than the Ruy López.',
    main: {
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Nf6', 'Nxc6', 'bxc6', 'e5', 'Qe7', 'Qe2', 'Nd5', 'c4'],
      notes: { 4: 'Opening the centre immediately.', 8: 'Mieses Variation: White trades on c6 and gains space.', 10: 'Kicking the knight.', 14: 'Driving the knight from its central post.' },
    },
    variations: [
      { name: 'Classical 4...Bc5', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Bc5', 'Be3', 'Qf6', 'c3', 'Nge7', 'Bc4'], idea: 'Black develops with tempo against the d4-knight.' },
    ],
    traps: [],
    ideas: ['Open centre favours quick development.', 'Space advantage after e5 in the Mieses.'],
    mistakes: ['Allowing ...Bb4+ and ...Nxe4 tactics when the e4-pawn is loose.'],
    plans: ['Pressure on Black\'s weakened queenside pawns.', 'Use the e5 space advantage for a kingside attack.'],
  },
  {
    id: 'petrov', name: 'Petrov Defence', eco: 'C42', side: 'b', family: 'Open games', level: 'Intermediate',
    summary: 'Black counter-attacks e4 with 2...Nf6 instead of defending e5. Famous for its solidity at the top level.',
    main: {
      moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'd6', 'Nf3', 'Nxe4', 'd4', 'd5', 'Bd3', 'Nc6', 'O-O', 'Be7'],
      notes: { 3: 'Symmetrical counter-attack.', 5: 'Important: first kick the knight with ...d6, then take on e4.', 7: 'Now the pawn is regained safely.', 9: 'Supporting the knight on e4.' },
    },
    variations: [
      { name: '5.Nc3 line', moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'd6', 'Nf3', 'Nxe4', 'Nc3', 'Nxc3', 'dxc3', 'Be7'], idea: 'White trades knights and castles queenside for attacking chances.' },
    ],
    traps: [
      { name: 'Copycat trap: 3...Nxe4?', moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'Nxe4', 'Qe2', 'Nf6', 'Nc6+'], idea: 'Copying White\'s moves fails: the discovered check from the queen on e2 wins Black\'s queen.' },
    ],
    ideas: ['Solid symmetrical structure.', 'Active knight on e4 in the main lines.'],
    mistakes: ['3...Nxe4? immediately (see the trap).', 'Overextending with the e4-knight without support.'],
    plans: ['Complete development and contest the e-file.', 'Aim for equality, then outplay in the middlegame.'],
  },
];

export const OPENINGS: Opening[] = [...BASE_OPENINGS, ...OPENINGS_EXTRA, ...GAMBITS];

export const openingById = (id: string) => OPENINGS.find((o) => o.id === id);
