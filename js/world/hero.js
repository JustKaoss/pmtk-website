/* =========================================================================
   PMTK 3D — the headline. Solid letters stand up as the dot hops along them,
   syllable by syllable, and it lands as the full stop. Every few seconds a
   new student hops in and takes its place. Letters press like piano keys.
   ========================================================================= */
import { THREE, PI, Stage, COL, BALL, ball, clamp, lerp, smooth, spring, v3, paint } from "./gl.js?v=20261222";
import { word, box, leaves } from "./shapes.js?v=20261222";
import { hopAt } from "./hops.js?v=20261222";
import { Crowd } from "./crowd.js?v=20261222";

// each line, cut into syllables: [first letter, one past the last]
const WIDE = [["Free tutoring", [[0, 4], [4, 6], [6, 9], [9, 12]]], ["for every student", [[0, 3], [3, 5], [5, 8], [8, 11], [11, 15]]]];
const TALL = [["Free", [[0, 4]]], ["tutoring", [[0, 2], [2, 5], [5, 8]]], ["for every", [[0, 3], [3, 5], [5, 8]]], ["student", [[0, 3], [3, 7]]]];
const TONES = [COL.dot, COL.green, COL.gold, COL.blue, COL.purple];
const SEATS = { // where the students on the floor like to sit
  wide: [{ color: COL.green, x: -7.7, z: 2.3, from: -15, t: 0.1 }, { color: COL.blue, x: 7.5, z: 1.9, from: 15, t: 0.25 }, { color: COL.gold, x: -6.3, z: 3.5, from: -15, t: 0.4 }, { color: COL.purple, x: 6.2, z: 3.3, from: 15, t: 0.6 }, { color: COL.dot, x: 8.7, z: 3.9, from: 15, t: 0.8 }],
  tall: [{ x: -4, z: 1.9, from: -9 }, { x: 3.9, z: 1.5, from: 9 }, { x: -2.7, z: 2.9, from: -9 }] };
const EM = 2.7, ROW = 2.72, BACK = 1.55, LEDGE = 0.72, HOP = 0.235, START = 0.55;

export class Hero extends Stage {
  constructor(gfx) { super(gfx, COL.paper); this.span = 13; this.soft = 0.11; this.g = null; this.b = [ball(gfx), ball(gfx)]; this.b[1].visible = false; this.scene.add(...this.b); this.dive = 0; this.crowd = new Crowd(this, SEATS.wide); this.reset(); }
  reset(seen = false) { this.crowd.on = false; this.t = seen ? 99 : 0; this.tourT = -1; this.next = 1; this.wait = 0; this.b.forEach((b) => { b.flat(0); b.castShadow = true; b.wasDive = false; }); }
  build(tall) {
    if (this.g) this.scene.remove(this.g); this.tall = tall; const g = (this.g = new THREE.Group()); this.scene.add(g); const rows = tall ? TALL : WIDE, n = rows.length;
    this.leaf = this.leaf || leaves(6, 9, 100); const face = this.face = this.face || paint("#ffffff", 1, { mat: { map: this.leaf } }), top = this.top = this.top || paint(COL.card, 0.95);
    this.crowd.seat(tall ? SEATS.tall : SEATS.wide); this.crowd.wall = 0.2;
    this.lines = rows.map(([s, syl], i) => {
      const w = word(s, { em: EM, track: -0.03 }), y = LEDGE + (n - 1 - i) * ROW, z = -(n - 1 - i) * BACK, x = i === 1 && !tall ? -0.4 : 0; w.g.position.set(x, y, z); g.add(w.g);
      const bw = w.w + (tall ? 0.9 : 1.6) + (i === n - 1 ? BALL * 2 + 0.3 : 0), b = box(bw, 9, BACK + 0.2, [face, face, top, top, face, face]); b.position.set(x + (i === n - 1 ? BALL + 0.15 : 0), y - 4.5, z - 0.21 - (BACK + 0.2) / 2); g.add(b);
      w.L.forEach((l) => Object.assign(l, { s: 0, v: 0, y, z, wx: x + l.x, up: 9 })); return { w, syl, x, y, z, b, by: y - 4.5 };
    });
    const last = this.lines[n - 1], e = last.w.L[last.w.L.length - 1]; this.dot = v3(last.x + e.x + e.w / 2 + BALL + 0.15, last.y + BALL, last.z - 0.52); this.width = Math.max(...this.lines.map((l) => l.w.w)); this.high = LEDGE + n * ROW;
    this.L = this.lines.flatMap((l) => l.w.L); this.noSky = [...this.lines.map((l) => l.w.g), ...this.b]; // thin or airborne things don't shade the sky
    // the tour: one hop per syllable, landing on the letter nearest its middle
    const hops = [], m = this.lines[0]; hops.push({ t: START - 0.42, p: v3(m.x - m.w.w / 2 - 3.4, m.y + 6.5, m.z + 0.6) }); let t = START;
    this.lines.forEach((l, li) => l.syl.forEach(([a, b], k) => { const q = l.w.L.slice(a, b), mid = (q[0].x + q[q.length - 1].x) / 2, key = q.reduce((x, y) => (Math.abs(y.x - mid) < Math.abs(x.x - mid) ? y : x)); if (k === 0 && li) t += 0.06; hops.push({ t, p: v3(l.x + key.x, l.y + key.top + BALL, l.z), key, set: q }); t += HOP + (q.length > 3 ? 0.03 : 0); }));
    hops.push({ t: t + 0.1, p: this.dot, bow: 0.7 }); this.hops = hops; this.end = t + 0.1; this.wasI = -1;
    this.L.forEach((l) => (l.up = 99)); hops.forEach((h) => h.set?.forEach((l, i) => { l.up = h.t - 0.2 + i * 0.016; }));
  }
  press(x, y, j) { this.L.forEach((l) => { if (Math.abs(l.y - y) < 0.1) { const d = (l.wx - x) / 1.05; l.v += j * Math.exp(-d * d); } }); }
  poke() { if (this.ptr && this.ready) { let best = null, m = 1.6; for (const l of this.L) { const q = this.px(v3(l.wx, l.y + l.top * 0.5, l.z)), d = Math.hypot(q.x - this.ptr.x, q.y - this.ptr.y) / q.k; if (d < m) { m = d; best = l; } } if (best) this.press(best.wx, best.y, 9); } }
  step(dt) {
    const tall = this.gfx.W / this.gfx.H < 0.86; if (tall !== this.tall) { this.build(tall); if (this.t > this.end) this.t = 99; }
    this.t += dt; const t = this.t; this.ready = t > this.end + 0.3;
    // a new student every few seconds
    if (this.ready && !this.quiet && this.dive <= 0) { this.wait += dt; if (this.wait > 2.6 && this.tourT < 0) { this.tourT = 0; this.b[1].tone(TONES[this.next % TONES.length]); } }
    if (this.tourT >= 0) this.tourT += dt;
    const A = this.b[0], B = this.b[1], h = hopAt(this.hops, Math.min(t, 98)); if (h.i !== this.wasI && this.hops[h.i].key && t < this.end) this.press(this.hops[h.i].p.x, this.linesY(h.i), 7.5); if (h.i !== this.wasI && h.last && t < 98) this.press(this.dot.x, this.lines[this.lines.length - 1].y, 4); this.wasI = h.i;
    A.visible = true; A.position.copy(h.p); A.squash(h.y);
    B.visible = this.tourT >= 0; if (B.visible) {
      const u = this.tourT, q = hopAt(this.hops, u); if (q.i !== this.wasJ && this.hops[q.i].key) this.press(this.hops[q.i].p.x, this.linesY(q.i), 5); this.wasJ = q.i; B.position.copy(q.p); B.squash(q.y);
      const k = u - (this.end - 0.1); if (k > 0) { // knocked on: rolls off the end and drops
        const e = k * 7.5, off = this.dot.x + 0.35; A.position.set(this.dot.x + e, this.dot.y - (this.dot.x + e > off + 0.4 ? 22 * Math.pow(Math.max(0, k - 0.1), 2) : 0), this.dot.z + k * 1.2); A.squash(1);
        if (k > 1.1) { this.b = [B, A]; A.visible = false; this.tourT = -1; this.wait = 0; this.next++; this.wasJ = -1; } }
    }
    // letters: springs, pushed by the dot and by the pointer
    const P = this.ptr && this.ready ? this.ptr : null; const n = Math.max(1, Math.ceil(dt / 0.008)), d = dt / n;
    for (const l of this.L) {
      let goal = 0; if (P) { const q = this.px(v3(l.wx, l.y + l.top * 0.5, l.z)), dx = (P.x - q.x) / q.k / 1.1, dy = (P.y - q.y) / q.k / 1.5; goal = 0.62 * Math.exp(-dx * dx - dy * dy); }
      for (let i = 0; i < n; i++) { l.v += (-300 * (l.s - goal) - 17 * l.v) * d; l.s += l.v * d; }
      const a = t > 90 ? 9 : t - l.up, k = spring(a, 2.5, 0.74), s = l.s; l.piv.visible = a > 0; l.piv.rotation.x = -(PI / 2) * (1 - k); l.piv.position.y = -0.5 * (1 - clamp(a * 9)); l.piv.scale.set(1 + s * 0.1, 1 - s * 0.34, 1);
    }
    // the steps rise with their first syllable
    this.lines.forEach((l, i) => { const a = t > 90 ? 9 : t - (this.hops.find((q) => q.key && l.w.L.includes(q.key)).t - 0.42); l.b.position.y = l.by - 3.2 * (1 - spring(a, 1.7, 0.86)); });
    if (this.ready && !this.crowd.on) this.crowd.start(t > 90);
    this.crowd.step(dt, this.ptr && this.dive <= 0 ? this.floorAt(this.ptr) : null);
    this.pose(); this.grow(this.b[this.tourT > this.end - 0.1 ? 1 : 0], this.dot); // while one student is knocked on, the next already sits there
  }
  floorAt(p) { const q = this.at(p.x, p.y, v3(0, BALL, 0), v3(0, 1, 0)); return q.z > -0.5 && q.z < 14 ? q : null; }
  linesY(i) { const k = this.hops[i].key; return k ? k.y : 0; }
  pose() {
    const tall = this.tall, s = this.shot(tall ? { c: [0, this.high * 0.47, -1.6], w: this.width + 2.6, h: this.high + 1.2, yaw: -4, pitch: 15, fov: 24 } : { c: [0.2, 2.95, 0], w: this.width + 4.4, h: 7.6, yaw: 2.5, pitch: 11, fov: 24 }, this.room || (tall ? [0, 0.11, 1, 0.68] : [0, 0.08, 1, 0.76]));
    const a = this.t > 90 ? 9 : this.t, k = smooth(0, this.end + 0.4, a); s.d *= lerp(0.86, 1, k); s.yaw += lerp(-9, 0, k); this.focus.set(0, 0, -1); this.span = tall ? 11 : 13; this.look(s);
  }
  /** where the full stop is on screen: {x, y, r} in CSS pixels */
  stop() { const q = this.px(this.dot); return { x: q.x, y: q.y, r: BALL * q.k }; }
}
