export const CELL_SIZE = .050;

const DOWN = .12, REARM = .36;
// A settled column released to zero keeps ~80% height at 200 ms and ~5% at 1.1 s.
const RISE_RATE = 13, RELEASE_RATE = 4.3;
const OFF = -Infinity;

export class HoverGrid {
  time = 0;
  focus = null;
  lit = null;
  light = 0;
  moving = false;
  dirty = true;
  cells = new Map();

  resize(width, height) {
    const cell = Math.min(width, height) * CELL_SIZE;
    // Include the neighbours which can cast a shadow or project into the view.
    this.cols = 2 * (Math.ceil(width / (2 * cell)) + 2);
    this.rows = 2 * (Math.ceil(height / (2 * cell)) + 2);
    this.levels = new Float32Array(this.cols * this.rows);
    this.clear();
  }

  clear() {
    this.cells.clear();
    this.levels.fill(0);
    this.focus = null;
    this.lit = null;
    this.light = 0;
    this.dirty = true;
    this.moving = false;
  }

  leave() {
    if (!this.focus) return;
    this.focus = null;
    this.moving = true;
  }

  hit(worldX, worldY) {
    const x = Math.floor(worldX / CELL_SIZE) + this.cols / 2;
    const y = Math.floor(worldY / CELL_SIZE) + this.rows / 2;
    if (this.focus?.x === x && this.focus.y === y) return;
    this.leave();
    if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return;
    const id = y*this.cols + x;
    if (!this.cells.has(id)) {
      this.cells.set(id, {x, y, height: 0, velocity: 0, struck: OFF, pressTo: 0});
    }
    this.focus = this.cells.get(id);
    if (this.time - this.focus.struck >= REARM) {
      // A returning piston continues from its visible height.
      this.focus.pressTo = this.focus.height > .02 ? .86*this.focus.height : -.36;
      this.focus.struck = this.time;
    }
    this.moving = true;
  }

  step(dt, instant = false) {
    if (!this.moving) return;
    // Integrate short phases even on a slow frame; geometry is never interpolated in XY.
    const steps = Math.max(1, Math.ceil(dt * 120));
    for (let i = 0; i < steps && this.moving; i++) this.advance(dt / steps, instant);
  }

  advance(dt, instant) {
    this.time += dt;
    // Height can trail the pointer, but only one cell may carry the white light.
    // Finish fading the outgoing light before assigning it to the latest hit.
    if (instant) {
      this.lit = this.focus;
      this.light = this.focus ? 1 : 0;
    } else {
      if (this.lit !== this.focus) {
        this.light = Math.max(0, this.light - dt / (this.focus ? .14 : .55));
        if (this.light === 0) this.lit = this.focus;
      }
      if (this.lit && this.lit === this.focus) this.light = Math.min(1, this.light + dt/.20);
    }
    this.moving = this.lit !== this.focus || (this.focus !== null && this.light < 1);
    for (const [id, cell] of this.cells) {
      const held = cell === this.focus;
      const pressing = !instant && held && this.time-cell.struck < DOWN;
      const goal = pressing ? cell.pressTo : Number(held);
      if (!instant) {
        // Only the hit cell is driven. Released cells keep their own velocity.
        let speed = goal < cell.height ? RELEASE_RATE : RISE_RATE;
        if (pressing) speed = cell.pressTo < 0 ? 25 : RISE_RATE;
        // Exact critically damped spring step; re-entry keeps the cell's velocity.
        const offset = cell.height-goal, rate = cell.velocity + speed*offset;
        const decay = Math.exp(-speed*dt);
        cell.height = goal + (offset + rate*dt)*decay;
        cell.velocity = (cell.velocity - speed*rate*dt)*decay;
      }
      if (instant) cell.struck = OFF;
      if (instant || (Math.abs(goal-cell.height) < .001 && Math.abs(cell.velocity) < .025)) {
        cell.height = goal;
        cell.velocity = 0;
      }
      if (pressing || cell.velocity !== 0 || cell.height !== goal) this.moving = true;
      else if (!held) this.cells.delete(id);
      const value = Math.fround(Math.max(-.96, Math.min(1, cell.height)));
      if (this.levels[id] !== value) {
        this.levels[id] = value;
        this.dirty = true;
      }
    }
  }
}
