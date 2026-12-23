/* =========================================================================
   PMTK 3D — the cradle. Five students on cords: the orange one swings in, the
   click runs through the row and the last one flies. One learns, then helps
   the next. Later two swing together. Every ball is a real pendulum and they
   really hit each other; the pointer can pick any of them up and let go.
   ========================================================================= */
import { THREE, PI, Stage, COL, ball, clamp, hash, lerp, smooth, smoother, v3, paint } from "./gl.js?v=20261222";
import { shape, rounded, crease, mesh, print } from "./shapes.js?v=20261222";

const TONES = [COL.dot, COL.blue, "#F3E8D4", COL.purple, COL.green], N = 5, R = 1, TOUCH = 2 * R + 0.003;
const X = 5.75, D = 1.6, PLATE = { w: 13.1, d: 4.7, h: 0.95, r: 1.3 }, LOW = PLATE.h + 0.55 + R; // half the frame's length and depth, the wooden plate, how high the balls hang
const SWAY = 13.7, REACH = 2.6, LIFT = 0.8, FOOT = 6.2; // gravity for a cord one unit long, how far a ball swings out, seconds to pull the first one up, where the plate meets the floor
const WIDE = { L: 4, c: [0, 2.95, 0], w: 15.2, h: 7.9, yaw: -20, pitch: 12, fov: 18 }, TALL = { L: 6.2, c: [0, 4, 0], w: 13.6, h: 11.6, yaw: -44, pitch: 15, fov: 18 }; // on a phone the frame is taller and turned

/* ---------- round bars along a path, written in place so a cord can bend without new geometry ---------- */
const T = v3(), E = v3(), F = v3(), ALONG = v3(1), ACROSS = v3(0, 0, 1);
function bars(n, K, M) { // n bars, K stops along each, M corners around
  const g = new THREE.BufferGeometry(), ix = []; for (const a of ["position", "normal"]) g.setAttribute(a, new THREE.BufferAttribute(new Float32Array(n * K * M * 3), 3));
  for (let i = 0; i < n; i++) for (let k = 0; k < K - 1; k++) for (let m = 0; m < M; m++) { const o = (i * K + k) * M, p = o + m, q = o + ((m + 1) % M); ix.push(p, q, p + M, q, q + M, p + M); }
  g.setIndex(ix); return Object.assign(g, { K, M });
}
/** bar i runs through the points P; r = its radius, or one radius per point; side = any direction that is never along the bar */
function bar(g, i, P, r, side) {
  const { K, M } = g, A = g.attributes.position, B = g.attributes.normal, rad = (k) => (r.length ? r[k] : r);
  for (let k = 0; k < K; k++) {
    const a = Math.max(0, k - 1), b = Math.min(K - 1, k + 1), l = T.subVectors(P[b], P[a]).length(), slope = (rad(b) - rad(a)) / l, n = 1 / Math.hypot(1, slope); T.multiplyScalar(1 / l); E.copy(side).addScaledVector(T, -side.dot(T)).normalize(); F.crossVectors(T, E);
    for (let m = 0; m < M; m++) { const c = Math.cos((m / M) * 2 * PI), s = Math.sin((m / M) * 2 * PI), x = E.x * c + F.x * s, y = E.y * c + F.y * s, z = E.z * c + F.z * s, o = (i * K + k) * M + m; A.setXYZ(o, P[k].x + x * rad(k), P[k].y + y * rad(k), P[k].z + z * rad(k)); B.setXYZ(o, (x - T.x * slope) * n, (y - T.y * slope) * n, (z - T.z * slope) * n); }
  }
  A.needsUpdate = B.needsUpdate = true;
}
const K = 18, CAP = Array.from({ length: K }, (_, k) => 0.15 * Math.cos((k / (K - 1)) * (PI / 2))); // stops along a cord; the bead it is tied to
/** lays a cord of a given length from the bead on ball c (n = the way the bead points) to the rail at a. Taut it is straight;
    slack it drapes over the ball, leaves it at a tangent and hangs down in a loop that is exactly as long as it has to be */
function lay(P, c, n, a, long, slack) {
  const out = v3().subVectors(a, c), up = v3(), from = v3(), way = v3(); out.addScaledVector(n, -out.dot(n)).normalize();
  const on = (p, q) => p.copy(c).addScaledVector(up.copy(n).multiplyScalar(Math.cos(q)).addScaledVector(out, Math.sin(q)), R + 0.1 - 0.07 * smooth(0, 0.4, q)); // the point q radians down the ball
  let q = 0, bow = 0; on(from, 0);
  if (slack) for (let lo = -1, hi = 1, i = 0; i < 16; i++) { // below 0: it leaves the bead upward, more and more bent; above: it lies on the ball for q radians first
    const m = (lo + hi) / 2; q = (Math.max(0, m) * PI) / 2; on(from, q); way.subVectors(a, from); bow = (way.dot(up) / (4 * up.y)) * Math.min(1, 1 + m);
    const h = Math.hypot(way.x, way.z), part = (s) => s * Math.hypot(h, s) + h * h * Math.asinh(s / h); // for the length of a hanging loop, from its slopes at both ends
    if (up.y > 0.05 && (bow < 1e-4 || q * R + (part(way.y + 4 * bow) - part(way.y - 4 * bow)) / (16 * bow) < long)) lo = m; else hi = m;
  }
  const j = Math.round(((q * R) / long) * (K - 1)); P.forEach((p, k) => { if (k < j) on(p, (q * k) / j); else { const v = (k - j) / (K - 1 - j); p.lerpVectors(from, a, v); p.y -= 4 * Math.max(0, bow) * v * (1 - v); } });
}

const pull = (a, w) => clamp(900 * a + 60 * w, -24, 24); // the unseen hand: a spring toward an angle and a speed, never much stronger than gravity

export class Cradle extends Stage {
  constructor(gfx) {
    super(gfx, COL.gold); this.diveCol = COL.blue; this.span = 11.5; this.soft = 0.09; this.focus.set(1.4, 0, -1.8); // soft: any blurrier and the shadows of the thin rails wash out
    const all = (this.all = new THREE.Group()), g = (this.g = new THREE.Group()), ink = paint(COL.ink, 0.6, { grain: 0 }), { w, d, h, r } = PLATE; this.scene.add(all); all.add(g);
    // the plate: a thick piece of pale wood, every edge round
    const grain = print(w, d + h, 78, (q, W, H) => { q.fillStyle = "#E8D7B4"; q.fillRect(0, 0, W, H); for (let i = 0; i < 260; i++) { q.fillStyle = `rgba(142,98,46,${0.03 + 0.1 * hash(i) ** 2})`; q.fillRect((hash(i + 0.3) * 1.4 - 0.4) * W, hash(i + 0.6) * H, (0.15 + 0.5 * hash(i + 0.9)) * W, 1 + 2 * hash(i + 0.1)); } });
    const p = new THREE.ExtrudeGeometry(shape(rounded(w, d, r, 14)), { depth: h - 0.48, bevelThickness: 0.24, bevelSize: 0.24, bevelOffset: -0.24, bevelSegments: 6 }); p.translate(0, 0, 0.24); p.deleteAttribute("uv"); const wood = crease(p).rotateX(-PI / 2), P = wood.attributes.position, U = wood.attributes.normal, uv = new Float32Array(P.count * 2);
    for (let i = 0; i < P.count; i++) { uv[i * 2] = P.getX(i) / w + 0.5; uv[i * 2 + 1] = (U.getY(i) > 0.7 ? P.getZ(i) + d / 2 + h : P.getY(i)) / (d + h); } wood.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); // the grain runs along the plate, on top and on the sides
    g.add(mesh(wood, paint("#ffffff", 0.8, { mat: { map: grain } })));
    // the balls, then the frame in the same cream enamel as the middle one: two bent tubes on four feet, and a sleeve wherever a cord is tied
    this.b = TONES.map((c, i) => { const m = ball(gfx, c, R); all.add(m); return { m, x: (i - 2) * TOUCH, a: 0, w: 0, y: 0, v: 0, c: v3() }; }); // a, w = angle and its speed; y, v = height above its place and its speed; slack = its cords hang loose
    this.tubes = bars(2, 28, 18); this.ties = bars(N * 2 + 4, 6, 18); const ties = mesh(this.ties, ink); g.add(mesh(this.tubes, this.b[2].m.material), ties);
    this.cords = bars(N * 3, K, 10); const cords = mesh(this.cords, ink); ties.castShadow = cords.castShadow = cords.frustumCulled = false; all.add(cords); this.pts = Array.from({ length: K }, () => v3()); // too thin for a shadow
    this.clear = [[all], [...g.children.slice(1), cords, ...this.b.map((b) => b.m)]]; // what doesn't shade the sky: thin and hanging things, and high in the air nothing does (its outline would show on the bare floor)
    this.f = { y: 0, v: 0, a: 0, w: 0 }; this.L = 0; this.tall = -1; this.two = this.twoV = 0; this.held = this.over = -1; this.away(); // f = the frame: height, roll and their speeds
  }
  /** rest = for how long all has hung still, free = for how long the unseen hand stays away, ran = has it swung yet */
  away() { this.up(); this.all.visible = false; this.b.forEach((b) => (b.slack = true)); this.lead = null; this.t = this.rest = this.free = this.goal = 0; this.ran = false; }
  gone() { return !this.all.visible; }
  /** everything waits above the screen: the frame falls first and has just landed when the first ball drops into place, the orange one comes last */
  enter(top) {
    const G = SWAY * this.L, up = top + R - LOW, wait = Math.sqrt((2 * top) / G) - Math.sqrt((2 * up) / G) + 0.18; this.all.visible = true; Object.assign(this.f, { y: top, v: 0, a: 0.05, w: 0 });
    this.b.forEach((b, i) => Object.assign(b, { up, wait: wait + 0.1 * (N - 1 - i), y: Math.max(up, top), v: 0, a: -0.02 - 0.045 * hash(i), w: 0 }));
  }
  /** bends the tubes and seats sleeves and feet for cords of length L */
  rig(L) {
    if (L === this.L) return; this.L = L; const H = LOW + L, q = 0.85, arc = (x, a0) => Array.from({ length: 13 }, (_, k) => { const a = a0 - (k / 12) * (PI / 2); return [x + Math.cos(a) * q, H - q + Math.sin(a) * q]; });
    [D, -D].forEach((z, i) => { bar(this.tubes, i, [[-X, 0.5], ...arc(q - X, PI), ...arc(X - q, PI / 2), [X, 0.5]].map(([x, y]) => v3(x, y, z)), 0.105, ACROSS); this.b.forEach((b, j) => bar(this.ties, i * N + j, [-0.1, -0.098, -0.07, 0.07, 0.098, 0.1].map((k) => v3(b.x + k, H, z)), [0.08, 0.14, 0.158, 0.158, 0.14, 0.08], ACROSS)); });
    [[-X, D], [X, D], [-X, -D], [X, -D]].forEach(([x, z], i) => bar(this.ties, N * 2 + i, [-0.02, 0, 0.07, 0.1, 0.11, 0.112].map((k) => v3(x, PLATE.h + k, z)), [0.21, 0.21, 0.21, 0.195, 0.16, 0.1], ACROSS));
  }
  /** how far out a ball will get with the speed it has now */
  reach(b) { return Math.acos(clamp(Math.cos(b.a) - (b.w * b.w) / (2 * SWAY), -1, 1)); }
  /** and the speed that carries it from angle a out to m */
  speed(m, a = 0) { return Math.sqrt(Math.max(0, 2 * SWAY * (Math.cos(a) - Math.cos(m)))); }

  /* ---------- the physics, in steps of 1/480 s ---------- */
  tick(d) {
    const f = this.f, B = this.b, L = this.L, G = SWAY * L, off = this.beat < 0; this.t += d; this.free -= d;
    // the frame falls, lands on one edge, rocks and stands (1.9 = how much easier it turns than it lifts). On the way out it is lifted off the table with everything on it
    f.v += (off ? G : -G) * d; f.w += off ? (-90 * f.a - 14 * f.w) * d : 0; f.y += f.v * d; f.a += f.w * d;
    for (const s of [-1, 1, -1, 1]) { const low = f.y + s * FOOT * f.a, u = f.v + s * FOOT * f.w; if (low < 0) { const j = u < 0 ? (-u * (u < -2 ? 1.3 : 1)) / 2.9 : 0; f.v += j; f.w += (s * j * 1.9) / FOOT; f.y -= low / 2.9; f.a -= (s * low * 1.9) / 2.9 / FOOT; } }
    B.forEach((b, i) => {
      // a ball falls until its cords catch it: they yank it toward the middle, it bounces a little, and from then on it swings
      const wait = this.t < b.wait; if (wait) { b.y = Math.max(b.up, f.y); b.v = 0; } else { b.v -= G * d; b.y += b.v * d; }
      b.slack = wait || b.y > f.y + 0.002; if (!b.slack) { const u = f.v - b.v, hard = u > 2.5; b.y = f.y; b.v = f.v + (hard ? u * 0.24 : 0); if (hard) b.w -= clamp((u * Math.sin(b.a)) / L, -1, 1); }
      if (i === this.held) b.w = clamp(b.w + (900 * (this.goal - b.a) - 60 * b.w) * d, -10, 10);
      else { b.w -= (b.slack || (!off && f.y > 0.6) ? 0 : off ? 2 * SWAY : SWAY) * Math.sin(b.a) * d; b.w *= 1 - (this.reach(b) < 0.1 ? 3 : 0.015) * d; if (b.w * b.a > 0) { const top = this.speed(this.most(), b.a); b.w = clamp(b.w, -top, top); } } // small swings die away, big ones hardly, and none goes over the top
      b.a += b.w * d;
    });
    this.hand(d);
    // neighbours trade their speed when they touch, over and over until the push has run through the row. On cords of one length
    // two balls touch exactly when they hang at the same angle, so none can ever pass another (h: one is still falling or bouncing)
    for (let k = 0; k < 6; k++) for (let i = 0; i < N - 1; i++) {
      const p = B[i], q = B[i + 1], h = q.y - p.y; if (Math.abs(h) > 2 * R) continue; const o = p.a - q.a - (TOUCH - Math.sqrt(4 * R * R - h * h)) / L, u = p.w - q.w; if (o < -0.002) continue;
      const P = i === this.held ? 0 : 1, Q = i + 1 === this.held ? 0 : 1, e = P && Q ? lerp(0.55, 1, smooth(1, 4, u * L)) : 0.3; // a slow knock is a dull one; a held ball gives no way
      if (u > 0) { const j = ((1 + e) * u) / (P + Q); p.w -= j * P; q.w += j * Q; } if (o > 0) { const c = Math.min(o, h ? 0.004 : o) / (P + Q); p.a -= c * P; q.a += c * Q; }
    }
    this.rest = f.y < 0.01 && B.every((b) => !b.slack && this.reach(b) < (this.ran ? 0.05 : 0.2)) ? this.rest + d : 0; if (this.rest > 0.6) this.free = 0;
  }
  /** an unseen hand keeps the cradle going: it pulls the orange ball up when everything hangs still, tops up its swing, brings
      a second ball along (or leaves it behind) and calms the rest. It only ever works on the way out, never against a click */
  hand(d) {
    const B = this.b, A = this.far(); if (this.held >= 0 || this.free > 0 || this.beat < 0) { this.lead = null; return; }
    if (!this.lead) {
      if (this.rest > (this.ran ? 0.8 : 0.05)) { this.lead = { b: B[0], s: -1, t: -0.4, p: 0, q: B.map(() => 0) }; this.ran = true; }
      else for (const [b, s] of [[B[0], -1], [B[N - 1], 1]]) if (b.w * s > 0.6 && b.a * s > -0.01 && b.a * s < this.reach(b) / 2 && b.w * s > Math.abs(this.lead?.b.w ?? 0)) this.lead = { b, s, p: 0, q: B.map((o) => clamp(o.w / b.w, -1, 1)) }; // the end ball that has just been knocked out leads; q = how closely each other ball goes with it
    }
    const l = this.lead; if (!l) return; const b = l.b, was = l.p, lift = l.t !== undefined; let more = 1, firm;
    if (lift) { l.t += d; l.p = smoother(0, LIFT, l.t); firm = smooth(-0.4, 0.2, l.t) * d; b.w += pull(l.s * A * l.p - b.a, (l.s * A * (l.p - was)) / d - b.w) * firm; }
    else { const top = this.reach(b); l.p = Math.max(was, clamp((b.a * l.s) / (top + 1e-6))); firm = smooth(0, 0.3, l.p) * d; b.w *= more += 0.6 * (1 - (top / A) ** 2) * d; }
    if (was < 0.35) l.n = this.beat > 0.99 ? 2 : 1; const k = 1 - (clamp(1 - l.p) / (1 - was + 1e-9)) ** 1.3; // n = how many fly together, decided early in the swing and true at the top of it
    B.forEach((o, i) => {
      if (o === b) return; const q0 = l.q[i], q = (l.q[i] += ((Math.abs(i - B.indexOf(b)) < l.n ? 1 : 0) - q0) * k);
      if (q > 0.99 && !lift) o.w *= more; else o.w += pull(q * b.a - o.a, q * b.w + ((q - q0) / d) * b.a - o.w) * firm; // one that already flies along needs no pull
    });
    if (lift ? l.t > LIFT : b.w * l.s <= 0) this.lead = null;
  }

  /* ---------- the pointer ---------- */
  /** the ball under a point, once they all hang: the nearest one it is on, or the closest within m radii */
  pick(x, y, m = 1.25) { let best = -1, n = 1e9; if (this.dive <= 0 && this.beat >= 0 && !this.b.some((b) => b.slack)) this.b.forEach((b, i) => { const q = this.px(b.c), e = Math.hypot(x - q.x, y - q.y) / (R * q.k), k = e < 1 ? q.d : 1e3 * e; if (e < m && k < n) { n = k; best = i; } }); return best; }
  /** true when the pointer is on a ball (or holds one) */
  hit(x, y) { return this.held >= 0 || this.pick(x, y) >= 0; }
  touch(x, y) {
    const was = this.ptr; if (x === null) this.up(); super.touch(x, y); if (!this.ptr) { this.over = -1; return; } if (this.held >= 0) return;
    const i = this.pick(x, y, 1); if (i >= 0 && i !== this.over && was && (x !== was.x || y !== was.y)) { const b = this.b[i]; b.w += (Math.sign(x - was.x) || Math.sign(this.px(b.c).x - x)) * clamp(0.3 + Math.abs(x - was.x) * 0.012, 0, 0.6); this.free = Math.max(this.free, 1.2); } this.over = i; // hovering gives a ball a small push
  }
  down(x, y) { const i = this.pick(x, y); if (i < 0) return false; const q = this.px(this.b[i].c); this.ptr = { x, y }; this.held = i; this.grip = { x: q.x - x, y: q.y - y, from: this.ptr, t: this.t }; return true; }
  /** lets go. A quick tap flicks the ball toward its own end of the row */
  up() {
    if (this.held < 0) return; const i = this.held, b = this.b[i], g = this.grip; this.held = -1; this.free = 6;
    if (this.t - g.t < 0.25 && Math.hypot(this.ptr.x - g.from.x, this.ptr.y - g.from.y) < 6) b.w = (i < 2 ? -1 : 1) * this.speed(this.far(), b.a);
  }
  /** how far out the cradle swings, and how far a ball may be pulled */
  far() { return Math.asin(REACH / this.L); }
  most() { return Math.asin(lerp(3.5, 3, this.tall) / this.L); }

  step(dt) {
    const want = this.portrait ? 1 : 0, on = this.all.visible; dt = Math.min(dt, 0.1) * (this.ran ? lerp(1, 0.06, smooth(1, 2.6, this.dive / this.dotR)) : 1); // time slows down as the dot takes over
    this.tall = this.tall < 0 || !on ? want : lerp(this.tall, want, 1 - Math.exp(-dt * 7)); if (Math.abs(this.tall - want) < 1e-3) this.tall = want; this.rig(lerp(WIDE.L, TALL.L, this.tall));
    this.twoV += (9 * ((this.beat > 0.99 ? 1 : 0) - this.two) - 6 * this.twoV) * dt; this.two += this.twoV * dt;
    this.pose(); const top = this.at(this.gfx.W / 2, 0, v3(0, 0, PLATE.d / 2), ACROSS).y + 0.8;
    if (!on && this.beat >= 0) this.enter(top);
    if (this.held >= 0) { const b = this.b[this.held], q = this.at(this.ptr.x + this.grip.x, this.ptr.y + this.grip.y, v3(), ACROSS), m = this.most(); this.goal = clamp(Math.atan2(q.x - b.x, Math.max(0.01, LOW + this.L - q.y)), -m, m); if (this.beat < 0 || this.dive > 0) this.up(); }
    if (this.all.visible) { const n = Math.ceil(dt * 480 - 1e-6); for (let i = 0; i < n; i++) this.tick(dt / n); if (this.beat < 0 && this.f.y > top) this.away(); }
    this.sun.shadow.intensity = 1 - smooth(top * 0.35, top * 0.9, this.f.y); this.noSky = this.clear[this.f.y > 8 ? 0 : 1];
    this.hang(); const o = this.b[0]; this.grow(o.m, o.c); if (this.dive < 1.25 * this.dotR) o.m.flat(0); // until it clearly grows, the dot stays behind the post it hangs behind
  }
  /** puts frame, balls and cords where the physics says */
  hang() {
    const f = this.f, L = this.L, H = LOW + L, long = Math.hypot(D, L - R - 0.1), P = this.pts, a = v3(), n = v3(); this.g.position.y = f.y; this.g.rotation.z = f.a;
    this.b.forEach((b, i) => {
      b.c.set(b.x + L * Math.sin(b.a), H - L * Math.cos(b.a) + b.y, 0); b.m.position.copy(b.c); b.m.scale.setScalar(1); n.set(-Math.sin(b.a), Math.cos(b.a), 0);
      for (const s of [0, 1]) { a.set(b.x * Math.cos(f.a) - H * Math.sin(f.a), f.y + b.x * Math.sin(f.a) + H * Math.cos(f.a), s ? -D : D); lay(P, b.c, n, a, long, b.slack); bar(this.cords, i * 3 + s, P, 0.024, ALONG); }
      P.forEach((p, k) => p.copy(b.c).addScaledVector(n, R - 0.06 + 0.24 * Math.sin((k / (K - 1)) * (PI / 2)))); bar(this.cords, i * 3 + 2, P, CAP, ACROSS);
    });
  }
  /** the camera stands a little closer while the cradle arrives, and walks round it a little when the second ball joins in */
  pose() { const go = smooth(0, 2.6, this.t), s = this.mix(this.shot(WIDE, this.slot), this.shot(TALL, this.slot), this.tall); s.d *= lerp(0.93, 1, go); s.yaw += lerp(-7, 0, go) + 6 * this.two; this.look(s); }
}
