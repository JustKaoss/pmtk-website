/* =========================================================================
   PMTK 3D — the four subjects as a pop-up book. The cover opens, the pages
   turn, and each spread folds up out of the paper as its page goes over.
   The dot is always part of the subject: the dot of the question mark, of
   the exclamation mark, a ball on a parabola, the middle of an atom.
   ========================================================================= */
import { THREE, PI, Stage, COL, BALL, ball, clamp, lerp, smooth, settle, knock, v3, paint, cast, hash } from "./gl.js?v=20261222";
import { plate, shape, rounded, circle, poly, slab, mesh, box, letter, word, glyph, print, leaves } from "./shapes.js?v=20261222";

const W = 5.4, D = 6.4, H = 0.48;                                     // one page, and how thick each half of the book is
const ABOVE = [0, 0.4, 2.2, 1, 1];                                    // how much more room above the page each subject needs in the picture
const FLOOR = [COL.dot, COL.green, COL.blue, COL.dot, COL.purple];    // the cover, then the four spreads
const PA = 0.4;                                                       // how steep the parabola is
const LEAF = 0.013;                                                   // how much higher the paper is for every sheet that lies on it
const GAP = 0.75;                                                     // pages that turn together keep this angle between them

export class Book extends Stage {
  constructor(gfx) {
    super(gfx, FLOOR[0]); this.beat = -1; this.span = 11; this.soft = 0.12; this.in = 0; this.vin = 0; this.want = 0; this.above = 0; this.fl = { from: 0, to: 0, t: 9 };
    const bk = (this.bk = new THREE.Group()); this.scene.add(bk); // its origin is the fold between the pages, on the paper
    const edge = paint("#ffffff", 1, { mat: { map: leaves(W, H, 90) } }), page = (this.page = paint(COL.card, 0.95)), cloth = paint(COL.ink, 0.78);
    const half = (s) => { const g = new THREE.Group(), b = mesh(slab(W + 0.2, D + 0.34, 0.12, 0.14, 0.03), cloth), p = box(W, H - 0.12, D, [edge, edge, page, page, edge, edge]); b.rotation.x = -PI / 2; b.position.set((s * (W + 0.2)) / 2, -H, 0); p.position.set((s * W) / 2, -(H - 0.12) / 2, 0); g.add(b, p); bk.add(g); return g; };
    half(1); this.cover = half(-1);
    // the outside of the cover: the name, raised, waiting for its dot
    const out = new THREE.Group(), name = word("PMTK", { em: 1.5, font: "I", depth: 0.05, color: COL.card, track: -0.02 }); out.rotation.z = PI; name.g.rotation.x = -PI / 2; name.g.position.set(W / 2 - 0.3, H + 0.02, 0.5); out.add(name.g); this.cover.add(out); this.name = name;
    this.spine = mesh(plate(shape([...circle(H, 0, 0, 24, PI / 2, 1.5 * PI), ...circle(H - 0.12, 0, 0, 24, PI / 2, 1.5 * PI).reverse()]), D + 0.34, 0.02), cloth); this.spine.position.z = -(D + 0.34) / 2; bk.add(this.spine);
    const gut = mesh(plate(shape(circle(H - 0.13, 0, 0, 24, PI / 2, 1.5 * PI)), D, 0.01), page); gut.position.z = 0.17; this.spine.add(gut);
    // the cover (0) and three sheets, each with its angle: 0 lies on the right, PI on the left
    this.turn = [0, 1, 2, 3].map((j) => ({ a: 0, v: 0, j })); const N = 18, idx = []; for (let i = 0; i < N; i++) for (const [o, f] of [[0, 0], [2 * N + 2, 1]]) { const a = o + 2 * i, q = [a, a + 1, a + 2, a + 1, a + 3, a + 2]; idx.push(...(f ? q : q.reverse())); }
    this.turn.slice(1).forEach((l) => { const g = new THREE.BufferGeometry(); for (const k of ["position", "normal"]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(12 * (N + 1)), 3)); g.setIndex(idx); l.m = mesh(g, page); l.m.frustumCulled = false; bk.add(l.m); }); // upper side, then lower side
    this.spreads = [null, this.english(), this.french(), this.math(), this.science()];
    this.b = ball(gfx); this.scene.add(this.b); this.hop = null; this.r = BALL; this.roll = { x: 2.6, v: 0 };
  }

  /** a spread is a list of pieces; every piece knows its angle around the fold, so it can be pressed flat between two pages */
  spread(pieces, seat, r = BALL) {
    const g = new THREE.Group(), n = (this.made = (this.made || 0) + 1), L = n > 1 ? LEAF * (n - 1) + 0.006 : 0, R = n < 4 ? LEAF * (4 - n) + 0.006 : 0, top = (x) => (x < -1 ? L : x > 1 ? R : Math.max(L, R)); g.visible = false; this.bk.add(g); // the paper is a little higher where sheets lie on it
    return { g, r, seat: () => { const q = seat(); q.y += top(q.x); return q; }, P: pieces.map(([o, k = 1], i) => {
      o.position.y += top(o.position.x); o.updateMatrix(); const h = new THREE.Group(); h.matrixAutoUpdate = false; h.add(o); cast(o); g.add(h);
      const B = new THREE.Box3().setFromObject(o), c = B.getCenter(v3()), al = Math.atan2(Math.max(0.05, c.y), c.x), at = [B.min, B.max].flatMap((p) => [B.min, B.max].map((q) => { const y = Math.max(0, q.y), r = p.x * Math.cos(al) + y * Math.sin(al), t = y * Math.cos(al) - p.x * Math.sin(al); return { r, t: Math.abs(t), d: Math.atan2(t, r) }; })), d = at.map((e) => e.d);
      return { h, k, i, al, at, lo: -Math.min(0, ...d), hi: Math.max(0, ...d), far: Math.max(...at.map((e) => e.r)), a: 0, v: 0, c: 0 }; }) };
  }
  english() {
    const q = this.mark("?", 6.6, COL.dot, 3.35, 0.95);
    return this.spread([[this.char("A", 8, COL.card, -2.35, -0.1)], [this.char("a", 6.6, COL.gold, 0.95, 0.6)], [q]], () => v3(3.35 + this.off["?"], 0, 0.95), 0.0705 * 6.6);
  }
  french() {
    const bubble = (w, h, r, c, tail) => { const o = rounded(w, h, r, 14), m = mesh(plate(shape(o), 0.3, 0.05), paint(c, 0.85)), t = mesh(plate(shape(poly(...tail)), 0.26, 0.04), m.material), g = new THREE.Group(); t.position.z = 0.02; g.add(m, t); return g; };
    const big = bubble(7.7, 3.3, 1.3, COL.card, [-2.6, -1.1, -0.9, -1.1, -2.55, -3.05]), hi = word("Bonjour", { em: 1.98, depth: 0.1, color: COL.ink }), sm = bubble(4.3, 2.1, 0.95, COL.gold, [-1.3, -0.7, -0.1, -0.7, -1.5, -4.35]), ca = word("Ça va ?", { em: 1.12, depth: 0.1, color: COL.ink }), q = this.mark("!", 6, COL.dot, 3.75, 1.5);
    hi.g.position.set(-0.05, -0.5, 0.38); big.add(hi.g); big.position.set(-1.15, 3.05, 0.1); ca.g.position.set(0, -0.32, 0.36); sm.add(ca.g); sm.position.set(2.5, 5.45, -1.3);
    return this.spread([[sm, 1.3], [big, 0.5], [q]], () => v3(3.75 + this.off["!"], 0, 1.5), 0.0705 * 6);
  }
  math() {
    const w = 8.6, h = 5.7, grid = print(w, h, 110, (g, X, Y) => { g.fillStyle = "#FFFCF5"; g.fillRect(0, 0, X, Y); const u = X / 17.2; g.lineWidth = 2; g.strokeStyle = "rgba(45,91,215,.22)"; g.beginPath(); for (let x = X / 2 % u; x < X; x += u) { g.moveTo(x, 0); g.lineTo(x, Y); } for (let y = Y - 0.4 * 110; y > 0; y -= u) { g.moveTo(0, y); g.lineTo(X, y); } g.stroke(); g.strokeStyle = g.fillStyle = "#1B2340"; g.lineWidth = 6; g.beginPath(); g.moveTo(X / 2, Y); g.lineTo(X / 2, 40); g.moveTo(40, Y - 0.4 * 110); g.lineTo(X - 40, Y - 0.4 * 110); g.stroke(); g.beginPath(); g.moveTo(X / 2, 20); g.lineTo(X / 2 - 15, 50); g.lineTo(X / 2 + 15, 50); g.moveTo(X - 20, Y - 44); g.lineTo(X - 50, Y - 59); g.lineTo(X - 50, Y - 29); g.fill(); });
    const wall = new THREE.Group(), back = mesh(plate(shape(rounded(w, h, 0.22)), 0.16, 0.035), this.page), face = mesh(new THREE.PlaneGeometry(w - 0.12, h - 0.12), paint("#ffffff", 1, { mat: { map: grid } })); face.position.z = 0.165; face.castShadow = false; wall.add(back, face); wall.position.set(0, h / 2, -1.5);
    const top = [], low = [], X0 = 3.25; for (let i = 0; i <= 48; i++) { const x = -X0 + (2 * X0 * i) / 48, y = this.arc(x), m = 2 * PA * x, L = Math.hypot(1, m); top.push(new THREE.Vector2(x, y)); low.push(new THREE.Vector2(x + (m / L) * 0.2, y - 0.2 / L)); }
    const curve = mesh(plate(shape([...low, ...top.reverse()]), 1.15, 0.03), paint(COL.blue, 0.6)); curve.position.z = -0.62;
    const tri = mesh(plate(shape(poly(0, 0, 2.5, 0, 0, 3.5), [poly(0.45, 0.45, 0.45, 2.2, 1.7, 0.45)]), 0.14, 0.03), paint(COL.purple, 0.7)); tri.position.set(-4.75, 0, 1.75); tri.rotation.y = 0.18;
    return this.spread([[wall, 0.5], [curve], [tri, 1.4], [this.char("π", 4.1, COL.ink, 3.6, 1.7), 1.2]], () => { const x = this.roll.x, m = 2 * PA * x, L = Math.hypot(1, m); return v3(x - (m / L) * BALL, this.arc(x) + BALL / L - BALL, -0.05); });
  }
  science() {
    const R = 2.75, c = 3.35, ring = (tilt, col) => { const g = new THREE.Group(), m = mesh(new THREE.TorusGeometry(R, 0.085, 14, 96), paint(col, 0.45)); m.rotation.x = 1.22; g.add(m); g.rotation.z = tilt; g.position.y = c; return g; };
    const stem = mesh(new THREE.CylinderGeometry(0.075, 0.075, c - 0.3, 20), paint(COL.ink, 0.6)), foot = mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.16, 48), paint(COL.ink, 0.6)); stem.position.y = (c - 0.3) / 2; foot.position.y = 0.08; const st = new THREE.Group(); st.add(stem, foot);
    const H2 = this.char("H", 2.7, COL.gold, -4.05, 2), two = this.char("2", 1.5, COL.gold, -2.8, 2), O = this.char("O", 2.7, COL.gold, -1.45, 2);
    this.el = [[COL.gold, 0], [COL.green, PI / 3], [COL.blue, -PI / 3]].map(([col, t], i) => { const b = ball(this.gfx, col, 0.27); b.visible = false; this.scene.add(b); return { b, t, i }; }); this.atom = { R, c };
    return this.spread([[st, 0.4], [ring(0, COL.card)], [ring(PI / 3, COL.card)], [ring(-PI / 3, COL.card)], [H2, 1.3], [two, 1.6], [O, 1.3]], () => v3(0, c - BALL, 0), 0.68);
  }
  char(ch, em, col, x, z) { const m = letter(ch, em, paint(col, 0.62, { grain: 0 }), { depth: 0.1 }); m.position.set(x, -m.userData.bot, z); return m; }
  /** a question or exclamation mark without its dot: the dot is the student */
  mark(ch, em, col, x, z) {
    const G = glyph(ch), low = (s) => Math.min(...s.getPoints().map((p) => p.y)), top = G.shapes.reduce((a, s) => (low(s) > low(a) ? s : a)), dot = G.shapes.find((s) => s !== top).getPoints(), mx = (Math.min(...dot.map((p) => p.x)) + Math.max(...dot.map((p) => p.x))) / 2, m = mesh(plate(top, 0.1, 0.008, 1, true), paint(col, 0.6, { grain: 0 })), g = new THREE.Group();
    m.geometry.translate(-(G.l + G.r) / 2, 0, -0.05); m.scale.setScalar(em); g.add(m); g.position.set(x, 0, z); (this.off ??= {})[ch] = (mx - (G.l + G.r) / 2) * em; return g;
  }
  arc(x) { return 0.21 + PA * x * x; }

  gone() { return this.in < 0.02 && !this.fl.to && this.fl.t > 0.95; }
  step(dt) {
    this.t += dt; const n = Math.max(1, Math.ceil(dt / 0.008)), d = dt / n, on = this.beat >= 0, want = clamp(Math.floor(this.beat + 1e-3), 0, 4), T = this.turn;
    if (want !== this.want) { const far = Math.abs(want - this.want); this.want = want; this.leap(0.98 + 0.31 * (far - 1)); }
    for (let k = 0; k < n; k++) {
      this.vin += on ? (34 - this.vin * 2) * d : (-30 - this.vin * 2) * d; this.in += this.vin * d; if (this.in > 1) { this.in = 1; this.vin *= -0.3; } if (this.in < 0) this.in = this.vin = 0;
      // pages: pushed over, slowed by the air, and they keep their order
      for (const l of T) { const go = want > l.j ? 1 : -1; l.v += (go * 15 - 2.3 * l.v) * d; const left = go > 0 ? PI - l.a : l.a; if (left < 0.6) l.v = go * Math.min(Math.abs(l.v), left * 9 + 0.7); l.a += l.v * d;
        const p = T[l.j - 1], q = T[l.j + 1]; if (go > 0 && p && p.a < PI && l.a > p.a - GAP) { l.a = Math.max(0, p.a - GAP); l.v = Math.min(l.v, p.v); } if (go < 0 && q && q.a > 0 && l.a < q.a + GAP) { l.a = Math.min(PI, q.a + GAP); l.v = Math.max(l.v, q.v); }
        if (l.a <= 0 || l.a >= PI) { if (Math.abs(l.v) > 0.3) this.thud(l, Math.abs(l.v)); l.a = clamp(l.a, 0, PI); l.v = 0; } }
      this.spreads.forEach((s, i) => { if (!s) return; const lo = i < 4 ? T[i].a : 0, hi = T[i - 1].a, w = hi - lo; s.g.visible = w > 0.05; if (!s.g.visible) return;
        for (const p of s.P) { const to = lo + (p.al * w) / PI + (w > PI - 1e-3 ? 0.006 * Math.sin(this.t * 0.9 + p.i * 1.7) : 0); p.v += ((to - p.a) * 330 - p.v * 13) * d; p.c = w / PI; p.a += p.v * d; if (w < PI - 0.02) p.a = clamp(p.a, lo + p.lo * p.c + 0.008, hi - p.hi * p.c - 0.008); } });
    }
    this.pages(); this.flood(dt); this.dot(dt); this.pose(dt);
  }
  thud(l, v) { const s = this.spreads[l.a <= 0 ? l.j : l.j + 1]; s?.P.forEach((p, i) => (p.v += (i % 2 ? -1 : 1) * v * (0.3 + 0.25 * hash(i + 3)) * p.k)); }
  pages() {
    const T = this.turn, c = T[0].a - PI; this.cover.rotation.z = c;
    { const x = H * Math.sin(c), y = -H * Math.cos(c), r = Math.hypot(x, y + H) / 2, s = Math.max(0.02, r / H); this.spine.visible = s > 0.06; this.spine.scale.set(s, s, 1); this.spine.position.x = x / 2; this.spine.position.y = (y - H) / 2; this.spine.rotation.z = Math.atan2(y + H, x) - PI / 2; }
    for (const l of T.slice(1)) { const N = 18, h = 0.005, lag = clamp(l.v * 0.11, -0.6, 0.6) * Math.sin(l.a); let x = 0, y = lerp(LEAF * (4 - l.j), LEAF * l.j, l.a / PI); l.m.visible = T[0].a > 0.02; if (l.was === l.a && l.lag === lag) continue; l.was = l.a; l.lag = lag;
      const { position: P, normal: M } = l.m.geometry.attributes;
      for (let i = 0; i <= N; i++) { const a = l.a - lag * Math.pow((i + 0.5) / N, 1.5), c = Math.cos(a), s = Math.sin(a); for (const [o, k] of [[0, 1], [2 * N + 2, -1]]) for (const z of [0, 1]) { const q = o + 2 * i + z; P.setXYZ(q, x - s * h * k, y + c * h * k, (z ? -1 : 1) * (D / 2 - 0.02)); M.setXYZ(q, -s * k, c * k, 0); } x += (c * W) / N; y += (s * W) / N; } P.needsUpdate = M.needsUpdate = true; }
    const Z = v3(0, 0, 1), A = new THREE.Matrix4(), S = new THREE.Matrix4();
    // pressed between two pages, a piece gets narrower around the fold (c) and slides outward (b) so its corners stay between them
    for (const s of this.spreads) if (s?.g.visible) for (const p of s.P) { const c = Math.max(0.012, p.c), b = c > 0.999 ? 0 : p.at.reduce((m, e) => { const d = Math.abs(e.d) * c; return d < 1.5 && d > 1e-4 ? Math.max(m, (e.t * c) / Math.tan(d) - e.r) : m; }, 0), k = Math.min(1, (W - 0.2) / (p.far + b)) ; p.h.matrix.makeRotationAxis(Z, p.a).multiply(S.makeScale(c > 0.999 ? 1 : lerp(1, k, smooth(1, 0.8, c)), c, 1)).multiply(A.makeTranslation(b, 0, 0)).multiply(A.makeRotationAxis(Z, -p.al)); }
  }
  /** the next subject's colour runs out over the floor from under the book */
  flood(dt) {
    const f = this.fl; f.t += dt; if (f.t > 0.95 && f.to !== this.want) { f.from = f.to; f.to = this.want; f.t = 0; }
    const q = this.px(v3(0, 0, 0)), R = Math.hypot(this.gfx.W, this.gfx.H), k = smooth(0.12, 0.95, f.t); this.tint(FLOOR[f.t > 0.95 ? f.to : f.from], FLOOR[f.to], q.x, q.y, f.t > 0.95 ? -10 : R * k * k * 1.05);
  }
  /** where the dot belongs now: its centre, r above the paper */
  seat() { const s = this.spreads[this.want], y = this.bk.position.y; return s ? s.seat().add(v3(0, y + s.r, 0)) : v3(W / 2 - 0.3 + this.name.w / 2 + 0.5, y + H + BALL + 0.03, 0.2); }
  leap(D) { this.hop = { A: this.b.position.clone(), t: 0, D }; this.roll = { x: 2.6, v: 0 }; }
  dot(dt) {
    let p = this.seat(), y = 1; const h = this.hop, r = this.spreads[this.want]?.r ?? BALL; this.r += (r - this.r) * (1 - Math.exp(-dt * 7));
    if (this.want === 3 && !(h && h.t < h.D)) { const q = this.roll, n = Math.max(1, Math.ceil(dt / 0.004)), d = dt / n; for (let i = 0; i < n; i++) { const m = 2 * PA * q.x, L = 1 + m * m; q.v += (-(11 * m + q.v * q.v * m * 2 * PA) / L - q.v * 0.05) * d; q.x += q.v * d; } if (Math.abs(q.x) < 0.05 && Math.abs(q.v) < 4.6) q.v += Math.sign(q.v) * 0.06; } // gravity along the curve, topped up at the bottom
    this.el.forEach((e) => { const s = this.spreads[4], o = clamp(s.P[1 + e.i].c * 6 - 5), a = this.t * (1.5 + e.i * 0.22) + e.i * 2.1, q = v3(Math.cos(a), 0, 0); e.b.visible = s.g.visible && o > 0.02; e.b.scale.setScalar(Math.max(0.01, o)); q.set(Math.cos(a) * this.atom.R, Math.sin(a) * this.atom.R, 0).applyAxisAngle(v3(1, 0, 0), 1.22).applyAxisAngle(v3(0, 0, 1), e.t); e.b.position.set(q.x, q.y + this.atom.c + this.bk.position.y, q.z); });
    if (h) { h.t += dt; const u = h.t / h.D; if (u < 1) { p = v3().lerpVectors(h.A, p, u); p.y += clamp(8 - (h.A.y + this.seat().y) / 2, 2.6, 6.2) * 4 * u * (1 - u); p.z += 3.4 * Math.sin(PI * u); y = 1 + 0.12 * Math.abs(1 - 2 * u); } else if (h.t > h.D + 0.8) this.hop = null; else y = 1 - 0.3 * 0.62 * Math.exp(-(h.t - h.D) * 11) * Math.cos((h.t - h.D) * 19.5); }
    this.b.position.copy(p); if (y < 1) this.b.position.y -= this.r * (1 - y); this.b.squash(y, this.r / BALL);
  }
  pose(dt) {
    const tall = this.portrait, o = this.turn[0].a / PI, k = 1 - this.in; this.o = this.o === undefined ? o : this.o + (o - this.o) * (1 - Math.exp(-dt * 5));
    this.bk.position.set(0, H + 13 * k, 0); this.bk.rotation.z = 0.5 * k; this.b.visible = this.bk.visible = this.in > 0.02;
    const shut = this.shot({ c: [W / 2 - 0.1, 0.4, 0], w: W + (tall ? 3.1 : 2.2), h: 7, yaw: 10, pitch: 46, fov: 24 }, this.slot), up = (this.above += (ABOVE[this.want] - this.above) * (1 - Math.exp(-dt * 3.2))), open = this.shot({ c: [tall ? -0.12 : 0.1, 2.05 + up * 0.5, 0], w: 2 * W + (tall ? 1.8 : 0.9), h: 8 + up, yaw: 8, pitch: 23, fov: 24 }, this.slot);
    this.focus.set(lerp(W / 2, 0, this.o), 0, 0); this.look(this.mix(shut, open, smooth(0, 1, this.o))); this.grow(this.b, this.b.position.clone());
  }
}
