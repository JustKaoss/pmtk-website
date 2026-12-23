/* =========================================================================
   PMTK 3D — the padlock over the privacy page. It drops in open; the dot hops
   up into the keyhole and sits there like a jewel, and the shackle swings back
   and snaps shut. A click opens it for a moment.
   ========================================================================= */
import { THREE, PI, Stage, COL, BALL, ball, clamp, lerp, knock, smooth, v3, paint } from "./gl.js?v=20261222";
import { merge, mesh } from "./shapes.js?v=20261222";
import { hopAt } from "./hops.js?v=20261222";

const A = 2.6, B = 2.15, C = 1.2, SOFT = 4.3, TURN = -0.38; // the body: half its width, height and depth, how square it is, how far it is turned
const LEG = 1.38, TUBE = 0.5, LIFT = 1.15, AJAR = -0.72; // the shackle: half its span, its thickness, how far it comes up and swings aside
const p2 = (x, y) => new THREE.Vector2(x, y), pow = (v, e) => Math.sign(v) * Math.abs(v) ** e;

/** part of an ellipse as a turner's outline: [distance from the middle, height], angles in degrees */
const arc = (cx, cy, a, b, from, to, n = 8) => Array.from({ length: n + 1 }, (_, i) => { const t = ((from + ((to - from) * i) / n) * PI) / 180; return p2(cx + a * Math.cos(t), cy + b * Math.sin(t)); });
/** the body: a brick without one hard edge (|x/A|ⁿ + |y/B|ⁿ + |z/C|ⁿ = 1), open at the front for the keyhole */
function brick(hole, across = 128, down = 56) {
  const P = [], N = [], I = [], e = 2 / SOFT;
  for (let j = 0; j <= down; j++) for (let i = 0; i <= across; i++) {
    const t = (i / across) * 2 * PI, u = pow(Math.cos(t), e), v = pow(Math.sin(t), e), f = lerp(Math.asin((hole / Math.hypot(A * u, B * v)) ** (1 / e)), PI, j / down), r = Math.abs(Math.sin(f)) ** e, w = pow(Math.cos(f), e);
    const n = [pow(u * r, SOFT - 1) / A, pow(v * r, SOFT - 1) / B, pow(w, SOFT - 1) / C], l = Math.hypot(...n); P.push(A * u * r, B * v * r, C * w); N.push(...n.map((c) => c / l));
    if (j < down && i < across) { const k = j * (across + 1) + i, q = k + across + 1; I.push(k, q, k + 1, k + 1, q, q + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g;
}
/** the height of its top at (x, z) */
const top = (x, z) => B * (1 - Math.abs(x / A) ** SOFT - Math.abs(z / C) ** SOFT) ** (1 / SOFT);

/** when it leans to the right by q: h = how high its middle is, d = the slope of that */
const E = SOFT / (SOFT - 1), stand = (q) => { const s = Math.abs(Math.sin(q)), c = Math.cos(q), h = ((A * s) ** E + (B * c) ** E) ** (1 / E); return { h, d: Math.sign(q) * h ** (1 - E) * (A ** E * s ** (E - 1) * c - B ** E * c ** (E - 1) * s) }; };
/** the landing, worked out once as real physics and kept as a film of [height, lean], 240 frames a second */
const FPS = 240, FILM = (() => {
  const f = [], dt = 1 / FPS; let q = -0.13, w = 0, y = stand(q).h + 17, v = 0, land = 0;
  for (let i = 0; i < 1.5 * FPS; i++) {
    const s = stand(q), m = 3.8 + s.h ** 2 + s.d ** 2; f.push([y, q]);
    if (!land) { v -= 70 * dt; y += v * dt; if (y > s.h) continue; land = i * dt; w = (v * s.d) / m; } // it falls, and comes down on one corner
    const was = q; w -= ((70 * s.d) / m) * dt; q += w * dt; if (was * q <= 0) w *= Math.abs(w) > 3 ? 0.17 : 0.55; // each knock takes most of the swing
    if (Math.abs(q) < 2e-3 && Math.abs(w) < 0.12) q = w = 0; y = stand(q).h;
  }
  return { f, land };
})();
const LAND = FILM.land, IN = LAND + 1.2, SHUT = IN + 0.08, LONG = SHUT + 0.5; // it lands, the dot reaches the keyhole, the shackle starts to close, the end

export class Lock extends Stage {
  constructor(gfx) {
    super(gfx, COL.ink); this.span = 9; this.soft = 0.12; this.T = this.rate = 0; this.popped = false; this.push = this.hit = 9; this.up = LIFT; this.out = this.zoom = 1; this.upV = this.outV = 0;
    const enamel = (c, rough) => { const m = ball(gfx, c).material; m.color.set(c); m.roughness = rough; m.envMapIntensity = 0.45; return m; }; // the dot's own gloss, so it costs no extra shader
    const gold = enamel("#EBAA35", 0.42), cream = enamel(COL.tan, 0.36), ink = paint(COL.ink, 0.45);
    const root = (this.root = new THREE.Group()), b = (this.body = new THREE.Group()); root.rotation.y = TURN; this.scene.add(root); root.add(b); b.add(mesh(brick(0.84), gold));
    // the keyhole: a dark ring, a funnel and a round seat. And a dark ring and hole for each leg, lying on the curved top
    const hole = new THREE.LatheGeometry([p2(0.9, C - 0.12), ...arc(0.84, C, 0.06, 0.06, 0, 90, 5), ...arc(0.8, C - 0.02, 0.08, 0.08, 90, 150, 5), p2(0.52, C - 0.34), ...arc(0, C - 0.1, 0.5, 0.46, -35, -89.9)], 72).rotateX(PI / 2);
    const collar = (x) => { const g = new THREE.LatheGeometry([p2(0.66, -0.1), ...arc(0.6, 0, 0.06, 0.06, 0, 180, 9), ...[0.53, 0.4, 0.27, 0.14, 0.001].map((r) => p2(r, 0.012))], 56).translate(x, 0, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + top(p.getX(i), p.getZ(i))); return g; };
    const dark = mesh(merge([hole, collar(-LEG), collar(LEG)]), ink); b.add(dark);
    // the shackle turns about its right leg, which is longer and never leaves the body
    const sh = (this.sh = new THREE.Group()), y = 0.75, tube = (h, x) => new THREE.CylinderGeometry(TUBE, TUBE, h, 40, 1, true).translate(x, y - h / 2, 0); sh.position.x = LEG; b.add(sh);
    sh.add(mesh(merge([new THREE.TorusGeometry(LEG, TUBE, 40, 80, PI).translate(-LEG, y, 0), tube(y + 0.5, -2 * LEG), new THREE.SphereGeometry(TUBE, 40, 14, 0, 2 * PI, PI / 2, PI / 2).translate(-2 * LEG, -0.5, 0), tube(y + 1.6, 0)]), cream));
    this.dot = ball(gfx); this.scene.add(this.dot); this.noSky = [dark, sh, this.dot]; // what stands in front of the body, or over it, must not shade it as if it were a wall
    // the dot's way: over the floor to a spot right in front of the keyhole, then up and in, level at the top of its arc
    root.updateMatrixWorld(true); const p = root.localToWorld(v3(0, BALL, C + 1.7)), at = (x, y, z) => v3(p.x + x, y, p.z + z);
    this.hops = [{ t: IN - 1.28, p: at(-9.4, 10.5, -1) }, { t: IN - 0.9, p: at(-5.4, BALL, -0.1) }, { t: IN - 0.62, p: at(-2.5, BALL, 0.3) }, { t: IN - 0.37, p, hold: IN - 0.215 }, { t: IN, p: () => this.p }];
  }
  /** true once it is shut */
  get locked() { return !this.open && this.up < 0.02; }
  poke() { if (this.T >= LONG) { this.popped = !this.popped; this.push = 0; } }
  gone() { return this.T <= 0; }
  step(dt) {
    const on = this.beat >= 0, was = this.T; this.t += dt; this.pose(dt);
    // the film runs while the page is on this beat, and back when it is not; nobody waits for the part that is off screen
    this.rate += ((on ? 1 : -2.5) - this.rate) * (1 - Math.exp(-14 * dt)); this.T = clamp(this.T + this.rate * dt, 0, LONG);
    if (on) while (this.T < LAND && this.off()) this.T += 0.01; else if (this.off()) this.T = 0;
    const T = this.T, [y, lean] = this.film(T); this.root.visible = T > 0; if (was < LAND && T >= LAND) { this.upV -= 9; this.outV -= 3; } // the loose shackle jolts as the lock lands
    // a click: the dot goes in like a button, the shackle pops up, and closes again by itself
    this.push += dt; this.hit += dt; if (!on || this.push > 1.9) this.popped = false; this.open = T < SHUT || this.rate < -1 || (this.popped && this.push > 0.08); this.shackle(dt);
    // the pose: the landing, a nudge from the dot, a knock when it shuts, a slow breath
    const thud = knock(this.hit, 5, 11), q = lean + 0.028 * thud, s = 1 - 0.045 * thud + 0.007 * Math.sin(this.t * 1.15) * smooth(LONG - 0.4, LONG, T), wide = 1 / Math.sqrt(s);
    this.body.position.set(B * q, y - stand(lean).h + stand(q).h * s, 0); this.body.rotation.set(-0.035 * knock(T - IN, 3.4, 9), 0, -q); this.body.scale.set(wide, s, wide); this.sh.position.y = B + this.up; this.sh.rotation.y = AJAR * this.out;
    this.root.updateMatrixWorld(true); this.p = this.body.localToWorld(v3(0, 0, C - 0.12 - 0.16 * Math.sin(PI * clamp(this.push / 0.22))));
    const h = hopAt(this.hops, T); this.dot.visible = T > this.hops[0].t; this.dot.position.copy(h.p); this.dot.squash(h.y);
    this.focus.set(0, 5, 0); this.bg.u.uShade.value = 1 - smooth(3, 8.4, y - B); this.grow(this.dot, this.p); // high up, its shadow is too soft to see
  }
  /** up comes before aside, and back before down: whatever interrupts it, the free leg never cuts through the body */
  shackle(dt) {
    const n = Math.max(1, Math.ceil(dt * FPS)), d = dt / n;
    for (let i = 0; i < n; i++) {
      const aside = this.open && this.up > 0.75 * LIFT, down = !this.open && Math.abs(this.out) < 0.03 && Math.abs(this.outV) < 0.6;
      this.outV += (aside ? 90 * (1 - this.out) - 11 * this.outV : -130 * this.out - 20 * this.outV) * d; this.out += this.outV * d; if (down) this.out *= 1 - 40 * d;
      this.upV += (down ? -170 : 420 * (LIFT - this.up) - 22 * this.upV) * d; this.up += this.upV * d;
      if (this.up < 0) { const snap = this.upV < -3; this.up = 0; this.upV *= snap ? -0.1 : 0; if (snap) this.hit = 0; }
    }
  }
  /** one frame of the film */
  film(T) { const i = Math.min(FILM.f.length - 1.001, T * FPS), k = Math.floor(i); return FILM.f[k].map((v, c) => lerp(v, FILM.f[k + 1][c], i - k)); }
  /** still, or again, out of sight above the top edge? */
  off() { return this.px(v3(0, this.film(this.T)[0] - B, 0)).y < 0; }
  /** the camera steps back a little while the shackle is up */
  pose(dt) {
    const wide = this.popped || this.beat < 0 ? 1 : clamp(this.up / LIFT), f = (y, h) => this.shot({ c: [0, y, 0], w: 7.4, h, pitch: 8, fov: 24 }, this.slot); this.zoom += (wide - this.zoom) * (1 - Math.exp((wide > this.zoom ? -11 : -3.5) * dt));
    this.look(this.mix(f(3.3, 8.1), f(3.85, 9.3), smooth(0, 1, this.zoom)));
  }
}
