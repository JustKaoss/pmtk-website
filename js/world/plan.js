/* =========================================================================
   PMTK 3D — how it works. A tear-off calendar lands and the dot tries a few
   classes; it rolls a marker ring around its day; the page tears off, folds
   itself into a plane and flies the dot home.
   One clock runs through all three steps, forward or back, and every pose is
   worked out from that clock alone.
   ========================================================================= */
import { THREE, PI, Stage, COL, BALL, ball, clamp, lerp, lin, seg, smooth, smoother, settle, spring, knock, v3, paint } from "./gl.js?v=20261222";
import { rounded, circle, shape, poly, plate, slab, mesh, box, merge, print, leaves } from "./shapes.js?v=20261222";
import { hopAt } from "./hops.js?v=20261222";

/* ---------- the page: B wide, L long, H thick, on a pad TH high whose bar is BAR deep ----------
   At 1 to (1 + root 2) / 2 the second fold runs exactly from the nose to the corner of the tail. */
const B = 10, L = (B / 2) * (1 + Math.SQRT2), H = 0.026, TH = 1.25, BAR = 1.05, TOP = TH + H;
const MX = 0.32, HEAD = 1.22, CW = (B - MX * 2) / 7, CH = (L - HEAD - MX) / 5; // the grid: margin, room for the weekdays, how wide and how high a day is
const FIRST = 2, LOW = 1.6; // the column of the 1st; where a sticker sits in its day: under the number
/** a place in the day at column c, row r: dz down from the day's top edge, y above the page */
const day = (c, r, dz = 0, y = 0) => v3(-B / 2 + MX + (c + 0.5) * CW, y, -L / 2 + HEAD + r * CH + dz);

/** one printed month: first = the column the 1st falls in */
const month = (first, days) => print(1, 1, 1024, (q, W, V) => {
  const u = W / B, X = (x) => (x + B / 2) * u, Z = (z) => (z + L / 2) * u, o = day(0, 0), w = 0.032; q.fillStyle = COL.card; q.fillRect(0, 0, W, V); q.scale(1, V / L / u); q.textAlign = "center";
  q.fillStyle = "rgba(27,35,64,.2)"; for (let r = 0; r <= 5; r++) q.fillRect(X(o.x - CW / 2), Z(o.z + r * CH - w / 2), CW * 7 * u, w * u); for (let c = 0; c <= 7; c++) q.fillRect(X(o.x + (c - 0.5) * CW - w / 2), Z(o.z - w / 2), w * u, (CH * 5 + w) * u);
  q.fillStyle = "rgba(27,35,64,.55)"; q.font = `700 ${0.5 * u}px "Instrument Sans"`; [..."SMTWTFS"].forEach((s, c) => q.fillText(s, X(day(c, 0).x), Z(o.z - 0.34)));
  q.fillStyle = COL.ink; q.font = `600 ${0.78 * u}px "Instrument Sans"`; for (let i = 0; i < days; i++) { const p = day((i + first) % 7, Math.floor((i + first) / 7), 0.87); q.fillText(i + 1, X(p.x), Z(p.z)); }
});

/* ---------- folding ----------
   Half a page is enough (x >= 0), the other half is its mirror image. It is cut into flat pieces along every crease, and into ROWS strips so that it can curl.
   A corner: x, z = where it is printed; X, Z = where the folds so far have put it; b = which folds move it, one bit each;
   o = what its edge to the next corner is: 1 the rim of the paper, 2 or 3 the first or second crease, 0 nothing to see */
const KEEL = CW / 2, ROWS = 22, CN = 48; // the keel is half a day deep; the curl is worked out at CN + 1 places
const NOSE = [0, -L / 2], ray = (deg) => [Math.cos((deg * PI) / 180), -Math.sin((deg * PI) / 180)];
const CREASES = [[NOSE, ray(45)], [NOSE, ray(22.5)], [[KEEL, 0], [1, 0]]]; // a point on each one, and the way across it

/** cuts a flat piece along a line: [this side, the far side] */
const split = (p, [ax, az], [nx, nz], o) => {
  const d = p.map((c) => { const v = (c.X - ax) * nx + (c.Z - az) * nz; return Math.abs(v) < 1e-6 ? 0 : v; }), near = [], far = [];
  p.forEach((c, i) => {
    const j = (i + 1) % p.length, e = p[j], A = d[i], E = d[j];
    if (A <= 0) near.push({ ...c, o: A === 0 && E > 0 ? o : c.o });
    if (A >= 0) far.push({ ...c, o: A === 0 && E < 0 ? o : c.o });
    if (A * E < 0) { const m = { ...c }; for (const k of ["x", "z", "X", "Z"]) m[k] = lerp(c[k], e[k], A / (A - E)); near.push({ ...m, o: A < 0 ? o : c.o }); far.push({ ...m, o: A > 0 ? o : c.o }); }
  });
  return [near, far].map((q) => (q.length > 2 ? q : null));
};
/** cuts an outline (points on the page, all on one side of the keel) into pieces that stay flat, or nearly, whatever the page does */
const cut = (pts) => {
  let ps = [pts.map(([x, z]) => ({ x: Math.abs(x), z, X: Math.abs(x), Z: z, b: 0, o: 1 }))];
  for (let i = 1; i < ROWS; i++) ps = ps.flatMap((p) => split(p, [0, -L / 2 + (L * i) / ROWS], [0, 1], 0)).filter(Boolean);
  CREASES.forEach(([a, n], k) => {
    const over = (c) => { const d = k < 2 ? 2 * ((c.X - a[0]) * n[0] + (c.Z - a[1]) * n[1]) : 0; return { ...c, b: c.b | (1 << k), X: c.X - d * n[0], Z: c.Z - d * n[1] }; }; // the corners fold right over, the wing only bends
    ps = ps.flatMap((p) => { const [near, far] = split(p, a, n, k + 2); return [near, far?.map(over)]; }).filter(Boolean);
  });
  return ps;
};
/** a true hinge: what lies beyond the line through a turns down by th, about an axis at height y */
const move = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z), hinge = ([a, n], y, th) => move(a[0], y, a[1]).multiply(new THREE.Matrix4().makeRotationAxis(v3(n[1], 0, -n[0]), th)).multiply(move(-a[0], -y, -a[1]));
const turn = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, "YXZ"));

/** a mesh whose every corner follows the page */
class Skin {
  constructor(mat) { this.r = []; this.m = mesh(new THREE.BufferGeometry(), mat); this.m.frustumCulled = false; }
  /** one flat face; s = which half, n = which way it looks, q = [corner, height above the page, the folds that move it] */
  add(s, n, ...q) {
    for (let i = 1; i < q.length - 1; i++) {
      const t = [q[0], q[i], q[i + 1]], P = t.map(([c, y, b = c.b]) => v3(c.x, y + (b !== c.b ? 1 : 0), c.z)), flip = P[1].clone().sub(P[0]).cross(P[2].clone().sub(P[0])).dot(v3(...n)) * s < 0;
      for (const k of flip ? [0, 2, 1] : [0, 1, 2]) { const [c, y, b = c.b] = t[k]; this.r.push(c.x, y, c.z, ...n, b, s); }
    }
  }
  /** the faces of a list of pieces: seen from above at height y, from below, and all around from y0 up to y1 */
  top(ps, s, y = 0) { ps.forEach((p) => this.add(s, [0, 1, 0], ...p.map((c) => [c, y]))); return this; }
  under(ps, s, y) { ps.forEach((p) => this.add(s, [0, -1, 0], ...p.map((c) => [c, y]))); return this; }
  edges(ps, s, y0, y1) {
    ps.forEach((p) => {
      const area = p.reduce((a, c, i) => { const e = p[(i + 1) % p.length]; return a + c.x * e.z - e.x * c.z; }, 0);
      p.forEach((c, i) => {
        const e = p[(i + 1) % p.length], l = Math.hypot(e.x - c.x, e.z - c.z), w = Math.sign(area) / l, k = c.o - 2; if (l < 1e-6) return;
        const n = [(e.z - c.z) * w, 0, (c.x - e.x) * w], from = c.b ^ (1 << k); // straight out from the edge; and, at a crease, the panel it was folded from
        if (c.o === 1) this.add(s, n, [c, y0], [e, y0], [e, y1], [c, y1]);
        else if (k >= 0 && k < 2 && c.b & (1 << k) && !(c.b & ((1 << k) - 1))) this.add(s, n.map((v) => -v), [c, y1, from], [e, y1, from], [e, y1], [c, y1]); // the paper turning over
      });
    }); return this;
  }
  done(printed) {
    const R = (this.r = new Float32Array(this.r)), n = R.length / 8, g = this.m.geometry; for (const a of ["position", "normal"]) g.setAttribute(a, new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    if (printed) g.setAttribute("uv", new THREE.BufferAttribute(Float32Array.from({ length: n * 2 }, (_, i) => { const o = (i >> 1) * 8; return i & 1 ? 0.5 - R[o + 2] / L : 0.5 + (R[o] * R[o + 7]) / B; }), 2)); return this;
  }
  /** M = where each set of folds puts the paper; C = the curl: height, distance, sine and cosine of the slope at CN + 1 places from the bound edge to the free one, or null */
  bend(M, C) {
    const R = this.r, g = this.m.geometry, P = g.attributes.position.array, N = g.attributes.normal.array;
    for (let i = 0, o = 0; i < R.length; i += 8, o += 3) {
      const e = M[R[i + 6]].elements, s = R[i + 7], x = R[i], y = R[i + 1], z = R[i + 2], a = R[i + 3], b = R[i + 4], c = R[i + 5];
      let Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14], n = e[1] * a + e[5] * b + e[9] * c, k = e[2] * a + e[6] * b + e[10] * c;
      if (C) { const u = clamp((Z / L + 0.5) * CN, 0, CN - 1e-3), j = Math.floor(u) * 4, f = u % 1, at = (q) => C[j + q] + (C[j + 4 + q] - C[j + q]) * f, sn = at(2), cs = at(3), m = n; Z = at(1) - Y * sn; Y = at(0) + Y * cs; n = m * cs + k * sn; k = k * cs - m * sn; }
      P[o] = (e[0] * x + e[4] * y + e[8] * z + e[12]) * s; P[o + 1] = Y; P[o + 2] = Z; N[o] = (e[0] * a + e[4] * b + e[8] * c) * s; N[o + 1] = n; N[o + 2] = k;
    }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
  }
}

/* ---------- the story, in seconds on one clock ---------- */
const TRY = [[1, 1, COL.blue], [5, 1, COL.purple], [2, 3, COL.gold], [4, 2, COL.green]]; // the days with a class, in the order the dot tries them: it keeps the last
const LAND = 0.5, HITS = [1.3, 1.74, 2.16, 2.52], T0 = 3; // pick a class: the pad hits the floor, the dot hits each day
const ROLL = [T0 + 0.61, T0 + 1.6], T1 = T0 + 2.4; // save your spot: the dot draws the ring
const TEAR = 0.44, DOWN = [T1 + 0.9, T1 + 1.28, T1 + 1.66], GO = T1 + 1.95, FLY = 2.7; // learn from home: the page tears off; the dot comes down on it three times, and each time it folds; they fly
const TOUCH = GO + FLY * 0.8, OFF = GO + FLY + 0.12, T2 = OFF + 0.8; // the plane is down, the dot hops out
const ENDS = [T0, T1, T2], FROM = [0, T0, GO + 0.4]; // when each step has been told, and where the clock starts if a step is opened on an empty floor
const IDLE = [{ t: 0, p: v3(), hold: 0.2 }, { t: 0.5, p: v3(), hold: 9 }]; // the small hop the dot makes while it waits

const HIGH = 4.6, UP = 1.1, LIFT = 0.14, PLANE = 0.55; // how far the page rises; how steep the keel's sides are and how much the wings lift; how big the plane is by the time it gets home
const HOME = v3(-4, 0, -7), PARK = v3(-7.45, 0.06, -0.85), REST = 0.25; // where the house stands; where the plane stops, leaning on the tip of one wing
const WAY = [v3(0, 5.2, 0.9), v3(0.4, 5.8, -3.4), v3(0.1, 6.2, -7.3), v3(-2, 6.3, -10.6), v3(-5.5, 5.9, -12), v3(-9, 5, -10.9), v3(-11.4, 3.7, -7.8), v3(-12, 2.3, -4.2), v3(-11.2, 1.1, -1), v3(-9.65, 0.25, 0.35), v3(-8.35, 0.08, -0.05), PARK], WN = 160; // around the house, worked out at WN + 1 moments

const SHOTS = [ // over the pad, closer on the day, up with the page, out with the plane, home
  { c: [0.16, 0.6, 0.15], w: 14.1, h: 13.9, yaw: -16, pitch: 54, fov: 19 }, { c: [-0.25, 0.6, 0], w: 12.9, h: 13.4, yaw: 9, pitch: 57, fov: 19 }, { c: [0, 5.6, 0.3], w: 13, h: 13, yaw: -8, pitch: 42, fov: 20 },
  { c: [-6.8, 3.2, -4.8], w: 18.7, h: 14.8, yaw: -7, pitch: 27, fov: 22 }, { c: [-6.6, 2, -2.95], w: 10.7, h: 10.3, yaw: -4, pitch: 23, fov: 21 }];
const CUTS = [[T0 + 0.1, T0 + 1.3], [T1 + 0.1, T1 + 1.05], [GO - 0.05, GO + 1.15], [GO + 1.4, GO + FLY + 0.2]]; // when the camera moves on to the next
const DARK = lin("#46507A"), GOLD = lin(COL.gold), SUNNY = v3(-5, 8, 8.6).normalize(); // the window, before and after; the way to the sun

export class Plan extends Stage {
  constructor(gfx) {
    super(gfx, COL.sky); this.soft = 0.12; this.T = this.v = this.wait = 0; this.out = 1; this.goal = T0; this.j = 9;
    const g = (this.g = new THREE.Group()), blue = paint(COL.blue, 0.6), card = paint(COL.card, 0.92); this.scene.add(g); g.add(this.makePad(blue), this.makePage(), this.makeHouse(blue, card));
    this.b = ball(gfx); this.scene.add(this.b); this.thin = [this.sheet, this.b]; this.high = [...this.thin, this.pad]; this.makeWay(); this.makeHops();
  }
  /** a stack of pages on a board, held by a solid bar */
  makePad(blue) {
    const edge = paint("#ffffff", 1, { mat: { map: leaves(B, TH, 60, 3) } }), next = paint("#ffffff", 0.95, { mat: { map: month(5, 30) } }), stack = box(B, TH, L, [edge, edge, next, undefined, edge, edge]); stack.position.y = TH / 2;
    const bar = slab(B + 0.16, BAR, TH + 0.26, 0.16, 0.07), board = slab(B + 0.16, L + BAR + 0.1, 0.16, 0.1, 0.03); bar.rotateX(-PI / 2).translate(0, 0, -L / 2 - BAR / 2); board.rotateX(-PI / 2).translate(0, 0, -BAR / 2 + 0.04);
    this.pad = new THREE.Group(); this.pad.add(stack, mesh(merge([bar, board]), blue)); return this.pad;
  }
  /** the page on top, and what is stuck and drawn on it */
  makePage() {
    const half = cut([[0, -L / 2], [B / 2, -L / 2], [B / 2, L / 2], [0, L / 2]]); half.forEach((p) => p.forEach((c, i) => { if (c.x < 1e-6 && p[(i + 1) % p.length].x < 1e-6) c.o = 0; })); // the keel is no rim
    const front = new Skin(paint("#ffffff", 0.95, { mat: { map: month(FIRST, 31) } })), back = new Skin(paint("#FBF4E6", 0.95)); for (const s of [1, -1]) { front.top(half, s); back.under(half, s, -H).edges(half, s, -H, 0); }
    const tones = {}; this.stick = TRY.map(([c, r, tone]) => { const o = day(c, r, LOW), s = Math.sign(o.x), ps = cut(circle(0.44, o.x, o.z, 48).map((p) => [p.x, p.y])), k = new Skin((tones[tone] ??= paint(tone, 0.7))); k.o = o; return k.top(ps, s, 0.03).edges(ps, s, 0, 0.03).done(); });
    // the ring: a line of small pieces, so it can be drawn bit by bit. ends = how many corners are drawn after each
    const ring = (this.ring = new Skin(paint(COL.dot, 0.75, { mat: { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 } }))), N = 90; this.ends = [0];
    const side = (u, k) => { const p = this.round(u), d = this.round(u + 0.01).sub(p).normalize(), w = k * 0.1 * (1 + 0.16 * Math.sin(u * 17 + 1)) * Math.sqrt(clamp(Math.min(u, 1 - u) * 38, 0.02)); return [p.x + d.z * w, p.z - d.x * w]; };
    for (let i = 0; i < N; i++) { ring.top(cut([side(i / N, 1), side((i + 1) / N, 1), side((i + 1) / N, -1), side(i / N, -1)]), 1); this.ends.push(ring.r.length / 8); }
    this.skins = [front.done(true), back.done(), ring.done(), ...this.stick]; ring.m.castShadow = false; this.face = front.m.material; this.sheet = new THREE.Group(); this.sheet.add(...this.skins.map((k) => k.m)); this.fold(0, 0, 0, null); return this.sheet;
  }
  /** a paper house, its front toward +z. A hole: middle, foot, width, height */
  makeHouse(blue, card) {
    const W = 4.4, D = 3.9, E = 2.7, A = 4.7, wall = 0.32, F = D / 2 - wall, door = [0.98, 0.28, 1.3, 2], win = [-1.05, 1.08, 1.2, 1.2]; // eaves at E, ridge at A. (With a door 2.05 high, plate() folds a sliver of the wall over the door's corner)
    const h = (this.house = new THREE.Group()), at = (q, x, y, z) => q.translate(x, y, z), gable = () => poly(-W / 2, -1, W / 2, -1, W / 2, E, 0, A, -W / 2, E), hole = ([x, y, w, hh]) => rounded(w, hh, 0.1, 8, x, y + hh / 2).reverse();
    const fill = ([x, y, w, hh], d, m) => mesh(at(slab(w + 0.1, hh + 0.1, d, 0.05, 0.03), x, y + hh / 2, F), m), bars = [[0.12, win[3]], [win[2], 0.12]].map(([w, hh]) => at(slab(w, hh, 0.12, 0.02, 0.02), win[0], win[1] + win[3] / 2, F + 0.08));
    const step = at(slab(1.95, 1.35, 0.28, 0.12, 0.04).rotateX(-PI / 2), door[0], 0, D / 2 + 0.64); this.lamp = paint(COL.gold, 0.6, { mat: { emissive: lin(COL.gold) } });
    h.add(mesh(merge([at(plate(shape(gable(), [hole(door), hole(win)]), wall, 0.035), 0, 0, F), at(plate(shape(gable()), D - wall, 0.035), 0, 0, -D / 2), ...bars, step]), card), fill(door, 0.12, blue), fill(win, 0.08, this.lamp), mesh(at(new THREE.SphereGeometry(0.085, 20, 14), door[0] - 0.42, 1.25, F + 0.18), paint(COL.gold, 0.5)));
    const a = Math.atan2(A - E, W / 2), t = 0.32, ex = W / 2 + 0.42, ey = A - Math.tan(a) * ex, sx = t * Math.sin(a), sy = t * Math.cos(a), roof = (this.roof = new THREE.Group()); // the roof is t thick and hangs over
    roof.add(mesh(at(plate(shape(poly(-ex, ey, 0, A, ex, ey, ex + sx, ey + sy, 0, A + t / Math.cos(a), -ex - sx, ey + sy)), D + 0.9, 0.06), 0, 0.01, -D / 2 - 0.4), blue));
    this.pot = mesh(merge([at(slab(0.76, 1.8, 0.76, 0.05, 0.03), 0, 0.9, -0.38), at(slab(0.98, 0.98, 0.2, 0.08, 0.04).rotateX(-PI / 2), 0, 1.7, 0)]), card); this.pot.position.set(1.25, 3.5, -1.1); roof.add(this.pot); h.add(roof);
    h.position.copy(HOME); h.rotation.y = -0.3; h.updateMatrixWorld(true); this.mat = h.localToWorld(v3(door[0], 0.28 + BALL, D / 2 + 0.74)); return h; // mat = where the dot stands in the end: on the doorstep
  }
  /** the marker line around the day, u from 0 to 1: a little more than once around, a rounded box more than a circle, never quite the same twice */
  round(u) { const a = -2.05 + u * PI * 2.2, r = 0.955 + 0.09 * u + 0.03 * Math.sin(a * 2 + 2.6), o = day(...TRY[3].slice(0, 2), 1.1), full = (v) => r * Math.sign(v) * Math.abs(v) ** 0.82; return v3(o.x + 0.75 * full(Math.cos(a)), 0, o.z + 1.14 * full(Math.sin(a))); }
  /** every place the dot touches */
  makeHops() {
    const on = TRY.map(([c, r]) => day(c, r, LOW + 0.18, TOP + BALL + 0.03)), sit = (z) => (t) => this.seat(t, z);
    this.hits = [{ t: HITS[0] - 0.5, p: on[0].clone().add(v3(-6, 17, -4)) }, ...on.map((p, i) => ({ t: HITS[i], p, hold: i === 3 ? T0 + 0.2 : undefined })),
      { t: ROLL[0] - 0.06, p: (t) => this.round(smooth(...ROLL, t)).setY(TOP + BALL), hold: ROLL[1] + 0.06 }, { t: ROLL[1] + 0.42, p: on[3], hold: T1 + 0.2 },
      { t: DOWN[0], p: sit(0.9) }, { t: DOWN[1], p: sit(0.9) }, { t: DOWN[2], p: sit(1.1), hold: OFF }, { t: OFF + 0.42, p: this.mat }];
  }
  /** the plane's way home: where its keel is and how it lies, at even steps in time */
  makeWay() {
    const c = new THREE.CatmullRomCurve3(WAY, false, "centripetal"), V = [0]; for (let i = 0; i < WN; i++) { const u = (i + 0.5) / WN; V.push(V[i] + smooth(-0.03, 0.2, u) * (1 - 0.95 * smooth(0.6, 1, u))); } // off slowly, then fast, then a long glide
    const P = V.map((v) => c.getPointAt(v / V[WN])), at = (i) => P[clamp(i, 0, WN)], d = P.map((_, i) => at(i + 3).clone().sub(at(i - 3))); let sum = 0, old = 0;
    const head = d.map((q) => { const a = Math.atan2(-q.x, -q.z), k = a - old; old = a; return (sum += Math.atan2(Math.sin(k), Math.cos(k))); });
    const yaw = (i) => { let s = 0, w = 0; for (let j = -24; j <= 24; j++) { const e = Math.exp((-j * j) / 130); s += head[clamp(i + j, 0, WN)] * e; w += e; } return s / w; }; // it turns a little wider than its path, like anything this light
    this.way = P.map((p, i) => { // it leans into the turn, but never so low that a wing or the nose would scrape
      const most = clamp((p.y - 0.12) / 2.6, 0, 0.75), pitch = Math.max((d[i].y / d[i].length()) * 0.6, (PARK.y - p.y) / 3.4); return { p, q: turn(pitch, yaw(i), clamp((yaw(i + 4) - yaw(i - 4)) * 1.8, -most, most)) };
    });
  }

  /** the pad: it falls like everything else, lands on an edge and rocks flat; later it slips away into the floor (k) */
  padAt(T) {
    const f = Math.min(T, LAND), a = 1 - spring(T - LAND + 0.03, 3, 0.42), rx = 0.17 * a, rz = 0.08 * a, k = seg(T, T1 + 0.72, T1 + 1.2) ** 2, low = Math.max(Math.sin(rx) * (L / 2), -Math.sin(rx) * (L / 2 + BAR)) + (Math.abs(Math.sin(rz)) * B) / 2; // low = how far its lowest corner hangs down
    return { p: v3(0, 21 - 24.5 * f - 35 * f * f + low - 3.4 * k, 0), q: turn(rx + 0.2 * k, 0.4 * (1 - smoother(0, LAND + 0.12, T)), rz), k };
  }
  /** the page: on the pad, in the air over it, then a plane. p = its keel, s = its size */
  pageAt(T) {
    const t = T - T1; if (t <= 0) { const { p, q } = this.padAt(T); return { p: v3(0, TOP, 0).applyQuaternion(q).add(p), q, s: 1 }; }
    const up = smoother(TEAR - 0.02, 1.04, t), back = smooth(GO - 0.28, GO, T), roll = 0.11 * Math.sin(PI * seg(t, TEAR - 0.03, TEAR + 0.44)), dip = DOWN.reduce((s, d) => s + 0.34 * knock(T - d, 2.1, 6), 0); // it tears off from right to left, and gives when the dot comes down
    const q = turn(0.3 * up + 0.12 * dip + 0.06 * back, 0, roll), p = v3(0, TOP + HIGH * up - dip + (Math.sin(roll) * B) / 2, 0.4 * up + 0.5 * back).add(v3(0, -KEEL * Math.sin(UP * this.folds(T)[2]), 0).applyQuaternion(q)); if (T <= GO) return { p, q, s: 1 };
    const u = clamp((T - GO) / FLY) * WN, i = Math.min(WN - 1, Math.floor(u)), A = this.way[i], C = this.way[i + 1], k = smooth(GO, GO + 0.4, T);
    const l = T - GO - FLY * 0.86, lean = l < 0 ? 0 : l < 0.24 ? (l / 0.24) ** 2 : 1 - 0.14 * Math.abs(Math.sin((PI * (l - 0.24)) / 0.17)) * Math.exp(-9 * (l - 0.24)); // it lands on its keel, and tips over on one wing when it's slow
    return { p: p.lerp(A.p.clone().lerp(C.p, u - i), k), q: q.slerp(A.q.clone().slerp(C.q, u - i), k).multiply(turn(0, 0, -REST * lean)), s: lerp(1, PLANE, smoother(GO + 0.05, GO + 1.1, T)) };
  }
  /** where the dot's centre is when it sits on the page, z back from the middle: on top of it, or down between the wings */
  seat(T, z) { const g = this.pageAt(T), k = this.folds(T)[2], r = BALL / g.s, w = KEEL * Math.cos(UP) * k; return v3(0, KEEL * Math.sin(UP * k) + Math.sqrt(Math.max(0, r * r - w * w)), z).multiplyScalar(g.s).applyQuaternion(g.q).add(g.p); }
  /** how far each fold has gone: the corners, the corners again, the keel and wings together */
  folds(T) { return [settle(T - DOWN[0] + 0.04, 13), settle(T - DOWN[1] + 0.04, 13), spring(T - DOWN[2] + 0.34, 2.3, 0.72)]; }
  fold(k1, k2, k3, C) {
    const F1 = hinge(CREASES[0], -H, k1 * (PI - 0.014)), F2 = hinge(CREASES[1], -2 * H, k2 * (PI - 0.02)), K = hinge([[0, 0], [1, 0]], 0, -k3 * UP), W = hinge(CREASES[2], 0, k3 * (UP - LIFT)); // layers lie on top of each other, not in each other
    const M = Array.from({ length: 8 }, (_, b) => { const m = K.clone(); if (b & 4) m.multiply(W); if (b & 2) m.multiply(F2); if (b & 1) m.multiply(F1); return m; }); this.skins.forEach((k) => k.bend(M, C));
  }
  /** the page lifts from its free edge back to the bar, tears off there, and ripples flat in the air */
  curl(t) {
    if (t <= 0.04 || t > 1.4) return null; const e = t - TEAR, a = 0.52 * (e < 0 ? smooth(0.04, TEAR, t) : 1 - settle(e, 17)), u0 = lerp(L, -5, smooth(0.04, TEAR, t)), C = (this.C ||= new Float32Array((CN + 1) * 4));
    const slope = (u) => a * smooth(u0, u0 + 5, u) + (e > 0 ? 3.7 * e * Math.exp(-11 * e) * Math.sin(2 * PI * (u / L - e * 1.6)) : 0); let y = 0, z = -L / 2;
    for (let i = 0; i <= CN; i++) { const s = slope((i / CN) * L), m = slope(((i + 0.5) / CN) * L); C.set([y, z, Math.sin(s), Math.cos(s)], i * 4); y += (Math.sin(m) * L) / CN; z += (Math.cos(m) * L) / CN; } return C;
  }

  gone() { return this.out >= 1; }
  /** a click or a tap: the dot hops, if it isn't busy */
  poke() { if (this.wait > 0 && this.j > 0.5) this.wait = this.j = 0; }
  step(dt) {
    const n = Math.min(2, Math.floor(this.beat + 1e-6)), bare = this.out >= 1; if (n >= 0) { this.goal = ENDS[n]; if (bare) { this.T = FROM[n]; this.v = 1; } } else if (bare) this.T = this.v = 0;
    this.out = n < 0 ? Math.min(1, this.out + dt / 0.5) : bare && n === 0 ? 0 : Math.max(0, this.out - dt / 0.5); // below step 0 everything sinks into the floor
    // the clock: real time inside the step that's on, faster to catch up, faster still on the way back
    const left = this.goal - this.T, want = left > 0 ? (this.T < (ENDS[n - 1] ?? 0) ? 2.8 : 1) : left < 0 ? -Math.max(2.5, -left / 1.1) : 0;
    if (this.out < 1) { this.v += (want - this.v) * (1 - Math.exp(-dt * 16)); this.T += this.v * dt; if ((this.T - this.goal) * left >= 0) { this.T = this.goal; this.v = 0; } }
    this.wait = left === 0 && this.dive <= 0 && !this.out ? this.wait + dt : 0; if (this.wait > 3.4) this.wait = this.j = 0; this.j += dt; this.pose(this.T);
  }
  pose(T) {
    const b = this.b, drop = -12 * this.out ** 3, pad = this.padAt(T), page = this.pageAt(T); this.g.position.y = drop; this.g.visible = this.out < 1;
    this.pad.visible = pad.k < 1; this.pad.position.copy(pad.p); this.pad.quaternion.copy(pad.q); this.noSky = pad.p.y > 9 ? this.high : this.thin; // thin or airborne things don't shade the sky
    this.sheet.position.copy(page.p); this.sheet.quaternion.copy(page.q); this.sheet.scale.setScalar(page.s); const t = clamp(T - T1, 0, 2.4); if (t !== this.was) { this.fold(...(t ? this.folds(T) : [0, 0, 0]), this.curl(t)); this.was = t; }
    this.face.color.setScalar(1 / Math.max(1, 0.45 + 0.82 * v3(0, 1, 0).applyQuaternion(page.q).dot(SUNNY))); // facing the sun, white paper would burn out to yellow
    this.stick.forEach((k, i) => { const a = spring(T - 0.78 - i * 0.1, 2.9, 0.5) + 0.2 * knock(T - HITS[i], 2.6, 7); k.m.visible = a > 0; k.m.scale.set(a, 1, a); k.m.position.set(k.o.x * (1 - a), 0, k.o.z * (1 - a)); });
    const e = this.ends[Math.floor(smooth(...ROLL, T) * (this.ends.length - 1))]; this.ring.m.visible = e > 0; this.ring.m.geometry.setDrawRange(0, e);
    // the house pops up: walls, roof, chimney; the lamp goes on when the dot is home
    const up = T - GO - 0.15, lit = smooth(OFF - 0.4, OFF - 0.15, T); this.house.visible = up > 0; this.house.position.y = -6.4 * (1 - spring(up, 1.9, 0.66)); this.roof.position.y = 1.1 * (1 - spring(up - 0.1, 2.1, 0.5)); this.pot.scale.y = Math.max(0.01, spring(up - 0.34, 2.4, 0.5));
    this.lamp.color.copy(DARK).lerp(GOLD, lit); this.lamp.emissiveIntensity = 0.35 * lit;
    const h = hopAt(this.hits, T), j = hopAt(IDLE, this.j); b.visible = this.g.visible && T > this.hits[0].t; b.position.copy(h.p).add(j.p); b.position.y += drop; b.squash(h.y * j.y);
    // the camera; on phones, where the model has the whole width, it keeps off the edges
    const [x0, y0, x1, y1] = this.slot, air = this.portrait ? 0.03 : 0, slot = [x0 + air, y0, x1 - air, y1], S = CUTS.reduce((s, [a, z], i) => this.mix(s, this.shot(SHOTS[i + 1], slot), smoother(a, z, T)), this.shot(SHOTS[0], slot));
    this.focus.set(S.c.x, 0, S.c.z); this.span = lerp(lerp(10.5, 13, smooth(T1, T1 + 0.8, T)), 10, smooth(TOUCH, OFF, T)); this.look(S); this.grow(b, b.position.clone());
  }
}
