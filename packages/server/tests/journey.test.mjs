import assert from "node:assert/strict";
import test from "node:test";
import {entrance, frameAt, library} from "../internal/site/assets/journey.js";

// These are user-visible continuity contracts, not snapshots of exact timings.
const frames = Array.from({length: 601}, (_, i) => frameAt(i / 60));

test("a click preserves the lit entrance, then releases it as the well opens", () => {
  assert.deepEqual(frames[0].pose, entrance.pose);
  assert.equal(frames[0].contact, entrance.contact);
  assert.ok(frames.some(({pose}) => pose.pull > 0 && pose.opening === 0));
  assert.ok(frames.some(({pose}) => pose.opening > 0 && pose.pull < 1));
  assert.ok(frames.some(({pose, contact}) => pose.flight > 0 && contact === 0));
});

test("the reading surface fades in and remains at the camera's exit pose", () => {
  const revealed = frames.filter(frame => frame.reveal);
  assert.ok(revealed.length > 0);
  const opacity = revealed.map(frame => frame.optics?.opacity ?? 1);
  assert.ok(opacity[0] < .01);
  assert.equal(opacity.at(-1), 1);
  for (let i = 1; i < opacity.length; i++) {
    assert.ok(opacity[i] >= opacity[i - 1]);
    assert.ok(opacity[i] - opacity[i - 1] < .05);
  }
  assert.ok(revealed.some(frame => frame.stage === "hold" && frame.clockRate === 0));
  for (const frame of revealed.filter(frame => frame.stage !== "transit")) {
    assert.deepEqual(frame.pose, library.pose);
  }
  assert.deepEqual(frames.at(-1), library);
});
