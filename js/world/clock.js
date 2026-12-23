/* =========================================================================
   PMTK 3D — the clock over the class times. A round alarm clock rolls in like
   a wheel, tips onto its feet, and its hands spin round to the visitor's own
   time. The dot is the second hand: it runs in a groove round the face, one
   hop a second. A click rings the bells.
   ========================================================================= */
import { THREE, PI, Stage, COL, BALL, ball, clamp, lerp, smooth, spring, v3, paint } from "./gl.js?v=20261222";
import { shape, circle, slab, plate, merge, mesh } from "./shapes.js?v=20261222";

const R = 3.8, FRONT = 1.2, BACK = -1.25, FACE = 0.68, TRACK = 2.74; // the body, how far forward the face is, how far out the dot runs
const FOOT = [1.95, -3.84, 0.34], BELL = 0.6, TURN = -0.33, AGO = 70 * 60; // the hands come in 70 minutes slow, so they always spin the same natural way
const p2 = (x, y) => new THREE.Vector2(x, y), TAU = 2 * PI;

/** part of an ellipse as a turner's outline: [distance from the middle, depth], angles in degrees */
const arc = (cx, cy, a, b, from, to, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const t = ((from + ((to - from) * i) / n) * PI) / 180; return p2(cx + a * Math.cos(t), cy + b * Math.sin(t)); });
const turned = (outline, n = 128) => new THREE.LatheGeometry(outline, n).rotateX(PI / 2);
/** a clock hand: a bar with round ends, a little slimmer toward the tip */
const hand = (len, r0, r1, d) => { const a = Math.asin((r0 - r1) / len); return plate(shape([...circle(r0, 0, 0, 20, PI - a, TAU + a), ...circle(r1, 0, len, 20, a, PI - a)]), d, 0.03); };
/** eases o.x to a goal, critically damped; exact however long dt is */
const ease = (o, goal, w, dt) => { const y = o.x - goal, c = o.v + w * y, e = Math.exp(-w * dt); o.x = goal + (y + c * dt) * e; o.v = (o.v - w * c * dt) * e; return o.x; };
const wrap = (v, n) => v - n * Math.round(v / n);
/** a spring that is truly at rest after 1.6 s */
const whirl = (t, f, z) => lerp(spring(t, f, z), 1, smooth(0.9, 1.6, t));

// what can touch the floor as the clock rolls, as [x, y, radius]: the body, the feet, the bells, the handle
const PARTS = [[0, 0, R], FOOT, [-FOOT[0], FOOT[1], FOOT[2]], ...[1, -1].map((s) => [s * 4.1 * Math.sin(BELL), 4.1 * Math.cos(BELL), 1.1]), [0, 4.3, 0.3]];
/** when the clock leans to the right by q: h = how high its middle is, d = the slope of that, on = the part it stands on */
const stand = (q) => { const s = Math.sin(q), c = Math.cos(q); let h = 0, on; for (const p of PARTS) { const y = p[0] * s - p[1] * c + p[2]; if (y > h) { h = y; on = p; } } return { h, on, d: on[0] * c + on[1] * s }; };
/** which way it faces: it rolls in on a curve and ends up turned to the headline */
const yaw = (q) => lerp(TURN, 0.22, smooth(0.35, 2.4, q));

/** the way in, worked out once as real physics and kept as a film of [lean, x, z, bells, dot], 240 frames a second */
const FPS = 240, LONG = 3, FILM = (() => {
  const n = LONG * FPS, f = new Float32Array((n + 1) * 5), dt = 1 / FPS; let q = 3.8, v = -3.05, x = 0, z = 0, b = 0, bv = 0, a = 0.15, av = 0, speed = 0, on, land = 0;
  for (let i = 0; i <= n; i++) {
    f.set([q, x, z, b, a], i * 5); const s = stand(q), was = v;
    if (q < 1.7) v -= ((70 * s.d) / (7.2 + s.h ** 2 + s.d ** 2) + 0.12 * v) * dt; // it is still off screen while its bells touch the floor
    if (on && on !== s.on && q < 1.6) { if (s.on === PARTS[2] && !land) { land = i * dt; v *= 0.38; } else v *= on === PARTS[0] ? 0.93 : 0.58; } on = s.on; // each knock takes some of the swing
    if (land && Math.abs(q) < 1e-3 && Math.abs(v) < 0.06) q = v = 0;
    const go = s.h * v, y = yaw(q), pull = clamp((go - speed) * FPS, -600, 600); speed = go; q += v * dt; x += go * Math.cos(y) * dt; z -= go * Math.sin(y) * dt;
    bv += (-1900 * b - 11 * bv) * dt - 2.6 * (v - was); b += bv * dt; // the bells quiver on their stems
    av += (-18 * Math.sin(a) - (pull / 3.8) * Math.cos(a) - 1.2 * (v + av)) * dt; a += av * dt; // the dot stays low in its groove, like a ball in a bowl
  }
  for (let i = 0; i <= n; i++) { f[i * 5 + 1] -= x; f[i * 5 + 2] -= z; } // it ends where it belongs
  return { f, n, land };
})();

export class Clock extends Stage {
  constructor(gfx) {
    super(gfx, COL.blue); this.span = 8; this.soft = 0.12; this.T = this.rate = this.laps = 0; this.rung = 9; this.now = () => new Date(); for (const k of ["late", "lateS", "lap", "ring"]) this[k] = { x: 0, v: 0 };
    const enamel = (c) => { const m = ball(gfx, c).material; m.color.set(c); m.roughness = 0.42; m.envMapIntensity = 0.45; return m; }; // the dot's own gloss, so it costs no extra shader
    const gold = enamel("#EBAA35"), cream = enamel(COL.tan), ink = paint(COL.ink, 0.5), face = paint(COL.card, 0.8, { mat: { emissive: COL.card, emissiveIntensity: 0.06 } }), groove = paint("#E6D8BB", 0.8, { mat: { emissive: "#FFB45A", emissiveIntensity: 0.12 } });
    this.root = new THREE.Group(); this.scene.add(this.root); const b = (this.body = new THREE.Group()); this.root.add(b);
    // turned on the lathe: a deep drum with a round rim, the groove, the face
    const cut = FACE - 0.34, drum = mesh(turned([p2(0.001, BACK), ...arc(R - 1.1, BACK + 1.1, 1.1, 1.1, -90, 0, 14), p2(R, cut)]), gold), rim = mesh(turned([p2(R, cut - 0.02), p2(R, cut), ...arc(R - 0.42, cut + 0.02, 0.42, FRONT - cut - 0.02, 0, 90, 14), ...arc(R - 0.44, FRONT - 0.18, 0.18, 0.18, 90, 180, 8), p2(R - 0.62, FACE + 0.08)]), gold);
    b.add(drum, rim, mesh(turned(arc(TRACK, FACE + 0.29, 0.46, 0.46, -14, -138.5, 16)), groove), mesh(turned([p2(2.42, FACE - 0.2), ...arc(2.36, FACE - 0.06, 0.06, 0.06, 0, 90, 5), p2(0.001, FACE)]), face));
    // the ticks and the hands
    const tick = (w, h) => slab(w, h, 0.07, w / 2 - 0.001, 0.02).translate(0, 2.22 - h / 2, FACE - 0.005);
    const ticks = mesh(merge(Array.from({ length: 12 }, (_, i) => (i % 3 ? tick(0.13, 0.32) : tick(0.2, 0.55)).rotateZ((-i * TAU) / 12))), ink), hub = mesh(turned([p2(0.29, FACE), ...arc(0.21, FACE + 0.3, 0.08, 0.08, 0, 90, 6), p2(0.001, FACE + 0.38)], 48), ink);
    this.hour = mesh(hand(1.3, 0.2, 0.155, 0.11), ink); this.hour.position.z = FACE + 0.07; this.min = mesh(hand(2, 0.15, 0.105, 0.1), ink); this.min.position.z = FACE + 0.2;
    // two feet, a handle, two bells
    const foot = (s) => new THREE.LatheGeometry([p2(0.001, -FOOT[2]), ...arc(0, 0, FOOT[2], FOOT[2], -80, 0), p2(0.4, 1.2)], 32).rotateZ(s * Math.atan2(FOOT[0], -FOOT[1])).translate(s * FOOT[0], FOOT[1], 0);
    const w = 0.72, y = R - 0.15, handle = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v3(-w, y), v3(-w, y + 0.4), v3(-w * 0.74, y + 0.66), v3(0, y + 0.79), v3(w * 0.74, y + 0.66), v3(w, y + 0.4), v3(w, y)]), 60, 0.14, 16), ink);
    this.bells = [-1, 1].map((s) => { const g = new THREE.Group(), dome = mesh(new THREE.LatheGeometry([p2(0.001, 0.05), p2(0.98, 0.05), ...arc(1.06, 0.05, 0.08, 0.08, 180, 360, 8), ...arc(0, 0.05, 1.14, 0.98, 0, 89.9, 20)], 72), cream); dome.position.y = 0.42; g.add(dome, mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.6, 24).translate(0, 0.25, 0), ink)); g.position.set(s * (R - 0.1) * Math.sin(BELL), (R - 0.1) * Math.cos(BELL), 0); b.add(g); return g; });
    b.add(ticks, this.hour, this.min, hub, handle, mesh(merge([foot(1), foot(-1)]), gold)); this.dot = ball(gfx); this.scene.add(this.dot);
    this.noSky = [rim, ticks, this.hour, this.min, hub, handle, ...this.bells, this.dot]; // what stands in front of the face must not shade it as if it were a wall
  }
  /** where the time comes from: a function that returns a Date or milliseconds. The hands glide over when it jumps */
  setTime(fn) { this.now = fn; }
  poke() { if (this.T > FILM.land + 1 && this.rung > 0.35) { this.rung = 0; this.laps++; } }
  gone() { return this.T <= 0; }
  step(dt) {
    const on = this.beat >= 0; this.t += dt; this.pose();
    // the film runs while the page is on this beat, and back when it is not; nobody waits for the part that is off screen
    this.rate += ((on ? 1 : -2.5) - this.rate) * (1 - Math.exp(-14 * dt)); this.T = clamp(this.T + this.rate * dt, 0, LONG);
    if (on) while (this.T < FILM.land && this.off()) this.T += 0.01; else if (this.off()) this.T = 0;
    const [q0, x, z, bell, a] = this.film(this.T); this.root.visible = this.dot.visible = this.T > 0;
    // ringing: the feet patter, the bells swing, the dot runs a lap
    this.rung += dt; const r = ease(this.ring, on && this.rung < 0.9 ? 1 : 0, this.rung < 0.9 ? 22 : 7, dt), w = this.t * TAU, q = q0 + r * 0.02 * Math.sin(w * 9);
    this.root.position.set(x, 0, z); this.root.rotation.y = yaw(q0); this.body.position.set(stand(0).h * (q - q0), stand(q).h, 0); this.body.rotation.z = -q; this.bells.forEach((g, i) => (g.rotation.z = (i ? -BELL : BELL) + bell + r * 0.19 * Math.sin(w * 11.3 + i * 2.2)));
    // seconds on the visitor's wall clock; when that jumps (the computer slept, the clock was changed) the hands take it up and glide over
    const d = new Date(+this.now()), s = d / 1000 - d.getTimezoneOffset() * 60, jump = s - (this.was ?? s - dt) - dt; this.was = s; if (Math.abs(jump) > 1.5) { this.late.x = wrap(this.late.x - jump, 43200); this.lateS.x = wrap(this.lateS.x - jump, 60); }
    const k = whirl(this.T - FILM.land + 0.05, 0.72, 0.8), m = s + ease(this.late, 0, 4, dt) - AGO * (1 - k); this.hour.rotation.z = (-TAU * (m % 43200)) / 43200; this.min.rotation.z = (-TAU * (m % 3600)) / 3600;
    // the dot: loose in the groove on the way in, then it runs round to the right second and hops on with every tick
    const n = Math.floor(s), sec = n - 1 + spring(s - n, 6.5, 0.55) + ease(this.lateS, 0, 6, dt), u = whirl(this.T - FILM.land - 0.05, 0.75, 0.9), free = PI - a - q0, goal = (sec / 60) * TAU; if (u <= 0 || this.T >= LONG) this.N = Math.ceil((free + 0.5 * PI - goal) / TAU) * TAU;
    const A = lerp(free, goal + this.N, u) + ease(this.lap, this.laps * TAU, 5.2, dt); this.root.updateMatrixWorld(true); this.p = this.body.localToWorld(v3(TRACK * Math.sin(A), TRACK * Math.cos(A), FACE - 0.17 + BALL)); this.dot.position.copy(this.p);
    this.focus.set(x, 4.4, z); this.grow(this.dot, this.p);
  }
  /** one frame of the film */
  film(T) { const i = Math.min(FILM.n - 1e-3, T * FPS), k = Math.floor(i) * 5; return [0, 1, 2, 3, 4].map((c) => lerp(FILM.f[k + c], FILM.f[k + 5 + c], i % 1)); }
  /** still, or again, out of sight past the right edge? */
  off() { const [, x, z] = this.film(this.T); return this.px(v3(x - R - 1, 4, z)).x > this.gfx.W; }
  pose() { this.look(this.shot({ c: [0.15, 4.42, 0], w: 9.4, h: 9.8, pitch: 6, fov: 24 }, this.slot)); }
}
