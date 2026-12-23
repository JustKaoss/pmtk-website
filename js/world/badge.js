/* =========================================================================
   PMTK 3D — your name badge. It drops in on its lanyard, bounces, sways to
   rest, and the dot drops into the round frame where the photo would be.
   Strap and card are two pendulums, one hanging from the other: the pointer
   pushes them, a tap knocks them. setName("Ada") prints a name on the card.
   ========================================================================= */
import { THREE, PI, Stage, COL, ball, clamp, smooth, spring, knock, v3, paint } from "./gl.js?v=20261222";
import { rounded, shape, circle, plate, slab, mesh, merge, print } from "./shapes.js?v=20261222";
import { hopAt } from "./hops.js?v=20261222";

const W = 4.8, H = 5.85, T = 0.36, EDGE = 0.36, BAND = 1.72; // the card; it hangs from J, the clip's lowest bar, EDGE below its top
const J = 6.7, L = 7.3, LONG = 8.8, LOW = H / 2 - EDGE; // how high J hangs, from J up to the point the strap swings around, how much of the strap is drawn (more than the tallest screen shows), from J down to the middle of the card
const FRAME = [0, EDGE - 3.12], R = 0.86, HOLE = 1.24, SEAT = 0.78; // the round frame, the dot, and the smaller hole the dot sits in
const WALL = -2.1, TURN = -0.16, V = 0.34; // the wall behind, how the card likes to hang (turned a little to the headline), how far the two bands of the strap lean apart
const DROP = 0.15, LAND = 1.62, END = 3.8; // when the badge drops in, the dot lands, everything is still

/** two weights on one line, swinging in one plane. a, b = the angles of strap and card, u, v = their speeds; fa, fb = what turns them */
class Swing {
  constructor() { this.a = this.b = this.u = this.v = 0; }
  step(h, fa, fb, drag) {
    const { a, b, u, v } = this, g = 118, m = 1.12, s = Math.sin(a - b), p = m * L * L, q = L * LOW * Math.cos(a - b), r = LOW * LOW + (W * W + H * H) / 12, d = p * r - q * q;
    const x = fa - L * LOW * s * v * v - m * g * L * Math.sin(a) - drag * 26 * u - 6 * (u - v), y = fb + L * LOW * s * u * u - g * LOW * Math.sin(b) - drag * 7 * v - 6 * (v - u);
    this.u += ((x * r - y * q) / d) * h; this.v += ((p * y - q * x) / d) * h; this.a += this.u * h; this.b += this.v * h;
  }
}

/** the strap: two woven bands that part from the clip upward, one lying on the other where they meet. bend(b) lets them hang slack. */
const RIB = [[-0.3, 0.035, -0.3, 1], [0.3, 0.035, 0.3, 1], [0.325, 0.02, 1, 0.5], [0.325, -0.02, 1, -0.5], [0.3, -0.035, 0.3, -1], [-0.3, -0.035, -0.3, -1], [-0.325, -0.02, -1, -0.5], [-0.325, 0.02, -1, 0.5]], ROWS = 24; // cut across: where, and which way it faces
class Strap extends THREE.Mesh {
  constructor(mat) {
    const n = RIB.length, g = new THREE.BufferGeometry(), N = 2 * ROWS * n, ix = [], uv = new Float32Array(N * 2);
    for (let k = 0, o = 0; k < 2; k++) for (let i = 0; i < ROWS; i++) for (let j = 0; j < n; j++, o++) { uv[o * 2] = RIB[j][0] / 0.65 + 0.5; uv[o * 2 + 1] = (i / (ROWS - 1)) * (LONG / 0.65); if (i < ROWS - 1) { const b = o - j + ((j + 1) % n); ix.push(o, b, o + n, b, b + n, o + n); } }
    for (const k of ["position", "normal"]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); g.setIndex(ix);
    super(g, mat); this.castShadow = this.receiveShadow = true; this.frustumCulled = false; this.bend(0);
  }
  bend(b) {
    const { position: X, normal: Y } = this.geometry.attributes, cv = Math.cos(V), sv = Math.sin(V), w0 = (2 * PI) / 4.4;
    for (let k = 0, o = 0; k < 2; k++) for (let i = 0, s = k ? -1 : 1; i < ROWS; i++) {
      const l = (i / (ROWS - 1)) * LONG, z = (b / 2) * (1 - Math.cos(w0 * l)), t = Math.atan((b / 2) * w0 * Math.sin(w0 * l)), c = Math.cos(t), e = Math.sin(t);
      for (const [w, d, nw, nd] of RIB) { X.setXYZ(o, s * (0.13 + sv * (l - d * e)) + cv * w, 0.95 - L + cv * (l - d * e) - s * sv * w, z + d * c + s * 0.045); Y.setXYZ(o++, cv * nw - s * sv * nd * e, -s * sv * nw - cv * nd * e, nd * c); }
    }
    X.needsUpdate = Y.needsUpdate = true;
  }
}
const weave = () => {
  const t = print(0.65, 0.65, 256, (q, w) => {
    q.fillStyle = COL.card; q.fillRect(0, 0, w, w); q.fillStyle = COL.dot; q.fillRect(w * 0.4, 0, w * 0.2, w);
    q.strokeStyle = "rgba(96,78,48,.2)"; q.lineWidth = w * 0.022; for (let i = -1; i <= 12; i++) { const y = (i * w) / 12; q.beginPath(); q.moveTo(0, y + w / 9); q.lineTo(w / 2, y); q.lineTo(w, y + w / 9); q.stroke(); }
  });
  t.wrapT = THREE.RepeatWrapping; return t;
};

export class Badge extends Stage {
  constructor(gfx) {
    super(gfx, COL.green); this.span = 8; this.focus.set(0.6, 0, -0.6); this.c = 0; this.side = new Swing(); this.deep = new Swing(); this.yaw = TURN; this.spin = this.push = 0; this.tap = 9; this.was = null;
    this.wall = mesh(slab(8.8, 15, 0.5, 0.12, 0.05).translate(0, 7.5, WALL - 0.5), paint("#2F9A67", 0.95)); this.scene.add(this.wall);
    // the strap, and its clip: a block that holds both bands, a loop that goes through the card
    this.s = new THREE.Group(); const cloth = paint("#ffffff", 0.95, { mat: { map: weave() } }), loop = plate(shape(rounded(0.62, 0.86, 0.31), [rounded(0.42, 0.66, 0.21)]), 0.42, 0.045).translate(0, 0, -0.21).rotateY(PI / 2).translate(0, 0.33, 0);
    const metal = ball(gfx, COL.tan).material; metal.metalness = 0.9; metal.roughness = 0.25; metal.envMapIntensity = 1.5; metal.emissiveIntensity = 0; this.strap = new Strap(cloth); this.s.add(this.strap, mesh(merge([new THREE.CapsuleGeometry(0.29, 0.56, 10, 28).rotateZ(PI / 2).scale(1, 1, 0.68).translate(0, 0.95, 0), loop]).translate(0, -L, 0), metal));
    // the card: a printed front with a round window, a disc behind it that holds the dot, a back
    this.card = new THREE.Group(); const edge = rounded(W, H, 0.42, 12, 0, EDGE - H / 2), slot = rounded(1.2, 0.34, 0.17, 8, 0, -0.12), front = plate(shape(edge, [slot, circle(HOLE, ...FRAME)]), T - 0.14, 0.04);
    const P = front.attributes.position, uv = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) { uv[i * 2] = P.getX(i) / W + 0.5; uv[i * 2 + 1] = (P.getY(i) - EDGE) / H + 1; } front.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    this.face = print(W, H, 1024 / H, (q) => { this.q = q; }); const skin = paint("#ffffff", 0.9, { mat: { map: this.face } }), sky = paint(COL.sky, 0.9); for (const m of [skin, cloth, sky]) m.color.multiplyScalar(1.12); // upright things get less light than the floor
    this.card.add(mesh(front.translate(0, 0, 0.14 - T / 2), skin), mesh(plate(shape(circle(HOLE + 0.1, ...FRAME), [circle(SEAT, ...FRAME)]), 0.1, 0.03).translate(0, 0, 0.1 - T / 2), sky), mesh(plate(shape(rounded(W, H - 0.06, 0.42, 12, 0, EDGE - 0.03 - H / 2), [slot]), 0.15, 0.03).translate(0, 0, -T / 2), paint(COL.card, 0.9))); // the back ends a little lower, or it peeks over the front as a broken line
    this.b = ball(gfx, COL.dot, R); this.scene.add(this.s, this.card, this.b); this.seat = v3(); this.noSky = [this.s, this.card, this.b]; // what hangs in the air must not shade the floor like a column
    this.hops = [{ t: LAND - 0.66, p: v3(-9, 10.5, 4.5) }, { t: LAND, p: () => this.seat, bow: 1.1 }]; this.setName("");
  }
  /** what the card says below the dot. Before you sign in it says Your name. */
  setName(text) {
    const name = String(text ?? "").trim().replace(/\s+/g, " ") || "Your name"; if (name === this.name) return; this.name = name; if (this.c > LAND) { this.spin += 1; this.deep.v += 0.2; }
    const q = this.q, { width: w, height: h } = q.canvas, u = w / W, fit = 4 * u, font = (em) => { q.font = `500 ${em * u}px Fraunces, serif`; q.letterSpacing = `${-0.02 * em * u}px`; };
    q.fillStyle = COL.card; q.fillRect(0, 0, w, h); q.fillStyle = COL.ink; q.fillRect(0, 0, w, BAND * u);
    const e = 0.88 * u; q.font = `italic 500 ${e}px Fraunces, serif`; q.letterSpacing = `${-0.015 * e}px`; q.textAlign = "left"; const l = q.measureText("PMTK").width, x = (w - l - 0.4 * e) / 2; // the logo
    q.fillStyle = "#ffffff"; q.fillText("PMTK", x, 1.45 * u); q.fillStyle = COL.dot; q.beginPath(); q.arc(x + l + 0.25 * e, 1.45 * u - 0.14 * e, 0.15 * e, 0, 2 * PI); q.fill();
    q.fillStyle = COL.ink; q.textAlign = "center"; let em = 1.04; font(em);
    for (let i = 0; i < 5 && q.measureText(name).width > fit; i++) font((em = Math.max(0.5, (em * fit) / q.measureText(name).width))); // long names get smaller (the letters change with their size, so measure again), then end in …
    const ch = [...name]; let s = name; while (ch.length > 1 && q.measureText(s).width > fit) { ch.pop(); s = ch.join("").trimEnd() + "…"; }
    q.fillText(s, w / 2, (4.9 + 0.35 * em) * u); this.face.needsUpdate = true;
  }
  /** where a point of the screen (null: the pointer is away) lies on the card, seen from J, or null */
  spot(p) {
    if (!p || this.c < LAND) return null; const q = this.card.worldToLocal(this.at(p.x, p.y, this.card.position, this.card.getWorldDirection(v3())));
    return Math.abs(q.x) < W / 2 && q.y < EDGE && q.y > EDGE - H ? q : null;
  }
  /** is it on the card? The page shows a hand there */
  hit(x, y) { return !!this.spot({ x, y }); }
  poke() { if (this.c < LAND) return; const x = (this.spot(this.ptr)?.x ?? -1.4) / W; this.tap = 0; this.spin = clamp(this.spin + 5 * x, -1.3, 1.3); this.deep.v = Math.min(0.5, this.deep.v + 0.4); this.side.v -= 0.9 * x; }
  step(dt) {
    this.t += dt; this.tap += dt; const c0 = this.c, c = (this.c = this.beat >= 0 ? Math.min(END, c0 + dt) : Math.max(0, c0 - dt * (c0 > LAND ? 14 : 2.5))), { side, deep, s, card, b } = this;
    if (c0 <= DROP && c > DROP) { side.a = 0.1; side.b = -0.22; side.u = side.v = deep.a = deep.u = deep.v = 0; deep.b = -0.1; this.yaw = -1; this.spin = 0; } // it comes in at an angle
    if (c0 < LAND && c >= LAND) { side.v += 0.5; deep.v += 0.35; this.spin += 0.6; } // the dot gives it a push
    // the pointer: rubs along the card, and presses back the side it touches
    const q = this.spot(this.ptr), rub = q && this.was && dt > 0 ? clamp((q.x - this.was.x) / dt, -30, 30) : 0; this.was = q; this.push += (rub - this.push) * Math.min(1, dt * 25);
    const f = 1.2 * this.push, fa = f * L, fb = f * -(q?.y ?? FRAME[1]), press = q ? (-14 * q.y) / LOW : 0, turn = TURN + (q ? (0.32 * q.x) / W : 0);
    for (let n = Math.max(1, Math.ceil(dt / 0.005)), h = dt / n, i = 0; i < n; i++) { side.step(h, fa, fb, 2.4); deep.step(h, 0, press, 3); this.spin += (-22 * (this.yaw - turn) - 2.6 * this.spin) * h; this.yaw += this.spin * h; }
    for (const x of [-W / 2, W / 2]) { // a lower corner knocks on the wall
      const y = EDGE - H, C = Math.cos(side.b), S = Math.sin(side.b), far = (-WALL - 0.43 - L * deep.a - (x * C - y * S) * Math.sin(this.yaw)) / -(x * S + y * C); if (deep.b > far) { deep.b = far; deep.v = Math.min(deep.v, -0.3 * deep.v); }
    }
    // the wall comes up, the badge drops in from above and bounces on its strap
    const up = 13 * (1 - spring(c - DROP, 1.1, 0.78)) - 0.42 * knock(c - DROP - 0.42, 1.9, 3.6) - 0.22 * knock(c - LAND, 2.2, 5) - 0.12 * knock(this.tap, 2.2, 5), idle = smooth(LAND, END, c), t = this.t;
    this.wall.position.y = -15.2 * (1 - spring(c, 1.5, 0.9)); this.wall.visible = c > 0; s.visible = card.visible = c > DROP; this.strap.bend(Math.min(0.6, 0.7 * Math.max(0, up)));
    s.position.y = J + L + up; s.rotation.set(deep.a, 0, side.a + 0.008 * idle * Math.sin(t * 0.8)); s.updateMatrix(); card.position.set(0, -L, 0).applyMatrix4(s.matrix); card.rotation.set(deep.b, this.yaw + 0.05 * idle * Math.sin(t * 0.57), side.b + 0.016 * idle * Math.sin(t * 0.8 - 0.7)); card.updateMatrixWorld();
    // the dot
    card.localToWorld(this.seat.set(FRAME[0], FRAME[1], 0.2 - T / 2 + Math.sqrt(R * R - SEAT * SEAT))); const h = hopAt(this.hops, c, { r: R }), y = h.y - 0.1 * knock(this.tap, 3.4, 8); b.visible = c > this.hops[0].t; b.position.copy(h.p); b.squash(y); b.quaternion.identity();
    if (h.last) { card.getWorldDirection(b.position); b.quaternion.setFromUnitVectors(b.up, b.position); b.position.multiplyScalar(-R * (1 - y)).add(this.seat); }
    this.look(this.shot({ c: [0.35, 4.45, 0], w: 8.8, h: 9.7, yaw: 7, pitch: 5, fov: 24 }, this.slot)); this.grow(b, this.seat);
  }
  gone() { return this.c <= 0; }
}
