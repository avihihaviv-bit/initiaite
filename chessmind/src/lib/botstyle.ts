// Bot playing styles: preferences among moves the engine already judged acceptable.
import { Chess } from 'chess.js';

export type BotStyle = 'balanced' | 'aggressive' | 'defensive' | 'punisher';
export const BOT_STYLES: Record<BotStyle, { he: string; blurb: string }> = {
  balanced: { he: 'מאוזן', blurb: 'בוחר באקראי בין המהלכים הסבירים ברמה שלו.' },
  aggressive: { he: 'תוקפני', blurb: 'מעדיף שחים, הכאות ומהלכים לכיוון המלך שלכם — תתאמנו להגן.' },
  defensive: { he: 'הגנתי', blurb: 'טועה פחות ומעדיף להגן על הכלים — תתאמנו לבנות התקפה בסבלנות.' },
  punisher: { he: 'מעניש', blurb: 'כל טעות שלכם שהמנוע מזהה כמפסידה — הוא מנצל מיד.' },
};

/** Style preference for a candidate move, computed with chess.js on the real position. */
export function styleScore(fen: string, uci: string, style: BotStyle): number {
  const c = new Chess(fen);
  const me = c.turn();
  let m;
  try { m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch { return 0; }
  if (style === 'aggressive') {
    const oppKing = c.board().flat().find((p) => p && p.type === 'k' && p.color !== me)!;
    const dist = Math.max(Math.abs(oppKing.square.charCodeAt(0) - m.to.charCodeAt(0)), Math.abs(Number(oppKing.square[1]) - Number(m.to[1])));
    return (m.san.includes('+') ? 3 : 0) + (m.captured ? 2 : 0) + (dist <= 2 ? 1 : 0);
  }
  if (style === 'defensive') {
    // Fewer of my pieces left attacked-and-undefended after the move is better.
    let hanging = 0;
    for (const row of c.board()) for (const p of row) if (p && p.color === me && p.type !== 'k' && c.attackers(p.square, me === 'w' ? 'b' : 'w').length && !c.attackers(p.square, me).length) hanging++;
    return -hanging - (m.captured ? 0.5 : 0);
  }
  return 0;
}

