/* =========================================================================
   PMTK 3D — a few students on the floor. Each ball has a seat it likes; they
   bump into each other, and they roll away from the pointer.
   ========================================================================= */
import { v3, ball, settle, BALL } from "./gl.js?v=20261222";

export class Crowd {
  /** list: [{ color, x, z, from: x it rolls in from, t: when }] */
  constructor(stage, list, r = BALL) {
    this.r = r; this.t = 0; this.on = false; this.P = null;
    this.b = list.map((s) => { const m = ball(stage.gfx, s.color, r); m.visible = false; stage.scene.add(m); return { m, s: { ...s }, p: v3(s.from, r, s.z), v: v3() }; });
  }
  seat(list) { list.forEach((s, i) => this.b[i] && Object.assign(this.b[i].s, s)); this.n = list.length; }
  start(done = false) { this.on = true; this.t = done ? 99 : 0; if (done) this.b.forEach((o) => { o.p.set(o.s.x, this.r, o.s.z); o.v.set(0, 0, 0); }); else this.b.forEach((o) => o.p.set(o.s.from, this.r, o.s.z)); }
  /** pointer: where it touches the floor, or null */
  step(dt, pointer) {
    if (!this.on) { this.b.forEach((o) => (o.m.visible = false)); return; }
    this.t += dt; const n = Math.max(1, Math.ceil(dt / 0.008)), d = dt / n, r = this.r, B = this.b.slice(0, this.n ?? this.b.length), W = pointer && this.P ? pointer.clone().sub(this.P).multiplyScalar(1 / Math.max(dt, 0.004)).clampLength(0, 26) : v3();
    this.P = pointer ? pointer.clone() : null; this.b.forEach((o, i) => (o.m.visible = i < B.length && this.t > o.s.t));
    for (let k = 0; k < n; k++) {
      for (const o of B) { if (this.t < o.s.t) continue; const a = 5.2 * settle(this.t - o.s.t, 6); o.v.x += ((o.s.x - o.p.x) * a - o.v.x * 3.1) * d; o.v.z += ((o.s.z - o.p.z) * a - o.v.z * 3.1) * d;
        if (pointer) { const x = o.p.x - pointer.x, z = o.p.z - pointer.z, q = Math.hypot(x, z) || 1e-3, R = 1.25; if (q < R) { const f = (1 - q / R) * 95; o.v.x += (x / q * f + W.x * 2.2) * d; o.v.z += (z / q * f + W.z * 2.2) * d; } }
        const s = Math.hypot(o.v.x, o.v.z); if (s > 15) { o.v.x *= 15 / s; o.v.z *= 15 / s; } o.p.x += o.v.x * d; o.p.z += o.v.z * d; if (this.wall && o.p.z < this.wall + r) { o.p.z = this.wall + r; o.v.z = Math.abs(o.v.z) * 0.5; } }
      for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) { const A = B[i], C = B[j], x = C.p.x - A.p.x, z = C.p.z - A.p.z, q = Math.hypot(x, z) || 1e-3, o = 2 * r - q; if (o > 0) { const nx = x / q, nz = z / q, rel = (A.v.x - C.v.x) * nx + (A.v.z - C.v.z) * nz; A.p.x -= nx * o / 2; A.p.z -= nz * o / 2; C.p.x += nx * o / 2; C.p.z += nz * o / 2; if (rel > 0) { const im = rel * 0.93; A.v.x -= nx * im; A.v.z -= nz * im; C.v.x += nx * im; C.v.z += nz * im; } } }
    }
    for (const o of B) o.m.position.set(o.p.x, r, o.p.z);
  }
}
