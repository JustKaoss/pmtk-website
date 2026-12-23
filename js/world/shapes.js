/* =========================================================================
   PMTK 3D — the building blocks: cut card, solid letters, printed sheets.
   ========================================================================= */
import { THREE, PI, lin, paint, cast, hash, COL } from "./gl.js?v=20261222";
import { GLYPHS, WORDS } from "./glyphs.js?v=20261222";

/* ---------- outlines ---------- */
export const rounded = (w, h, r, seg = 10, cx0 = 0, cy0 = 0) => {
  r = Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3); const p = [];
  for (const [cx, cy, a] of [[w / 2 - r, -h / 2 + r, -90], [w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, 90], [-w / 2 + r, -h / 2 + r, 180]]) for (let i = 0; i <= seg; i++) { const t = ((a + (90 * i) / seg) * PI) / 180; p.push(new THREE.Vector2(cx0 + cx + r * Math.cos(t), cy0 + cy + r * Math.sin(t))); }
  return p;
};
export const circle = (r, cx = 0, cy = 0, n = 64, a0 = 0, a1 = 2 * PI) => { const p = [], full = a1 - a0 > 6.28; for (let i = 0; i < n + (full ? 0 : 1); i++) { const a = a0 + ((a1 - a0) * i) / n; p.push(new THREE.Vector2(cx + r * Math.cos(a), cy + r * Math.sin(a))); } return p; };
export const shape = (pts, holes = []) => { const s = new THREE.Shape(pts); holes.forEach((h) => s.holes.push(new THREE.Path(h))); return s; };
export const poly = (...xy) => { const p = []; for (let i = 0; i < xy.length; i += 2) p.push(new THREE.Vector2(xy[i], xy[i + 1])); return p; };

/* ---------- card: an outline with thickness, softly rounded edges and truly flat faces ---------- */
export function plate(s, d, bevel = 0.02, seg = 20, swell = false) { // swell: the edge rounds outward, for shapes too thin to lose any width
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, d - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: swell ? 0 : -bevel, bevelSegments: 2, curveSegments: seg });
  g.translate(0, 0, bevel); g.deleteAttribute("uv"); return crease(g, 0.6);
}
/** smooth across soft edges, sharp across hard ones; front and back stay perfectly flat */
export function crease(g, angle = 0.6) {
  const n = g.index ? g.toNonIndexed() : g, P = n.attributes.position.array, N = P.length / 9, cos = Math.cos(angle), F = new Float32Array(N * 3), map = new Map(), out = new Float32Array(P.length);
  const key = (i) => `${Math.round(P[i] * 5e3)},${Math.round(P[i + 1] * 5e3)},${Math.round(P[i + 2] * 5e3)}`;
  for (let f = 0; f < N; f++) { const o = f * 9, ax = P[o + 3] - P[o], ay = P[o + 4] - P[o + 1], az = P[o + 5] - P[o + 2], bx = P[o + 6] - P[o], by = P[o + 7] - P[o + 1], bz = P[o + 8] - P[o + 2]; F[f * 3] = ay * bz - az * by; F[f * 3 + 1] = az * bx - ax * bz; F[f * 3 + 2] = ax * by - ay * bx; for (let k = 0; k < 3; k++) { const q = key(o + k * 3); let l = map.get(q); if (!l) map.set(q, (l = [])); l.push(f); } }
  const len = (f) => Math.hypot(F[f * 3], F[f * 3 + 1], F[f * 3 + 2]) || 1e-12;
  for (let f = 0; f < N; f++) { const L = len(f), nx = F[f * 3] / L, ny = F[f * 3 + 1] / L, nz = F[f * 3 + 2] / L, face = Math.abs(nz) > 0.999;
    for (let k = 0; k < 3; k++) { const o = f * 9 + k * 3; if (face) { out[o + 2] = Math.sign(nz); continue; } let x = 0, y = 0, z = 0; for (const h of map.get(key(o))) { const M = len(h); if ((F[h * 3] * nx + F[h * 3 + 1] * ny + F[h * 3 + 2] * nz) / M > cos) { x += F[h * 3]; y += F[h * 3 + 1]; z += F[h * 3 + 2]; } } const m = Math.hypot(x, y, z) || 1; out[o] = x / m; out[o + 1] = y / m; out[o + 2] = z / m; } }
  n.setAttribute("normal", new THREE.BufferAttribute(out, 3)); return n;
}
export const slab = (w, h, d, r, bevel = 0.025) => plate(shape(rounded(w, h, r)), d, bevel);
export const mesh = (g, m) => cast(new THREE.Mesh(g, m));
export const box = (w, h, d, m) => mesh(new THREE.BoxGeometry(w, h, d), m);
/** many geometries as one, so a drawing costs one draw call */
export function merge(list) {
  const gs = list.map((g) => (g.index ? g.toNonIndexed() : g)), n = gs.reduce((s, g) => s + g.attributes.position.count, 0), out = new THREE.BufferGeometry();
  for (const a of ["position", "normal"]) { const A = new Float32Array(n * 3); let o = 0; gs.forEach((g) => { A.set(g.attributes[a].array, o); o += g.attributes[a].array.length; }); out.setAttribute(a, new THREE.BufferAttribute(A, 3)); }
  return out;
}

/* ---------- letters: the brand typefaces as solid shapes ---------- */
const K = 4000, cache = new Map();
const inside = (q, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i].y > q.y !== p[j].y > q.y && q.x < ((p[j].x - p[i].x) * (q.y - p[i].y)) / (p[j].y - p[i].y) + p[i].x) c = !c; return c; };
/** font: S = Fraunces, I = Fraunces italic, N = Instrument Sans bold */
export function glyph(ch, font = "S") {
  const key = font + ch; if (cache.has(key)) return cache.get(key);
  const raw = GLYPHS[font][ch]; if (!raw) throw new Error("no glyph " + key);
  const loops = raw.slice(1).map((l) => { const p = []; for (let i = 1; i < l.length; i += 2) p.push(new THREE.Vector2(l[i] / K, l[i + 1] / K)); return { solid: l[0] === 1, p }; }), holes = loops.filter((l) => !l.solid);
  const shapes = loops.filter((l) => l.solid).map((o) => shape(o.p, holes.filter((h) => inside(h.p[0], o.p)).map((h) => h.p))), all = loops.flatMap((l) => l.p), xs = all.map((q) => q.x), ys = all.map((q) => q.y);
  const g = { shapes, adv: raw[0] / K, top: Math.max(...ys), bot: Math.min(...ys), l: Math.min(...xs), r: Math.max(...xs), geo: new Map() }; cache.set(key, g); return g;
}
/** one solid letter, centred on its own width, standing on y = 0. em = size, depth in em */
export function letterGeo(ch, em, depth = 0.14, font = "S") {
  const G = glyph(ch, font), k = `${em}|${depth}`; if (!G.geo.has(k)) { const g = plate(G.shapes, depth, 0.008, 1, true); g.translate(-(G.l + G.r) / 2, 0, -depth / 2); g.scale(em, em, em); G.geo.set(k, g); }
  return G.geo.get(k);
}
export function letter(ch, em, mat, { depth = 0.14, font = "S" } = {}) { const m = mesh(letterGeo(ch, em, depth, font), mat); const G = glyph(ch, font); m.userData = { w: (G.r - G.l) * em, top: G.top * em, bot: G.bot * em }; return m; }
/** a line of solid letters on y = 0. Each letter turns about its own foot. align: 0 = starts at x 0, .5 = centred */
export function word(str, { em, font = "S", track = -0.03, depth = 0.14, color = COL.ink, align = 0.5, rough = 0.62, mat } = {}) {
  const lay = WORDS[font + str], at = lay || (() => { let x = 0; return [...str].map((c) => { const p = x; x += c === " " ? 1000 : GLYPHS[font][c][0]; return p; }).concat(x); })(), n = str.length, g = new THREE.Group(), L = [];
  const total = (at[n] / K) * em + track * em * (n - 1), M = mat || paint(color, rough, { grain: 0 }); let i = 0;
  [...str].forEach((c, k) => {
    if (c === " ") return; const G = glyph(c, font), x = (at[k] / K + (G.l + G.r) / 2 + track * k) * em - total * align, piv = new THREE.Group(), m = mesh(letterGeo(c, em, depth, font), M);
    piv.position.x = x; piv.add(m); g.add(piv); L.push({ piv, mesh: m, c, x, w: (G.r - G.l) * em, top: G.top * em, i: i++ });
  });
  return { g, L, w: total, mat: M };
}

/* ---------- print: anything drawn on a canvas ---------- */
export const print = (w, h, ppu, draw) => {
  const c = document.createElement("canvas"); c.width = Math.round(w * ppu); c.height = Math.round(h * ppu); const g = c.getContext("2d"); draw(g, c.width, c.height);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
};
/** the edge of a stack of paper: fine uneven lines */
export const leaves = (w, h, ppu = 60, seed = 0, base = "#FFFBF2") => print(w, h, ppu, (q, W, H) => { q.fillStyle = base; q.fillRect(0, 0, W, H); for (let y = 0; y < H; y += 3) { q.fillStyle = `rgba(130,100,58,${0.02 + 0.1 * hash(y + seed) ** 2})`; q.fillRect(0, y, W, 1.2); } });
