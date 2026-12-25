/** Counts distinct shakes from accelerometer magnitude (in g). Needs the force to drop between shakes. */
export class ShakeCounter {
  count = 0;
  private armed = true;
  private last = -Infinity;
  push(x: number, y: number, z: number, t: number): number {
    const force = Math.abs(Math.hypot(x, y, z) - 1);
    if (force < 0.5) this.armed = true;
    else if (force > 1.1 && this.armed && t - this.last > 180) {
      this.count++;
      this.armed = false;
      this.last = t;
    }
    return this.count;
  }
}
