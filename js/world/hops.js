/* =========================================================================
   PMTK 3D — how the dot moves: it hops from place to place like a real ball,
   squashing when it lands and stretching when it's fast.
   ========================================================================= */
import { PI, clamp, smooth, v3, BALL } from "./gl.js?v=20261222";

const at = (h, t) => (typeof h.p === "function" ? h.p(t) : h.p);

/** list: [{ t, p: Vector3 or (t) => Vector3, hold?: rest here until this time, bow?: swing toward the camera on the way to it }] */
export function hopAt(list, t, { r = BALL, g = 70 } = {}) {
  let i = list.length - 1; while (i > 0 && t < list[i].t) i--;
  const h = list[i], n = list[i + 1], hold = Math.max(h.t, h.hold ?? (n ? h.t : Infinity)), dwell = hold > h.t || !n ? 0 : Math.min(0.05, (n.t - h.t) * 0.2), t0 = Math.max(Number.isFinite(hold) ? hold : 1e9, h.t + dwell), a = t - h.t;
  if (!n || t < t0) { // on the ground: squash and settle, crouch before the next jump
    const s = hold > h.t ? 0.62 * Math.exp(-a * 11) * Math.cos(a * 2 * PI * 3.1) * (a > 0 ? smooth(0, 0.03, a) : 0) : Math.sin(PI * clamp(a / Math.max(dwell, 1e-4))) * 0.8, pre = n && Number.isFinite(hold) && hold > h.t ? Math.sin(PI * smooth(hold - 0.2, hold + 0.04, t)) * 0.75 : 0;
    const y = 1 - 0.3 * (s + pre), p = at(h, t).clone(); p.y -= r * (1 - y); return { p, y, i, air: false, last: !n };
  }
  const D = n.t - t0, u = (t - t0) / D, A = at(h, t0), C = at(n, n.t), p = v3().lerpVectors(A, C, u); p.y += ((g * D * D) / 2) * u * (1 - u); p.z += (n.bow ?? 0) * 4 * u * (1 - u);
  return { p, y: 1 + Math.min(0.14, Math.abs((C.y - A.y) / D + g * D * (0.5 - u)) * 0.0055), i, air: true, last: false };
}
