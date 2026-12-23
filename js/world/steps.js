/* =========================================================================
   PMTK 3D — the sign-up staircase. Four cloth-bound books drop onto each
   other and climb to the right, one for every step of the form. The dot hops
   up a book when a step is done; on the last one three students join it.
   ========================================================================= */
import { THREE, PI, Stage, COL, BALL, ball, clamp, lerp, smooth, hash, v3, lin, paint } from "./gl.js?v=20261222";
import { plate, shape, glyph, merge, mesh, print, leaves } from "./shapes.js?v=20261222";
import { WORDS } from "./glyphs.js?v=20261222";
import { hopAt } from "./hops.js?v=20261222";

// from the bottom up. l, L: left end and length; h: how thick; D: how deep; z: how far the spine stands back; a: turned a degree or so
const BOOKS = [
  { name: "English", color: COL.green, l: -4.35, L: 8.75, h: 1.55, D: 5.2, z: 0, a: 0.014 },
  { name: "French", color: COL.blue, l: -2.92, L: 7.15, h: 1.36, D: 4.8, z: -0.1, a: -0.022 },
  { name: "Math", color: "#D24E2B", l: -1.5, L: 5.95, h: 1.48, D: 4.4, z: -0.04, a: 0.02 }, // a little deeper than the dot, so the dot stands out on it
  { name: "Science", color: COL.purple, l: -0.05, L: 4.4, h: 1.3, D: 4.0, z: -0.14, a: -0.016 },
];
const BOARD = 0.13, G = 70; // how thick a cover is; gravity

export class Steps extends Stage {
  constructor(gfx) {
    super(gfx, COL.gold); this.goal = 0; this.in = 0; this.span = 11.5; this.focus.set(-3.6, 4.5, -6.3); // the light covers the dot's whole way in, and the books while they are still high up
    const cream = paint(COL.card, 0.62, { grain: 0 }), leaf = paint("#ffffff", 1, { mat: { map: leaves(0.3, 1.4, 90, 4), emissive: lin(COL.card), emissiveIntensity: 0.16 } }), cloth = weave(); let y = 0;
    this.B = BOOKS.map((b, i) => { const g = bind(b, paint(lin(b.color).multiplyScalar(1.2), 0.92, { mat: { map: cloth } }), leaf, cream), o = { ...b, g, y, e: 99, v: 0, out: true, side: i % 2 ? 1 : -1 }; y += b.h; o.top = y; this.scene.add(g); return o; }); // e: how far it is above its place
    this.u = [0, 0, 0, 0]; this.du = [0, 0, 0, 0]; this.w = [0, 0, 0, 0]; this.dw = [0, 0, 0, 0]; // how far the top of each book is pushed down and twisted, and how fast
    // the places: 0 on the floor, 1 to 4 on the books, below 0 out to the left. The dot keeps to the front of the books and the others to the back, so they never meet
    const B = this.B, step = (n) => (B[n - 1].l + (B[n] ? B[n].l : B[3].l + 1.46)) / 2, on = (n, x, z) => v3(x, B[n - 1].top - this.u[n - 1] + BALL, z), land = (n) => this.tap(n);
    this.dot = new Hopper(ball(gfx), (n) => (n > 0 ? on(n, step(n), -1.3) : v3(-5.3, BALL, -1.1).addScaledVector(v3(0.961, 0, 0.276), n * (1.55 - 0.33 * n))), land);
    this.pals = [[COL.green, 3.76, -1.6], [COL.blue, 2.69, -1.35], [COL.purple, 1.75, -1.55]].map(([c, x, z]) => new Hopper(ball(gfx, c), (n) => (n > 4 ? on(4, x, z) : n ? on(n, [0, step(1), step(2), -1, 2.1][n], -2.9) : v3(-3.2, BALL, -6.4)), land)); // 0: hidden behind the lowest book; 5: in a row with the dot
    this.balls = [this.dot, ...this.pals]; this.scene.add(...this.balls.map((h) => h.b));
  }
  /** how many steps of the form are done, 0 to 4 */
  setStep(n) { this.goal = clamp(Math.round(n), 0, 4); }
  poke() { this.dot.ask = this.dot.n > 3 ? 0.35 : 0.46; }
  gone() { return this.dot.out && this.B.every((b) => b.out); }

  step(dt) {
    const on = this.beat >= 0, B = this.B, d = this.dot, P = this.pals; this.t += dt; this.pose(dt, on); this.stack(dt, on);
    // the dot: in from the left edge of the screen once the last book is on its way, then wherever the form is
    const lying = B.filter((b) => !b.e).length, off = (p, far) => { const q = this.px(p); return q.x < -far * q.k; };
    if (d.out && on && !B[3].out && B[3].e < 8) { let k = 0; while (k > -9 && !off(d.spot(k), 0.55)) k--; d.put(k); }
    if (!d.out) { d.step(dt, on ? Math.min(this.goal, lying) : -99); if (!on && off(d.b.position, 1.8)) d.out = true; } // its shadow has to be out of sight too
    if (d.idle > 3.2 && this.dive <= 0) d.ask = 0.27;
    // three more students wait behind the books. They climb one behind the other, and leave the other way round
    const all = on && this.goal === 4 && !d.out && d.n === 4; if (all && P[0].out) P.forEach((p) => p.put(0)); if (!all) { this.met = false; P.forEach((p) => (p.ask = p.late = 0)); }
    P.forEach((p, i) => { if (p.out) return; const up = P[i - 1], down = P[i + 1], free = all ? !up || up.n > 4 || up.n > p.n + 1 : !down || !down.n || down.n < p.n - 1; p.step(dt, free ? (all ? 5 : 0) : p.n); });
    if (!all && P.every((p) => p.out || (!p.n && p.rests))) P.forEach((p) => (p.out = true));
    if (all && !this.met && d.is(4) && P.every((p) => p.n > 4 && p.idle > 0.06)) { this.met = true; this.balls.forEach((h, i) => { h.ask = 0.29; h.late = ((4 - i) % 4) * 0.06; }); } // together: one small hop of joy, running from left to right
    this.balls.forEach((h) => (h.b.visible = !h.out)); B.forEach((b, i) => this.lay(b, i)); this.noSky = [...this.balls.map((h) => h.b), ...B.filter((b) => b.e > 0.7).map((b) => b.g)]; // only what lies there shades the sky
    this.grow(d.b, d.b.position);
  }
  /** the books fall one after another, each a real falling thing. Landed ones are springs on top of each other, so a knock runs down through the pile */
  stack(dt, on) {
    const B = this.B, n = Math.max(1, Math.ceil(dt / 0.006)), d = dt / n, held = Math.max(0, ...this.balls.map((h) => (h.out ? 0 : h.far))); // a book somebody stands on can't leave
    const run = (x, v, m, k, c) => { for (let j = 0; j < m; j++) v[j] += (k * ((x[j - 1] || 0) - x[j] + (j < m - 1 ? x[j + 1] - x[j] : 0)) - c * v[j]) * d; for (let j = 0; j < 4; j++) x[j] = j < m ? x[j] + v[j] * d : x[j - 1] || 0; };
    for (let q = 0; q < n; q++) {
      B.forEach((b, i) => {
        const under = B[i - 1], over = B[i + 1];
        if (on ? !b.e || (b.out && under && (under.out || under.v > 0 || under.e > this.high - 2.5)) : b.out || (!b.e && (i < held || (over && (over.v < 0 || over.e < 1))))) return; // it lies, is away, or waits its turn: no book ever overtakes the next
        if (b.out) { b.out = false; b.e = this.high; b.v = 0; }
        b.v += (on ? -G : 60) * d; b.e += b.v * d; if (b.e >= this.high && b.v > 0) b.out = true;
        if (b.e <= 0) { this.du[i] -= b.v * 0.09; if (under) this.du[i - 1] -= b.v * 0.09; this.dw[i] += b.side * b.v * 0.016; b.e = b.v = 0; }
      });
      const m = B.filter((b) => !b.e).length; run(this.u, this.du, m, 1500, 13); run(this.w, this.dw, m, 800, 9);
    }
  }
  /** pressed, a book gets a little thinner; on the rebound it lifts a hair instead of stretching. High above the picture it is still growing, so that its shadow comes softly */
  lay(b, i) {
    const k = b.e / this.high, top = this.u[i], under = this.u[i - 1] || 0, s = smooth(this.high, this.high - 1.4, b.e); b.g.visible = !b.out && s > 0;
    b.g.position.set(b.l + b.L / 2, b.y + b.e - Math.min(top, under), b.z - ((1 - s) * b.D) / 2); b.g.rotation.set(0, b.a + this.w[i] + b.side * 0.34 * k, b.side * 0.08 * k); b.g.scale.set(s, s * (1 - Math.max(0, top - under) / b.h), s);
  }
  /** a ball comes down on a book */
  tap(n) { if (n > 0) this.du[Math.min(n, 4) - 1] += 1; }
  /** the camera swings round a little as the books arrive; in a squarer slot it looks down on them more */
  pose(dt, on) {
    const s = this.slot, k = smooth(1.3, 1, ((s[2] - s[0]) * this.gfx.W) / ((s[3] - s[1]) * this.gfx.H * this.fit) || 1); this.in += ((on ? 1 : 0) - this.in) * (1 - Math.exp(-dt * 1.9));
    this.look(this.shot({ c: [-0.1, 2.83, -2.4], w: 10.85, h: 8.95, yaw: lerp(-16, -14, k) - 7 * (1 - this.in), pitch: lerp(15, 21, k), fov: 16 }, s));
    const c = v3(BOOKS[0].l, 0, 0); this.high = (this.at(this.px(c).x, 0, c, v3(0, 0, 1)).y || 9) + 2; // from here on up a book is out of sight, however tall the picture is
  }
}

/** a ball that goes from place to place, one true hop at a time. It looks where it should be whenever it touches down, so it can turn round at any moment.
    spot(n) says where place n is, land(n) is called when it comes down there. ask: jump on the spot, this long in the air; late: but wait a moment first */
class Hopper {
  constructor(b, spot, land) { Object.assign(this, { b, spot, land, c: 0, ask: 0, late: 0, out: true, way: [] }); }
  at(n, t) { return { n, t, p: () => this.spot(n) }; }
  put(n) { this.way = [{ ...this.at(n, this.c - 1), hit: true, unseen: true }]; this.out = false; this.ask = 0; }
  get end() { return this.way[this.way.length - 1]; }
  /** the place it stands on, or is flying to */
  get n() { return this.end.n; }
  get far() { return Math.max(...this.way.map((h) => h.n)); }
  get rests() { return this.c >= this.end.t; }
  get idle() { return this.out ? 0 : this.c - this.end.t; }
  is(n) { return !this.out && this.n === n && (this.rests || this.way[0].n === n); }
  /** how long a hop from a to b takes; at the very top it stays low, to stay in the picture */
  air(a, b) { const p = this.spot(a), q = this.spot(b); return Math.min(a + b > 8 ? 0.32 : 0.41, 0.3 + 0.03 * Math.hypot(q.x - p.x, q.z - p.z) + 0.045 * Math.abs(q.y - p.y)); }
  step(dt, goal) {
    this.c += dt; const a = this.end, s = Math.sign(goal - a.n);
    if (this.c >= a.t) {
      const now = !a.hit; if (now) { a.hit = true; this.land(a.n); }
      if (s || this.ask) { // from a standstill it crouches first; on its way it goes straight on
        if (!now || !s) a.hold = this.c + (a.unseen ? 0.1 : 0.2) + this.late;
        this.way = [a, this.at(a.n + s, (a.hold ?? a.t + 0.05) + (s ? this.air(a.n, a.n + s) : this.ask))]; if (!s) this.ask = this.late = 0;
      }
    } else if (this.way[0].hold > this.c) { // still crouching: it may think again
      const f = this.way[0], r = Math.sign(goal - f.n); if (r !== Math.sign(a.n - f.n)) this.way[1] = this.at(f.n + r, f.hold + (r ? this.air(f.n, f.n + r) : 0.27));
    }
    const h = hopAt(this.way, this.c); this.b.position.copy(h.p); this.b.squash(h.y);
  }
}

/* ---------- a book ---------- */
const xy = (x, y) => new THREE.Vector2(x, y);
const arc = (r, a, n = 12) => Array.from({ length: n + 1 }, (_, i) => { const t = a * ((2 * i) / n - 1); return xy(r * Math.cos(t), r * Math.sin(t)); }); // from -a to a around the middle of the spine
const raised = (s, depth) => new THREE.ExtrudeGeometry(s, { depth, bevelThickness: 0.009, bevelSize: 0.009, bevelOffset: 0, bevelSegments: 1, curveSegments: 1 }), type = {};
/** one real binding: a cover of two boards and a round spine with a joint between them, a block of pages set back a little, raised lettering that follows the curve */
function bind({ name, L, h, D }, cloth, leaf, cream) {
  const H = h / 2, a = H - 0.06, s = 0.27 * a, R = (a * a + s * s) / (2 * s), al = Math.asin(a / R), z = (d) => -D - d + R; // the spine is part of a circle of radius R; z: a distance from the back of the book
  const along = (o, len, bevel) => plate(shape(o), len, bevel).rotateY(-PI / 2).translate(len / 2, H, -R), flip = (p) => p.map((q) => xy(q.x, -q.y)).reverse();
  // the outline of the cover, seen from its end: the upper half is drawn, the lower one mirrored
  const k = 0.06 / Math.cos(al), x = R - s - k * Math.sin(al), top = []; for (let i = 1; i <= 5; i++) { const t = i / 5, m = 1 - t; top.push(xy(m * m * (R - s) + 2 * m * t * x + t * t * (x - 0.07), m * m * a + 2 * m * t * H + t * t * H)); }
  for (let i = 0; i <= 8; i++) top.push(xy(x - 0.12 - 0.0375 * i, H - 0.05 * (1 - Math.cos((PI * i) / 4)))); top.push(xy(x - 0.46, H), xy(z(0), H));
  const h1 = H - BOARD, r1 = R - BOARD, b1 = Math.asin(h1 / r1), cover = along([...flip(top), ...arc(R, al), ...top, xy(z(0), h1), ...arc(r1, b1).reverse(), xy(z(0), -h1)], L, 0.022);
  const pages = along([xy(z(-0.15), -h1 - 0.004), ...arc(r1 + 0.004, b1), xy(z(-0.15), h1 + 0.004)], L - 0.3, 0.008);
  // the title, and a thick and a thin rule at either end: made flat, then wrapped around the spine
  const em = 0.74 * h, at = WORDS["S" + name], n = name.length, e = L / 2, t = R * (al - 0.03), rule = (x, w) => raised(shape([xy(x - w, -t), xy(x + w, -t), xy(x + w, t), xy(x - w, t)]), 0.014);
  const letters = [...name].map((c, i) => (type[c] ||= raised(glyph(c).shapes, 0.03)).clone().translate(at[i] / 4000 - at[n] / 8000 + 0.015 * (n / 2 - i), -0.345, 0).scale(em, em, em));
  const text = roll(merge([...letters, rule(0.4 - e, 0.028), rule(0.52 - e, 0.009), rule(e - 0.4, 0.028), rule(e - 0.52, 0.009)]), R).translate(0, H, 0);
  return new THREE.Group().add(mesh(uv(cover, (x, y, z) => [x * 0.4, (z - y) * 0.4]), cloth), mesh(uv(pages, (x, y) => [0.5, y / h]), leaf), mesh(text, cream));
}
const uv = (g, f) => { const p = g.attributes.position, a = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) a.set(f(p.getX(i), p.getY(i), p.getZ(i)), i * 2); g.setAttribute("uv", new THREE.BufferAttribute(a, 2)); return g; };
/** wraps something flat around a spine of radius R. What is tall is cut into level strips first, so that long stems bend too */
function roll(g, R, step = 0.24) {
  const p = g.attributes.position.array, n = g.attributes.normal.array, out = [[], []];
  const cut = (q, y, s) => q.flatMap((a, i) => { const b = q[(i + 1) % q.length], u = (a[1] - y) * s, v = (b[1] - y) * s, r = u >= 0 ? [a] : []; if (u * v < 0) r.push(a.map((c, j) => c + ((b[j] - c) * u) / (u - v))); return r; });
  const put = ([x, y, z, a, b, c]) => { const t = y / R, S = Math.sin(t), C = Math.cos(t), r = R + z; out[0].push(x, r * S, r * C - R); out[1].push(a, b * C + c * S, c * C - b * S); };
  for (let i = 0; i < p.length; i += 9) {
    if (n[i + 2] < -0.5) continue; // the back is never seen
    const q = [0, 3, 6].map((k) => [p[i + k], p[i + k + 1], p[i + k + 2], n[i + k], n[i + k + 1], n[i + k + 2]]), y0 = Math.min(p[i + 1], p[i + 4], p[i + 7]), y1 = Math.max(p[i + 1], p[i + 4], p[i + 7]), lo = Math.floor(y0 / step), hi = Math.max(lo + 1, Math.ceil(y1 / step - 1e-6));
    for (let y = lo; y < hi; y++) { const s = hi - lo > 1 ? cut(cut(q, y * step, 1), (y + 1) * step, -1) : q; for (let k = 2; k < s.length; k++) { put(s[0]); put(s[k - 1]); put(s[k]); } }
  }
  const o = new THREE.BufferGeometry(); ["position", "normal"].forEach((k, i) => o.setAttribute(k, new THREE.BufferAttribute(new Float32Array(out[i]), 3))); return o;
}
/** book cloth: fine linen, every thread a little lighter or darker along its way */
const weave = () => {
  const n = 128, run = (a, b) => { const k = b >> 3; return lerp(hash(a * 16 + k), hash(a * 16 + ((k + 1) & 15)), (b & 7) / 8); };
  const t = print(1, 1, n, (g) => { const d = g.createImageData(n, n); for (let i = 0; i < n * n; i++) { const x = i % n, y = (i / n) | 0, v = 255 * (1 - 0.13 * (run(x, y) + run(y + 200, x)) - 0.05 * ((x + y) & 1)); d.data.set([v, v, v, 255], i * 4); } g.putImageData(d, 0, 0); });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
};
