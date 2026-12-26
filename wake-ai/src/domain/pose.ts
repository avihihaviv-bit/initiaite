/** Rep counting on MediaPipe's 33 body landmarks. Pure, so recorded and synthetic motion can test it. */
export interface Landmark { x: number; y: number; v: number }
export type Exercise = 'pushups' | 'pullups' | 'situps' | 'squats' | 'jacks';
export type Feedback = 'not_visible' | 'get_in_position' | 'ready' | 'go_lower' | 'push_up' | 'hips_low' | 'hips_high' | 'chest_up' | 'hands_still' | 'feet_apart' | 'too_fast' | 'good' | 'hold';
export interface PoseState {
  reps: number; feedback: Feedback; confidence: number; angle: number | null; progress: number;
  /** 0 to 100 over the counted reps: depth, tempo and alignment as far as one camera can tell. Null before the first. */
  quality: number | null;
}

const SIDES = {
  left: { shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27 },
  right: { shoulder: 12, elbow: 14, wrist: 16, hip: 24, knee: 26, ankle: 28 },
} as const;
type Joint = keyof typeof SIDES.left;
export const MIN_CONFIDENCE = 0.55;
const MIN_REP_MS = 600;
const LOST_MS = 800;

export function angleAt(a: Landmark, b: Landmark, c: Landmark, aspect = 1): number {
  const v1x = (a.x - b.x) * aspect, v1y = a.y - b.y, v2x = (c.x - b.x) * aspect, v2y = c.y - b.y;
  const m = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (m < 1e-9) return 180;
  return Math.acos(Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / m))) * 180 / Math.PI;
}

interface View {
  p: (j: Joint) => Landmark;
  /** The other side of the body. */
  q: (j: Joint) => Landmark;
  nose: Landmark;
  aspect: number;
  /** Shoulder to hip against the floor: 0 = lying, 90 = upright. */
  lean: number;
}
const dist = (a: Landmark, b: Landmark, k: number) => Math.hypot((a.x - b.x) * k, a.y - b.y);
const bodyLine = ({ p, aspect }: View): Feedback | null => {
  // Judged only when the knee is visible; form cues never block a rep on their own guesswork.
  if (p('knee').v < MIN_CONFIDENCE || angleAt(p('shoulder'), p('hip'), p('knee'), aspect) >= 150) return null;
  return p('hip').y > (p('shoulder').y + p('knee').y) / 2 ? 'hips_low' : 'hips_high';
};

interface Move {
  needed: Joint[];
  /** Both sides must be visible, as in a front view. */
  both?: boolean;
  /** Large at the start of a rep, small at the hardest point. */
  up: number; down: number; attempt: number;
  measure(v: View): number;
  placed(v: View): boolean;
  /** `block` stops the rep from counting. */
  form?(v: View): { cue: Feedback; block: boolean } | null;
  /** Checked at the hardest point against the start of the rep. */
  moved?(start: View, now: View): boolean;
}
const MOVES: Record<Exercise, Move> = {
  pushups: {
    needed: ['shoulder', 'elbow', 'wrist', 'hip'], up: 150, down: 100, attempt: 130,
    measure: ({ p, aspect }) => angleAt(p('shoulder'), p('elbow'), p('wrist'), aspect),
    placed: ({ p, lean }) => lean < 45 && p('wrist').y > p('shoulder').y,
    form: v => { const cue = bodyLine(v); return cue && { cue, block: true }; },
  },
  squats: {
    needed: ['shoulder', 'hip', 'knee', 'ankle'], up: 158, down: 105, attempt: 135,
    measure: ({ p, aspect }) => angleAt(p('hip'), p('knee'), p('ankle'), aspect),
    placed: ({ lean }) => lean > 35,
    form: ({ lean }) => (lean < 48 ? { cue: 'chest_up', block: false } : null),
  },
  // Side view on the floor. The knees stay up, so it is the back that has to leave the ground.
  situps: {
    needed: ['shoulder', 'hip', 'knee'], up: 62, down: 36, attempt: 50,
    measure: ({ lean }) => 90 - lean,
    placed: ({ p, aspect }) => p('knee').y - p('hip').y < 0.35 * dist(p('knee'), p('hip'), aspect) && p('shoulder').y < p('hip').y + 0.35 * dist(p('shoulder'), p('hip'), aspect),
  },
  // From the front or behind, hanging. Hands must be above the shoulders and stay put while the body rises.
  pullups: {
    needed: ['shoulder', 'elbow', 'wrist'], both: true, up: 145, down: 85, attempt: 120,
    measure: ({ p, q, aspect }) => (angleAt(p('shoulder'), p('elbow'), p('wrist'), aspect) + angleAt(q('shoulder'), q('elbow'), q('wrist'), aspect)) / 2,
    placed: ({ p, aspect }) => p('wrist').y < p('shoulder').y + 0.4 * dist(p('shoulder'), p('elbow'), aspect),
    form: ({ p, q, nose, aspect }) => (nose.v >= MIN_CONFIDENCE && nose.y > Math.min(p('wrist').y, q('wrist').y) + 0.45 * dist(p('shoulder'), p('elbow'), aspect) ? { cue: 'go_lower', block: true } : null),
    moved: (a, b) => a.p('shoulder').y - b.p('shoulder').y > 2 * Math.abs(a.p('wrist').y - b.p('wrist').y) && a.p('shoulder').y - b.p('shoulder').y > 0.5 * dist(b.p('shoulder'), b.p('elbow'), b.aspect),
  },
  // Front view. Arms from the sides to overhead, feet from together to apart.
  jacks: {
    needed: ['shoulder', 'wrist', 'hip', 'ankle'], both: true, up: 130, down: 50, attempt: 90,
    measure: ({ p, q, aspect }) => 180 - (angleAt(p('hip'), p('shoulder'), p('wrist'), aspect) + angleAt(q('hip'), q('shoulder'), q('wrist'), aspect)) / 2,
    placed: ({ lean }) => lean > 60,
    form: null as never,
    moved: (a, b) => { const feet = (v: View) => Math.abs(v.p('ankle').x - v.q('ankle').x) * v.aspect; const wide = Math.abs(b.p('shoulder').x - b.q('shoulder').x) * b.aspect; return feet(b) > feet(a) + 0.35 * wide; },
  },
};
delete (MOVES.jacks as { form?: unknown }).form;

const viewOf = (lm: Landmark[], side: 'left' | 'right', aspect: number): View => {
  const at = (s: 'left' | 'right') => (j: Joint) => lm[SIDES[s][j]] as Landmark;
  const p = at(side), sh = p('shoulder'), hip = p('hip');
  return { p, q: at(side === 'left' ? 'right' : 'left'), nose: lm[0] as Landmark, aspect, lean: Math.atan2(Math.abs(sh.y - hip.y), Math.abs(sh.x - hip.x) * aspect) * 180 / Math.PI };
};
const confidenceOf = (lm: Landmark[] | null, needed: Joint[], side: 'left' | 'right') => (lm && lm.length >= 33 ? Math.min(...needed.map(j => lm[SIDES[side][j]]?.v ?? 0)) : 0);

export class RepCounter {
  private reps = 0;
  /** 'unknown' until a full start position is seen, so walking into frame mid-rep never counts. */
  private phase: 'unknown' | 'up' | 'down' = 'unknown';
  private smooth: number | null = null;
  private lowest = 180;
  private leftTopAt = 0;
  private seenAt = 0;
  private start: View | null = null;
  private frames = 0;
  private poor = 0;
  private scores: number[] = [];
  private note: { feedback: Feedback; until: number } | null = null;
  private move: Move;

  constructor(exercise: Exercise) { this.move = MOVES[exercise]; }

  private say(feedback: Feedback, t: number) { this.note = { feedback, until: t + 1200 }; }
  private out(feedback: Feedback, confidence: number, angle: number | null, t: number): PoseState {
    const { up, down } = this.move;
    const fixed = this.note && t < this.note.until ? this.note.feedback : feedback;
    return {
      reps: this.reps, feedback: fixed, confidence, angle, progress: angle === null ? 0 : Math.max(0, Math.min(1, (up - angle) / (up - down))),
      quality: this.scores.length ? Math.round(this.scores.reduce((a, b) => a + b, 0) / this.scores.length) : null,
    };
  }
  private score(ms: number) {
    const { down, up } = this.move;
    const depth = Math.max(0, Math.min(1, (down + 4 - this.lowest) / ((up - down) * 0.25))); // comfortably past the line, not just over it
    const tempo = Math.max(0, Math.min(1, (ms - MIN_REP_MS) / 700));
    const line = this.frames ? 1 - this.poor / this.frames : 1;
    this.scores.push(100 * (0.4 + 0.25 * depth + 0.15 * tempo + 0.2 * line));
  }

  /** `aspect` is frame width / height, so angles are measured in real proportions. `t` is ms. */
  push(lm: Landmark[] | null, t: number, aspect = 1): PoseState {
    const m = this.move, l = confidenceOf(lm, m.needed, 'left'), r = confidenceOf(lm, m.needed, 'right');
    const confidence = m.both ? Math.min(l, r) : Math.max(l, r);
    if (!lm || confidence < MIN_CONFIDENCE) {
      if (t - this.seenAt > LOST_MS) { this.phase = 'unknown'; this.smooth = null; this.note = null; }
      return this.out('not_visible', confidence, null, t);
    }
    this.seenAt = t;
    const v = viewOf(lm, l >= r ? 'left' : 'right', aspect);
    if (!m.placed(v)) {
      this.phase = 'unknown';
      this.smooth = null;
      return this.out('get_in_position', confidence, null, t);
    }
    const raw = m.measure(v);
    this.smooth = this.smooth === null ? raw : this.smooth + 0.5 * (raw - this.smooth);
    const angle = this.smooth;
    // A cue that only concerns the hardest point is not shown at the start of the rep.
    const seen = m.form?.(v) ?? null, form = seen && (seen.cue !== 'go_lower' || angle < m.down) ? seen : null;

    if (angle > m.up) {
      if (this.phase === 'down') {
        if (t - this.leftTopAt < MIN_REP_MS) this.say('too_fast', t);
        else { this.reps++; this.score(t - this.leftTopAt); this.say('good', t); }
      } else if (this.phase === 'up' && this.lowest < m.attempt) this.say('go_lower', t);
      this.phase = 'up';
      this.lowest = 180; this.frames = 0; this.poor = 0;
      this.leftTopAt = t;
      this.start = v;
      return this.out(form?.cue ?? 'ready', confidence, angle, t);
    }
    if (this.phase === 'unknown') return this.out('get_in_position', confidence, angle, t);
    this.lowest = Math.min(this.lowest, angle);
    this.frames++;
    if (form) this.poor++;
    if (angle < m.down && this.phase === 'up') {
      if (form?.block) return this.out(form.cue, confidence, angle, t);
      if (m.moved && this.start && !m.moved(this.start, v)) return this.out(m === MOVES.jacks ? 'feet_apart' : 'hands_still', confidence, angle, t);
      this.phase = 'down';
    }
    return this.out(form?.cue ?? (this.phase === 'down' ? 'push_up' : 'go_lower'), confidence, angle, t);
  }
}

/** Seconds held in a straight plank. The clock stops, and does not reset, when the position is lost. */
export class PlankTimer {
  private held = 0;
  private last: number | null = null;
  private good = 0;
  private total = 0;
  push(lm: Landmark[] | null, t: number, aspect = 1): PoseState {
    const needed: Joint[] = ['shoulder', 'hip', 'knee'], l = confidenceOf(lm, needed, 'left'), r = confidenceOf(lm, needed, 'right'), confidence = Math.max(l, r);
    const step = this.last === null ? 0 : Math.min(500, t - this.last); // a stalled camera must not hand out seconds
    this.last = t;
    const out = (feedback: Feedback, angle: number | null): PoseState => ({ reps: Math.floor(this.held / 1000), feedback, confidence, angle, progress: (this.held % 1000) / 1000, quality: this.total ? Math.round(this.good / this.total * 100) : null });
    if (!lm || confidence < MIN_CONFIDENCE) return out('not_visible', null);
    const v = viewOf(lm, l >= r ? 'left' : 'right', aspect), { p } = v;
    const angle = angleAt(p('shoulder'), p('hip'), p('knee'), aspect);
    // On the hands or forearms: the body is level and the shoulders are clearly above what carries them.
    const support = [p('elbow'), p('wrist')].filter(j => j.v >= MIN_CONFIDENCE), arm = 0.22 * dist(p('shoulder'), p('hip'), aspect);
    if (v.lean > 40 || !support.some(j => j.y - p('shoulder').y > arm)) return out('get_in_position', angle);
    const cue = bodyLine(v);
    this.total += step;
    if (cue) return out(cue, angle);
    this.good += step;
    this.held += step;
    return out('hold', angle);
  }
}

export type HeadDirection = 'left' | 'right' | 'center';
/** Which way the person is facing, from nose position between the ears. Expects an unmirrored frame. */
export function headDirection(lm: Landmark[] | null): HeadDirection | null {
  const nose = lm?.[0], le = lm?.[7], re = lm?.[8];
  if (!nose || !le || !re || nose.v < MIN_CONFIDENCE || Math.max(le.v, re.v) < MIN_CONFIDENCE) return null;
  const span = le.x - re.x;
  if (Math.abs(span) < 0.01) return null;
  const k = (nose.x - re.x) / span; // 0 at the right ear, 1 at the left ear
  return k > 0.72 ? 'left' : k < 0.28 ? 'right' : 'center';
}
