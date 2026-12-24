import assert from "node:assert/strict";
import test from "node:test";
import {CELL_SIZE, HoverGrid} from "../internal/site/assets/hover-grid.js";

function field() {
  const grid = new HoverGrid();
  grid.resize(960, 720);
  return {
    grid,
    hit: x => grid.hit((x+.5)*CELL_SIZE, .5*CELL_SIZE),
    at: (x, y=0) => grid.levels[(y+grid.rows/2)*grid.cols + x+grid.cols/2],
  };
}

test("hover drives only the hit cell and hands off a single highlight to the next cell", () => {
  const {grid, hit, at} = field();
  hit(0);
  grid.step(1.5);
  assert.equal(at(0), 1);
  assert.equal(grid.levels.filter(h => h !== 0).length, 1);
  assert.equal(grid.cells.size, 1);
  const old = grid.focus;
  assert.equal(grid.lit, old);
  hit(1);
  assert.equal(at(0), 1); // event retargets the piston, never teleports its height
  grid.step(.080);
  assert.ok(at(0) > .92 && at(1) < 0);
  assert.equal(grid.lit, old);
  assert.ok(grid.light < 1);
  grid.step(.24);
  assert.ok(at(0) > .5 && at(1) > .5);
  assert.equal(grid.lit, grid.focus);
  assert.equal(grid.levels.filter(h => h !== 0).length, 2); // only the two directly visited cells
  grid.step(2);
  assert.equal(at(0), 0);
  assert.equal(at(1,1), 0);
  assert.equal(at(1), 1);
  assert.equal(grid.moving, false);
});

test("a distant move or pointer exit lets the old tile descend progressively to rest", () => {
  for (const hz of [30, 60, 144]) for (const to of [8, null]) {
    const {grid, hit, at} = field();
    hit(0);
    grid.step(1.5);
    if (to === null) grid.leave(); else hit(to);
    let previous = at(0);
    for (let i = 1; i <= hz*2.5; i++) {
      grid.step(1/hz);
      const h = at(0);
      assert.ok(h <= previous && h >= 0);
      assert.ok(previous-h < 1.8/hz);
      if (i === Math.round(hz*.2)) assert.ok(h > .7 && at(-1) === 0);
      if (i === Math.round(hz*.6)) assert.ok(h > .20 && h < .37);
      if (i === Math.round(hz*1.2)) assert.ok(h < .06);
      previous = h;
    }
    assert.equal(at(0), 0);
    assert.equal(grid.moving, false);
  }
});

test("re-entering a fading cell resumes from its visible height and velocity", () => {
  const {grid, hit, at} = field();
  hit(0); grid.step(1.5);
  hit(7); grid.step(.24);
  const remaining = at(0);
  hit(0);
  assert.equal(at(0), remaining);
  for (let i=0; i<12; i++) {
    grid.step(1/60);
    assert.ok(at(0) > remaining*.76);
  }
  grid.step(1.4);
  assert.equal(at(0), 1);
});

test("a fast pass hands the light to the latest hit without lighting intermediate neighbours", () => {
  const {grid, hit, at} = field();
  hit(-6); grid.step(1.5);
  const old = grid.lit;
  for (const x of [-5,-4,4]) {
    hit(x);
    grid.step(.012);
    assert.equal(grid.lit, old);
  }
  grid.step(.32);
  assert.equal(grid.lit, grid.focus);
  assert.equal(at(0), 0);
  assert.equal(at(4,1), 0);
  grid.leave();
  grid.step(2.5);
  assert.ok(grid.levels.every(h => h === 0));
  assert.equal(grid.lit, null);
  assert.equal(grid.light, 0);
  assert.equal(grid.moving, false);
});

test("movement within one cell does not retrigger a stroke; reduced motion selects a static height", () => {
  const {grid, hit, at} = field();
  hit(0);
  grid.step(1.5);
  grid.hit(.83*CELL_SIZE, .18*CELL_SIZE);
  grid.step(.08);
  assert.equal(at(0), 1);
  hit(1);
  grid.step(0, true);
  assert.equal(at(1), 1);
  assert.equal(at(0), 0);
  assert.equal(grid.lit, grid.focus);
  assert.equal(grid.light, 1);
  grid.leave();
  grid.step(0, true);
  assert.ok(grid.levels.every(h => h === 0));
});
