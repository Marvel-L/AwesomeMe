// Seconds on one clock: the tracks overlap, rather than chaining animations.
const T = {open: .36, fly: 1.47, reveal: 3.42, land: 3.88, focus: 4.08, end: 4.92};

export const entrance = {
  stage: "explore", reveal: false, clockRate: 1, contact: 1, optics: null,
  pose: {pull: 0, opening: 0, flight: 0, aim: 0, relief: 1},
};
export const library = {
  stage: "calm", reveal: true, clockRate: 1, contact: 1, optics: null,
  pose: {pull: 1, opening: 1, flight: 1, aim: 1, relief: 0},
};

function ramp(begin, end, seconds) {
  const t = Math.max(0, Math.min(1, (seconds - begin) / (end - begin)));
  return t ** 3 * (t * (t * 6 - 15) + 10);
}

function stageAt(t) {
  if (t < T.open) return "collapse";
  if (t < T.fly) return "accrete";
  if (t < T.land) return "transit";
  if (t < T.focus) return "hold";
  return "focus";
}

function landingOptics(t, braking, focus) {
  if (t < T.reveal - .12) return null;
  const after = Math.max(0, t - T.focus);
  const recoil = ramp(0, .13, after) * (1 - focus) * Math.exp(-4.2 * after);
  return {
    opacity: .20 * braking + .80 * focus,
    inkBlur: 3.2 * (1 - focus),
    fieldBlur: 1.45 * ramp(T.reveal - .12, T.land, t) * (1 - focus),
    x: 1.7 * recoil * Math.sin(24 * after),
    y: -1.3 * recoil * Math.sin(19 * after),
  };
}

// Sampling does not depend on the previous frame, browser, or refresh rate.
export function frameAt(t) {
  if (t >= T.end) return library;
  const braking = ramp(T.reveal, T.land, t);
  const focus = ramp(T.focus, T.end, t);
  return {
    stage: stageAt(t),
    reveal: t >= T.reveal,
    clockRate: 1 - braking + focus,
    contact: 1 - ramp(0, .70, t) + ramp(T.focus + .12, T.end, t),
    optics: landingOptics(t, braking, focus),
    pose: {
      pull: ramp(0, 1.26, t),
      opening: ramp(T.open, 1.89, t),
      aim: ramp(.28, 2.2, t),
      flight: ramp(T.fly, T.land, t),
      relief: 1 - ramp(.08, 1.30, t),
    },
  };
}
