/* =========================================================================
   Subjects: one pinned 3D stage, three scroll-scrubbed chapters.
   English – letter blocks fall into ENGLISH, then flip to STORIES
   French  – a phrasebook turns its pages: Bonjour, Merci, Ça va ?…
   Math    – blocks build the squares on a 3-4-5 triangle: 9 + 16 = 25
   ========================================================================= */
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js";

const section = document.querySelector("[data-subjects]");
const canvas = section?.querySelector("canvas");
if (section && canvas) init();

const C = { ink: 0x1b2340, paper: 0xfffcf5, cream: 0xf6f1e7, marker: 0xe8613c, sage: 0x8fa98b };
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (x, a, b) => clamp((x - a) / (b - a));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const bounce = (t) => { // ease-out with a small settle
  const n = 7.5625, d = 2.75;
  if (t < 1 / d) return n * t * t;
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
  return n * (t -= 2.625 / d) * t + 0.984375;
};

async function init() {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); }
  catch { section.classList.add("no-gl"); return; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, 0.4, 9.5);
  camera.lookAt(0, 0, 0);
  scene.add(new THREE.HemisphereLight(0xfff6e8, 0x8d8370, 1.4));
  const key = new THREE.DirectionalLight(0xffffff, 1.7); key.position.set(3, 6, 6); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffd6c2, 0.8); rim.position.set(-5, 1, -4); scene.add(rim);

  await Promise.all([
    document.fonts.load("600 160px Fraunces"), document.fonts.load("italic 300 120px Fraunces"),
    document.fonts.load("600 60px Caveat")
  ]).catch(() => {});

  const root = new THREE.Group();
  scene.add(root);
  const chapters = [buildBlocks(), buildBook(renderer), buildMath(renderer)];
  chapters.forEach((c) => { root.add(c.group); c.group.visible = false; });

  let mobile = false;
  function resize() {
    const w = section.clientWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    mobile = w / h < 0.85;
    root.position.set(mobile ? 0 : 1.45, mobile ? -0.8 : -0.1, 0);
    root.scale.setScalar(mobile ? 0.56 : 1);
  }
  addEventListener("resize", resize); resize();

  let visible = false;
  new IntersectionObserver(([e]) => (visible = e.isIntersecting), { rootMargin: "100px" }).observe(section);
  const labels = [...section.querySelectorAll("[data-sub]")];
  const dots = [...section.querySelectorAll("[data-sub-dot]")];
  const ranges = [[0, 0.345], [0.33, 0.675], [0.66, 1]];

  function frame(time) {
    requestAnimationFrame(frame);
    if (!visible) return;
    const r = section.getBoundingClientRect();
    const P = clamp(-r.top / (r.height - innerHeight));
    const arrive = clamp((innerHeight - r.top) / innerHeight); // section sliding into view

    chapters.forEach((c, i) => {
      const [a, b] = ranges[i];
      const t = seg(P, a, b);
      // in: rise + spin up; out: lift away
      let enter = i === 0 ? easeOut(arrive) : easeOut(seg(t, 0, 0.14));
      const leave = i === chapters.length - 1 ? 0 : ease(seg(t, 0.88, 1));
      const on = enter > 0.001 && leave < 0.999 && (i === 0 || P > a - 0.001) && (P < b + 0.001 || i === chapters.length - 1);
      c.group.visible = on;
      if (!on) return;
      c.update(i === 0 ? Math.max(t, 0) : t, reduce ? 0 : time / 1000);
      c.group.position.y = (1 - enter) * -3.2 + leave * 3.6;
      c.group.rotation.y = (1 - enter) * 1.6 - leave * 1.2;
      const s = 0.7 + 0.3 * enter;
      c.group.scale.setScalar(s * (1 - leave * 0.25));
    });

    labels.forEach((el, i) => {
      const [a, b] = ranges[i];
      const t = seg(P, a, b);
      const fin = i === 0 ? 1 : seg(t, 0.06, 0.16);
      const fout = i === labels.length - 1 ? 0 : seg(t, 0.84, 0.94);
      const o = fin * (1 - fout);
      el.style.opacity = o.toFixed(3);
      el.style.translate = `0 ${((1 - o) * (fout > 0 ? -50 : 50)).toFixed(1)}px`;
      el.style.visibility = o < 0.01 ? "hidden" : "visible";
      el.classList.toggle("is-in", o > 0.7);
    });
    const active = P < 0.335 ? 0 : P < 0.665 ? 1 : 2;
    dots.forEach((d, i) => d.classList.toggle("is-active", i === active));
    section.style.setProperty("--sp", P.toFixed(4));

    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);
  section.classList.add("gl-ready");
}

/* ---------------------------------------------------------------------- */
/* FRENCH — a phrasebook turning its pages                                 */
/* ---------------------------------------------------------------------- */
function buildBook(renderer) {
  const group = new THREE.Group();
  const book = new THREE.Group(); group.add(book);
  const PW = 1.25, PH = 1.7, V = 0.14;
  const ink = new THREE.MeshStandardMaterial({ color: C.ink, roughness: 0.6 });
  const block = new THREE.MeshStandardMaterial({ color: 0xefe6d2, roughness: 0.9 });

  // covers + page blocks
  [-1, 1].forEach((s) => {
    const piv = new THREE.Group(); piv.rotation.y = s * -V; book.add(piv);
    const cover = new THREE.Mesh(new THREE.BoxGeometry(PW + 0.1, PH + 0.12, 0.05), ink); cover.position.set(s * (PW + 0.1) / 2, 0, -0.06); piv.add(cover);
    const pages = new THREE.Mesh(new THREE.BoxGeometry(PW, PH, 0.07), block); pages.position.set(s * PW / 2, 0, 0); piv.add(pages);
  });
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, PH + 0.12, 16, 1, false, Math.PI, Math.PI), ink);
  spine.rotation.y = Math.PI / 2; spine.position.z = -0.07; book.add(spine);

  const leftPage = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), new THREE.MeshStandardMaterial({ map: tex(pageTex("Français", "notebook", true), renderer), roughness: 0.9 }));
  const lp = new THREE.Group(); lp.rotation.y = V; lp.add(leftPage); leftPage.position.set(-PW / 2, 0, 0.037); book.add(lp);

  const spreads = [
    ["Bonjour", "hello"], ["Merci", "thank you"], ["Oui !", "yes!"],
    ["Ça va ?", "how are you?"], ["Au revoir", "goodbye"], ["À toi", "your turn."]
  ];
  const notes = ["say it with a smile", "always polite", "the easy one", "ça va bien, merci !", "à bientôt !"];
  const SEG = 18;
  const pages = spreads.map(([big, small], i) => {
    const geo = new THREE.PlaneGeometry(PW, PH, SEG, 1);
    geo.translate(PW / 2, 0, 0);
    const front = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex(pageTex(big, small, false), renderer), roughness: 0.9, side: THREE.FrontSide }));
    const backTex = tex(pageTex(notes[i] || "", "note"), renderer);
    backTex.wrapS = THREE.RepeatWrapping; backTex.repeat.x = -1;
    const back = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.9, side: THREE.BackSide }));
    book.add(front, back);
    return { geo, base: new Float32Array(geo.attributes.position.array) };
  });
  const N = pages.length;

  function bendPage(p, theta, z) {
    const arr = p.geo.attributes.position.array, base = p.base;
    const lag = 0.95 * Math.sin(theta - V); // flat (no curl) while lying on the page block, curls mid-flip
    for (let v = 0; v < arr.length / 3; v++) {
      const u = base[v * 3] / PW;
      // integrate a gently curling page from the spine outward
      let x = 0, zz = 0;
      const steps = Math.max(1, Math.round(u * SEG));
      for (let k = 0; k < steps; k++) {
        const uu = (k + 0.5) / SEG;
        const a = theta - lag * uu;
        x += Math.cos(a) * PW / SEG; zz += Math.sin(a) * PW / SEG;
      }
      arr[v * 3] = x; arr[v * 3 + 2] = zz + z;
    }
    p.geo.attributes.position.needsUpdate = true;
    p.geo.computeVertexNormals();
  }

  function update(t, time) {
    const flips = N - 1;
    pages.forEach((p, i) => {
      const k = i < flips ? ease(seg(t, 0.16 + i * 0.135, 0.16 + i * 0.135 + 0.16)) : 0;
      const theta = V + k * (Math.PI - 2 * V);
      const z = 0.04 + (1 - k) * (N - i) * 0.004 + k * i * 0.004;
      bendPage(p, theta, z);
    });
    book.rotation.set(-0.42 + Math.sin(time * 0.6) * 0.02, -0.18 + t * 0.32, 0.04);
  }
  return { group, update };
}

/* ---------------------------------------------------------------------- */
/* ENGLISH — letter blocks                                                  */
/* ---------------------------------------------------------------------- */
function buildBlocks() {
  const group = new THREE.Group();
  const inner = new THREE.Group(); group.add(inner);
  const A = "ENGLISH", B = "STORIES", S = 0.5, GAP = 0.08;
  const side = new THREE.MeshStandardMaterial({ color: C.ink, roughness: 0.5 });
  const top = new THREE.MeshStandardMaterial({ color: 0xf2e9d6, roughness: 0.8 });
  const cubes = [...A].map((ch, i) => {
    const front = new THREE.MeshStandardMaterial({ map: tex(letterTex(ch, "#FFFCF5", "#1B2340", false)), roughness: 0.6 });
    const back = new THREE.MeshStandardMaterial({ map: tex(letterTex(B[i], "#E8613C", "#1B2340", true)), roughness: 0.6 });
    const m = new THREE.Mesh(new THREE.BoxGeometry(S, S, S), [side, side, top, top, front, back]);
    const x = (i - (A.length - 1) / 2) * (S + GAP);
    inner.add(m);
    return {
      m, x,
      from: new THREE.Vector3(x + (Math.random() - 0.5) * 2.2, 3.6 + Math.random() * 1.4, (Math.random() - 0.5) * 2),
      rot: new THREE.Euler(Math.random() * 4 - 2, Math.random() * 4 - 2, Math.random() * 3 - 1.5)
    };
  });
  function update(t, time) {
    cubes.forEach((c, i) => {
      const d = seg(t, 0.12 + i * 0.045, 0.12 + i * 0.045 + 0.2);
      const f = ease(seg(t, 0.58 + i * 0.032, 0.58 + i * 0.032 + 0.16));
      const b = bounce(d);
      c.m.visible = d > 0;
      c.m.position.set(
        c.from.x + (c.x - c.from.x) * easeOut(d),
        c.from.y * (1 - b) + Math.sin(f * Math.PI) * 0.45 + Math.sin(time * 1.6 + i * 0.6) * 0.025 * b,
        c.from.z * (1 - easeOut(d))
      );
      c.m.rotation.set(c.rot.x * (1 - easeOut(d)) + f * Math.PI, c.rot.y * (1 - easeOut(d)), c.rot.z * (1 - easeOut(d)));
    });
    inner.rotation.set(0.12, -0.35 + t * 0.55, 0);
    inner.scale.setScalar(0.82);
  }
  return { group, update };
}

/* ---------------------------------------------------------------------- */
/* MATH — blocks build the squares on a right triangle: 9 + 16 = 25          */
/* ---------------------------------------------------------------------- */
function buildMath(renderer) {
  const group = new THREE.Group();
  const inner = new THREE.Group(); group.add(inner);
  const u = 0.2;                       // one grid square
  const CX = 2, CY = 1.5;              // centre of the whole figure, in grid units
  const at = (x, y) => new THREE.Vector3((x - CX) * u, (y - CY) * u, 0);

  // graph paper
  const SPAN = 13;
  const paper = new THREE.Mesh(
    new THREE.PlaneGeometry(SPAN * u, SPAN * u),
    (() => { const t = tex(gridTex(SPAN), renderer); return new THREE.MeshStandardMaterial({ map: t, emissive: 0xfff8ec, emissiveMap: t, emissiveIntensity: 0.35, roughness: 0.95, transparent: true }); })()
  );
  paper.position.set(0.5 * u, 0, -0.002); // shift half a square so the grid lines meet the block edges
  inner.add(paper);

  // the right triangle (3, 4, 5)
  const tri = new THREE.Group(); inner.add(tri);
  const shape = new THREE.Shape([at(0, 0), at(4, 0), at(0, 3)].map((v) => new THREE.Vector2(v.x, v.y)));
  const face = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ color: C.paper, roughness: 0.8 }));
  face.position.z = 0.003; tri.add(face);
  const edgeMat = new THREE.MeshStandardMaterial({ color: C.ink, roughness: 0.5 });
  [[at(0, 0), at(4, 0)], [at(4, 0), at(0, 3)], [at(0, 3), at(0, 0)]].forEach(([p, q]) => {
    const len = p.distanceTo(q);
    const e = new THREE.Mesh(new THREE.BoxGeometry(len, 0.022, 0.022), edgeMat);
    e.position.copy(p.clone().add(q).multiplyScalar(0.5)); e.position.z = 0.012;
    e.rotation.z = Math.atan2(q.y - p.y, q.x - p.x);
    tri.add(e);
  });
  // right-angle mark
  const mark = new THREE.Mesh(new THREE.BoxGeometry(0.5 * u, 0.5 * u, 0.004), new THREE.MeshStandardMaterial({ color: C.marker, roughness: 0.6 }));
  mark.position.copy(at(0.25, 0.25)); mark.position.z = 0.008; tri.add(mark);

  // blocks
  const cubeGeo = new THREE.BoxGeometry(u * 0.9, u * 0.9, u * 0.9);
  const mats = {
    a: new THREE.MeshStandardMaterial({ color: C.sage, roughness: 0.55 }),
    b: new THREE.MeshStandardMaterial({ color: C.marker, roughness: 0.5 }),
    c: new THREE.MeshStandardMaterial({ color: C.ink, roughness: 0.42, metalness: 0.15 })
  };
  const sets = {
    a: { cells: [], range: [0.16, 0.38], center: at(-1.5, 1.5) },
    b: { cells: [], range: [0.38, 0.6], center: at(2, -2) },
    c: { cells: [], range: [0.6, 0.84], center: null }
  };
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) sets.a.cells.push({ p: at(-3 + i + 0.5, j + 0.5), rz: 0 });
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) sets.b.cells.push({ p: at(i + 0.5, -(j + 0.5)), rz: 0 });
  const e1 = new THREE.Vector2(-4 / 5, 3 / 5), e2 = new THREE.Vector2(3 / 5, 4 / 5); // along / out of the hypotenuse
  for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) {
    const x = 4 + e1.x * (i + 0.5) + e2.x * (j + 0.5), y = 0 + e1.y * (i + 0.5) + e2.y * (j + 0.5);
    sets.c.cells.push({ p: at(x, y), rz: Math.atan2(e2.y, e2.x) });
  }
  sets.c.center = at(4 + e1.x * 2.5 + e2.x * 2.5, e1.y * 2.5 + e2.y * 2.5);

  const cubes = [];
  Object.entries(sets).forEach(([key, s]) => {
    const n = s.cells.length, [a, b] = s.range, span = b - a;
    s.cells.forEach((cell, k) => {
      const m = new THREE.Mesh(cubeGeo, mats[key]);
      m.position.copy(cell.p); m.rotation.z = cell.rz;
      inner.add(m);
      const start = a + span * 0.72 * (k / n);
      cubes.push({ m, key, rest: u * 0.45, start, dur: span * 0.28, spin: (Math.random() - 0.5) * 2 });
    });
  });

  // live counters on each square, and the final equation
  const counters = {};
  Object.entries(sets).forEach(([key, s]) => {
    const c = labelSprite(renderer, "0", { w: 256, h: 160, font: "600 120px Fraunces, serif", color: key === "c" ? "#FFFCF5" : "#1B2340" });
    c.sprite.position.copy(s.center); c.sprite.position.z = u * 1.6;
    c.sprite.scale.set(0.42, 0.26, 1);
    inner.add(c.sprite);
    counters[key] = { ...c, n: -1 };
  });
  const eq = labelSprite(renderer, "9 + 16 = 25", { w: 1024, h: 300, font: "500 150px Fraunces, serif", sub: "3² + 4² = 5²" });
  eq.sprite.position.set(0, 1.45, 0.4);
  eq.sprite.scale.set(2.3, 0.67, 1);
  group.add(eq.sprite);

  function update(t, time) {
    paper.material.opacity = seg(t, 0.02, 0.1);
    const s = easeOut(seg(t, 0.06, 0.16));
    tri.scale.setScalar(Math.max(0.001, s));
    tri.visible = s > 0.001;

    const counts = { a: 0, b: 0, c: 0 };
    cubes.forEach((c) => {
      const d = seg(t, c.start, c.start + c.dur);
      c.m.visible = d > 0;
      if (!c.m.visible) return;
      const b = bounce(d);
      c.m.position.z = c.rest + (1 - b) * 2.4;
      c.m.rotation.x = (1 - easeOut(d)) * c.spin;
      c.m.rotation.y = (1 - easeOut(d)) * c.spin * 0.6;
      if (d >= 0.55) counts[c.key]++;
    });
    Object.entries(counters).forEach(([key, c]) => {
      if (counts[key] !== c.n) { c.n = counts[key]; c.draw(String(counts[key])); }
      c.sprite.material.opacity = counts[key] > 0 ? 1 : 0;
    });
    eq.sprite.material.opacity = seg(t, 0.84, 0.92);
    eq.sprite.position.y = 1.45 + (1 - seg(t, 0.84, 0.92)) * -0.15;

    // board lies on a table, slowly turning
    inner.rotation.set(-0.95 + Math.sin(time * 0.5) * 0.015, 0, -0.45 + t * 0.6);
    inner.position.y = -0.25;
  }
  return { group, update };
}

/* ---------- textures ---------- */
function gridTex(span) {
  const s = 1024, c = document.createElement("canvas"); c.width = c.height = s;
  const g = c.getContext("2d");
  const ppu = s / span;
  g.fillStyle = "#FFFCF5"; g.fillRect(0, 0, s, s);
  for (let k = 0; k <= span; k++) {
    const p = k * ppu;
    g.strokeStyle = k % 5 === 0 ? "rgba(122,146,196,.55)" : "rgba(122,146,196,.28)";
    g.lineWidth = k % 5 === 0 ? 3 : 2;
    g.beginPath(); g.moveTo(p, 0); g.lineTo(p, s); g.stroke();
    g.beginPath(); g.moveTo(0, p); g.lineTo(s, p); g.stroke();
  }
  // soft paper edge
  const grad = g.createRadialGradient(s / 2, s / 2, s * 0.35, s / 2, s / 2, s * 0.72);
  grad.addColorStop(0, "rgba(246,241,231,0)"); grad.addColorStop(1, "rgba(246,241,231,1)");
  g.fillStyle = grad; g.fillRect(0, 0, s, s);
  return c;
}
function labelSprite(renderer, text, { w, h, font, color = "#1B2340", sub = "" }) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d");
  const t = tex(c, renderer);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false }));
  sprite.renderOrder = 10;
  const draw = (str) => {
    g.clearRect(0, 0, w, h);
    g.textAlign = "center"; g.textBaseline = "middle";
    g.font = font; g.fillStyle = color;
    g.fillText(str, w / 2, sub ? h * 0.38 : h / 2);
    if (sub) { g.font = "600 84px Caveat, cursive"; g.fillStyle = "#B8431F"; g.fillText(sub, w / 2, h * 0.82); }
    t.needsUpdate = true;
  };
  draw(text);
  return { sprite, draw };
}
function tex(canvas, renderer) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  if (renderer) t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}
function pageTex(big, small, isLeft) {
  const w = 640, h = 870, c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d");
  g.fillStyle = "#FFFCF5"; g.fillRect(0, 0, w, h);
  if (small === "note" || small === "notebook") {
    g.strokeStyle = "rgba(122,146,196,.35)"; g.lineWidth = 2;
    for (let y = 120; y < h - 30; y += 46) { g.beginPath(); g.moveTo(40, y); g.lineTo(w - 40, y); g.stroke(); }
    g.fillStyle = "#1B2340";
    if (small === "note") {
      g.font = "600 52px Caveat, cursive"; g.fillText(big, 60, 300);
      g.strokeStyle = "#E8613C"; g.lineWidth = 7; g.lineCap = "round";
      g.beginPath(); g.moveTo(60, 316); g.quadraticCurveTo(240, 304, Math.min(60 + big.length * 22, w - 60), 316); g.stroke();
    } else {
      g.font = "italic 300 120px Fraunces, serif"; g.fillText(big, 60, 230);
      g.font = "600 46px Caveat, cursive"; g.fillStyle = "#B8431F"; g.fillText("tourne la page →", 70, 330);
    }
    return c;
  }
  g.strokeStyle = "rgba(27,35,64,.12)"; g.lineWidth = 2; g.strokeRect(36, 36, w - 72, h - 72);
  g.fillStyle = "#1B2340";
  const style = big.length > 4 ? "italic 300" : "500";
  let size = 200;
  g.font = `${style} ${size}px Fraunces, serif`;
  while (g.measureText(big).width > w - 120 && size > 70) { size -= 6; g.font = `${style} ${size}px Fraunces, serif`; }
  g.textAlign = "center";
  g.fillText(big, w / 2, h / 2 + 30);
  g.font = "600 66px Caveat, cursive"; g.fillStyle = "#B8431F";
  g.fillText(small, w / 2, h / 2 + 140);
  g.fillStyle = "#E8613C"; g.beginPath(); g.arc(w / 2, h - 110, 9, 0, Math.PI * 2); g.fill();
  return c;
}
function letterTex(ch, bg, fg, flip) {
  const s = 256, c = document.createElement("canvas"); c.width = c.height = s;
  const g = c.getContext("2d");
  g.fillStyle = bg; g.fillRect(0, 0, s, s);
  if (flip) { g.translate(s / 2, s / 2); g.rotate(Math.PI); g.translate(-s / 2, -s / 2); }
  g.fillStyle = fg; g.font = "600 170px Fraunces, serif"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(ch, s / 2, s / 2 + 10);
  g.fillStyle = bg === "#E8613C" ? "#1B2340" : "#E8613C";
  g.beginPath(); g.arc(s - 34, s - 34, 9, 0, Math.PI * 2); g.fill();
  return c;
}
