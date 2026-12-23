/* =========================================================================
   PMTK 3D — the numbers, at night. The dot drops in and bursts into a
   thousand. They fly as one flock from figure to figure: "1,000+", a globe on
   which Canada and the United States light up, and "$0", where the dot comes
   to rest inside the zero. Every dot is a small ball on a spring of its own.
   ========================================================================= */
import { THREE, PI, Stage, COL, BALL, ball, clamp, hash, lerp, lin, paint, smooth, v3 } from "./gl.js?v=20261222";
import { hopAt } from "./hops.js?v=20261222";
import { LAND, NUM, NUM_S, WHO, ZERO, ZERO_S } from "./dots.data.js?v=20261222";

const N = 999, ALL = LAND.length / 3; // 999 dots and the ball make a thousand; the other places on the globe only draw the land
const AWAY = 0, BLOOM = 1, THOUSAND = 2, GLOBE = 3, FREE = 4; // the figures: inside the ball, a sunflower, "1,000+", the globe, "$0"
const NIGHT = ["#FFFCF5", "#3DBB80", "#6A92FA", "#F0744E", "#A883F2", "#F2B33D"].map(lin), DIM = lin("#5D6B9C"), LIT = ["#F0744E", "#F2B33D"].map(lin);
const RG = 5.35, HEART = v3(0, 5.2, 0), LIFT = { [THOUSAND]: 1.5, [FREE]: 1.2 }; // the globe's radius, where the dot bursts, how high the figures float
const FALL = 0.46, BURST = 0.78, OPEN = 1.06; // on the clock: the dot meets the floor, it bursts, the sunflower sets off. Short: whoever scrolls on after two seconds should have read the number
const SMALL = (NUM_S * 0.47) / BALL; // the ball's size as one of the thousand
const RAD = PI / 180, dir = (lat, lon) => v3(Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lon * RAD));
const STOPS = [dir(57, -110), dir(37.5, -93)]; // where the ball lands in Canada and in the United States

/* ---------- the ball's own rounds, for hopAt ---------- */
const TOUR = [0, 1, 0, 1].map((x, i) => ({ t: [0, 0.9, 3.8, 6.7][i], hold: [0.35, 3.25, 6.15][i], p: v3(x, BALL, 0) })); // back and forth on the globe: x 0 is Canada, 1 the United States
const REST = [0, 0.34, 0.56, 5.36, 5.56].map((t, i) => ({ t, hold: i === 2 ? 5 : undefined, p: v3(0, BALL, 0) })); // in a figure: two small bounces, then a hop now and then
const lap = (f, t) => { const [a, n] = f === GLOBE ? [0.9, 5.8] : [0.56, 5]; return t < a + n ? t : a + ((t - a) % n); }; // after the first landings both go round and round

/* ---------- the dots: one draw call. Each is a flat square that faces the camera and shades itself as the kit's ball would look ---------- */
const DOT = {
  vertexShader: `attribute vec4 aP, aC; uniform vec4 uBall; uniform vec3 uSun; varying vec2 q, vZ; varying vec4 vP, vC; varying float vS;
    void main() { q = position.xy * 1.08; vC = aC; vec4 m = viewMatrix * vec4( aP.xyz, 1. ); vP = vec4( m.xyz, aP.w ); vZ = vec2( projectionMatrix[ 2 ][ 2 ], projectionMatrix[ 3 ][ 2 ] ); m.xy += q * aP.w; gl_Position = projectionMatrix * m;
      vec3 o = uBall.xyz - aP.xyz; float t = dot( o, uSun ), s = length( o - uSun * t ); vS = t > 0. ? smoothstep( .55, 1.25, s / uBall.w ) : 1.; } // in the ball's shadow?`,
  fragmentShader: `uniform vec3 uSun, uSunC, uSky, uGround; varying vec2 q, vZ; varying vec4 vP, vC; varying float vS;
    void main() {
      float d = length( q ), a = clamp( ( 1. - d ) / fwidth( d ) + .5, 0., 1. ); if ( a < .02 ) discard;
      vec3 e = vec3( q, sqrt( max( 0., 1. - d * d ) ) ), n = ( vec4( e, 0. ) * viewMatrix ).xyz, v = ( vec4( normalize( vP.xyz ), 0. ) * viewMatrix ).xyz;
      vec3 c = vC.rgb * ( uSunC * max( dot( n, uSun ), 0. ) * vS + mix( uGround, uSky, .5 + .5 * n.y ) ) * mix( 1., .5 + .5 * smoothstep( 0., .7, e.z ), vC.a ); // darker round the edge where they stand close together
      c += max( vC.r, max( vC.g, vC.b ) ) * .6 * vS * smoothstep( .84, .99, dot( reflect( v, n ), vec3( -.543, .698, .466 ) ) ); // the kit's big soft window
      float z = vP.z + e.z * vP.w; gl_FragDepth = .5 - .5 * ( vZ.x * z + vZ.y ) / z; gl_FragColor = vec4( c, a );
      #include <colorspace_fragment>
    }` };
/* ---------- soft marks that darken or lighten what they lie on: the shadow each dot throws on the globe, the pool of light on the floor (a floor is a very big globe) ---------- */
const MARK = {
  vertexShader: `attribute vec4 aP; uniform vec4 uG; uniform vec3 uSun, uK; varying vec2 q; varying float k;
    void main() { q = position.xy; vec3 o = aP.xyz - uG.xyz; float l = length( o ), h = max( l - uG.w, 0. ); vec3 n = o / l, t = normalize( cross( n, vec3( .2, .1, -1. ) ) ), s = uSun - n * dot( n, uSun );
      k = uK.x / ( 1. + h * h * 60. ); gl_Position = projectionMatrix * modelViewMatrix * vec4( uG.xyz + n * ( uG.w + .01 ) - s * h + ( t * q.x + cross( n, t ) * q.y ) * ( aP.w * uK.y + h * .4 ), 1. );
      if ( aP.w < .004 || abs( k ) < .02 ) gl_Position = vec4( 2. ); }`,
  fragmentShader: `uniform vec3 uK; varying vec2 q; varying float k; float rnd( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
    void main() { float d = 1. - length( q ); if ( d < 0. ) discard; d = d * d * ( 3. - 2. * d ); // drawn as "twice this times what is there", so a half changes nothing. The noise is one step of an 8-bit screen: a dark floor shows no bands
      gl_FragColor = vec4( .5 + .5 * k * d + uK.z * ( rnd( gl_FragCoord.xy ) + rnd( gl_FragCoord.yx + 7.3 ) - 1. ) / vec3( 54., 70., 128. ), 1. ); }` };

/* ---------- where the dots go ---------- */
/** pairs to places. The lattice left a stem on top of each zero and a dot or two in the same place twice: those fill gaps in the outline */
const places = (a, top, gaps) => {
  const seen = new Set(), p = [];
  for (let i = 0; i < a.length; i += 2) { let x = a[i], y = a[i + 1]; if (y > top || seen.has(x + "," + y)) { if (!gaps.length) continue; [x, y] = gaps.splice(0, 2); } seen.add(x + "," + y); p.push([x / 100, y / 100]); }
  return p;
};
/** a crowd sorted into columns, so that neighbours in one figure are still neighbours in the next */
const columns = (p) => { p.sort((a, b) => a[0] - b[0]); const o = []; for (let i = 0; i < p.length; i += 37) o.push(...p.slice(i, i + 37).sort((a, b) => a[1] - b[1])); return o; };
/** evenly spread places out of a pool, each the farthest from all before it: n of them, or until the next would be closer than gap */
const spread = (L, pool, n, gap = 0) => {
  const far = new Float32Array(pool.length).fill(9), out = [];
  for (let j = 0; ; ) {
    const a = pool[j] * 3, x = L[a], y = L[a + 1], z = L[a + 2]; let best = 0; out.push(pool[j]); far[j] = -1;
    for (let i = 0; i < pool.length; i++) { if (far[i] < 0) continue; const b = pool[i] * 3, d = (L[b] - x) ** 2 + (L[b + 1] - y) ** 2 + (L[b + 2] - z) ** 2; if (d < far[i]) far[i] = d; if (far[i] > best) { best = far[i]; j = i; } }
    if (out.length === n || best < gap * gap) return out;
  }
};
/** a colour for each dot, well mixed: the one least used around it, in both figures */
const mixed = (...figures) => {
  const tone = [];
  for (let k = 0; k < N; k++) {
    const use = NIGHT.map((_, c) => hash(k * 6 + c) * 0.6);
    for (const [p, s] of figures) for (let i = Math.max(0, k - 110); i < k; i++) { const d = ((p[i][0] - p[k][0]) ** 2 + (p[i][1] - p[k][1]) ** 2) / (s * s); if (d < 5) use[tone[i]] += 1 / d; }
    tone.push(use.indexOf(Math.min(...use)));
  }
  return tone;
};

export class Night extends Stage {
  constructor(gfx) {
    super(gfx, COL.ink); this.span = 11; this.focus.set(0, 3, 0); this.q = v3();
    this.clock = 0; this.want = AWAY; this.out = 0; // the entrance, the figure they are in or on their way to, how many are still on their way
    this.g = this.gv = this.on = this.turn = 0; this.lit = [-1, -1]; this.rings = [9, 9]; this.ring = 9; // the globe's size and how long it has been there; seconds since each country lit up, since the ball last landed in it, since it landed in a figure
    this.w = [1, 0, 0, 0]; this.wv = [0, 0, 0, 0]; this.hand = null; this.wind = v3(); this.press = 0; this.reachR = 1; // how much of each camera shot; the pointer
    this.plan(); this.make();
  }
  gone() { return this.clock <= 0; }
  /** every place in every figure, and who goes where */
  plan() {
    const num = places(NUM, 510, [-1028, 376, -807, -8, 435, 141, -635, 461, 387, 482]), off = (p) => Math.hypot(p[0] - 9.53, p[1] - 2.69), plus = num.reduce((m, p) => (off(p) < off(m) ? p : m)); num.splice(num.indexOf(plus), 1); // the ball is the heart of the plus
    this.seat = v3(plus[0], plus[1] + LIFT[THOUSAND], 0); this.bowl = v3(2.81, 1.43 + LIFT[FREE], 0);
    const bloom = Array.from({ length: N }, (_, i) => { const r = 0.16 * Math.sqrt(i + 3), a = (i + 1) * PI * (3 - Math.sqrt(5)); return [Math.cos(a) * r, Math.sin(a) * r]; });
    this.to = [null, columns(bloom), columns(num), null, columns(places(ZERO, 999, [-230, -16]))];
    // the globe. Canada and the United States are 13.9% of this land, so 139 of the 999 go there and the others all over the world: the picture must not say that everybody lives in two countries
    const L = Float32Array.from(LAND, (v) => v / 1000), range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i), rest = range(1000, ALL), thin = spread(L, range(0, 1000), 1000, 0.027), pick = [...spread(L, rest, 860), ...spread(L, thin, 139)];
    const lon = (i) => (Math.atan2(L[i * 3], L[i * 3 + 2]) / RAD + 460) % 360, taken = new Set(pick), order = columns(pick.map((i) => [(lon(i) + 180) % 360, L[i * 3 + 1], i])).map((p) => p[2]).concat(range(0, ALL).filter((i) => !taken.has(i))), early = new Set([...thin, ...rest]);
    this.land = Float32Array.from(order.flatMap((i) => [L[i * 3], L[i * 3 + 1], L[i * 3 + 2]]));
    this.who = Int8Array.from(order, (i) => (i < 1000 ? +WHO[i] : -1)); this.early = Uint8Array.from(order, (i) => +early.has(i)); // which country; is it there before its country lights up? (their coasts are drawn finer than the others)
    this.far = Float32Array.from(order, (i, k) => { const s = STOPS[this.who[k]]; return s ? Math.acos(clamp(L[i * 3] * s.x + L[i * 3 + 1] * s.y + L[i * 3 + 2] * s.z, -1, 1)) : 0; }); // from where the ball lands
    const tone = mixed([this.to[THOUSAND], NUM_S], [this.to[FREE], ZERO_S]); this.base = new Float32Array(ALL * 3); for (let k = 0; k < ALL; k++) (k < N ? NIGHT[tone[k]] : DIM).toArray(this.base, k * 3);
    // the crowd: which figure each dot is in, how long it waits before the next, how far it is from its place, how fast it moves, and a number of its own
    this.at0 = new Uint8Array(ALL).fill(GLOBE).fill(AWAY, 0, N); this.wait = new Float32Array(ALL); this.E = new Float32Array(ALL * 3); this.V = new Float32Array(ALL * 3); this.h = Float32Array.from({ length: ALL }, (_, k) => hash(k + 0.5));
  }
  make() {
    const inst = (a) => new THREE.InstancedBufferAttribute(a, 4).setUsage(THREE.DynamicDrawUsage), geo = (this.geo = new THREE.InstancedBufferGeometry()), spot = new THREE.InstancedBufferGeometry();
    for (const g of [geo, spot]) { g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); }
    this.P = inst(new Float32Array(ALL * 4)); this.C = inst(new Float32Array(ALL * 4)); for (let k = 0; k < ALL; k++) this.C.array.set(this.base.subarray(k * 3, k * 3 + 3), k * 4);
    geo.setAttribute("aP", this.P); geo.setAttribute("aC", this.C); geo.instanceCount = N; spot.setAttribute("aP", inst(new Float32Array([0, 0, 0, 1]))); spot.instanceCount = 1;
    this.light(); const lamp = (l) => l.color.clone().multiplyScalar(l.intensity / PI), u = (this.u = { uSun: { value: this.sun.position.clone().sub(this.focus).normalize() }, uSunC: { value: lamp(this.sun) }, uSky: { value: lamp(this.hemi) }, uGround: { value: new THREE.Color() }, uBall: { value: new THREE.Vector4(0, 99, 0, 1) } });
    const own = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }; // the alpha only smooths the edge: the canvas must stay opaque, or the page shines through
    this.dots = new THREE.Mesh(geo, new THREE.ShaderMaterial({ ...DOT, uniforms: u, alphaToCoverage: true, ...own }));
    const mark = (g, k, r = 1, noise = 1) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...MARK, uniforms: { uSun: u.uSun, uG: { value: new THREE.Vector4(0, -4000, 0, 4000) }, uK: { value: v3(k, r, noise) } }, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor, depthWrite: false })); m.renderOrder = 1; return m; };
    this.shade = mark(geo, -0.75, 1.9, 0); this.pool = mark(spot, 0.5); this.under = mark(spot, -0.55);
    this.globe = new THREE.Mesh(new THREE.SphereGeometry(RG, 96, 64), paint("#24336B", 0.92, { grain: 0.03 })); this.globe.castShadow = this.globe.receiveShadow = true;
    this.ball = ball(this.gfx); this.round = this.ball.geometry; this.fine = new THREE.SphereGeometry(BALL, 96, 96); // when the ball fills the screen its outline must not show corners
    this.b = { p: HEART.clone(), n: v3(0, 1, 0), s: 1, y: 1, i: 0 }; this.leg = null; this.since = 0; this.pace = v3(); // where the ball is, the way it is on, how long it has been home, how fast it moves
    this.noSky = [this.dots, this.shade, this.pool, this.under, this.globe, this.ball]; this.noSky.forEach((m) => (m.frustumCulled = false)); this.scene.add(...this.noSky);
  }

  /* ---------- the flock ---------- */
  /** the figures breathe: a slow swell runs through them */
  swell(x) { return Math.sin(this.t * 1.1 - x * 0.3); }
  /** where dot k belongs in figure f right now, into this.q */
  place(f, k) {
    if (f === AWAY) return this.q.copy(this.b.p); // inside the ball, wherever that is
    if (f === GLOBE) return this.turned(this.land[k * 3], this.land[k * 3 + 1], this.land[k * 3 + 2], RG * this.g + 0.04, this.q);
    const p = this.to[f][k]; if (f === BLOOM) { const c = Math.cos(this.turn), s = Math.sin(this.turn); return this.q.set(HEART.x + p[0] * c - p[1] * s, HEART.y + p[0] * s + p[1] * c, 0.5 * Math.sin(k * 1.7)); }
    const w = this.swell(p[0]); return this.q.set(p[0], p[1] + LIFT[f] + 0.06 * w, 0.25 * w);
  }
  /** a point r away from the middle of the globe, turned with it */
  turned(x, y, z, r, q) { const [c, s, C, S] = this.rot, a = z * c - x * s; return q.set((x * c + z * s) * r, RG * this.g + (y * C - a * S) * r, (y * S + a * C) * r); }
  fly(d) {
    const { E, V, at0, wait, h, q, base, far, who, lit, rings, want, hand, wind, reachR } = this, P = this.P.array, C = this.C.array, R = RG * this.g, n = this.g > 0.02 ? ALL : N, push = reachR * (0.26 + 0.9 * this.press), front = this.ring * 11, B = this.b.p; let out = 0;
    for (let k = 0; k < n; k++) {
      const i = k * 3, o = k * 4;
      if (k < N && at0[k] !== want && (wait[k] -= d) <= 0) { // off to the next figure: from here on, how far it is from its new place
        this.place(at0[k], k); E[i] += q.x; E[i + 1] += q.y; E[i + 2] += q.z; this.place(want, k); E[i] -= q.x; E[i + 1] -= q.y; E[i + 2] -= q.z;
        if (at0[k] === AWAY) { const a = h[k] * 40, s = (h[k] * 49) % 7; V[i] = Math.cos(a) * s; V[i + 1] = Math.sin(a) * s; V[i + 2] = (((h[k] * 13) % 1) - 0.5) * 22; } // the burst goes all ways
        at0[k] = want;
      }
      const f = at0[k]; this.place(f, k); let x = E[i], y = E[i + 1], z = E[i + 2], ux = 0, uy = 0, uz = 0; const l2 = x * x + y * y + z * z, l = Math.sqrt(l2), s = 1 / Math.sqrt(1 + l2 / 2); let K = (f === AWAY ? 260 : f === THOUSAND ? 140 : 90) * (0.8 + 0.4 * h[k]) * s, D = f === THOUSAND ? 13.5 : 11; if (l > 0.5) out++;
      // around the pointer, home lies a little farther out and is dragged along
      if (hand) { const a = q.x - hand.x, b = q.y - hand.y, c = q.z - hand.z, e = (a * a + b * b + c * c) / (reachR * reachR); if (e < 5) { const g = Math.exp(-e), m = (push * g) / (reachR * Math.sqrt(e) + 0.02); ux = a * m + wind.x * g; uy = b * m + wind.y * g; uz = c * m - (f === GLOBE ? 0 : push * g); K *= 1 + 1.4 * g; } }
      // pulled home, slowed down, and turned aside while it is still far away: all of them the same way round, which is the swirl
      const S = 44 * s * (l2 / (l2 + 1.5)), flat = f === BLOOM || f === AWAY, az = flat ? 1 : f === GLOBE ? 0.1 : 0.35, ay = flat ? 0.2 : 1;
      V[i] += (S * (ay * z - az * y) - K * (x - ux) - D * V[i]) * d; V[i + 1] += (S * az * x - K * (y - uy) - D * V[i + 1]) * d; V[i + 2] += (-S * ay * x - K * (z - uz) - D * V[i + 2]) * d;
      x += V[i] * d; y += V[i + 1] * d; z += V[i + 2] * d;
      if (R > 0.1) { // nobody flies through the globe: what it stops goes on along it, toward home
        const a = q.x + x, b = q.y + y - R, c = q.z + z, r = Math.hypot(a, b, c) || 1, m = R + 0.04;
        if (r < m) { const u = (m - r) / r, v = Math.min(0, (V[i] * a + V[i + 1] * b + V[i + 2] * c) / r), e = (x * a + y * b + z * c) / (r * r), tx = a * e - x, ty = b * e - y, tz = c * e - z, w = -v / (Math.hypot(tx, ty, tz) + 0.2); x += a * u; y += b * u; z += c * u; V[i] += tx * w - (a / r) * v; V[i + 1] += ty * w - (b / r) * v; V[i + 2] += tz * w - (c / r) * v; }
      }
      const low = P[o + 3] - q.y; if (y < low) { y = low; V[i + 1] = Math.abs(V[i + 1]) * 0.4; } // nor through the floor
      // where the ball comes down a ring runs out and lifts them a little; on the globe the first one lights its country up
      const w = who[k], late = far[k] * 0.9, on = w >= 0 && lit[w] > late;
      if (f === GLOBE) { const e = w < 0 ? -1 : rings[w] - late, j = on && lit[w] - late <= d ? 3.4 : e > 0 && e <= d ? 2.6 * Math.exp(-far[k] * 5) : 0; if (j) { V[i] += (q.x / R) * j; V[i + 1] += ((q.y - R) / R) * j; V[i + 2] += (q.z / R) * j; } }
      else if (front < 30) { const a = Math.hypot(q.x - B.x, q.y - B.y), e = front - a; if (e > 0 && e <= 11 * d) V[i + 1] += 2.4 * Math.exp(-a * 0.09); }
      E[i] = x; E[i + 1] = y; E[i + 2] = z;
      // size and colour follow: bright in the air, dim on the globe, bright again when its country lights up
      let r = f === AWAY ? 0.115 * clamp(l / 1.5) : f === FREE ? ZERO_S * 0.47 : f !== GLOBE ? NUM_S * 0.47 : (on ? 0.056 : this.early[k] ? 0.046 : 0) + 0.06 * clamp((l - 0.6) / 3); if (k >= N && this.on < h[k] * 0.5) r = 0;
      const e = 1 - Math.exp(-d * (on ? 14 : 7)), t = f !== GLOBE ? 0 : on || k >= N ? 1 : clamp(1.4 - l * 0.7), c = on ? LIT[w] : DIM;
      P[o] = q.x + x; P[o + 1] = q.y + y; P[o + 2] = q.z + z; P[o + 3] += (r - P[o + 3]) * e;
      C[o] += (lerp(base[i], c.r, t) - C[o]) * e; C[o + 1] += (lerp(base[i + 1], c.g, t) - C[o + 1]) * e; C[o + 2] += (lerp(base[i + 2], c.b, t) - C[o + 2]) * e; C[o + 3] = clamp(1 - l) * (f === GLOBE ? 0.3 : 0.75);
    }
    this.geo.instanceCount = n; return out;
  }

  /* ---------- the ball ---------- */
  /** the ball at home in figure f, t seconds after it got there, into b: p place, n what is up for it, s size, y squash, i which landing */
  home(f, t, b) {
    b.n.set(0, 1, 0); b.s = b.y = 1; b.i = 0; if (f < THOUSAND) { b.p.copy(HEART); if (f === BLOOM) b.s = SMALL; return b; }
    const h = hopAt(f === GLOBE ? TOUR : REST, lap(f, t), { g: f === GLOBE ? 36 : 70 }); b.i = h.i;
    if (f === GLOBE) { // along the great circle between its two stops
      const x = h.p.x, an = STOPS[0].angleTo(STOPS[1]), c = v3().addScaledVector(STOPS[0], Math.sin((1 - x) * an) / Math.sin(an)).addScaledVector(STOPS[1], Math.sin(x * an) / Math.sin(an));
      this.turned(c.x, c.y, c.z, 1, b.n); b.n.y -= RG * this.g; this.turned(c.x, c.y, c.z, RG * this.g + 0.09 + h.p.y, b.p); b.y = h.y; return b;
    }
    const up = h.p.y - BALL, seat = f === FREE ? this.bowl : this.seat, w = this.swell(seat.x); b.p.set(seat.x, seat.y + 0.06 * w, 0.25 * w);
    if (f === FREE) { b.p.y += up; b.y = h.y; } else { b.s = SMALL * (1 + up); b.p.z += Math.max(0, up); } // one of the thousand has no room to hop: it comes out toward us
    return b;
  }
  /** the entrance: falls from above the screen, bounces once and hangs in the air. Run backwards it is the way out */
  drop(t, b) {
    const up = BURST - FALL - 0.05, top = Math.max(12, this.at(this.gfx.W / 2, -BALL * 60, HEART, v3(0, 0, 1)).y); b.n.set(0, 1, 0); b.i = 0; b.s = 1 + 0.16 * smooth(BURST - 0.12, BURST, t); b.p.set(0, BALL, 0);
    if (t < FALL) { b.p.y = top - (top - BALL) * (t / FALL) ** 2; b.y = 1 + 0.13 * (t / FALL); }
    else if (t < FALL + 0.05) { b.y = 1 - 0.26 * Math.sin((PI * (t - FALL)) / 0.05); b.p.y = BALL * b.y; }
    else { const u = (BURST - t) / up; b.p.y = HEART.y - (HEART.y - BALL) * u * u; b.y = 1 + 0.1 * u; }
  }
  /** the ball sets off for figure f. If it was in the air it keeps its speed at first */
  send(f, from) {
    const b = this.b, air = !!this.leg || b.y > 1.001, to = this.home(f, 0, { p: v3(), n: v3() }).p, l = to.distanceTo(b.p), D = [0.62, 0.3, 1.25][f] ?? clamp(0.55 + l * 0.055, 0.6, 1.15), H = [0.4, 0, 0.8][f] ?? 2.2;
    this.leg = { p: b.p.clone(), s: b.s, D, H, B: f === GLOBE && from !== FREE ? 3.4 : f === FREE ? 1.6 : 0, v: v3() }; this.since = 0; // seconds, how high, how far round the front
    if (air) { this.leg.v.copy(this.pace).sub(to.sub(b.p).divideScalar(D)); this.leg.v.y -= (4 * H) / D; }
  }
  /** how long the ball will still lie where it is, 0 while it moves */
  rest() { const f = this.want, t = lap(f, this.since), o = f >= THOUSAND && !this.leg && (f === GLOBE ? TOUR : REST)[this.b.i]; return o && t > o.t + 0.1 && t < o.hold ? o.hold - t : 0; }
  roll(d) {
    const b = this.b, was = b.p.clone(), f = this.want; if (this.dive <= 0 || !this.rest()) this.since += d; // it does not hop off while it grows
    if (this.leg) {
      const L = this.leg, t = this.since, u = clamp(t / L.D), k = 4 * u * (1 - u); this.home(f, 0, b); b.p.lerpVectors(L.p, b.p, f === THOUSAND ? smooth(0, 1, u) : u).addScaledVector(L.v, t * Math.exp(-t * 7)); b.p.y += L.H * k; b.p.z += L.B * k;
      b.s = lerp(L.s, b.s, smooth(0, 1, u)); b.n.set(0, 1, 0); b.y = 1 + 0.08 * Math.abs(1 - 2 * u); if (u >= 1) { this.leg = null; this.since = 0; this.i = -1; }
    } else if (f === AWAY) this.drop(Math.min(this.clock, BURST), b);
    else { this.home(f, this.since, b); if (b.i !== this.i) this.landed(f, (this.i = b.i)); }
    const G = RG * this.g, a = b.p.clone().setY(b.p.y - G), m = G + 0.09 + BALL * b.s; if (G > 0.1 && a.length() < m) b.p.copy(a.setLength(m)).setY(a.y + G); // not through the globe either
    if (d > 0) this.pace.copy(b.p).sub(was).divideScalar(d);
    const B = this.ball; B.visible = this.clock > 0; B.position.copy(b.p); B.quaternion.setFromUnitVectors(v3(0, 1, 0), b.n); B.squash(b.y, b.s); this.u.uBall.value.set(b.p.x, b.p.y, b.p.z, f === GLOBE ? BALL * b.s : 0.001);
  }
  landed(f, i) {
    if (f === GLOBE) { const w = i % 2; if (this.lit[w] < 0) this.lit[w] = 0; this.rings[w] = 0; return; }
    if (i === 0 || i === 3) this.ring = 0; if (f !== FREE) return;
    for (let k = 0; k < N; k++) { const p = this.to[FREE][k], x = p[0] - this.bowl.x, y = p[1] + LIFT[FREE] - this.bowl.y + BALL; this.V[k * 3 + 1] -= [3.2, 1.6, 0.8, 3.2][i] * Math.exp(-(x * x + y * y) / 0.5); } // the dots under it give way
  }

  /* ---------- time ---------- */
  step(dt) {
    this.pose(); this.reach(dt); const n = Math.max(1, Math.ceil(dt / 0.0175)); for (let i = 0; i < n; i++) this.tick(dt / n);
    this.pose(); this.P.needsUpdate = this.C.needsUpdate = true; this.u.uGround.value.copy(this.hemi.groundColor).multiplyScalar(this.hemi.intensity / PI);
    const B = this.ball; B.geometry = this.dive > this.dotR * 3 ? this.fine : this.round; this.grow(B, this.b.p); if (this.dive > 0) B.scale.multiplyScalar(lerp(this.b.s, 1, smooth(1, 3, this.dive / this.dotR))); // the way out can start from any beat: from the size the ball has there
    B.castShadow = (this.want === GLOBE || this.want === AWAY) && this.dive < this.dotR * 1.4; // no dot of a figure throws a shadow on the floor
  }
  tick(d) {
    this.t += d; this.turn += d * 0.8; const here = this.beat >= 0, was = this.want;
    if (here) this.clock = Math.min(OPEN, this.clock + d);
    else { const end = was === AWAY && !this.leg && this.out < 60 ? 0 : BURST; this.clock = Math.max(Math.min(this.clock, end), this.clock - d * (this.clock > BURST ? 2.5 : 1.5)); } // on the way out the ball waits for the last of them
    const want = !here || this.clock < BURST ? AWAY : this.clock < OPEN ? BLOOM : Math.min(2, Math.floor(this.beat + 1e-4)) + THOUSAND;
    if (want !== was) { this.want = want; this.wait.forEach((_, k) => (this.wait[k] = want === THOUSAND ? 0.08 * this.h[k] + 0.14 * (k / N) : 0.15 * this.h[k] + (want === BLOOM ? -0.1 : want === AWAY ? 0 : 0.26 * (want === GLOBE ? 1 - k / N : k / N)))); this.send(want, was); }
    // the globe swells up from the floor, and shrinks back into it. It sways, North America toward us
    const up = want === GLOBE, spin = (100 + 7 * Math.sin(this.t * 0.5)) * RAD, tilt = (41 + 2 * Math.sin(this.t * 0.37)) * RAD; this.rot = [Math.cos(spin), Math.sin(spin), Math.cos(tilt), Math.sin(tilt)];
    this.gv += (up ? 28 * (1 - this.g) - 9.6 * this.gv : -46 * (this.g + 0.07) - 14 * this.gv) * d; this.g += this.gv * d; if (this.g < 0) this.g = this.gv = 0; const g = this.g; this.on = up && (g > 0.9 || this.on) ? this.on + d : 0;
    this.ring += d; for (const w of [0, 1]) { if (this.lit[w] >= 0) this.lit[w] = up ? this.lit[w] + d : -1; this.rings[w] += d; }
    this.out = this.fly(d); this.roll(d);
    this.globe.visible = this.shade.visible = this.under.visible = g > 0.02; this.globe.scale.setScalar(Math.max(0.01, g)); this.globe.position.y = RG * g; this.shade.material.uniforms.uG.value.set(0, RG * g, 0, RG * g); this.under.scale.set(5.2 * g, 1, 5.2 * g);
    this.dots.visible = this.pool.visible = this.clock > 0; this.pool.material.uniforms.uK.value.x = 0.5 * smooth(0, 0.6, this.clock); this.pool.scale.set(14, 1, 14); this.pool.position.z = 1.5;
    this.w.forEach((w, i) => { this.wv[i] += (18 * ((i === Math.max(0, want - 1) ? 1 : 0) - w) - 8.5 * this.wv[i]) * d; this.w[i] += this.wv[i] * d; });
  }
  pose() {
    const k = smooth(BURST, OPEN, this.clock), S = [
      { c: [0, lerp(3.1, 5, k), 0], w: lerp(7.6, 11, k), h: lerp(7.6, 11, k), yaw: 0, pitch: 8 }, // close to the dot, and back as it bursts
      { c: [-0.42, this.portrait ? 5.2 : 3.7, 0], w: 23.2, h: 7.6, yaw: -5, pitch: 8 }, { c: [0, RG, 0], w: RG * 2.08, h: RG * 2.1, yaw: 0, pitch: 9 }, { c: [0.04, 4.3, 0], w: 11.4, h: 8.5, yaw: 5, pitch: 8 }].map((s) => this.shot({ ...s, fov: 24 }, this.slot));
    let s = S[0], sum = this.w[0]; for (let i = 1; i < 4; i++) { sum += this.w[i]; s = this.mix(s, S[i], sum > 1e-5 ? this.w[i] / sum : 0); } this.look(s);
  }

  /* ---------- the pointer ---------- */
  /** the pointer as a point on the figure or on the globe. It pushes hard while it moves and softly when it rests: the figure stays readable under it */
  reach(dt) {
    const f = this.want, p = this.ptr, was = this.hand; this.press *= Math.exp(-dt * 2.4); this.wind.set(0, 0, 0); this.hand = null; if (!p || this.dive > 0 || f < THOUSAND) return;
    let q = this.at(p.x, p.y, v3(), v3(0, 0, 1)); if (f === GLOBE) { const o = this.cam.position, c = v3(0, RG, 0), r = q.clone().sub(o).normalize(), b = r.dot(c.clone().sub(o)), h = o.distanceToSquared(c) - b * b; if (h > RG * RG) return; q = o.clone().addScaledVector(r, b - Math.sqrt(RG * RG - h)); }
    this.hand = q; this.reachR = clamp(34 / this.px(q).k, 1.05, 2); if (was && dt) { this.wind.subVectors(q, was).multiplyScalar(0.02 / dt).clampLength(0, 0.5); this.press = Math.max(this.press, clamp(this.wind.length() * 5)); }
  }
  /** is that the ball, lying still? Then a click makes it hop */
  hit(x, y) { const p = this.px(this.b.p); return this.want >= GLOBE && this.rest() > 0 && Math.hypot(p.x - x, p.y - y) < Math.max(26, BALL * 1.3 * p.k); }
  /** a click anywhere else: a ring runs outward through the dots */
  poke() {
    this.reach(0); const c = this.hand, { E, V, at0, q } = this; if (!c) return; if (this.hit(this.ptr.x, this.ptr.y)) { this.since += this.rest(); return; }
    for (let k = 0; k < this.geo.instanceCount; k++) { const i = k * 3; this.place(at0[k], k); const x = q.x + E[i] - c.x, y = q.y + E[i + 1] - c.y, z = q.z + E[i + 2] - c.z, l = Math.hypot(x, y, z) || 1, j = (26 * Math.exp((-l * l) / 5)) / l; V[i] += x * j; V[i + 1] += y * j; V[i + 2] += z * j; }
  }
}
