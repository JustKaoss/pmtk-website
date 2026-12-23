/* =========================================================================
   PMTK 3D — the goals, as a journey along a giant wooden ruler. The dot rolls
   from Today to Next to One day; each word stands up as the dot passes it. At
   every stop more students have gathered: four, fifteen, then a whole crowd.
   ========================================================================= */
import { THREE, PI, Stage, COL, BALL, ball, clamp, lerp, hash, paint, smooth, v3 } from "./gl.js?v=20261223";
import { word, plate, poly, mesh, leaves, print } from "./shapes.js?v=20261223";
import { hopAt } from "./hops.js?v=20261223";

// the stops: the word, its size and how far behind the ruler it stands, where the dot rests, how many students have gathered
const GAP = 33, STOPS = [{ say: "Today", em: 4, back: 1.8, x: -GAP, n: 4 }, { say: "Next", em: 4.6, back: 1.45, x: 0, n: 15 }, { say: "One day", em: 5.4, back: 1.45, x: GAP, n: 170 }];
const TONES = ["#A9C4FF", "#9468F0", "#2FAE72", COL.gold, "#F6EFE2"]; // the first four are the subjects' colours, light enough for a blue floor (gold for math: orange is the dot's alone)
// the ruler: length of one unit, half its width, height at the back and at the front, where the slope between them ends; its first mark, its start and its length; the groove the dot rolls in
const UNIT = 3, HALF = 2, TOP = 0.85, LIP = 0.48, BROW = -0.62, ZERO = STOPS[0].x - 9, START = ZERO - 1.8, LONG = 108, LANE = -1.28, ROLL = TOP - 0.11 + BALL;
// wide and tall screens. `size`, `slot`: the screen the crowd is seated for, `over`: how far it runs off its sides. Balls come from `side` units right of the stop (those behind the ruler) or `front` units nearer than their seat (those in front); `four` = where the first friends sit.
// Each stop is framed around the point `at`, seen from the middle of its word; `lit` = centre and half-width of the light; `reach` = how far out its crowd may sit
const VIEWS = {
  wide: { size: [1440, 900], slot: [0.02, 0.27, 0.98, 0.99], over: 0.2, side: 32, front: 16, four: [[-2.2, 4.3], [1.5, 4.2], [3.1, -4.5], [5.7, -5.9]], stops: [{ at: [0.9, 1, -1.3], w: 17, h: 8.3, yaw: -20, pitch: 25, lit: [4.7, -1, 12] }, { at: [0.8, 1.35, -1.5], w: 19, h: 9.6, yaw: -19, pitch: 24, lit: [3.2, -2, 13], reach: [11, 10] }, { at: [1.2, 2, -2.2], w: 29.5, h: 14.3, yaw: -17, pitch: 34, lit: [4.8, -6.4, 25], reach: [31, 22] }] },
  tall: { size: [390, 844], slot: [0, 0.33, 1, 0.86], over: 0, side: 22, front: 23, four: [[-4.9, 4.2], [-4.9, 6.4], [2.6, -5], [5, -5.6]], stops: [{ at: [-0.68, 1, -1], w: 12.4, h: 11, yaw: -38, pitch: 30, lit: [3.7, -0.5, 11.5] }, { at: [0.6, 1, -1], w: 13.4, h: 12, yaw: -38, pitch: 31, lit: [2.2, -2.4, 13.2], reach: [9, 13] }, { at: [0.8, 0.8, -1.6], w: 22, h: 15, yaw: -38, pitch: 36, lit: [1.3, -4.3, 22.6], reach: [18, 25] }] } };

/** a flat shape with every corner cut round by r */
const soft = (pts, r) => { const s = new THREE.Shape(), n = pts.length; pts.forEach((p, i) => { const to = (q) => p.clone().add(q.clone().sub(p).setLength(r)), a = to(pts[(i + n - 1) % n]), b = to(pts[(i + 1) % n]); i ? s.lineTo(a.x, a.y) : s.moveTo(a.x, a.y); s.quadraticCurveTo(p.x, p.y, b.x, b.y); }); s.closePath(); return s; };
/** how far a rolling ball has come, u = 0 to 1: speeds up until a, then slows down evenly */
const roll = (u, a = 0) => (u <= 0 ? 0 : u >= 1 ? 1 : u < a ? (u * u) / a : 1 - ((1 - u) * (1 - u)) / (1 - a));
/** moves o.s to its goal on a spring: f = swings a second, z = damping */
const pull = (o, goal, f, z, d) => { const w = 2 * PI * f; o.v += ((goal - o.s) * w * w - 2 * z * w * o.v) * d; o.s += o.v * d; };
/** a small hop on the spot, t seconds after it began; long = seconds in the air. Gives the height of the ball's middle and its squash */
const hop = (t, long) => { const p = v3(0, BALL, 0), h = hopAt([{ t: -9, p, hold: 0.16 }, { t: 0.16 + long, p }], t); return [h.p.y, h.y]; };

export class Ruler extends Stage {
  constructor(gfx) { super(gfx, COL.blue); this.soft = 0.12; this.buildRuler(); this.buildWords(); this.dot = ball(gfx); this.scene.add(this.dot); this.buildCrowd(); this.clear(0); }

  buildRuler() {
    const s = new THREE.Shape(), r = 0.12, e = HALF - r; // its end, seen from the start of the ruler: a groove for the dot, then a slope down to the edge with the marks
    s.moveTo(-e, 0); s.lineTo(e, 0); s.quadraticCurveTo(HALF, 0, HALF, r); s.lineTo(HALF, TOP - r); s.quadraticCurveTo(HALF, TOP, e, TOP); s.lineTo(HALF - 0.26, TOP); s.quadraticCurveTo(-LANE, TOP - 0.22, HALF - 1.18, TOP); s.lineTo(-BROW, TOP);
    s.lineTo(-e, LIP); s.quadraticCurveTo(-HALF, LIP, -HALF, LIP - r); s.lineTo(-HALF, r); s.quadraticCurveTo(-HALF, 0, -e, 0);
    const body = plate(s, LONG, 0.05, 6); body.rotateY(PI / 2); body.translate(START, 0, 0); const p = body.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) uv[i * 2 + 1] = (p.getZ(i) - p.getY(i) + 3) / 5; body.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); // straight grain along its whole length
    // the print: every mark and every digit is a small patch of one sheet, laid on the slope. t runs up the slope from the front edge
    const wide = [], sheet = print(1, 0.5, 1024, (q) => { q.fillStyle = COL.ink; q.textAlign = "center"; q.font = '700 300px "Instrument Sans"'; for (let i = 0; i < 10; i++) { wide.push(q.measureText(i).width); q.fillText(i, ((i % 5) + 0.5) * 204, i < 5 ? 236 : 492); } q.fillRect(0, 0, 4, 4); });
    const P = [], N = [], T = [], run = Math.hypot(HALF - BROW, TOP - LIP), dz = (BROW - HALF) / run, dy = (TOP - LIP) / run, em = 1.5 / 300;
    const patch = (x0, x1, t0, t1, u0, u1, v0, v1) => { for (const [x, t, u, v] of [[x0, t0, u0, v0], [x1, t0, u1, v0], [x1, t1, u1, v1], [x0, t0, u0, v0], [x1, t1, u1, v1], [x0, t1, u0, v1]]) { P.push(x, LIP + dy * t + 0.006, HALF + dz * t); N.push(0, -dz, dy); T.push(u / 1024, 1 - v / 512); } };
    for (let i = 0; i <= (LONG - 3) / UNIT; i++) {
      const x = ZERO + i * UNIT, str = String(i); for (let k = 0; k < 10; k++) { const [w, l] = k === 0 ? [0.042, 1.12] : k === 5 ? [0.034, 0.82] : [0.028, 0.52], a = x + (k * UNIT) / 10; patch(a - w, a + w, 0.12, 0.12 + l, 1.5, 1.5, 1.5, 1.5); }
      let a = x - ([...str].reduce((q, c) => q + wide[c], 0) * em) / 2; for (const c of str) { const w = wide[c], u = ((c % 5) + 0.5) * 204, v = c < 5 ? 0 : 256; patch(a, a + w * em, 1.36, 2.56, u - w / 2, u + w / 2, v + 248, v + 8); a += w * em; }
    }
    const g = new THREE.BufferGeometry(); [["position", P, 3], ["normal", N, 3], ["uv", T, 2]].forEach(([k, a, n]) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)));
    const ink = mesh(g, paint("#ffffff", 0.6, { mat: { map: sheet, blending: THREE.CustomBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 } })); ink.renderOrder = 1; ink.castShadow = false; this.noSky.push(ink); // see-through, but drawn with the solid things: before the dot when that grows over everything
    this.ruler = new THREE.Group(); this.ruler.add(mesh(body, paint("#ffffff", 0.55, { mat: { map: leaves(1, 5, 100, 7, COL.gold) } })), ink); this.scene.add(this.ruler);
  }

  buildWords() {
    const card = paint(COL.card, 0.62), floor = paint(COL.blue, 0.9);
    this.words = STOPS.map(({ say, em, back, x }) => { // each word stands on a step of the floor, right behind the ruler. The step is cut out where the tail of the y hangs down. The letters are cut at the size of the headline's, so those in both are made once
      const k = em / 2.7, w = word(say, { em: 2.7, mat: card, align: 1, track: 0.035 }), r = x - 0.3, l = r - w.w * k, h = em * 0.275, t = em * 0.07, z = -HALF - back - t, zf = z + t + 0.26, zb = z - t - 0.8, y = w.L.find((q) => q.c === "y"), a = l - 0.3, b = r + 0.35, c = y ? r + (y.x - y.w / 2) * k - 0.1 : b, zc = z - t - 0.06;
      const s = plate(soft(y ? poly(a, -zf, c, -zf, c, -zc, b, -zc, b, -zb, a, -zb) : poly(a, -zf, b, -zf, b, -zb, a, -zb), 0.26), h, 0.09, 5); s.rotateX(-PI / 2); s.translate(0, -h, 0); w.g.position.set(r, 0, z); w.g.scale.setScalar(k);
      const g = new THREE.Group(); g.add(mesh(s, floor), w.g); this.scene.add(g); w.L.forEach((q) => Object.assign(q, { s: 0, v: 0, wx: r + q.x * k })); return { g, L: w.L, l, r, h, z, zb, em, mid: (l + x) / 2, up: { s: 0, v: 0 } };
    });
  }

  /* ---------- the crowd ---------- */
  buildCrowd() {
    const mat = ball(this.gfx, "#ffffff").material; mat.emissive.set(0); this.round = [[36, 24], [20, 14]].map(([a, b]) => new THREE.SphereGeometry(BALL, a, b)); this.balls = new THREE.InstancedMesh(this.round[0], mat, STOPS[2].n); this.balls.castShadow = this.balls.receiveShadow = true; this.balls.frustumCulled = false; this.scene.add(this.balls);
    const gfx = this.gfx; this.plans = {}; for (const k in VIEWS) { const [W, H] = VIEWS[k].size; this.gfx = { W, H }; this.plans[k] = this.plan(VIEWS[k]); } this.gfx = gfx;
    this.B = this.plans.wide.map(() => ({ x: 0, z: 0, vx: 0, vz: 0, kx: 0, kz: 0, hide: true, hop: null, long: 0 }));
  }
  /** who sits where. b: the stop where a ball joins in, q: its seat at every stop from there on, a: where it comes from, seen from its first stop, c: its colour */
  plan(V) {
    const all = [], far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    STOPS.forEach((S, i) => {
      const free = i ? this.seats(i, V) : V.four.map(([x, z]) => [S.x + x, z]), side = (k) => free.filter((q) => q[1] * k > 0).sort((a, b) => (k < 0 ? a[0] - b[0] : a[1] - b[1]));
      // whoever is there already moves on to the nearest free seat on the same side of the ruler
      for (const o of all) { const [x, z] = o.q[i - 1], d = free.map((q) => (q[1] * z > 0 ? far(q, [x + GAP, z]) : 99)); o.q[i] = free.splice(d.indexOf(Math.min(...d)), 1)[0]; }
      // the new ones roll in: behind the ruler from the right, those with the farthest seats first; in front of it from the front
      for (const k of [-1, 1]) side(k).forEach((q, j, row) => {
        const r = hash(j * 3 + i), back = k < 0, a = back ? [V.side + r * 9, -4.9 - hash(j * 3 + 1) * 5] : [q[0] - S.x + (q[0] - this.words[i].mid) * 0.3, q[1] + V.front + r * 4], o = { b: i, q: [], a, back, wait: (j / row.length) * [0.4, 0.5, 1.2][i] + r * 0.25 + 0.35, dur: 0.9 + far([S.x + a[0], a[1]], q) * 0.03, lag: r * 0.25 };
        o.q[i] = q; all.push(o);
      });
    });
    all.forEach((o, i) => { // neighbours get different colours, at every stop
      const d = TONES.map(() => 99); for (const p of all.slice(0, i)) p.q.forEach((q, j) => { if (o.q[j]) d[p.c] = Math.min(d[p.c], far(q, o.q[j])); });
      const w = d.map((m, k) => m * (0.7 + 0.6 * hash(i * 5 + k))); o.c = i < 4 ? i : w.indexOf(Math.max(...w));
    });
    return all;
  }
  /** seats around stop i: evenly apart, looser toward the rim, clear of the ruler, the word, the dot and the page's text */
  seats(i, V) {
    this.look(this.view(i, V, V.slot)); const w = this.words[i], [W, H] = V.size, C = this.cam, M = new THREE.Matrix4().multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse).elements, F = (C.projectionMatrix.elements[5] * H) / 2, S = V.stops[i], p = (S.pitch * PI) / 180;
    const see = (x, y, z) => { const q = M[3] * x + M[7] * y + M[11] * z + M[15]; return [(0.5 + (M[0] * x + M[4] * y + M[8] * z + M[12]) / q / 2) * W, (0.5 - (M[1] * x + M[5] * y + M[9] * z + M[13]) / q / 2) * H, F / q]; }; // pixel x, y, pixels per unit
    const y = w.h + w.em * 0.74, line = [[w.l, 0], [w.r, 0], [w.r, w.h + w.em * 0.5], [lerp(w.l, w.r, 0.62), y], [w.l, y]].map(([x, y]) => see(x, y, w.z)), dot = see(STOPS[i].x, ROLL, LANE), clear = HALF + (BALL * (1 + Math.cos(p))) / Math.sin(p) + 0.1; // nearer to the ruler than `clear`, a ball would hide it or be hidden by it
    const near = (x, y) => { let d = 1e9, inside = true; line.forEach((a, j) => { const b = line[(j + 1) % 5], ux = b[0] - a[0], uy = b[1] - a[1], k = clamp(((x - a[0]) * ux + (y - a[1]) * uy) / (ux * ux + uy * uy)); d = Math.min(d, (a[0] + ux * k - x) ** 2 + (a[1] + uy * k - y) ** 2); if (ux * (y - a[1]) - uy * (x - a[0]) >= 0) inside = false; }); return inside ? 0 : Math.sqrt(d); };
    const rim = (u, a) => a + 0.02 * Math.sin(u / 118 - 0.8) + 0.015 * Math.sin(u / 43 + 2), free = (x, z) => {
      if (Math.abs(z) < clear || (z < 0 && z > w.zb - 1 && x > w.l - 2.1 && x < w.r + 2)) return false;
      const [px, py, k] = see(x, BALL, z), r = BALL * k; if (i > 1 ? px + r < -W * rim(py, V.over) || px - r > W * (1 + rim(py + 400, V.over)) || py - r < H * rim(px, 0.35) || py - r > H * V.slot[3] : px < r * 1.5 || px > W - r * 1.5 || py - r < H * V.slot[1] || py + r > H * V.slot[3]) return false; // the big crowd runs off the screen and ends in an uneven rim
      return (z > 0 || near(px, py) > 1.25 * k) && Math.hypot(px - dot[0], py - dot[1]) > 1.8 * k;
    };
    // throw far too many, then keep taking away the one that is most crowded. Two that stand one behind the other look closer than they are, so depth (v) counts less
    const o = [], n = STOPS[i].n, [rx, rz] = S.reach, cy = Math.cos((S.yaw * PI) / 180), sy = Math.sin((S.yaw * PI) / 180), push = (a, b) => { const u = a.u - b.u, v = a.v - b.v, q = (a.wide * b.wide) / (u * u + v * v), p = q * q; return p * p; };
    for (let c = i * 900 + 3200; o.length < n * 3 + 60; c += 2) { const e = Math.sqrt(hash(c)), a = hash(c + 1) * 2 * PI, x = w.mid + 1 + rx * e * Math.cos(a), z = rz * e * Math.sin(a) - 2; if (free(x, z)) o.push({ x, z, u: x * cy - z * sy, v: (x * sy + z * cy) * 0.6708, wide: 1 + 0.3 * e * e, full: 0 }); }
    o.forEach((a, j) => { for (let k = 0; k < j; k++) { const p = push(a, o[k]); a.full += p; o[k].full += p; } });
    while (o.length > n) { let m = 0; o.forEach((a, j) => { if (a.full > o[m].full) m = j; }); const [b] = o.splice(m, 1); for (const a of o) a.full -= push(a, b); }
    return o.map((a) => [a.x, a.z]);
  }

  /* ---------- the story ---------- */
  /** everything is away; next time it starts at stop n */
  clear(n) {
    this.n = n; this.out = true; this.on = false; this.slide = n === 0; this.R = { s: 0, v: 0 }; this.d = { s: -99, v: 17, p: -99, w: 17, hop: null, long: 0.4 }; this.cx = STOPS[n].x; this.cv = 0; this.rest = 0; this.met = false;
    for (const w of this.words) { w.up = { s: 0, v: 0 }; for (const l of w.L) l.s = l.v = 0; }
    const all = Object.values(this.plans).flat(); this.come = STOPS.map((_, i) => ({ t: 0, r: 0, end: Math.max(...all.filter((o) => o.b === i).map((o) => o.wait + o.dur)) })); this.leg = [1, 2].map((i) => ({ t: i <= n ? 2.3 : 0, r: 0, end: 2.3 }));
  }
  gone() { return this.out; }
  get V() { return VIEWS[this.portrait ? "tall" : "wide"]; }
  /** where a line along the ruler, at height y and depth z, leaves the screen on the left (k = 1) or on the right (k = -1) */
  edge(k, y, z) { const C = this.cam, e = new THREE.Matrix4().multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse).elements; return -((e[4] + k * e[7]) * y + (e[8] + k * e[11]) * z + e[12] + k * e[15]) / (e[0] + k * e[3]); }

  step(dt) {
    const n = Math.min(2, Math.floor(this.beat + 1e-6)), on = n >= 0;
    if (on && this.out) { this.clear(n); this.out = false; this.frame(0); this.d.s = this.d.p = this.edge(1, ROLL, LANE) - 2; }
    if (on && !this.on) this.low = this.cx; // the camera waits for the dot
    if (on) this.n = n; else if (this.on) { this.n = Math.round(clamp((this.cx - STOPS[0].x) / GAP, 0, 2)); if (this.R.s > 0.9) this.slide = this.n === 0; } // put away: at the nearest stop
    this.on = on; this.t += dt; if (!this.out) { const x = this.edge(1, ROLL, LANE) - 1.8, k = Math.max(1, Math.ceil(dt / 0.008)); for (let i = 0; i < k; i++) this.move(dt / k, x); }
    this.frame(); this.pose(dt); this.crowd(dt); this.grow(this.dot, this.dot.position.clone());
  }

  /** left: from there on the dot is off the screen */
  move(d, left) {
    const { d: D, R, n, on } = this, S = STOPS[n], away = D.s < left;
    // the dot: a driver that speeds up and brakes in time, and the ball behind it on a spring, so it rolls a little past its mark and back
    if (on ? R.s > 0.6 || !away : !away) {
      const goal = on ? S.x : S.x - 60, a = on ? 36 : 70, e = goal - D.p, m = Math.abs(e), q = a / 180, top = on && D.p < START + 5 ? 17 : 45, want = Math.sign(e) * Math.min(top, m < q ? m * 13.4 : Math.sqrt(2 * a * (m - q / 2)));
      D.w += clamp(want - D.w, -a * 1.3 * d, a * 1.3 * d); D.p += D.w * d; D.v += ((D.p - D.s) * 76 + 9.6 * (D.w - D.v)) * d; D.s += D.v * d;
    }
    // the ruler leaves as soon as the dot is off it, or off the screen
    const leave = !on && (away || (this.slide && D.s < START - 2.5)); pull(R, leave ? 0 : 1, 1.5, leave ? 1 : 0.84, d); if (leave) R.s = Math.max(0, R.s - 1.2 * d);
    // the camera follows the driver, softly
    this.low = D.p > S.x - 1 ? STOPS[0].x : Math.min(this.low, S.x); const c = clamp(on ? D.p + D.w * 0.09 : S.x, this.low, STOPS[2].x); this.cv = clamp(this.cv + ((c - this.cx) * 121 - 22 * this.cv) * d, -60, 60); this.cx += this.cv * d;
    // a step rises, then its letters stand up one by one as the dot passes. They fold when it comes back, and when the camera has reached the next stop
    this.words.forEach((w, i) => { const near = i === n || this.cx < STOPS[i].x + GAP - 2; let any = false; for (const l of w.L) { pull(l, near && D.s > l.wx - 0.6 ? 1 : 0, 2.5, 0.74, d); if (l.s > 0.04) any = true; } pull(w.up, any || (on && near && D.s > w.l - 5) ? 1 : 0, 2.2, 0.86, d); });
    // the clocks of the crowd: coming in at a stop, travelling on to the next
    const run = (c, to) => { c.r += (to - c.r) * Math.min(1, d * 14); c.t += c.r * d; if (c.t <= 0 || c.t >= c.end) { c.t = clamp(c.t, 0, c.end); c.r = 0; } };
    this.come.forEach((c, i) => run(c, !on ? -c.end / 1.25 : i <= n ? 1 : -2)); this.leg.forEach((c, i) => run(c, (i < n ? 1 : -1) * (on ? 1 : 2.5)));
    if (!on && away && R.s < 0.01 && this.words.every((w) => w.up.s < 0.01) && this.B.every((b) => b.hide)) this.clear(0);
  }

  view(i, V, slot) { const S = V.stops[i]; return this.shot({ ...S, fov: 26, c: [this.words[i].mid + S.at[0], S.at[1], S.at[2]] }, slot); }
  frame(o = 1 - this.R.s) { // o: how far the ruler is still away
    const V = this.V, k = clamp((this.cx - STOPS[0].x) / GAP, 0, 2), i = Math.min(1, Math.floor(k)), f = k - i, s = this.mix(this.view(i, V, this.slot), this.view(i + 1, V, this.slot), f), m = Math.sin(PI * f), [x, z, span] = V.stops[i].lit.map((q, j) => lerp(q, V.stops[i + 1].lit[j], f));
    s.d *= (1 - 0.14 * m) * (1 - 0.1 * o); s.pitch -= 5 * m; s.yaw -= 7 * m + 7 * o; // lower and closer on the way
    this.focus.set(lerp(this.words[i].mid, this.words[i + 1].mid, f) + x, 0, z); this.span = span; this.look(s);
  }

  pose(dt) {
    const { d: D, R, dot } = this, o = 1 - R.s; this.ruler.visible = !this.out && R.s > 0.002; this.ruler.position.set(this.slide ? o * 30 : 0, this.slide ? 0 : -o * 1.1, 0);
    // left of the ruler's start the dot hops along the floor, one hop every 5.4 units, the last one up onto the ruler
    const X = START + 1, u = this.slide ? (X - D.s) / 5.4 : 0, f = u % 1; let y = u <= 0 ? ROLL - (this.slide ? 0 : o * 1.1) : lerp(u < 1 ? ROLL : BALL, BALL, f) + 5 * f * (1 - f), s = u > 0 ? 1.06 : 1; if (u <= 0 && this.slide) { s = 1 - 0.24 * Math.sin(PI * clamp((D.s - X) / 1.6)); y -= BALL * (1 - s); }
    if (D.hop !== null) { const h = hop((D.hop += dt), D.long); y += h[0] - BALL; s = h[1]; if (D.hop > 1.2) D.hop = null; }
    dot.visible = !this.out; dot.position.set(D.s, y, LANE); dot.squash(s);
    for (const w of this.words) { w.g.visible = w.up.s > 0.004; w.g.position.y = w.h - (1 - w.up.s) * (w.h + 0.12); for (const l of w.L) { l.piv.visible = l.s > 0.02; l.piv.rotation.x = -(PI / 2) * (1 - Math.max(0, l.s)); l.piv.position.y = -0.5 * (1 - clamp(l.s * 5)); } }
  }

  crowd(dt) {
    const { B, come, leg, words, n, balls } = this, tall = this.portrait, plan = this.plans[tall ? "tall" : "wide"], snap = this.tall !== tall, d = Math.min(dt, 0.033), P = this.floorAt(), M = balls.instanceMatrix.array, right = this.edge(-1, BALL, 0), slant = this.edge(-1, BALL, 1) - right;
    if (snap) { this.tall = tall; const c = new THREE.Color(); plan.forEach((o, i) => balls.setColorAt(i, c.set(TONES[o.c]))); balls.instanceColor.needsUpdate = true; }
    if (this.on && come[n].t >= come[n].end) { // everybody is here: the dot hops, once, and the crowd answers; then now and then one of them hops
      this.rest += dt; if (n === 2 && !this.met && this.rest > 0.3) { this.met = true; this.d.hop = 0; this.ripple(this.d.s, LANE, 40, 0.6, 0.5); }
      if (this.rest > 2.6) { const b = B[Math.floor(hash(this.t * 7) * balls.count)]; if (b.hop === null) { b.hop = 0; b.long = 0.28; this.rest = 0; } }
    } else { this.rest = 0; if (n < 2) this.met = false; }
    B.forEach((b, i) => { // where everybody should be now; the balls follow on a spring
      const o = plan[i], e = 1 - roll((come[o.b].t - o.wait) / o.dur); let [x, z] = o.q[o.b], X = STOPS[o.b].x, far = e;
      for (let k = o.b; k < 2; k++) { const g = roll((leg[k].t - o.lag) / 2, 0.42), a = o.q[k], c = o.q[k + 1]; x += (c[0] - a[0]) * g; z += (c[1] - a[1]) * g; X += GAP * g; far = Math.max(far, 4 * g * (1 - g)); }
      x = lerp(x, o.back ? Math.max(X + o.a[0], right + slant * o.a[1] + 3) : X + o.a[0], e); z = lerp(z, o.a[1], e); // nobody waits in view
      if (o.back) for (const w of words) { const s = 1 + 4 * far, k = smooth(w.l - 1 - s, w.l - 1, x) * (1 - smooth(w.r + 0.9, w.r + 0.9 + s, x)); if (k > 0) z = lerp(z, Math.min(z, w.zb - 0.8), k); } // round the back of the words, in a wide bend
      const off = e >= 1 && (snap || b.hide || Math.hypot(x - b.x, z - b.z) < 1), jump = snap || off || b.hide; b.hide = off; if (jump) { b.x = x; b.z = z; b.vx = b.vz = 0; b.hop = null; } else if (dt > 0) {
        let to = z; if (o.back) for (const w of words) if (Math.max(x, b.x) > w.l - 1 && Math.min(x, b.x) < w.r + 0.9) to = Math.min(to, w.zb - 0.8); // still behind a word: stay there until it is passed
        b.vx += (clamp(x - b.x, -1.5, 1.5) * 90 + 12 * ((x - b.kx) / dt - b.vx)) * d; b.vz += (clamp(to - b.z, -1.5, 1.5) * 90 + 12 * ((z - b.kz) / dt - b.vz)) * d; // clamped: whoever was held up catches up without rushing
        if (P) { const px = b.x - P.x, pz = b.z - P.z, q = Math.hypot(px, pz) || 1e-3; if (q < 1.8) { const f = ((1 - q / 1.8) * 190 * d) / q; b.vx += px * f; b.vz += pz * f; } }
        b.x += b.vx * d; b.z += b.vz * d;
      }
      b.kx = x; b.kz = z;
    });
    const N = (balls.count = B.findLastIndex((b) => !b.hide) + 1); balls.geometry = this.round[N > 20 ? 1 : 0]; // the big crowd is seen from farther away: lighter balls do
    for (let i = 0; i < N; i++) if (!B[i].hide) for (let j = i + 1; j < N; j++) { // they bump into each other
      const a = B[i], b = B[j], x = b.x - a.x, z = b.z - a.z, D = 2 * BALL; if (b.hide || x > D || x < -D || z > D || z < -D) continue; const q = Math.hypot(x, z) || 1e-3, o = (D - q) / 2; if (o <= 0) continue;
      const nx = x / q, nz = z / q, r = Math.max(0, (a.vx - b.vx) * nx + (a.vz - b.vz) * nz) * 0.85; a.x -= nx * o; a.z -= nz * o; b.x += nx * o; b.z += nz * o; a.vx -= nx * r; a.vz -= nz * r; b.vx += nx * r; b.vz += nz * r;
    }
    for (let i = 0; i < N; i++) {
      const b = B[i], j = i * 16; if (!plan[i].back) b.z = Math.max(b.z, HALF + 0.48); else { // never into the ruler or a step
        b.z = Math.min(b.z, -HALF - 0.48); for (const w of words) { const l = b.x - w.l + 0.9, r = w.r + 0.8 - b.x, q = b.z - w.zb + 0.45; if (w.up.s > 0.1 && l > 0 && r > 0 && q > 0) { if (q < l && q < r) b.z -= q; else b.x += l < r ? -l : r; } } }
      let y = BALL, s = 1; if (b.hop !== null) { if ((b.hop += dt) > 0) [y, s] = hop(b.hop, b.long); if (b.hop > 1.2) b.hop = null; }
      M.fill(0, j, j + 16); if (!b.hide) { M[j] = M[j + 10] = 1 / Math.sqrt(s); M[j + 5] = s; } M[j + 12] = b.x; M[j + 13] = y; M[j + 14] = b.z; M[j + 15] = 1;
    }
    balls.instanceMatrix.needsUpdate = true; this.gfx.r.info.render.frame++; // three sends the balls once per frame number; without a new one the sky pass, drawn first, still sees where they were a frame ago
  }
  /** a ripple of small hops through the crowd, from (x, z) out to `far` */
  ripple(x, z, far, high, wait = 0) { this.B.forEach((b, i) => { const q = Math.hypot(b.x - x, b.z - z); if (!b.hide && b.hop === null && q < far) { b.hop = -q / 16 - wait; b.long = 0.338 * Math.sqrt(high * (1 - (0.6 * q) / far)); } }); }
  floorAt() { return this.ptr && this.on && this.dive <= 0 ? this.at(this.ptr.x, this.ptr.y, v3(0, BALL, 0), v3(0, 1, 0)) : null; }
  poke() { const P = this.floorAt(), D = this.d; if (!P) return; this.ripple(P.x, P.z, 6, 0.6); if (D.hop === null && Math.hypot(P.x - D.s, P.z - LANE) < 3) D.hop = 0; }
}
