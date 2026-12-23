import {CELL_SIZE, makeSurface} from "./surface.js";
import {entrance, frameAt, library} from "./journey.js";

const root = document.documentElement;
const entry = document.querySelector("#enter");
const reading = document.querySelector("#reading");
const canvas = document.querySelector("#field");
const main = reading.querySelector("main");

// Without WebGL the transparent entry remains a native link over the CSS grid.
makeSurface(canvas).then(field => { if (field) start(field); }).catch(console.warn);

function start(field) {
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let width = 0, height = 0, raf = 0, last = null, clock = 0;
  let time = null, available = true, responsiveUntil = 0;
  let frame = reading.hidden ? entrance : library;
  let origin = {x: .5, y: .5}, pointer = null;
  const contact = {x: 0, y: 0, power: 0};

  function world(x, y) {
    const scale = Math.min(width, height);
    return {x: (x - width/2)/scale, y: (height/2 - y)/scale};
  }
  function phase(name) {
    if (root.dataset.stage !== name) root.dataset.stage = name;
  }
  function showReading(interactive) {
    if (location.pathname === "/") history.pushState(null, "", entry.href);
    entry.hidden = true;
    reading.hidden = false;
    reading.inert = !interactive;
  }
  function dock() {
    time = null;
    frame = library;
    showReading(true);
    phase("calm");
    root.classList.remove("landing");
    main.focus({preventScroll: true});
  }
  function updateContact(dt) {
    const target = pointer ? frame.contact : 0;
    const follow = speed => motion.matches ? 1 : -Math.expm1(-speed * dt);
    if (pointer) {
      const p = world(pointer.x, pointer.y);
      // Select one piston even on a grid intersection. Filtering its centre
      // transfers the pressure to the next piston without a brightness step.
      const cellCenter = v => (Math.floor(v/CELL_SIZE)+.5)*CELL_SIZE;
      const weight = contact.power < .003 ? 1 : follow(23);
      contact.x += (cellCenter(p.x) - contact.x)*weight;
      contact.y += (cellCenter(p.y) - contact.y)*weight;
    }
    contact.power += (target - contact.power)*follow(target > contact.power ? 13 : 9);
  }
  function applyOptics(optics) {
    const style = root.style;
    style.setProperty("--ink-opacity", optics.opacity.toFixed(4));
    style.setProperty("--ink-blur", `${optics.inkBlur.toFixed(3)}px`);
    style.setProperty("--field-blur", `${optics.fieldBlur.toFixed(3)}px`);
    style.setProperty("--shift-x", `${optics.x.toFixed(3)}px`);
    style.setProperty("--shift-y", `${optics.y.toFixed(3)}px`);
    root.classList.add("landing");
  }
  function advance(dt) {
    if (time === null) { clock += dt; return; }
    time += dt;
    frame = frameAt(time);
    clock += dt * frame.clockRate;
    if (frame.stage === "calm") { dock(); return; }
    if (frame.optics) applyOptics(frame.optics);
    if (frame.reveal && reading.hidden) showReading(false);
    phase(frame.stage);
  }
  function paint() {
    const center = world(width*origin.x, height*origin.y);
    field.paint(clock, center, frame.pose, contact);
    canvas.parentElement.dataset.painted = "";
  }
  function tick(now) {
    if (document.hidden || motion.matches || !available) return;
    // Follow the display refresh rate throughout a gesture. Only idle light is capped.
    if (time !== null || now < responsiveUntil || last === null || now-last >= 32) {
      const dt = last === null ? 0 : Math.min(.1, (now-last)/1000);
      last = now;
      advance(dt);
      updateContact(dt);
      paint();
    }
    raf = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(raf);
    last = null;
    if (!available || document.hidden) return;
    updateContact(0);
    paint();
    if (!motion.matches) raf = requestAnimationFrame(tick);
  }
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || (w === width && h === height)) return;
    width = w; height = h;
    field.resize(w,h);
    sync();
  }
  entry.addEventListener("click", ev => {
    if (!available || ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
    ev.preventDefault();
    if (time !== null) return;
    origin = ev.detail ? {x: ev.clientX/width, y: ev.clientY/height} : {x: .5, y: .5};
    if (motion.matches) { dock(); sync(); return; }
    // Keep the currently lit pistons in place as their pressure starts to drain.
    time = 0;
    phase("collapse");
  });
  function point(ev) {
    pointer = {x: ev.clientX, y: ev.clientY};
    responsiveUntil = performance.now()+560;
    if (motion.matches) sync();
  }
  function release() {
    pointer = null;
    responsiveUntil = performance.now()+620;
    if (motion.matches) sync();
  }
  window.addEventListener("pointermove", point, {passive: true});
  window.addEventListener("pointerdown", point, {passive: true});
  window.addEventListener("pointerup", ev => { if (ev.pointerType === "touch") release(); });
  window.addEventListener("pointercancel", release);
  document.documentElement.addEventListener("pointerleave", release);
  window.addEventListener("blur", release);
  window.addEventListener("popstate", () => {
    time = null; pointer = null; contact.power = 0;
    root.classList.remove("landing");
    const inside = location.pathname === "/library/";
    frame = inside ? library : entrance;
    reading.hidden = reading.inert = !inside;
    entry.hidden = inside;
    phase(inside ? "calm" : "explore");
    sync();
  });
  motion.addEventListener("change", () => {
    if (motion.matches && time !== null) dock();
    sync();
  });
  canvas.addEventListener("webglcontextlost", () => {
    available = false;
    cancelAnimationFrame(raf);
    delete canvas.parentElement.dataset.painted;
    if (time !== null) dock();
  });
  document.addEventListener("visibilitychange", sync);
  resize();
  new ResizeObserver(resize).observe(canvas);
}
