/* =========================================================================
   PMTK 3D — the page that isn't there. Three cups hop in, the dot hides under
   one of them, the cups change places, and the visitor has to find it again.

   A round is a small script (a generator): what it yields is how many seconds
   to wait. It only gives orders (tip up, change places, jump); the cups and the
   dot carry them out on their own clocks and springs. So another script can
   take over at any moment, and nothing ever jumps.
   ========================================================================= */
import { THREE, PI, Stage, COL, BALL, ball, clamp, lerp, lin, smooth, v3, paint } from "./gl.js?v=20261222";
import { circle, merge, mesh, poly } from "./shapes.js?v=20261222";
import { hopAt } from "./hops.js?v=20261222";

const TONES = [COL.green, COL.blue, COL.purple]; // the band and the inside of each cup
const H = 2.5, RIM = 0.9, LIP = 0.13, FRONT = 2.3, HOP = 70; // a cup's height, the middle and the thickness of its rolled lip; where the dot sits; gravity
// the way in: hops of one stride each, to 0. The cups first, one behind the other, then the dot. The way out is the same, backwards
const march = (t, d) => [0, 1, 2, 3, 4].map((i) => ({ t: t + i * d, p: v3(i - 4) })), CUPS_IN = march(0, 0.3), DOT_IN = march(0.8, 0.25), LAG = 0.11, ROW = 1.45, HERE = 2.1; // LAG: from one cup to the next. ROW: the cups have arrived. HERE: the dot too

// where the dot goes, seen from its own cup. door: until when that cup must stay open; end: when it is at rest
const path = (door, end, ...hops) => Object.assign(hops.map(([t, z, hold]) => ({ t, hold, p: typeof z === "function" ? z : v3(0, BALL, z) })), { door, end });
const REST = path(0, 0, [-9, FRONT]), ROLL = path(0.62, 0.62, [-9, (t) => v3(0, BALL, FRONT * (1 - smooth(0, 0.6, t)))]), PEEK = path(0.5, 0.8, [-9, 0, 0.18], [0.4, 0]);
const OUT = path(0.48, 1.6, [-9, 0, 0.18], [0.5, 1.7], [0.87, 2.05], [1.19, FRONT]), HAPPY = path(0, 0.9, [-9, FRONT, 0.18], [0.52, FRONT]);
const VIEW = { enter: [0, 1, 0], shuffle: [3.5, 1.05, 0], guess: [0, 1, 0], empty: [0, 1, 0], won: [-1.5, 0.96, 4] }; // the camera in each state: how much steeper, how far away, how far round to the winner's side

/** a cup upside down: cream outside with a foot ring on top and a rolled lip; the band and the inside are one colour */
function shell() {
  const wall = (y) => 0.93 - 0.092 * y, r = wall(H), a = 0.78, b = 1.5, turn = (...p) => new THREE.LatheGeometry(p.flat(), 80);
  const body = turn(poly(wall(0.2), 0.2, wall(1.3), 1.3), circle(0.14, r - 0.14, H - 0.14, 8, 0.1, PI / 2), circle(0.045, r - 0.2, H - 0.045, 5, PI / 2, 3.05), poly(r - 0.27, H - 0.085, 0, H - 0.075));
  const lip = turn(circle(LIP, RIM, LIP, 28, 1.95, 7.78)), inside = turn(poly(0, H - 0.2, r - 0.3, H - 0.205), circle(0.17, r - 0.26, H - 0.375, 7, 1.53, 0.1), poly(wall(0.1) - 0.1, 0.1));
  const band = turn(poly(wall(a) - 0.02, a, wall(a) + 0.016, a + 0.004, wall(a) + 0.026, a + 0.022, wall(b) + 0.026, b - 0.022, wall(b) + 0.016, b - 0.004, wall(b) - 0.02, b));
  return [merge([body, lip]), merge([inside, band])];
}

export class Cups extends Stage {
  constructor(gfx) {
    super(gfx, COL.sky); this.span = 9; this.soft = 0.12; const [body, tone] = shell(), cream = paint(COL.card, 0.6);
    // at: its place from left to right. q, z: where it is, q in strides from the middle. a: how far it is tipped back. l: how far its top lags behind its foot
    this.cups = TONES.map((c, at) => { const g = new THREE.Group(); g.add(mesh(body, cream), mesh(tone, paint(c, 0.5))); this.scene.add(g); return { g, at, q: 0, z: 0, y: 0, vy: 0, a: 0, va: 0, no: 9, p: v3(), v: v3(), l: v3(), vl: v3() }; });
    this.dot = ball(gfx); this.scene.add(this.dot); this.onstate = null; this.aim = -1; this.m = this.rate = 0; this.eye = [0, 1, 0]; this.lead = [0, 1, 0]; this.reset(); this.on = false;
  }
  reset() { this.cups.forEach((c, i) => Object.assign(c, { at: i, q: i - 1, z: 0, up: false })); this._under = 1; this.sw = null; this.go(REST); this.on = true; this.run(this.round()); }

  /* ---------- the game ---------- */
  say(state) { this.state = state; this.onstate?.(state, this.tries); }
  run(script) { this.script = script; this.wait = script.next().value; }
  go(p) { this.path = p; this.pt = 0; }
  get hidden() { return (this.path === ROLL || this.path === PEEK) && this.pt >= this.path.end; }
  cup(at) { return this.cups.find((c) => c.at === at); }
  *round() {
    this.tries = 0; this.say("enter"); yield 0.05;
    this.cups.forEach((c) => (c.up = false)); while (this.sw || this.pt < this.path.end) yield 0.03; // what is still moving comes to rest first
    const c = this.cup(this._under); yield 0.12; c.up = true; yield 0.4; this.go(this.hidden ? PEEK : ROLL); yield 0.66; c.up = false; yield 0.55;
    this.say("shuffle"); let last = -1;
    for (let i = 0; i < 6; i++) {
      let odd; do odd = i ? Math.floor(Math.random() * 3) : (this._under + 1 + Math.floor(Math.random() * 2)) % 3; while (odd === last); last = odd; // odd: the one that stays. Never the same two twice, and the dot's cup starts
      const T = lerp(0.92, 0.56, i / 5) * (odd === 1 ? 1.25 : 1); this.swap(this.cup(odd ? 0 : 1), this.cup(odd === 2 ? 1 : 2), T); yield T + lerp(0.12, 0.05, i / 5);
    }
    yield 0.25; yield* this.ask();
  }
  *ask() { this.say("guess"); for (;;) { for (const i of [0, 1, 2]) { this.cup(i).vy = 5; yield 0.09; } yield 5; } } // now and then a little wave: pick one of us
  *wrong(c) { yield 0.36; this.say("empty"); yield 0.06; c.no = 0; yield 0.85; c.up = false; yield 0.45; yield* this.ask(); }
  *right(c) {
    yield 0.32; this.say("won"); this.go(OUT); yield 0.5; for (const o of this.cups) if (o !== c) { o.vy = 6.5; yield 0.07; }
    yield 0.75; c.up = false; for (;;) { yield 3.4; this.cheer(); }
  }
  /** a and b change places along two halves of a circle; one passes in front, the other behind */
  swap(a, b, T) { const h = this.cup(this._under); this.sw = { a, b, T, t: 0, m: (a.at + b.at) / 2 - 1, r: (b.at - a.at) / 2, side: Math.random() < 0.5 ? 1 : -1 }; [a.at, b.at] = [b.at, a.at]; this._under = h.at; }
  /** a new round, from any state */
  again() { if (this.on && this.state !== "enter") this.run(this.round()); }
  /** lifts the cup at place i, from left to right, if it's time to guess */
  pick(i) {
    const c = this.cup(i); if (!c || c.up || this.m < HERE || !(this.state === "empty" || (this.state === "guess" && !this.cups.some((o) => o.up)))) return false;
    this.tries++; this.cups.forEach((o) => (o.up = o === c)); this.run(c.at === this._under ? this.right(c) : this.wrong(c)); return true;
  }
  /** the place of the cup under a point on the screen, or -1 */
  hit(x, y) { let best = -1, m = 1; for (const c of this.cups) { const q = this.px(v3(c.p.x, H * 0.48, c.p.z)), d = Math.max(Math.abs(x - q.x) / (1.12 * q.k), Math.abs(y - q.y) / (1.55 * q.k)); if (c.g.visible && d < m) { m = d; best = c.at; } } return best; }
  cheer() { if (this.pt >= this.path.end) this.go(HAPPY); }
  poke() { if (!this.ptr) return; const { x, y } = this.ptr, q = this.px(this.dot.position); if (this.state === "won" && Math.hypot(x - q.x, y - q.y) < 0.6 * q.k) this.cheer(); else this.pick(this.hit(x, y)); }

  /* ---------- the movement ---------- */
  tick(d) {
    const here = this.beat >= 0, home = () => this.cup(this._under); if (here && !this.on) this.reset(); else if (!here && this.m <= 0) this.on = false;
    // in, or out: the same hops backwards and faster, once the dot is through its door
    this.pt += d * (here ? 1 : 2); const held = this.pt < this.path.door; this.rate += ((here ? 1 : held ? 0 : -2.4) - this.rate) * (1 - Math.exp(-14 * d)); this.m = clamp(this.m + this.rate * d, 0, HERE + 0.1);
    if (this.hidden && this.m > ROW) this.m = here ? HERE + 0.1 : ROW; // nobody waits for a dot that's under a cup
    if (here && this.m >= HERE && this.dive <= 0) { this.wait -= d; while (this.wait <= 0) this.wait += this.script.next().value; }
    const s = this.sw; if (s) { s.t += d; const w = PI * smooth(0, s.T, s.t); s.a.q = s.m - s.r * Math.cos(w); s.b.q = s.m + s.r * Math.cos(w); s.a.z = s.side * Math.min(s.r * this.gap, 2.4) * Math.sin(w); s.b.z = -s.a.z; if (s.t >= s.T) this.sw = null; }
    const k = 1 - Math.exp(-5 * d); VIEW[this.state].forEach((v, i) => { this.lead[i] += (v * (i === 2 ? home().q : 1) - this.lead[i]) * k; this.eye[i] += (this.lead[i] - this.eye[i]) * k; }); // the eye follows a leader, so the camera starts and stops softly
    const hover = this.state !== "guess" || this.dive > 0 ? -1 : this.over < 0 ? this.aim : this.over;
    for (const c of this.cups) {
      // tipping up is a spring; closing is a fall that knocks once on the floor
      const goal = (c.up && here) || (held && c === home()) ? this.open : c.at === hover && here ? 0.075 : 0; c.va += goal ? ((goal - c.a) * 150 - c.va * 16) * d : -36 * d; c.a += c.va * d; if (c.a < 0) { c.a = 0; c.va = c.va < -2 ? c.va * -0.24 : 0; }
      c.no += d; c.vy -= HOP * d; c.y += c.vy * d; if (c.y < 0) c.y = c.vy = 0;
      const o = hopAt(CUPS_IN, this.m - (1 - c.q) * LAG, { r: 0 }).p, x = c.q * this.gap + o.x * this.far, y = c.y + o.y, e = v3(x, y, c.z).sub(c.p); c.p.set(x, y, c.z); if (d <= 0) continue;
      // the top of a cup follows its foot a moment later: it leans when it's pushed, rocks when it stops, gives a little when it lands
      e.divideScalar(d); const f = e.clone().sub(c.v).clampLength(0, 26); c.v.copy(e); c.vl.x -= f.x * 0.24; c.vl.z -= f.z * 0.24; c.vl.y -= f.y * 0.2;
      c.vl.x -= (c.l.x * 270 + c.vl.x * 9) * d; c.vl.z -= (c.l.z * 270 + c.vl.z * 9) * d; c.vl.y -= (c.l.y * 1400 + c.vl.y * 26) * d; c.l.addScaledVector(c.vl, d);
    }
  }
  step(dt) {
    this.pose(); this.over = this.ptr ? this.hit(this.ptr.x, this.ptr.y) : -1; const d = Math.min(dt, 5), n = Math.max(1, Math.ceil(d / 0.01)); for (let i = 0; i < n; i++) this.tick(d / n);
    for (const c of this.cups) {
      // a tipped cup stands on the edge of its lip, on the side it leans to
      const w = 0.3 * Math.sin(c.no * 2 * PI * 2.7) * (1 - smooth(0.4, 0.8, c.no)), t = v3(0.1 * Math.tanh(c.l.x * 10) - c.a * Math.sin(w), 0, 0.1 * Math.tanh(c.l.z * 10) - c.a * Math.cos(w)), a = t.length(), u = a > 1e-5 ? t.multiplyScalar(1 / a) : v3(0, 0, 1), k = 1 + clamp(c.l.y, -0.08, 0.06);
      c.g.visible = this.m > 0; c.g.quaternion.setFromAxisAngle(v3(u.z, 0, -u.x), a); c.g.position.copy(c.p).addScaledVector(u, RIM * (1 - Math.cos(a)) - LIP * Math.sin(a)); c.g.position.y += LIP * (1 - Math.cos(a)) + RIM * Math.sin(a); c.g.scale.set(1 / Math.sqrt(k), k, 1 / Math.sqrt(k));
    }
    // the dot lives in its cup's own space: in front of it, on the way, or under it wherever it slides
    const home = this.cup(this._under), h = hopAt(this.path, this.pt, { r: 0 }), i = hopAt(DOT_IN, this.m, { r: 0 }), k = smooth(0, FRONT, h.p.z), y = h.y * lerp(1, i.y, k);
    this.dot.visible = this.m > 0; this.dot.position.set(lerp(home.p.x, home.q * this.gap + i.p.x * this.far * 0.75, k), h.p.y + lerp(home.p.y, i.p.y, k) - BALL * (1 - y), home.p.z + h.p.z); this.dot.squash(y);
    this.noSky = this.dot.position.y > BALL + 0.03 ? [this.dot] : []; // in the air it doesn't shade the floor right below
    const p = this.dot.position.clone(); if (this.dive <= 0) this.buried = this.hidden && home.a < 0.3; this.grow(this.dot, p);
    if (this.dive > 0 && this.buried) { const q = this.dive / this.dotR, s = Math.max(0.001, q - 1 / (q * q)); this.dot.scale.setScalar(s); this.dot.flat(1, this.tmp.set(COL.dot).lerp(lin(this.diveCol), smooth(1, 3, s))); } // under a closed cup it's drawn over the cup, so it starts from nothing
  }
  pose() {
    const tall = this.portrait, pitch = tall ? 34 : 21; this.gap = tall ? 2.5 : 3.2; this.open = (pitch * PI) / 180 + 0.68;
    const s = this.shot({ c: [0, 1, 0.35], w: 2 * this.gap + 2.65, h: 4.65, pitch, fov: 20 }, this.slot), [steep, away, round] = this.eye; s.pitch += steep; s.d *= away; s.yaw += round - 8 * (1 - smooth(0, ROW, this.m)); this.look(s);
    const edge = -this.at(0, this.gfx.H / 2, v3(), v3(0, 0, 1)).x; this.far = (edge + this.gap + 2.4) / 4; this.span = clamp(edge + 2.5, 8.5, 13); // far: one stride. Four of them take even the first cup out of the picture
  }
  gone() { return this.beat < 0 && this.m <= 0; }
}
