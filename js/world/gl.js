/* =========================================================================
   PMTK 3D — the renderer, the light and the paper look every scene shares.

   A Stage is one small world (the headline, the pop-up book, the calendar…):
   its own scene, camera, sun and floor colour. home.js plays them one after
   another behind the home page; page.js puts one in the header of an inner page.

   The light: a low sun with shadows that soften with distance, plus a sky whose
   shade comes from a height map of the scene seen from above, so things sit on
   the floor instead of floating. An unshaded floor is exactly its CSS colour.
   ========================================================================= */
import * as THREE from "../vendor/three.module.min.js?v=0.170.0";
export { THREE };

/* ---------- numbers ---------- */
export const PI = Math.PI;
export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const seg = (v, a, b) => clamp((v - a) / (b - a));
export const smooth = (a, b, v) => { const k = seg(v, a, b); return k * k * (3 - 2 * k); };
export const smoother = (a, b, v) => { const k = seg(v, a, b); return k * k * k * (k * (k * 6 - 15) + 10); };
/** critically damped: 0 to 1, never past it */
export const settle = (t, k = 9) => (t <= 0 ? 0 : 1 - (1 + k * t) * Math.exp(-k * t));
/** springy: passes 1 a little and comes back. f = swings a second, z = damping */
export const spring = (t, f = 2.2, z = 0.62) => { if (t <= 0) return 0; const w = 2 * PI * f, s = Math.sqrt(1 - z * z), d = w * s * t; return 1 - Math.exp(-z * w * t) * (Math.cos(d) + (z / s) * Math.sin(d)); };
/** a knock: 0, swings out, dies away */
export const knock = (t, f = 2.2, k = 7) => (t <= 0 ? 0 : Math.exp(-k * t) * Math.sin(2 * PI * f * t));
export const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/* ---------- colours ---------- */
export const COL = { ink: "#1B2340", paper: "#F6F1E7", card: "#FFFCF5", dot: "#E8613C", green: "#1F7A4D", blue: "#2D5BD7", purple: "#7A4BD6", gold: "#F2B33D", tan: "#DCD0B6", sky: "#CFE1F2" };
export const lin = (c) => new THREE.Color(c);

/* ---------- what every material knows: the height map, the quality level ---------- */
const SUN = 2.62, SUN_COL = lin("#FFF4E4"), SKY = 1.44, SKY_COL = lin("#F4F6FF"), SUN_DIR = v3(-5, 8, 8.6).normalize();
export const U = { uH: { value: null }, uHc: { value: new THREE.Vector4(0, 0, 12, 0) }, uAO: { value: 1 } };
const LV = [[12, 24, 16], [8, 14, 10], [6, 9, 7], [5, 7, 5]]; // how many looks per pixel: for blockers, for the blur, for the sky
const SAVES = [1, 0.62, 0.73, 0.47], EASY = 13; // what each level costs compared with the one before; the longest one frame may take the chip, in ms (60 a second leaves 16.7)
const made = new Set(); let PQ = 0;
const defs = (m) => { const [b, s, a] = LV[PQ]; m.defines = { ...(m.defines || {}), PM_NB: b, PM_NS: s, PM_NA: a }; m.needsUpdate = true; };

// soft shadows: look for what blocks the sun, then blur by how far away it is. Where nothing does (most of the floor), or everything does, the blur is skipped.
// PQ (0 best … 3 lightest) is a constant, so the loops have fixed lengths: graphics drivers on Windows compile that much faster.
// Just after an update a browser may still hold a few older files, and this one can then run twice: the change must only be made once.
if (!THREE.ShaderChunk.shadowmap_pars_fragment.includes("pmIgn")) THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment
  .replace("float texture2DCompare(", `float pmIgn( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( .06711056, .00583715 ) ) ) ); }
    float pmD( sampler2D m, vec2 uv ) { return unpackRGBAToDepth( textureLod( m, uv, 0. ) ); }
    float texture2DCompare(`)
  .replace(/#if defined\( SHADOWMAP_TYPE_PCF \)[\s\S]*?#elif defined\( SHADOWMAP_TYPE_PCF_SOFT \)/, `#if defined( SHADOWMAP_TYPE_PCF )
      float a0 = pmIgn( gl_FragCoord.xy ) * 6.2831853, z0 = shadowCoord.z, near = pmD( shadowMap, shadowCoord.xy ), cnt = step( near, z0 - .0004 ), srch = shadowRadius * .05, tx = 1. / shadowMapSize.x; near *= cnt;
      for ( int i = 1; i < PM_NB; i ++ ) { float r = sqrt( float( i ) / float( PM_NB - 1 ) ) * srch, an = a0 + float( i ) * 2.3999632; float d = pmD( shadowMap, shadowCoord.xy + vec2( cos( an ), sin( an ) ) * r ); float hit = step( d, z0 - r * .035 - .0004 ); near += d * hit; cnt += hit; }
      if ( cnt < .5 ) shadow = 1.; else if ( cnt > float( PM_NB ) - .5 ) shadow = 0.; else {
      float pen = clamp( ( z0 - near / cnt ) * shadowRadius, 1.7 * tx, srch * 1.15 ), sum = 0.;
      for ( int i = 0; i < PM_NS; i ++ ) { float r = sqrt( ( float( i ) + .5 ) / float( PM_NS ) ) * pen, an = a0 + float( i ) * 2.3999632; float d = pmD( shadowMap, shadowCoord.xy + vec2( cos( an ), sin( an ) ) * r ); sum += smoothstep( -.0011, -.0001, d - z0 + r * .03 ); }
      shadow = sum / float( PM_NS ); }
      vec2 e2 = abs( shadowCoord.xy - .5 ) * 2.; shadow = mix( shadow, 1., smoothstep( .9, 1., max( e2.x, e2.y ) ) );
    #elif defined( SHADOWMAP_TYPE_PCF_SOFT )`)
  .replace("return mix( 1.0, shadow, shadowIntensity );", `shadow -= dFdx( shadow ) * ( mod( floor( gl_FragCoord.x ), 2. ) - .5 ); shadow -= dFdy( shadow ) * ( mod( floor( gl_FragCoord.y ), 2. ) - .5 ); // share each look with the pixels next door
      return mix( 1.0, shadow, shadowIntensity );`);

const VERT_A = "#include <common>\nvarying vec3 wP;", VERT_B = `#include <project_vertex>
  vec4 wq = vec4( transformed, 1. );
  #ifdef USE_INSTANCING
    wq = instanceMatrix * wq;
  #endif
  wP = ( modelMatrix * wq ).xyz;`;
const SKY_GLSL = `
  varying vec3 wP; uniform sampler2D uH; uniform vec4 uHc; uniform float uAO;
  float pmLook( int i, vec2 q, float y, vec2 hs, float a0, vec2 nd, float side ) {
      float t = ( float( i ) + .5 ) / float( PM_NA ), r = .06 + 2.7 * t * t, an = a0 + float( i ) * 2.3999632; vec2 d = vec2( cos( an ), sin( an ) );
      float h = textureLod( uH, ( q + d * r - uHc.xy ) * hs + .5, 0. ).r - y - .03;
      return max( h, 0. ) / sqrt( h * h + r * r + 1e-4 ) * ( 1. - smoothstep( 4., 9., h ) ) * mix( 1., max( dot( d, nd ), 0. ) * 1.4, side );
  }
  float pmSky( vec3 p, vec3 n ) {
    vec2 hs = vec2( 1., -1. ) / ( 2. * uHc.z ), c = ( p.xz - uHc.xy ) * hs + .5; if ( uAO < .01 || c.x < 0. || c.y < 0. || c.x > 1. || c.y > 1. ) return 1.;
    float a0 = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ) * 6.2831853, o = 0., side = length( n.xz );
    vec2 q = p.xz + n.xz * .12, nd = n.xz / max( side, 1e-3 );
    for ( int i = 0; i < PM_NA; i += 2 ) o += pmLook( i, q, p.y, hs, a0, nd, side );
    if ( o <= 0. ) return 1.; // every second look saw only sky: open floor
    for ( int i = 1; i < PM_NA; i += 2 ) o += pmLook( i, q, p.y, hs, a0, nd, side );
    return 1. - clamp( o / float( PM_NA ) * uAO * 1.05, 0., .92 );
  }`;

/** gives a three.js material the site's light. `paper` adds a faint fibre; `flat` lets it fade to one plain colour */
export function dress(m, o = {}) {
  const u = { ...U, uFlat: { value: 0 }, uFlatCol: { value: lin(COL.dot) }, uGrain: { value: o.grain ?? 0 }, ...(o.uniforms || {}) };
  m.userData.u = u; m.shadowSide = m.side === THREE.DoubleSide ? THREE.DoubleSide : THREE.FrontSide;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace("#include <common>", VERT_A + (o.vertPars || "")).replace("#include <project_vertex>", VERT_B);
    if (o.vert) s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n" + o.vert);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uFlat, uGrain; uniform vec3 uFlatCol;\n" + (o.pars || ""))
      .replace("#include <shadowmap_pars_fragment>", "#include <shadowmap_pars_fragment>\n" + SKY_GLSL)
      .replace("#include <color_fragment>", "#include <color_fragment>\n" + (o.color || "") + (o.grain ? "{ vec3 gp = wP * 9.; float gr = fract( sin( dot( floor( gp * 7. ), vec3( 12.9898, 78.233, 37.719 ) ) ) * 43758.5453 ); diffuseColor.rgb *= 1. + ( gr - .5 ) * uGrain; }\n" : ""))
      .replace("#include <aomap_fragment>", "#include <aomap_fragment>\n{ float sk = pmSky( wP, inverseTransformDirection( normal, viewMatrix ) ); sk -= dFdx( sk ) * ( mod( floor( gl_FragCoord.x ), 2. ) - .5 ); sk -= dFdy( sk ) * ( mod( floor( gl_FragCoord.y ), 2. ) - .5 ); reflectedLight.indirectDiffuse *= sk;\n#ifdef STANDARD\nreflectedLight.indirectSpecular *= .35 + .65 * sk;\n#endif\n}")
      .replace("#include <opaque_fragment>", (o.out || "") + "\noutgoingLight = mix( outgoingLight, uFlatCol, uFlat );\n#include <opaque_fragment>");
  };
  m.customProgramCacheKey = () => "pm" + (o.key || "") + (o.grain ? "g" : "");
  made.add(m); defs(m); return m;
}
export const paint = (color, rough = 0.86, o = {}) => dress(new THREE.MeshStandardMaterial({ color: lin(color), roughness: rough, ...(o.mat || {}) }), { grain: 0.035, ...o });

/* ---------- the floor: exactly the page's colour wherever no shadow falls; a second colour can flood over it ---------- */
const E0 = (() => { const e = SUN * SUN_DIR.y, k = [0, 1, 2].map((i) => (e * SUN_COL.toArray()[i] + SKY * SKY_COL.toArray()[i]) / PI); return new THREE.Vector3(...k); })();
function floorMaterial(st) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, dithering: true }); // soft shade on a dark floor must not show steps
  return dress(m, { key: "floor", uniforms: st.bg.u, pars: BG_GLSL, out: `outgoingLight = pmBg( gl_FragCoord.xy ) * mix( vec3( 1. ), min( outgoingLight / vec3( ${E0.toArray().map((x) => x.toFixed(5)).join(",")} ), vec3( 1. ) ), uShade );` });
}
const BG_GLSL = "uniform vec3 uA, uB, uFl; uniform float uShade; vec3 pmBg( vec2 p ) { return mix( uA, uB, smoothstep( uFl.z + 1., uFl.z - 1., distance( p, uFl.xy ) ) ); }\n";

const FULL = new THREE.PlaneGeometry(2, 2);
const pass = (o) => { const m = new THREE.Mesh(FULL, new THREE.ShaderMaterial({ vertexShader: `void main() { gl_Position = vec4( position.xy, ${o.z ?? "1."}, 1. ); }`, ...o.mat })); m.frustumCulled = false; return m; };

/* ---------- the renderer: one canvas, one quality level that adapts to the computer ---------- */
export class Gfx {
  constructor(canvas, { max = 2 } = {}) {
    if (!canvas.getContext("webgl2", { alpha: true, depth: true, stencil: false, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: "high-performance" })) throw new Error("this browser has no 3D graphics"); // three.js picks up the same context
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, stencil: false, powerPreference: "high-performance" }));
    r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false; r.autoClear = false; r.info.autoReset = false;
    const gl = r.getContext(), ext = gl.getExtension("WEBGL_debug_renderer_info"), name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    this.name = name; this.cpu = /swiftshader|llvmpipe|software|basic render/i.test(name); // no graphics chip
    this.dull = 0; this.max = max; this.canvas = canvas; this.W = this.H = 0; this.slow = 0; this.good = 0; this.jolt = false; this.late = 26; this.doubt = false; this.last = null; this.busy = 0; this.ms = 0; this.ask = ""; this.turn = 0; this.mark = null; this.hold = false; this.rose = 0; this.top = 0; this.rest = 30000; this.built = 0; this.due = 0; this.to = 0; this.settling = null; // what pace() goes by; how long the shaders took to build; settle()
    this.level = /intel|mali-[gt]?[4-6]\d\b|adreno \(tm\) [3-5]\d\d|powervr/i.test(name) && !/iris\(?r?\)? xe|arc/i.test(name) ? 1 : 0; // 0 best … 3 lightest
    this.env = studio(r);
    this.hrt = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
    this.hcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 60); this.hcam.up.set(0, 0, -1);
    this.hmat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: "varying float y; void main() { vec4 q = vec4( position, 1. );\n#ifdef USE_INSTANCING\nq = instanceMatrix * q;\n#endif\nq = modelMatrix * q; y = q.y; gl_Position = projectionMatrix * viewMatrix * q; }", fragmentShader: "varying float y; void main() { gl_FragColor = vec4( y, 0., 0., 1. ); }" });
    this.apply();
  }
  get pixel() { return Math.min(devicePixelRatio || 1, [this.max, 1.5, 1.15, 0.85][this.level]) * [1, 0.8, 0.64, 0.5][this.dull]; }
  apply() { if (PQ !== this.level) { PQ = this.level; made.forEach(defs); } this.sharpen(); }
  sharpen() { U.uAO.value = this.level + this.dull > 2 ? 0 : 1; this.r.setPixelRatio(this.pixel); if (this.W) this.r.setSize(this.W, this.H, false); }
  size(w, h) { if (w === this.W && h === this.H) return false; this.hold = false; this.W = w; this.H = h; this.r.setSize(w, h, false); return true; }
  /** what one frame costs the chip, in ms: four frames against one, because reading a pixel waits until everything is drawn. The best of a few rounds, since a chip that was idle needs a moment to wake up */
  cost() {
    const gl = this.r.getContext(), px = new Uint8Array(4), time = (n) => { const t = performance.now(); while (n--) this.draw(this.last); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; };
    time(1); let one = Math.min(time(1), time(1)), four = 1e3; if (one > 45) return (this.ms = one); // clear enough
    const end = performance.now() + 90; do { four = Math.min(four, time(4)); one = Math.min(one, time(1)); } while (four - one > 9 && performance.now() < end); return (this.ms = Math.max(0, four - one) / 3);
  }
  /** before anything is shown: the best picture this chip draws with ease */
  async pick(stage) {
    this.last = stage; const rush = () => performance.now() + this.built > 7800; // after nine seconds the pages stop waiting and show their pictures (their head scripts): no time left to build all shaders once more
    for (let go = 0; go < 3 && !this.fixed; go++) {
      let ms = this.cost(); for (let i = 0; i < 3 && ms > EASY && ms < 45 && !rush(); i++) { await new Promise((ok) => setTimeout(ok, 60)); ms = Math.min(ms, this.cost()); } // perhaps the computer is only busy opening the page
      this.ms = ms; if (ms <= EASY || this.level > 2) return;
      const now = this.level; for (let m = ms; m > EASY && this.level < 3; ) { const p = this.pixel; this.level++; m *= SAVES[this.level] * (this.pixel / p) ** 2; } // straight to the level that should do
      if (rush()) { this.due = this.level; this.level = now; while (ms > EASY && this.dull < 3) { const p = this.pixel; this.dull++; ms *= (this.pixel / p) ** 2; } return this.sharpen(); } // shown at once with the shaders that are ready, only less sharp: settle() does the rest
      this.apply(); await this.warm(stage);
    }
  }
  /** after such a start in a hurry: builds the shaders of the right level while the page already runs. Twins of the materials ask for them, so the old ones go on drawing; once all are ready, pace() changes over and the picture is sharp. New stages wait for it in warm() */
  settle(...stages) {
    const to = this.due; this.due = 0; if (!to) return; const [b, s, a] = LV[to];
    const twin = (m) => { if (!made.has(m)) return m; const u = m.userData; m.userData = {}; const t = m.clone(); m.userData = u; t.onBeforeCompile = m.onBeforeCompile; t.customProgramCacheKey = m.customProgramCacheKey; t.defines = { ...m.defines, PM_NB: b, PM_NS: s, PM_NA: a }; return t; };
    const build = (S) => { const own = []; S.scene.traverse((o) => { if (o.material) { own.push([o, o.material]); o.material = Array.isArray(o.material) ? o.material.map(twin) : twin(o.material); } }); try { return this.r.compileAsync(S.scene, S.cam); } finally { for (const [o, m] of own) o.material = m; } };
    return (this.settling = (async () => {
      await Promise.all(stages.map(build)); this.to = to; for (let i = 0; i < 20 && this.to; i++) await new Promise((ok) => setTimeout(ok, 50));
      if (this.to) { this.hold = false; this.change(); this.draw(this.last); } // nothing is being drawn just now
      console.info(`PMTK 3D: level ${to} from here on.`);
    })().catch(() => {}).finally(() => (this.settling = null)));
  }
  change() { if (this.to) { this.level = this.to; this.dull = this.to = 0; this.slow = this.good = 0; this.apply(); } else { this.dull += this.turn; this.sharpen(); } this.turn = 0; }
  /** called before every animated frame with the time since the last one. When the chip can't keep up after all, the picture gets less sharp: that is instant, where other shaders would first have to be built. After a good while it gets sharper again.
      Frames can also be late because the page is busy loading, or because a battery saver allows only 30 a second. A plainer picture wouldn't help then, so the chip is asked first */
  pace(ms) {
    if (this.turn || this.to) { // decided since the last frame. A canvas can only change its size once the chip has finished: until then it gets nothing new to draw, and the page goes on
      const gl = this.r.getContext(); if (!this.mark) { this.mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); }
      this.hold = !!this.mark && gl.clientWaitSync(this.mark, 0, 0) === gl.TIMEOUT_EXPIRED; if (this.hold) return;
      gl.deleteSync(this.mark); this.mark = null; this.change();
    }
    if (this.fixed || this.ask || performance.now() < this.busy) return; const jolt = ms > 400, again = this.jolt; this.jolt = jolt; if (jolt && !again) return; // one long wait is a hitch, two in a row are a slow computer
    if (ms > this.late) { this.slow += Math.min(9, ms / 26); this.good = 0; } else if (++this.good > 30) this.slow = Math.max(0, this.slow - 1);
    if (this.slow >= 36 && this.dull < 3) { this.slow = 0; this.ask = "down"; } else if (this.good > 240) { this.good = 0; this.doubt = false; if (this.dull && performance.now() > this.top) this.ask = "up"; } // draw() puts the question
  }
  /** how long is the chip busy with the frame just drawn? A mark behind it tells, and the page doesn't have to wait for the answer. When the page itself was too busy to look, nobody knows, and nothing changes */
  probe(way) {
    const gl = this.r.getContext(), mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), t = performance.now(); this.ask = mark ? "wait" : ""; if (!mark) return; gl.flush(); let still = 0; // so long it was busy for certain
    const look = () => {
      const ms = performance.now() - t; if (gl.clientWaitSync(mark, 0, 0) === gl.TIMEOUT_EXPIRED) { still = ms; if (ms < 100) return setTimeout(look, 1); } gl.deleteSync(mark); this.ask = "";
      if (way === "up") { if (ms * 1.6 < 26) { this.turn = -1; this.rose = t; this.slow = 0; } else if (still * 1.6 > 26) this.top = t + this.rest; }
      else if (ms < 26) this.late = 45; // quick enough: 30 frames a second it is
      else if (still < 18) this.slow = 18;
      else if (!this.doubt) { this.doubt = true; this.slow = 18; } // two bad times in a row count
      else { this.doubt = false; this.turn = 1; if (this.rose) this.rest *= 4; this.rose = 0; this.top = t + this.rest; } // no new try for a while, and four times longer after each one that was too much
    }; setTimeout(look, 1);
  }
  /** builds every shader a stage needs before it is first seen; sides without a material are simply not drawn */
  async warm(stage) { await this.settling; stage.scene.traverse((o) => { if (Array.isArray(o.material)) o.material = o.material.map((m) => m ?? new THREE.MeshBasicMaterial({ visible: false })); }); const t = performance.now(); await this.r.compileAsync(stage.scene, stage.cam); this.built = performance.now() - t; }
  /** one picture with everything in it, before anybody looks: the shaders of the shadows are only built when something throws one, and the first real frame would have to wait for them */
  rehearse(stage) { const was = [], sky = stage.noSky; stage.noSky = []; stage.scene.traverse((o) => { if (!o.isLight) { was.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; } }); this.draw(stage); stage.noSky = sky; for (const [o, v, f] of was) { o.visible = v; o.frustumCulled = f; } }
  /** draws one stage */
  draw(stage) {
    if (this.hold) return; const r = this.r, px = this.pixel; if (r.getPixelRatio() !== px) this.sharpen(); this.last = stage; r.setRenderTarget(null); r.clear(); // zoomed in, or moved to a sharper screen: draw as sharp as that
    if (U.uAO.value > 0) { // the height map for the sky's shade
      const c = this.hcam, S = stage.span; c.left = c.bottom = -S; c.right = c.top = S; c.position.set(stage.focus.x, 50, stage.focus.z); c.lookAt(stage.focus.x, 0, stage.focus.z); c.updateProjectionMatrix(); c.updateMatrixWorld();
      U.uHc.value.set(stage.focus.x, stage.focus.z, S, 0); const hide = [stage.floor, stage.back, ...stage.noSky], was = hide.map((o) => o.visible); hide.forEach((o) => (o.visible = false));
      stage.scene.overrideMaterial = this.hmat; r.setRenderTarget(this.hrt); r.setClearColor(0x000000, 1); r.clear(); r.render(stage.scene, c); stage.scene.overrideMaterial = null; r.setRenderTarget(null); hide.forEach((o, i) => (o.visible = was[i]));
      U.uH.value = this.hrt.texture;
    }
    stage.light(); const fl = stage.bg; fl.u.uFl.value.set(fl.x * px, (this.H - fl.y) * px, fl.r * px);
    stage.sun.shadow.map = this.smap || null; r.shadowMap.needsUpdate = true; r.render(stage.scene, stage.cam); this.smap = stage.sun.shadow.map; // one shadow map serves every stage
    if (this.ask === "down" || this.ask === "up") this.probe(this.ask);
  }
}

/** the room the glossy things reflect: a big soft window, a strip light, a warm wall */
function studio(r) {
  const s = new THREE.Scene(); s.background = lin("#F6F1E7").multiplyScalar(0.55);
  for (const [x, y, z, w, h, p] of [[-7, 9, 6, 7, 7, 5], [9, 5, 5, 1.6, 9, 4], [0, 12, -2, 12, 4, 2.2]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: lin("#ffffff").multiplyScalar(p), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); }
  const g = new THREE.PMREMGenerator(r), t = g.fromScene(s, 0.01, 0.1, 100).texture; g.dispose(); return t;
}

/* ---------- one small world ----------
   What every stage offers the page:
     step(dt)        moves everything on by dt seconds (0 is allowed), then poses the camera with look()
     beat            set from outside. Below 0: put everything away, only the bare floor stays. 0, 1, 2 …: the steps of its story, may be fractional.
                     Crossing a step starts a movement that plays in real time with springs, and plays back when beat goes back.
     gone()          true once everything is put away
     slot            the part of the screen the model may use, [left, top, right, bottom] from 0 to 1
     fit             how much of the canvas' height is really in view (phones: the browser's bars cover the rest); slots shrink to it
     touch(x, y) / touch(null), down(x, y), up(), poke()     the pointer, in CSS pixels
     dive, diveCol   the way out: the dot grows to dive pixels and turns diveCol, the next world's floor colour (see grow())        */
export class Stage {
  constructor(gfx, bg = COL.paper) {
    this.gfx = gfx; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(30, 1, 0.1, 400); this.focus = v3(); this.span = 12; this.noSky = []; this.slot = [0, 0, 1, 1]; this.beat = 0; this.dive = 0; this.diveCol = COL.dot; this.ptr = null; this.t = 0; this.par = { x: 0, y: 0 }; this.fit = 1; this.dotR = 20; this.fullDive = 0;
    this.bg = { x: 0, y: 0, r: 0, u: { uA: { value: lin(bg) }, uB: { value: lin(bg) }, uFl: { value: v3(0, 0, -10) }, uShade: { value: 1 } } };
    this.sun = new THREE.DirectionalLight(SUN_COL, SUN); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.camera.near = 1; this.sun.shadow.camera.far = 90; this.sun.shadow.bias = -0.0002; this.sun.shadow.normalBias = 0.035;
    this.hemi = new THREE.HemisphereLight(SKY_COL, 0xffffff, SKY); this.scene.add(this.sun, this.sun.target, this.hemi);
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), floorMaterial(this)); this.floor.rotation.x = -PI / 2; this.floor.receiveShadow = true; this.scene.add(this.floor);
    this.back = pass({ z: ".99999", mat: { uniforms: this.bg.u, depthWrite: false, fragmentShader: BG_GLSL + "void main() { gl_FragColor = vec4( pmBg( gl_FragCoord.xy ), 1. );\n#include <colorspace_fragment>\n}" } }); this.back.renderOrder = -10; this.scene.add(this.back);
    this.tmp = new THREE.Color();
  }
  /** floor colour now, and the colour that floods in from (x, y) out to radius r, in CSS pixels */
  tint(a, b, x = 0, y = 0, r = -10) { this.bg.u.uA.value.set(a); if (b) this.bg.u.uB.value.set(b); this.bg.x = x; this.bg.y = y; this.bg.r = b ? r : -10; }
  light() {
    const s = this.sun, c = s.shadow.camera, S = this.span; s.target.position.copy(this.focus); s.position.copy(this.focus).addScaledVector(SUN_DIR, 45); s.target.updateMatrixWorld(); s.updateMatrixWorld();
    if (c.right !== S) { c.left = c.bottom = -S; c.right = c.top = S; c.updateProjectionMatrix(); }
    s.shadow.radius = (89 * (this.soft ?? 0.13)) / (2 * S); // how fast shadows blur with distance
    const f = this.bg.u.uA.value; this.hemi.groundColor.setRGB(0.24 + f.r * 0.36, 0.22 + f.g * 0.36, 0.2 + f.b * 0.36); // the floor's colour bounces up a little
  }
  /** frames a box (centre c, w wide, h tall as the camera sees it) inside a slot of the screen (0..1, from the top left) */
  shot({ c, w, h, yaw = 0, pitch = 12, fov = 26 }, slot = [0, 0, 1, 1], A = this.gfx.W / this.gfx.H || 1) {
    const t = Math.tan((fov * PI) / 360), f = this.fit, y0 = slot[1] * f, y1 = slot[3] * f, sw = slot[2] - slot[0], sh = y1 - y0;
    return { c: Array.isArray(c) ? v3(...c) : c.clone(), d: Math.max(w / (2 * t * A * sw), h / (2 * t * sh)), yaw, pitch, fov, sx: slot[0] + slot[2] - 1, sy: 1 - (y0 + y1) };
  }
  mix(a, b, k) { if (k <= 0) return a; if (k >= 1) return b; return { c: a.c.clone().lerp(b.c, k), d: lerp(a.d, b.d, k), yaw: lerp(a.yaw, b.yaw, k), pitch: lerp(a.pitch, b.pitch, k), fov: lerp(a.fov, b.fov, k), sx: lerp(a.sx, b.sx, k), sy: lerp(a.sy, b.sy, k) }; }
  look(s) {
    const c = this.cam, y = ((s.yaw + this.par.x * 3.2) * PI) / 180, p = ((s.pitch + this.par.y * 2) * PI) / 180;
    c.fov = s.fov; c.aspect = this.gfx.W / this.gfx.H; c.updateProjectionMatrix(); c.position.set(s.c.x + Math.sin(y) * Math.cos(p) * s.d, s.c.y + Math.sin(p) * s.d, s.c.z + Math.cos(y) * Math.cos(p) * s.d); c.lookAt(s.c);
    c.projectionMatrix.elements[8] = -s.sx; c.projectionMatrix.elements[9] = -s.sy; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); c.updateMatrixWorld();
  }
  /** the end of a world: call after look(). The ball b grows until its radius is this.dive pixels and turns into the next world's floor colour.
      dotR = the dot's radius now, fullDive = the dive that fills the whole screen (never so big that the camera ends up inside the ball) */
  grow(b, at) {
    const q = this.px(at), R = b.geometry.parameters.radius ?? BALL, o = this.cam.position, c = at.clone().sub(o), far = Math.max(...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => v3(x, y, 0.5).unproject(this.cam).sub(o).angleTo(c)));
    this.dotR = R * q.k; this.fullDive = c.length() * Math.sin(Math.min(1.5, far * 1.03)) * q.k; // as seen from the camera, the ball reaches past the farthest corner
    if (this.dive <= 0) { if (b.wasDive) { b.flat(0); b.fine(false); b.castShadow = true; b.wasDive = false; } return; }
    const s = Math.max(1, this.dive / (R * q.k)); b.wasDive = true; b.visible = true; b.position.copy(at); b.scale.setScalar(s); b.flat(Math.max(0.001, smooth(1.15, 3.2, s)), this.diveCol); b.castShadow = s < 1.4; b.fine(s > 2); this.diver = b;
  }
  /** true when the growing dot already covers this pixel */
  covers(x, y) {
    const b = this.diver; if (this.dive <= 0 || !b?.wasDive) return false; const o = this.cam.position, c = b.position.clone().sub(o), d = v3((x / this.gfx.W) * 2 - 1, 1 - (y / this.gfx.H) * 2, 0.5).unproject(this.cam).sub(o);
    return d.angleTo(c) < Math.asin(Math.min(1, ((b.geometry.parameters.radius ?? BALL) * b.scale.x) / c.length()));
  }
  /** pointer in CSS pixels, or null when it leaves; poke() on a click or tap */
  touch(x, y) { this.ptr = x === null ? null : { x, y }; }
  poke() {}
  down() {}
  up() {}
  get portrait() { return this.gfx.W / this.gfx.H < 0.86; }
  /** true when everything is put away and only the bare floor is left */
  gone() { return true; }
  /** a point in the scene, in CSS pixels, and how many pixels one unit is there */
  px(p) { const q = p.clone().project(this.cam), d = p.clone().sub(this.cam.position).dot(this.cam.getWorldDirection(v3())); return { x: (q.x * 0.5 + 0.5) * this.gfx.W, y: (0.5 - q.y * 0.5) * this.gfx.H, k: (this.cam.projectionMatrix.elements[5] * this.gfx.H) / (2 * d), d }; }
  /** the ray from the camera through a pixel, met with the plane through p facing the camera (or facing n) */
  at(x, y, p, n) { const o = this.cam.position, d = v3((x / this.gfx.W) * 2 - 1, 1 - (y / this.gfx.H) * 2, 0.5).unproject(this.cam).sub(o).normalize(), N = n || this.cam.getWorldDirection(v3()); return o.clone().addScaledVector(d, p.clone().sub(o).dot(N) / d.dot(N)); }
}

export const BALL = 0.42;
/** the dot: glossy, always round, always the page's accent */
const FINE = {};
export function ball(gfx, color = COL.dot, r = BALL) {
  const m = dress(new THREE.MeshPhysicalMaterial({ color: lin(color).multiplyScalar(0.84), roughness: 0.36, clearcoat: 0.9, clearcoatRoughness: 0.16, envMap: gfx.env, envMapIntensity: 0.6, emissive: lin(color), emissiveIntensity: 0.05 }), { key: "ball" });
  const round = new THREE.SphereGeometry(r, 56, 40), b = new THREE.Mesh(round, m); b.castShadow = b.receiveShadow = true;
  b.fine = (on) => { b.geometry = on ? (FINE[r] ??= new THREE.SphereGeometry(r, 144, 96)) : round; }; // as big as the screen, a ball must not show corners
  b.tone = (c) => { m.color.set(c).multiplyScalar(0.84); m.emissive.set(c); };
  /** k 0 to 1: from a shaded ball to one flat colour, drawn over everything (how a world ends: the dot fills the screen) */
  b.flat = (k, c) => { m.userData.u.uFlat.value = k; if (c) m.userData.u.uFlatCol.value.set(c); const top = k > 0; if (m.depthTest === top) { m.depthTest = !top; m.needsUpdate = true; b.renderOrder = top ? 50 : 0; } };
  /** squash: y = height factor, volume kept */
  b.squash = (y, s = 1) => { const q = s / Math.sqrt(Math.max(0.4, y)); b.scale.set(q, s * y, q); };
  return b;
}
export const cast = (o, c = true, r = true) => { o.traverse((m) => { if (m.isMesh) { m.castShadow = c; m.receiveShadow = r; } }); return o; };
