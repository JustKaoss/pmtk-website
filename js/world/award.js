/* =========================================================================
   PMTK 3D — thank you. A certificate swings up on its easel, a rosette opens
   on it pleat by pleat, its tails unroll, and the dot hops in from the left
   to be its centre. A tap turns the rosette by one pleat.
   ========================================================================= */
import { THREE, PI, Stage, COL, BALL, ball, clamp, lerp, smooth, settle, spring, knock, v3, paint } from "./gl.js?v=20261222";
import { shape, circle, poly, plate, slab, mesh, merge, print } from "./shapes.js?v=20261222";
import { hopAt } from "./hops.js?v=20261222";

const W = 7.5, H = 5.2, T = 0.24, UP = 1.15, LEG = 0.28; // the card, and how high above the floor the ledge holds it
const TURN = -0.28, LEAN = 0.17, HINGE = 5.7, REAR = 0.21; // the easel: turned to the headline, leaning back; its rear leg stands out from a hinge
const ROSE = [2.66, 1.68], N = 24, R0 = 0.5, R1 = 1.4, STEP = (2 * PI) / N; // the rosette's place on the card, its pleats, inner and outer radius
const TAIL = 2.1, WIDE = 0.78, ROLL = 0.07; // the tails: length, width, and how tightly they are rolled up at first
const OPEN = 0.76, DOWN = 1.19, LAND = 2.08, END = 3.8; // when the rosette opens, the tails drop, the dot lands, everything is still

/** Cloth with thickness and soft edges: many sheets, one mesh. A sheet is a grid, u along and v across.
    put(k, f) lays out sheet k: f(u, v, p) sets p, the point halfway through the cloth. */
class Cloth extends THREE.Mesh {
  constructor(sheets, thick, mat) {
    const ix = [], quad = (a, b, c, d) => ix.push(a, b, c, a, c, d); let n = 0;
    const s = sheets.map(([U, V]) => {
      const nu = U.length, nv = V.length, m = nu * nv, a = n, F = (i, j) => a + i * nv + j, B = (i, j) => F(i, j) + m, I = nu - 1, J = nv - 1;
      for (let i = 0; i < I; i++) { for (let j = 0; j < J; j++) { quad(F(i, j), F(i + 1, j), F(i + 1, j + 1), F(i, j + 1)); quad(B(i, j), B(i, j + 1), B(i + 1, j + 1), B(i + 1, j)); } quad(F(i, 0), B(i, 0), B(i + 1, 0), F(i + 1, 0)); quad(F(i + 1, J), B(i + 1, J), B(i, J), F(i, J)); }
      for (let j = 0; j < J; j++) { quad(F(0, j), F(0, j + 1), B(0, j + 1), B(0, j)); quad(F(I, j + 1), F(I, j), B(I, j), B(I, j + 1)); }
      n += 2 * m; return { a, U, V, P: new Float32Array(m * 3) };
    });
    const g = new THREE.BufferGeometry(); for (const k of ["position", "normal"]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setIndex(ix);
    super(g, mat); this.s = s; this.h = thick / 2; this.p = v3(); this.castShadow = this.receiveShadow = true; this.frustumCulled = false;
  }
  put(k, f) {
    const { a, U, V, P } = this.s[k], { h, p } = this, nu = U.length, nv = V.length, m = nu * nv, X = this.geometry.attributes.position, Y = this.geometry.attributes.normal;
    for (let i = 0, o = 0; i < nu; i++) for (let j = 0; j < nv; j++, o += 3) { f(U[i], V[j], p); P[o] = p.x; P[o + 1] = p.y; P[o + 2] = p.z; }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const o = (i * nv + j) * 3, a1 = (Math.min(i + 1, nu - 1) * nv + j) * 3, a0 = (Math.max(i - 1, 0) * nv + j) * 3, b1 = (i * nv + Math.min(j + 1, nv - 1)) * 3, b0 = (i * nv + Math.max(j - 1, 0)) * 3;
      let ux = P[a1] - P[a0], uy = P[a1 + 1] - P[a0 + 1], uz = P[a1 + 2] - P[a0 + 2], vx = P[b1] - P[b0], vy = P[b1 + 1] - P[b0 + 1], vz = P[b1 + 2] - P[b0 + 2]; const lu = Math.hypot(ux, uy, uz) || 1, lv = Math.hypot(vx, vy, vz) || 1; ux /= lu; uy /= lu; uz /= lu; vx /= lv; vy /= lv; vz /= lv;
      let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
      const e = i === 0 ? -1 : i === nu - 1 ? 1 : 0, w = j === 0 ? -1 : j === nv - 1 ? 1 : 0, ox = ux * e + vx * w, oy = uy * e + vy * w, oz = uz * e + vz * w, q = Math.hypot(x + ox, y + oy, z + oz) || 1, k0 = a + i * nv + j, k1 = k0 + m; // at the rim the light turns with the edge
      X.setXYZ(k0, P[o] + x * h, P[o + 1] + y * h, P[o + 2] + z * h); Y.setXYZ(k0, (x + ox) / q, (y + oy) / q, (z + oz) / q);
      X.setXYZ(k1, P[o] - x * h, P[o + 1] - y * h, P[o + 2] - z * h); Y.setXYZ(k1, (ox - x) / q, (oy - y) / q, (oz - z) / q);
    }
    X.needsUpdate = Y.needsUpdate = true;
  }
}

// one stroke of the pen: a chain of curves, x y from the start of the line
const SIGN = [0.02, -0.34, 0.3, -0.5, 0.74, -1.12, 0.62, -1.18, 0.44, -1.24, 0.14, 0.1, 0.3, 0.12, 0.5, 0.14, 0.62, -0.5, 0.74, -0.48, 0.84, -0.46, 0.66, -0.02, 0.8, -0.02, 0.92, -0.02, 0.98, -0.3, 1.08, -0.28, 1.16, -0.26, 1.06, -0.02, 1.2, -0.04, 1.36, -0.06, 1.36, -0.2, 1.5, -0.18, 1.62, -0.16, 1.7, -0.06, 1.9, -0.12, 2.2, -0.2, 2.4, -0.36, 2.66, -0.42];
/** the printed face */
const face = () => print(W, H, 1020 / W, (q, w) => {
  const u = w / W, ink = "27,35,64"; q.fillStyle = COL.card; q.fillRect(0, 0, w, w); q.strokeStyle = q.fillStyle = COL.ink;
  const rule = (m, r, lw) => { q.lineWidth = lw * u; q.beginPath(); for (const [x, y, a] of [[W - m, m, PI], [W - m, H - m, -PI / 2], [m, H - m, 0], [m, m, PI / 2]]) q.arc(x * u, y * u, r * u, a, a - PI / 2, true); q.closePath(); q.stroke(); }; // a border with scooped corners
  rule(0.34, 0.3, 0.034); rule(0.45, 0.3, 0.012);
  q.font = `500 ${1.32 * u}px Fraunces`; q.letterSpacing = `${-0.035 * 1.32 * u}px`; q.fillText("Thank you.", 0.86 * u, 1.9 * u);
  q.fillStyle = `rgba(${ink},.26)`; for (const [y, l] of [[2.52, 3.95], [2.85, 3.1], [4.38, 2.75]]) q.fillRect(0.94 * u, y * u, l * u, 0.018 * u);
  // the signature: a pen that presses on its way down and hardly touches the paper on its way up
  q.strokeStyle = COL.blue; q.lineCap = "round"; let lw = 0.012, x = SIGN[0], y = SIGN[1]; const n = (SIGN.length - 2) / 6;
  for (let i = 1; i <= n * 40; i++) {
    const k = Math.min(n - 1, Math.floor(i / 40)), t = i / 40 - k, m = 1 - t, at = (o) => m * m * m * SIGN[k * 6 + o] + 3 * m * m * t * SIGN[k * 6 + o + 2] + 3 * m * t * t * SIGN[k * 6 + o + 4] + t * t * t * SIGN[k * 6 + o + 6], X = at(0), Y = at(1);
    lw += (0.013 + 0.032 * clamp((0.8 * (Y - y)) / (Math.hypot(X - x, Y - y) || 1) + 0.25) - lw) * 0.14; q.lineWidth = lw * u * Math.min(1, 0.3 + (n * 40 - i) / 50); q.beginPath(); q.moveTo((1.02 + x) * u, (4.25 + y) * u); q.lineTo((1.02 + X) * u, (4.25 + Y) * u); q.stroke(); x = X; y = Y;
  }
});

export class Award extends Stage {
  constructor(gfx) {
    super(gfx, COL.purple); this.span = 8; this.focus.set(0.4, 0, -0.4); this.c = 0; this.turn = this.spin = 0; this.tap = 9;
    const wood = paint(COL.tan, 0.8), cream = paint(COL.card, 0.9); this.a = new THREE.Group(); this.f = new THREE.Group(); this.a.add(this.f); this.scene.add(this.a);
    // the easel: two legs, a ledge with a lip, a rear leg on a hinge
    const leg = (s) => plate(shape(s > 0 ? poly(1.34, 0, 1.7, 0, 0.62, 6.1, 0.26, 6.1) : poly(-1.7, 0, -1.34, 0, -0.26, 6.1, -0.62, 6.1)), LEG, 0.04).applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0, 0, 0, -Math.tan(LEAN))); // the feet are cut level with the floor
    const ledge = plate(shape(poly(0, 0, -0.6, 0, -0.6, 0.36, -0.49, 0.36, -0.49, 0.22, 0, 0.22)), 3.05, 0.03); ledge.rotateY(PI / 2); ledge.translate(-1.55, UP - 0.22, LEG - 0.02);
    const long = (HINGE * Math.cos(LEAN)) / Math.cos(REAR); this.rear = mesh(slab(0.34, long, LEG, 0.05, 0.04).translate(0, -long / 2, -LEG), wood); this.rear.position.y = HINGE; this.f.add(mesh(merge([leg(1), leg(-1), ledge]), wood), this.rear);
    // the card
    const g = slab(W, H, T, 0.07, 0.03), P = g.attributes.position, uv = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) { uv[i * 2] = P.getX(i) / W + 0.5; uv[i * 2 + 1] = P.getY(i) / H + 0.5; } g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    this.card = mesh(g, paint("#ffffff", 0.9, { mat: { map: face() } })); this.card.position.z = LEG + 0.01; this.f.add(this.card);
    // the rosette: pleats and tails are one piece of cloth; on top a disc, with a hole the dot sits in
    this.rose = new THREE.Group(); this.rose.position.set(ROSE[0], ROSE[1] - H / 2, T); this.card.add(this.rose);
    const U = [0, 0.4, 0.75, 0.9, 0.97, 1], V = [0, 0.012, 0.05, 0.11, 0.2, 0.34, 0.5, 0.66, 0.8, 0.89, 0.95, 0.988, 1], long2 = [Array.from({ length: 45 }, (_, i) => i / 44), [0, 0.07, 0.5, 0.93, 1]];
    this.cloth = new Cloth([...Array(N).fill([U, V]), long2, long2], 0.045, paint(COL.gold, 0.62, { grain: 1e-6 })); this.disc = mesh(plate(shape(circle(0.8), [circle(0.395)]), 0.16, 0.035), cream); this.rose.add(this.cloth, this.disc);
    this.b = ball(gfx); this.scene.add(this.b); this.seat = v3(); this.noSky = [this.b]; this.line = Array.from({ length: 45 }, () => [0, 0, 0, 0]); this.air = this.gust = 0;
    this.hops = [{ t: 0.92, p: v3(-17, 9, 2) }, { t: 1.32, p: v3(-8.4, BALL, 2) }, { t: 1.7, p: v3(-2.5, BALL, 1.7) }, { t: LAND, p: () => this.seat, bow: 0.35 }];
  }
  poke() { if (this.c > LAND) { this.turn -= STEP; this.tap = 0; this.gust += 1.3; } } // every pleat looks the same: jump back by one, spring forward by one
  /** a pointer going by stirs up a little wind */
  touch(x, y) { const p = this.ptr; super.touch(x, y); if (p && x !== null) { const q = this.px(this.seat); if (Math.hypot(x - q.x, y - q.y) < 2.6 * q.k) this.gust += clamp(((x - p.x) / q.k) * 1.2, -0.7, 0.7); } }
  /** is this point of the screen on the rosette? The page shows a hand there */
  hit(x, y) { const q = this.px(this.seat); return this.c > LAND && Math.hypot(x - q.x, y - q.y) < R1 * q.k; }
  step(dt) {
    this.t += dt; this.tap += dt; this.c = this.beat >= 0 ? Math.min(END, this.c + dt) : Math.max(0, this.c - dt * (this.c > LAND ? 14 : 2.5)); // on the way back, don't sit through what is already still
    const c = this.c, hit = c - LAND, push = knock(hit, 3, 7) + 0.35 * knock(this.tap, 3, 7); this.a.visible = c > 0;
    for (let n = Math.max(1, Math.ceil(dt / 0.008)), i = 0; i < n; i++) { const e = dt / n; this.spin += (-420 * this.turn - 15 * this.spin) * e; this.turn += this.spin * e; this.gust += (-75 * this.air - 4 * this.gust) * e; this.air = clamp(this.air + this.gust * e, -0.3, 0.3); }
    // the easel swings up past its place and falls back onto its rear leg
    const a = c - 0.04, k = 1 - spring(a, 1.2, 0.58), lean = LEAN + (PI / 2 - LEAN) * (a < 0.3565 ? k : -Math.abs(k)) + 0.06 * knock(hit, 2.4, 5);
    this.a.rotation.y = TURN * spring(a, 0.95, 0.7) + 0.02 * knock(hit, 1.9, 5); this.f.rotation.x = -lean; this.f.position.y = -((1 - clamp(a * 8)) ** 2); this.rear.rotation.x = lean > LEAN ? lean + Math.acos(Math.cos(lean) * Math.cos(REAR) / Math.cos(LEAN)) : LEAN + REAR; this.rear.visible = lean < 1.25;
    this.card.position.y = UP + H / 2 + 0.05 * Math.abs(knock(hit, 2.6, 6)) + 0.03 * Math.abs(knock(a - 0.868, 3.4, 8)); this.card.rotation.z = -0.012 * knock(hit, 2.6, 5);
    // the rosette: each pleat swings out from the one before it, standing on edge at first
    const o = c - OPEN, d = Math.max(0.001, spring(o, 2.3, 0.6)); this.disc.scale.setScalar(d); this.disc.position.z = 0.22 * Math.min(1, d) - 0.07 * push;
    for (let i = 0; i < N; i++) {
      const p = o - 0.05 - i * 0.018, k = spring(p, 2.1, 0.58), r1 = lerp(0.6, R1, k) * (1 + 0.08 * push), A = (i - 3 * (1 - k)) * STEP + this.turn, ca = Math.cos(A), sa = Math.sin(A), tl = lerp(1.25, 0.32, settle(p, 13)) - 0.2 * push, ct = Math.cos(tl), st = Math.sin(tl);
      this.cloth.put(i, (u, v, q) => { if (p <= 0) return q.set(0, 0, 0); const w = v * 2 - 1, r = Math.min(1, d) * lerp(R0, r1 - 0.2 * (1 - Math.sqrt(1 - 0.94 * w * w)), u), x = w * r * STEP * 0.8, X = x * ct; q.set(X * ca + r * sa, r * ca - X * sa, Math.min(1, d) * (0.24 - 0.1 * u - x * st + 0.06 * (1 - w * w) * u)); });
    }
    this.tail(0, c - DOWN); this.tail(1, c - DOWN - 0.07);
    // the dot
    this.f.updateWorldMatrix(true, true); this.seat.set(0, 0, this.disc.position.z + 0.16 + Math.sqrt(BALL ** 2 - 0.395 ** 2)); this.rose.localToWorld(this.seat); const h = hopAt(this.hops, c), b = this.b; b.visible = c > this.hops[0].t; b.position.copy(h.p); b.squash(h.y); b.quaternion.identity();
    if (h.last) { this.card.getWorldDirection(b.position); b.quaternion.setFromUnitVectors(b.up, b.position); b.position.multiplyScalar(-BALL * (1 - h.y)).add(this.seat); }
    this.pose(); this.grow(b, this.seat);
  }
  /** one tail: a line that falls and bends, still rolled up beyond the point it has reached, with cloth laid across it */
  tail(k, t) {
    const L = this.line, M = L.length - 1, ds = TAIL / M, side = k ? 1 : -1, hit = this.c - LAND - 0.03, idle = smooth(LAND, END, this.c), wide = WIDE * settle(t, 30), to = 0.3 + 0.95 * (Math.max(0, t) / 0.4) ** 1.7; let x = side * 0.23, y = -0.5, z = 0.06, roll = 0;
    for (let i = 0; i <= M; i++) {
      const s = i / M, f = side * (0.19 + 0.1 * s + 0.2 * s * knock(hit, 1.7, 3.2)) + s * (0.12 * knock(hit, 1.3, 2.6) + 0.075 * idle * Math.sin(this.t * 1.35 + k * 0.8 - s * 1.4) + this.air), a = roll + 0.36 * Math.sin(s * 5.2 - 0.3) + (0.5 - 0.9 * knock(t - 0.36, 2.1, 4.5) + 0.08 * idle * Math.sin(this.t * 1.1 + k)) * smooth(0.5, 1, s);
      L[i][0] = x; L[i][1] = y; L[i][2] = z; L[i][3] = f; x += Math.sin(f) * Math.cos(a) * ds; y -= Math.cos(f) * Math.cos(a) * ds; z += Math.sin(a) * ds; roll += (smooth(0, 0.05, s - to) * ds) / Math.sqrt(0.01 + ((1 - s) * TAIL * ROLL) / PI);
    }
    this.cloth.put(N + k, (u, v, p) => { if (t <= 0) return p.set(0, 0, 0); const s = u * (1 - 0.17 * (1 - Math.abs(v * 2 - 1))) * M, i = Math.min(M - 1, Math.floor(s)), A = L[i], B = L[i + 1], e = s - i, f = lerp(A[3], B[3], e), w = (v - 0.5) * wide; p.set(lerp(A[0], B[0], e) + Math.cos(f) * w, lerp(A[1], B[1], e) + Math.sin(f) * w, lerp(A[2], B[2], e)); });
  }
  pose() { const k = smooth(0, LAND, this.c), s = this.shot({ c: [0.15, 3.2, 0], w: 8.3, h: 7.05, yaw: 5, pitch: 9, fov: 24 }, this.slot); s.yaw += 4 * (1 - k); s.d *= lerp(0.95, 1, k); this.look(s); }
  gone() { return this.c <= 0; }
}
