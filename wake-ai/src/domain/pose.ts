/** Rep counting on MediaPipe's 33 body landmarks. Pure, so recorded and synthetic motion can test it. */
export interface Landmark { x: number; y: number; v: number }
export type Exercise = 'pushups' | 'squats';
export type Feedback = 'not_visible' | 'get_in_position' | 'ready' | 'go_lower' | 'push_up' | 'hips_low' | 'hips_high' | 'too_fast' | 'good';
export interface PoseState { reps: number; feedback: Feedback; confidence: number; angle: number | null; progress: number }

const SIDES = {
  left: { shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27 },
  right: { shoulder: 12, elbow: 14, wrist: 16, hip: 24, knee: 26, ankle: 28 },
} as const;
type Joint = keyof typeof SIDES.left;

const NEEDED: Record<Exercise, Joint[]> = {
  pushups: ['shoulder', 'elbow', 'wrist', 'hip'],
  squats: ['shoulder', 'hip', 'knee', 'ankle'],
};
const RANGE = {
  pushups: { up: 150, down: 100, attempt: 130 },
  squats: { up: 158, down: 105, attempt: 135 },
} as const;
export const MIN_CONFIDENCE = 0.55;
const MIN_REP_MS = 600;
const LOST_MS = 800;

export function angleAt(a: Landmark, b: Landmark, c: Landmark, aspect = 1): number {
  const v1x = (a.x - b.x) * aspect, v1y = a.y - b.y, v2x = (c.x - b.x) * aspect, v2y = c.y - b.y;
  const m = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (m < 1e-9) return 180;
  return Math.acos(Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / m))) * 180 / Math.PI;
}

export class RepCounter {
  private reps = 0;
  /** 'unknown' until a full top position is seen, so walking into frame mid-rep never counts. */
  private phase: 'unknown' | 'up' | 'down' = 'unknown';
  private smooth: number | null = null;
  private lowest = 180;
  private leftTopAt = 0;
  private seenAt = 0;
  private note: { feedback: Feedback; until: number } | null = null;

  constructor(private exercise: Exercise) {}

  private say(feedback: Feedback, t: number) { this.note = { feedback, until: t + 1200 }; }
  private out(feedback: Feedback, confidence: number, angle: number | null, t: number): PoseState {
    const r = RANGE[this.exercise];
    const fixed = this.note && t < this.note.until ? this.note.feedback : feedback;
    const progress = angle === null ? 0 : Math.max(0, Math.min(1, (r.up - angle) / (r.up - r.down)));
    return { reps: this.reps, feedback: fixed, confidence, angle, progress };
  }

  /** `aspect` is frame width / height, so angles are measured in real proportions. `t` is ms. */
  push(lm: Landmark[] | null, t: number, aspect = 1): PoseState {
    const conf = (side: 'left' | 'right') => lm && lm.length >= 33
      ? Math.min(...NEEDED[this.exercise].map(j => lm[SIDES[side][j]]?.v ?? 0)) : 0;
    const l = conf('left'), r = conf('right');
    const confidence = Math.max(l, r);
    if (!lm || confidence < MIN_CONFIDENCE) {
      if (t - this.seenAt > LOST_MS) { this.phase = 'unknown'; this.smooth = null; this.note = null; }
      return this.out('not_visible', confidence, null, t);
    }
    this.seenAt = t;
    const ids = SIDES[l >= r ? 'left' : 'right'];
    const p = (j: Joint) => lm[ids[j]] as Landmark;
    const range = RANGE[this.exercise];

    const dx = Math.abs(p('shoulder').x - p('hip').x) * aspect, dy = Math.abs(p('shoulder').y - p('hip').y);
    const lean = Math.atan2(dy, dx) * 180 / Math.PI; // 0 = lying, 90 = upright
    const placed = this.exercise === 'pushups' ? lean < 45 && p('wrist').y > p('shoulder').y : lean > 35;
    const raw = this.exercise === 'pushups'
      ? angleAt(p('shoulder'), p('elbow'), p('wrist'), aspect)
      : angleAt(p('hip'), p('knee'), p('ankle'), aspect);
    if (!placed) {
      this.phase = 'unknown';
      this.smooth = null;
      return this.out('get_in_position', confidence, null, t);
    }
    this.smooth = this.smooth === null ? raw : this.smooth + 0.5 * (raw - this.smooth);
    const angle = this.smooth;

    // Straightness is judged only when the knee is visible; form cues never block a rep on their own guesswork.
    let form: Feedback | null = null;
    if (this.exercise === 'pushups' && p('knee').v >= MIN_CONFIDENCE) {
      const body = angleAt(p('shoulder'), p('hip'), p('knee'), aspect);
      if (body < 150) {
        const midY = (p('shoulder').y + p('knee').y) / 2;
        form = p('hip').y > midY ? 'hips_low' : 'hips_high';
      }
    }

    if (angle > range.up) {
      if (this.phase === 'down') {
        if (t - this.leftTopAt < MIN_REP_MS) this.say('too_fast', t);
        else { this.reps++; this.say('good', t); }
      } else if (this.phase === 'up' && this.lowest < range.attempt) this.say('go_lower', t);
      this.phase = 'up';
      this.lowest = 180;
      this.leftTopAt = t;
      return this.out(form ?? 'ready', confidence, angle, t);
    }
    if (this.phase === 'unknown') return this.out('get_in_position', confidence, angle, t);
    this.lowest = Math.min(this.lowest, angle);
    if (angle < range.down) {
      if (form) return this.out(form, confidence, angle, t);
      this.phase = 'down';
    }
    return this.out(form ?? (this.phase === 'down' ? 'push_up' : 'go_lower'), confidence, angle, t);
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
