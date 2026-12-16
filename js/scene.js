/* =========================================================================
   PMTK home: a cloud of flashcards, stickers and paper planes in 3D behind
   the page (three.js). In the hero they float and drift away from the
   pointer; beside the subject list they line up into a tilted wall of cards,
   with the chosen subject's row lifted forward; then they clear away, and
   the paper planes fly across "How it works" as the steps change.

   motion.js drives the chapters through window.PMTK_SCENE and waits for
   PMTK_SCENE.ready before it lifts the loader. No WebGL or no three.js:
   the page simply has no cards (html.no-scene).
   ========================================================================= */
const THREE_URL = new URL("./vendor/three.module.min.js?v=0.160.0", import.meta.url).href; // the site's own copy
const THREE_CDN = "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js"; // only if that one fails
const host = document.querySelector("[data-scene]");
const canvas = host && host.querySelector("canvas");
const params = new URLSearchParams(location.search);
const reduce = window.PMTK_REDUCE ? window.PMTK_REDUCE() : (matchMedia("(prefers-reduced-motion: reduce)").matches || params.get("reduce") === "1");
const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
let mobile = innerWidth < 861 || innerHeight < 560; // the phone layout (no card wall); short windows too, e.g. a laptop at 150 % scaling

const wanted = { intro: false, active: -1, how: 0 }; // what the page asked for before the scene was built
const api = { intro() { wanted.intro = true; }, active(i) { wanted.active = i; }, how(p) { wanted.how = p; }, built: false, ready: null };
let resolveReady;
api.ready = new Promise((r) => { resolveReady = r; });
window.PMTK_SCENE = api;

if (!host || !canvas) resolveReady(false);
else import(THREE_URL).catch(() => import(THREE_CDN)).then(build).catch(off);

function off(err) {
  console.warn("PMTK scene off:", err);
  document.documentElement.classList.add("no-scene");
  resolveReady(false);
}

/* ---------- what's on the cards ---------- */
const INK = "#1B2340", PAPER = "#FFFCF5";
const SUBJ = [
  // one scribbled note and one blank sheet per subject: the words stay on the page, not on the cards
  { key: "english", name: "English", color: "#1F7A4D", notes: ["To be, or not to be", null] },
  { key: "french",  name: "French",  color: "#2D5BD7", notes: ["Bonjour !", null] },
  { key: "math",    name: "Math",    color: "#E8613C", notes: ["x² + 3x = 10", null] },
  { key: "science", name: "Science", color: "#7A4BD6", notes: ["H₂O", null] }
];
const STICKERS = [{ text: "A+", color: "#F2B33D", fg: INK }, { text: "✓", color: "#1F7A4D", fg: "#fff" }];

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (p) => { p = clamp(p); return p * p * (3 - 2 * p); };
const easeOut = (p) => 1 - Math.pow(1 - clamp(p), 4);
const lerp = (a, b, t) => a + (b - a) * t;
const rad = (d) => (d * Math.PI) / 180;
// the same layout every visit
function mulberry(seed) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ---------- drawing the card faces ---------- */
const DISPLAY = (px, italic) => `${italic ? "italic " : ""}500 ${px}px Fraunces, "Iowan Old Style", Georgia, serif`;
const SANS = (px) => `600 ${px}px "Instrument Sans", system-ui, sans-serif`;
const makeCanvas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
function rr(g, x, y, w, h, r) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); g.closePath(); }
function fit(g, text, font, max, start, min) { let s = start; for (; s > min; s -= 3) { g.font = font(s); if (g.measureText(text).width <= max) break; } g.font = font(s); return s; }
function spaced(g, text, x, y, ls) {
  if ("letterSpacing" in g) { g.letterSpacing = `${ls}px`; g.fillText(text, x, y); g.letterSpacing = "0px"; return; }
  let cx = x; for (const ch of text) { g.fillText(ch, cx, y); cx += g.measureText(ch).width + ls; }
}
function sheen(g, w, h) {
  const grd = g.createLinearGradient(0, 0, w, h);
  grd.addColorStop(0, "rgba(255,255,255,.18)"); grd.addColorStop(.55, "rgba(255,255,255,0)"); grd.addColorStop(1, "rgba(0,0,0,.09)");
  g.fillStyle = grd; g.fill();
}
function subjectFront(s) {
  const W = 560, H = 760, c = makeCanvas(W, H), g = c.getContext("2d");
  rr(g, 0, 0, W, H, 46); g.fillStyle = s.color; g.fill(); sheen(g, W, H);
  g.fillStyle = "#fff"; fit(g, s.name, (p) => DISPLAY(p), 456, 170, 90); g.fillText(s.name, 46, 500);
  g.beginPath(); g.arc(66, 682, 12, 0, 7); g.fillStyle = PAPER; g.fill(); // the dot from the logo
  return c;
}
function noteFront(s, text) {
  const W = 760, H = 520, c = makeCanvas(W, H), g = c.getContext("2d");
  rr(g, 0, 0, W, H, 40); g.fillStyle = PAPER; g.fill();
  g.strokeStyle = "rgba(220,208,182,.45)"; g.lineWidth = 2;
  for (let y = 164; y < 500; y += 64) { g.beginPath(); g.moveTo(40, y); g.lineTo(720, y); g.stroke(); }
  g.strokeStyle = s.color; g.lineWidth = 4; g.beginPath(); g.moveTo(40, 100); g.lineTo(720, 100); g.stroke();
  if (text) { // a short scribble, in the subject's colour label
    g.fillStyle = s.color; g.font = SANS(22); spaced(g, s.name.toUpperCase(), 44, 64, 4);
    g.fillStyle = INK; fit(g, text, (p) => DISPLAY(p), 664, 96, 60); g.fillText(text, 48, 318);
  }
  rr(g, 2, 2, W - 4, H - 4, 38); g.strokeStyle = "rgba(27,35,64,.09)"; g.lineWidth = 3; g.stroke();
  return c;
}
function backFace(W, H, color, light) {
  const c = makeCanvas(W, H), g = c.getContext("2d");
  rr(g, 0, 0, W, H, Math.round(Math.min(W, H) * 0.08)); g.fillStyle = light ? PAPER : color; g.fill(); sheen(g, W, H);
  rr(g, 18, 18, W - 36, H - 36, Math.round(Math.min(W, H) * 0.06)); g.strokeStyle = light ? "rgba(27,35,64,.14)" : "rgba(255,255,255,.35)"; g.lineWidth = 3; g.stroke();
  g.beginPath(); g.arc(W / 2, H / 2, Math.min(W, H) * 0.03, 0, 7); g.fillStyle = light ? color : "rgba(255,255,255,.95)"; g.fill();
  return c;
}
function stickerFace({ text, color, fg }) {
  const S = 360, c = makeCanvas(S, S), g = c.getContext("2d");
  g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 2, 0, 7); g.closePath(); g.fillStyle = color; g.fill(); sheen(g, S, S);
  g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 22, 0, 7); g.strokeStyle = fg === "#fff" ? "rgba(255,255,255,.4)" : "rgba(27,35,64,.25)"; g.lineWidth = 5; g.stroke();
  g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle";
  fit(g, text, (p) => DISPLAY(p), 250, 170, 90); g.fillText(text, S / 2, S / 2 + 6);
  return c;
}

/* ---------- the scene ---------- */
async function build(THREE) {
  // fonts first: the card faces are drawn with the site's typefaces
  try {
    await Promise.race([
      document.fonts.ready.then(() => Promise.all([document.fonts.load("500 100px Fraunces"), document.fonts.load("italic 500 40px Fraunces"), document.fonts.load("600 24px 'Instrument Sans'")])),
      new Promise((r) => setTimeout(r, 1800))
    ]);
  } catch {}

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 1.5 : 2));
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xf6f1e7, 9.5, 16.5);
  const camZ = 10, fov = 30;
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 60);
  camera.position.z = camZ;
  scene.add(new THREE.HemisphereLight(0xffffff, 0xe4d9c3, 2.3));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  sun.position.set(4, 7, 9); scene.add(sun);
  const world = new THREE.Group(); scene.add(world);

  const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; };
  const mat = (map) => new THREE.MeshStandardMaterial({ map, roughness: 0.9, metalness: 0, transparent: true, alphaTest: 0.35 });
  const card = (front, back, w, h) => {
    const geo = new THREE.PlaneGeometry(w, h), mf = mat(tex(front)), mb = mat(tex(back));
    const g = new THREE.Group(), a = new THREE.Mesh(geo, mf), b = new THREE.Mesh(geo, mb);
    b.rotation.y = Math.PI; b.position.z = -0.004; g.add(a, b);
    return { group: g, mats: [mf, mb] };
  };
  // a paper plane, nose along +x
  const planeGeo = new THREE.BufferGeometry();
  const N = [0.5, 0, 0], TL = [-0.5, 0.07, -0.3], TR = [-0.5, 0.07, 0.3], TC = [-0.5, 0, 0], K = [-0.5, -0.15, 0];
  planeGeo.setAttribute("position", new THREE.Float32BufferAttribute([...N, ...TC, ...TL, ...N, ...TR, ...TC, ...N, ...K, ...TC], 3));
  planeGeo.computeVertexNormals();

  const base = mobile ? 0.66 : 1;
  const objs = [];
  const add = (spec, made) => {
    made.group.visible = false; world.add(made.group);
    objs.push({ ...spec, ...made, pos: new THREE.Vector3(), vel: new THREE.Vector3(), rot: new THREE.Vector3(), sc: 1, op: 0, a: 0, L: {} });
  };
  SUBJ.forEach((s, i) => {
    add({ kind: "subject", subj: i }, card(subjectFront(s), backFace(560, 760, s.color, true), 1.05, 1.42));
    s.notes.slice(0, mobile ? 1 : 2).forEach((n) => add({ kind: "note", subj: i }, card(noteFront(s, n), backFace(760, 520, s.color, false), 1.46, 1.0)));
  });
  STICKERS.slice(0, mobile ? 1 : 2).forEach((st) => { const f = stickerFace(st); add({ kind: "sticker", subj: -1 }, card(f, f, 0.6, 0.6)); });
  for (let k = 0; k < (mobile ? 1 : 2); k++) {
    const m = new THREE.MeshStandardMaterial({ color: 0xfffcf5, emissive: 0xfff6e6, emissiveIntensity: 0.42, side: THREE.DoubleSide, flatShading: true, roughness: 0.75, transparent: true });
    const g = new THREE.Group(); g.add(new THREE.Mesh(planeGeo, m));
    add({ kind: "plane", subj: -1, n: k }, { group: g, mats: [m] });
  }
  objs.forEach((o, i) => { o.phase = i * 1.7; o.f = 0.5 + ((i * 7) % 5) * 0.09; });

  /* ---------- layouts: where everything goes in each chapter ---------- */
  let W = 1, H = 1, vw = 1, vh = 1, zones = [];
  const P = (x, y, z) => new THREE.Vector3(x, y, z), R = P;
  // the hero's words, as boxes in world units at z = 0 (the hero is at the top of the page, so page = viewport here)
  function measureZones() {
    zones = [".hero__a", ".hero__b", ".hero__foot", ".lost .page-top", ".lost .page-lede", ".lost .actions"].map((sel) => document.querySelector(sel)).filter(Boolean).map((el) => {
      const r = el.getBoundingClientRect(), top = r.top + scrollY, bottom = r.bottom + scrollY, pad = 0.25;
      return { x0: (r.left / W - 0.5) * vw - pad, x1: (r.right / W - 0.5) * vw + pad, y0: (0.5 - bottom / H) * vh - pad, y1: (0.5 - top / H) * vh + pad };
    });
  }
  const inZone = (x, y) => zones.some((zn) => x > zn.x0 && x < zn.x1 && y > zn.y0 && y < zn.y1);
  const lostPage = !!document.querySelector(".lost"); // the 404 page: the words have no hero zones of their own, so anything behind them fades further
  function layout() {
    const rnd = mulberry(11);
    const cols = mobile ? 3 : 5, rows = 4;
    const cells = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push({ r, c });
    for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
    const introOrder = objs.map((_, i) => i).sort(() => rnd() - 0.5);
    const wallScale = Math.min(1, vw / 8.6) * 0.8, wx = 0.22 * vw, yaw = -0.5, pitch = 0.13;
    const bySubj = [0, 0, 0, 0];
    objs.forEach((o, i) => {
      // hero: a loose cloud on a jittered grid; whatever sits behind the headline or the buttons stays far back
      const cell = cells[i % cells.length];
      const cx = ((cell.c + 0.5) / cols - 0.5) * vw * 1.04 + (rnd() - 0.5) * 0.5;
      const cy = (0.5 - (cell.r + 0.5) / rows) * vh * 1.0 + (rnd() - 0.5) * 0.4;
      let z = -3.4 + rnd() * 4.4, op = 1;
      if (o.kind === "plane") z = Math.max(z, -0.8);
      const behindWords = zones.length ? inZone(cx, cy) : (cy > 0.16 * vh || (cx < -0.05 * vw && cy < -0.2 * vh));
      if (behindWords) { z = Math.min(z, mobile ? -2.6 : -3.1); op = lostPage ? 0.3 : 0.6; } // deep in the paper haze, so the words stay easy to read
      const f = (camZ - z) / camZ;
      o.L.cloud = { p: P(cx * f, cy * f, z), r: o.kind === "plane" ? R(-0.7 + rnd() * 0.3, (rnd() - 0.5) * 0.6, (rnd() - 0.5) * 0.9) : R((rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.3), s: 1, o: op };
      o.introDelay = introOrder[i] * 0.045;
      // subjects: a tilted wall on the right, one row per subject
      let wp, wr;
      if (o.subj >= 0) {
        const col = bySubj[o.subj]++; // 0 = the subject card, then its notes
        const lx = (col - 1) * 1.42 * wallScale, ly = (1.5 - o.subj) * 1.3 * wallScale;
        const x1 = lx * Math.cos(yaw), z1 = -lx * Math.sin(yaw);
        wp = P(wx + x1, ly * Math.cos(pitch) - z1 * Math.sin(pitch), -0.5 + ly * Math.sin(pitch) + z1 * Math.cos(pitch));
        wr = R(pitch, yaw, 0);
      } else if (o.kind === "sticker") {
        const k = objs.filter((x) => x.kind === "sticker").indexOf(o);
        wp = P(wx + [-0.55, 2.0][k] * wallScale, [2.5, -2.45][k] * wallScale, [0.9, 0.6][k]);
        wr = R(0.1, -0.3, [0.3, -0.2][k]);
      } else {
        wp = P(wx + [1.5, -1.0][o.n] * wallScale, [2.55, -2.6][o.n] * wallScale, [0.8, 0.5][o.n]);
        wr = R(-0.55, 0.25, [0.1, -0.15][o.n]);
      }
      o.L.wall = { p: wp, r: wr, s: wallScale / 0.8 * 0.92, o: 1 };
      // gone: off to the sides, lifted, faded; planes wait off-screen left for their flight across
      const c = o.L.cloud;
      o.L.away = o.kind === "plane"
        ? { p: P(-0.8 * vw, 0.3 * vh, 1), r: R(-0.5, 0, 0), s: 1.2, o: 0 }
        : { p: P(c.p.x + Math.sign(c.p.x || 1) * 0.9 * vw, c.p.y + 0.35 * vh, -1.5), r: R(c.r.x + 0.5, c.r.y + 0.7, c.r.z + 0.4), s: 1, o: 0 };
      if (mobile) o.L.wall = o.L.away;
    });
  }
  function resize() {
    mobile = innerWidth < 861 || innerHeight < 560;
    W = Math.max(1, host.clientWidth); H = Math.max(1, host.clientHeight);
    renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.updateProjectionMatrix();
    vh = 2 * camZ * Math.tan(rad(fov / 2)); vw = vh * camera.aspect;
    measureZones();
    layout();
    if (reduce) render(performance.now());
  }

  /* ---------- state driven from the page ---------- */
  const ch = { wall: 0, away: 0 };
  let activeIdx = wanted.active, howP = wanted.how, introStart = null, introDone = reduce;
  let last = 0, running = false, visible = true; // the frame loop's state, declared before any scroll trigger can call start()
  const ptr = { nx: 0, ny: 0, x: 0, y: 0, on: false };
  const tp = new THREE.Vector3(), tr = new THREE.Vector3(); // scratch vectors for render(), declared before any scroll trigger can call it
  api.active = (i) => { activeIdx = i; };
  api.how = (p) => { howP = p; };
  api.intro = () => {
    if (introStart !== null || introDone) return;
    if (scrollY > innerHeight * 0.5) { introDone = true; return; } // reloaded further down: no fly-in
    introStart = -1; // the clock starts on the first drawn frame, so a background tab does not play it unseen
    start();
  };
  if (window.ScrollTrigger) {
    const subj = document.querySelector(".subjects"), how = document.querySelector(".how");
    if (subj) ScrollTrigger.create({ trigger: subj, start: "top 100%", end: () => (mobile ? "top 35%" : "top 8%"), invalidateOnRefresh: true, refreshPriority: -1, onUpdate: (s) => { if (mobile) ch.away = s.progress; else ch.wall = s.progress; start(); } });
    if (how) ScrollTrigger.create({ trigger: how, start: "top 100%", end: "top 12%", refreshPriority: -1, onUpdate: (s) => { if (!mobile) { ch.away = s.progress; start(); } } });
  } else {
    const subj = document.querySelector(".subjects"), how = document.querySelector(".how");
    const prog = (el, endF) => { const r = el.getBoundingClientRect(); return clamp((innerHeight - r.top) / (innerHeight * (1 - endF))); };
    addEventListener("scroll", () => { if (subj) { if (mobile) ch.away = prog(subj, 0.35); else ch.wall = prog(subj, 0.08); } if (how && !mobile) ch.away = prog(how, 0.12); start(); }, { passive: true });
  }
  if (fine && !reduce) {
    addEventListener("pointermove", (e) => {
      if (e.pointerType && e.pointerType !== "mouse") return;
      ptr.nx = (e.clientX / innerWidth) * 2 - 1; ptr.ny = 1 - (e.clientY / innerHeight) * 2;
      ptr.x = (ptr.nx * vw) / 2; ptr.y = (ptr.ny * vh) / 2; ptr.on = true; start();
    }, { passive: true });
    document.addEventListener("pointerleave", () => { ptr.on = false; });
  }

  /* ---------- a frame ---------- */
  function render(now) {
    const dt = clamp((now - last) / 16.7, 0.5, 2.5); last = now;
    const t = now / 1000;
    const w1 = smooth(ch.wall), w2 = smooth(ch.away);
    if (introStart === -1) introStart = now;
    const introT = introStart === null ? null : (now - introStart) / 1000;
    if (introT !== null && introT > 3.2) { introDone = true; introStart = null; }
    const K = 0.055 * dt, D = Math.pow(0.84, dt);
    objs.forEach((o) => {
      const A = o.L.cloud, B = o.L.wall, C = o.L.away;
      tp.set(lerp(lerp(A.p.x, B.p.x, w1), C.p.x, w2), lerp(lerp(A.p.y, B.p.y, w1), C.p.y, w2), lerp(lerp(A.p.z, B.p.z, w1), C.p.z, w2));
      tr.set(lerp(lerp(A.r.x, B.r.x, w1), C.r.x, w2), lerp(lerp(A.r.y, B.r.y, w1), C.r.y, w2), lerp(lerp(A.r.z, B.r.z, w1), C.r.z, w2));
      let ts = lerp(lerp(A.s, B.s, w1), C.s, w2), to = lerp(lerp(A.o, B.o, w1), C.o, w2);
      // on the wall, the chosen subject's row comes forward and the others step back
      o.a += (((o.subj === activeIdx) ? 1 : 0) - o.a) * 0.08 * dt;
      if (o.subj >= 0 && !mobile) { const lift = w1 * (1 - w2); tp.z += lift * (o.a * 0.6 - 0.1); ts *= 1 + lift * o.a * 0.06; to *= 1 - lift * (1 - o.a) * (activeIdx < 0 ? 0 : 0.5); }
      // gentle drifting (not once they're put away)
      if (!reduce) { const bob = (1 - w2) * (1 - 0.65 * w1); tp.y += Math.sin(t * o.f + o.phase) * 0.08 * bob; tp.x += Math.cos(t * o.f * 0.7 + o.phase) * 0.05 * bob; tr.z += Math.sin(t * o.f * 0.8 + o.phase) * 0.04 * bob; tr.y += Math.cos(t * o.f * 0.6 + o.phase) * 0.06 * bob; }
      // the planes' flight across "How it works"
      if (o.kind === "plane" && w2 > 0.5 && o.n < 2) {
        const u = clamp((howP - [0.28, 0.62][o.n]) / 0.2);
        if (u > 0 && u < 1) {
          const e = u; const x = lerp(-0.66, 0.7, e) * vw, y = (0.3 - 0.46 * e + 0.12 * Math.sin(Math.PI * e)) * vh;
          const dx = 1.36 * vw, dy = (-0.46 + 0.12 * Math.PI * Math.cos(Math.PI * e)) * vh;
          tp.set(x, y, 1.1); tr.set(-0.55 + 0.25 * Math.sin(Math.PI * e), 0.15, Math.atan2(dy, dx)); ts = 1.3; to = 1;
          if (reduce) to = 0;
        }
      }
      // the fly-in
      if (introT !== null) { const e = easeOut((introT - o.introDelay) / 1.6); tp.y -= (1 - e) * vh * 0.9; tp.z -= (1 - e) * 2.5; tr.x += (1 - e) * 0.6; ts *= 0.6 + 0.4 * e; to *= e; }
      else if (!introDone) to = 0;
      if (reduce) { o.pos.copy(tp); o.rot.copy(tr); o.sc = ts; o.op = to; }
      else {
        // the pointer pushes the nearby cards aside; a spring brings everything back
        if (ptr.on && w2 < 0.9) {
          const f = (camZ - o.pos.z) / camZ, dx = o.pos.x / f - ptr.x, dy = o.pos.y / f - ptr.y, d = Math.hypot(dx, dy), Rr = 1.9;
          if (d < Rr && d > 0.001) { const push = (Rr - d) / Rr; o.vel.x += (dx / d) * push * push * 0.05 * f * dt; o.vel.y += (dy / d) * push * push * 0.05 * f * dt; }
        }
        o.vel.x += (tp.x - o.pos.x) * K; o.vel.y += (tp.y - o.pos.y) * K; o.vel.z += (tp.z - o.pos.z) * K;
        o.vel.multiplyScalar(D); o.pos.add(o.vel);
        o.rot.lerp(tr, 0.09 * dt); o.sc += (ts - o.sc) * 0.09 * dt; o.op += (to - o.op) * 0.1 * dt;
      }
      o.group.position.copy(o.pos); o.group.rotation.set(o.rot.x, o.rot.y, o.rot.z); o.group.scale.setScalar(o.sc * base);
      o.mats.forEach((m) => { m.opacity = o.op; });
      o.group.visible = o.op > 0.015;
    });
    const px = ptr.on ? ptr.nx : 0, py = ptr.on ? ptr.ny : 0;
    world.rotation.y += (px * 0.1 - world.rotation.y) * 0.04 * dt;
    world.rotation.x += (-py * 0.06 - world.rotation.x) * 0.04 * dt;
    renderer.render(scene, camera);
    return objs.some((o) => o.group.visible) || introStart !== null || ch.away < 1 || howP > 0;
  }
  function loop(now) {
    if (!visible || document.hidden) { running = false; return; }
    const more = render(now);
    if (!more && !ptr.on) { running = false; return; }
    requestAnimationFrame(loop);
  }
  function start() { if (running || reduce) { if (reduce) render(performance.now()); return; } running = true; last = performance.now(); requestAnimationFrame(loop); }
  // only draw while a chapter that uses the scene is on screen
  const seen = new Map();
  const io = new IntersectionObserver((es) => { es.forEach((e) => seen.set(e.target, e.isIntersecting)); visible = [...seen.values()].some(Boolean); if (visible) start(); }, { rootMargin: "30%" });
  const watched = document.querySelectorAll(".hero, .subjects, .how");
  if (watched.length) watched.forEach((el) => io.observe(el)); else visible = true;
  document.addEventListener("visibilitychange", () => { if (!document.hidden) start(); });
  new ResizeObserver(resize).observe(host);
  resize();
  api.built = true;
  host.classList.add("is-ready");
  resolveReady(true);
  if (wanted.intro) api.intro(); // the page asked before the scene was built
  if (reduce) { introDone = true; start(); }
  start();
}
