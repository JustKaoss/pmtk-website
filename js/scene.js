/* =========================================================================
   Hero scene: a homework page folds itself into a paper plane and flies.
   Scroll-scrubbed (reversible). Real folds: each crease is a rotation
   about an axis, applied in sequence to a finely subdivided sheet.
   ========================================================================= */
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js";

const section = document.querySelector("[data-scene]");
const canvas = section?.querySelector("canvas.scene__gl");
const trail = section?.querySelector("canvas.scene__trail");
if (section && canvas) init();

async function init() {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch { section.classList.add("no-gl"); return; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.3;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, 0, 8.5);

  scene.add(new THREE.HemisphereLight(0xfff6e8, 0x9a8f7a, 1.35));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(3, 5, 6);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffd9c4, 0.7);
  rim.position.set(-4, -2, -3);
  scene.add(rim);

  /* ---------- the sheet ---------- */
  const W = 2, H = 2.8, SX = 44, SY = 62;
  const geo = new THREE.PlaneGeometry(W, H, SX, SY);
  const pos = geo.attributes.position;
  const N = pos.count;
  const flat = new Float32Array(N * 3);
  flat.set(pos.array);

  await document.fonts.load("600 64px Caveat").catch(() => {});
  const tex = new THREE.CanvasTexture(drawPage());
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const mat = new THREE.MeshStandardMaterial({
    map: tex, side: THREE.DoubleSide, roughness: 0.92, metalness: 0,
    emissive: new THREE.Color(0xfff8ec), emissiveMap: tex, emissiveIntensity: 0.32
  });
  const mesh = new THREE.Mesh(geo, mat);
  const pivot = new THREE.Group();   // orientation + flight
  const lift = new THREE.Group();    // layout offset
  pivot.add(mesh);
  lift.add(pivot);
  scene.add(lift);

  /* ---------- fold program ---------- */
  const deg = Math.PI / 180;
  const creaseX = (a, b, y) => a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]);
  const folds = [
    { a: [0, 1.4], b: [-1, 0.4], ang: 178 * deg, sel: (f, p) => p[1] > p[0] + 1.4 + 1e-4 },
    { a: [0, 1.4], b: [1, 0.4],  ang: -178 * deg, sel: (f, p) => p[1] > -p[0] + 1.4 + 1e-4 },
    { a: [0, 1.4], b: [0, -1.4], ang: -176 * deg, sel: (f, p) => p[0] < -1e-4 },
    { a: [0.1, 1.0], b: [0.36, -1.4], ang: 96 * deg,
      sel: (f, p) => f[0] >= 0 && p[0] > creaseX([0.1, 1.0], [0.36, -1.4], p[1]) },
    { a: [-0.1, 1.0], b: [-0.36, -1.4], ang: -96 * deg,
      sel: (f, p) => f[0] < 0 && p[0] > creaseX([0.1, 1.0], [0.36, -1.4], p[1]) }
  ];
  // stage timings within the fold window (0..1)
  const stage = [[0.0, 0.24], [0.14, 0.38], [0.42, 0.68], [0.7, 0.95], [0.72, 0.97]];

  const rot = (p, a, b, th) => { // Rodrigues: rotate p about axis a->b
    const kx = b[0] - a[0], ky = b[1] - a[1], kz = b[2] - a[2];
    const kl = Math.hypot(kx, ky, kz); const ux = kx / kl, uy = ky / kl, uz = kz / kl;
    const vx = p[0] - a[0], vy = p[1] - a[1], vz = p[2] - a[2];
    const c = Math.cos(th), s = Math.sin(th), d = (ux * vx + uy * vy + uz * vz) * (1 - c);
    return [
      a[0] + vx * c + (uy * vz - uz * vy) * s + ux * d,
      a[1] + vy * c + (uz * vx - ux * vz) * s + uy * d,
      a[2] + vz * c + (ux * vy - uy * vx) * s + uz * d
    ];
  };
  // run a flat point through folds [0, upto) at full completion
  const settle = (pt, upto) => {
    let p = [pt[0], pt[1], 0];
    for (let i = 0; i < upto; i++) {
      const F = folds[i];
      if (F.sel(pt, p)) p = rot(p, F.axisA, F.axisB, F.ang);
    }
    return p;
  };
  folds.forEach((F, i) => { F.axisA = settle(F.a, i); F.axisB = settle(F.b, i); });
  // membership per vertex per fold (decided on the settled previous state)
  const member = folds.map(() => new Uint8Array(N));
  for (let v = 0; v < N; v++) {
    const f = [flat[v * 3], flat[v * 3 + 1]];
    let p = [f[0], f[1], 0];
    folds.forEach((F, i) => {
      if (F.sel(f, p)) { member[i][v] = 1; p = rot(p, F.axisA, F.axisB, F.ang); }
    });
  }

  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const seg = (x, a, b) => clamp((x - a) / (b - a));

  let lastFold = -1;
  function fold(t) {
    if (Math.abs(t - lastFold) < 1e-4) return;
    lastFold = t;
    const ts = stage.map(([s, e]) => ease(seg(t, s, e)));
    const arr = pos.array;
    for (let v = 0; v < N; v++) {
      let p = [flat[v * 3], flat[v * 3 + 1], 0];
      for (let i = 0; i < folds.length; i++) {
        if (member[i][v] && ts[i] > 0) p = rot(p, folds[i].axisA, folds[i].axisB, folds[i].ang * ts[i]);
      }
      // a whisper of paper curl while flat
      p[2] += Math.sin((flat[v * 3 + 1] + 1.4) * 1.3) * 0.05 * (1 - ts[0]);
      arr[v * 3] = p[0]; arr[v * 3 + 1] = p[1]; arr[v * 3 + 2] = p[2];
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }

  /* ---------- orientation + flight ---------- */
  // plane frame: local +y = nose, local +x = up (spine at x=0, wings above)
  // "up" tilted toward the camera so we look down onto the wings, never edge-on
  const planeBasis = (fwd) => {
    const up0 = new THREE.Vector3(0, 0.62, 0.78).normalize();
    const right = new THREE.Vector3().crossVectors(fwd, up0).normalize();
    const up = new THREE.Vector3().crossVectors(right, fwd).normalize();
    const m = new THREE.Matrix4().makeBasis(up, fwd.clone().normalize(), new THREE.Vector3().crossVectors(up, fwd).normalize());
    return new THREE.Quaternion().setFromRotationMatrix(m);
  };
  const qPage = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.32, 0.38, -0.1));
  // a visible swoop: dip, loop back up, then away to the upper right
  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.8, -0.55, 0.3),
    new THREE.Vector3(1.8, -0.25, 0.05),
    new THREE.Vector3(1.95, 0.7, -0.3),
    new THREE.Vector3(1.25, 1.1, -0.3),
    new THREE.Vector3(0.75, 0.6, -0.1),
    new THREE.Vector3(1.15, 0.1, 0.1),
    new THREE.Vector3(2.4, 0.45, -0.6),
    new THREE.Vector3(4.6, 1.9, -2.4)
  ], false, "centripetal");
  const qHold = planeBasis(new THREE.Vector3(0.75, -0.2, 0.4).normalize());
  const tmpQ = new THREE.Quaternion();

  /* ---------- layout ---------- */
  let mobile = false;
  function resize() {
    const w = section.clientWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    mobile = w / h < 0.85;
    lift.position.set(mobile ? 0 : 1.45, mobile ? -0.9 : -0.1, 0);
    lift.scale.setScalar(mobile ? 0.82 : 1);
    if (trail) {
      const dpr = Math.min(devicePixelRatio, 2);
      trail.width = w * dpr; trail.height = h * dpr;
      trail.getContext("2d").setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    lastFold = -1;
  }
  addEventListener("resize", resize);
  resize();

  /* ---------- scroll + render loop ---------- */
  const textSteps = [...section.querySelectorAll("[data-phase]")];
  const hint = section.querySelector(".scene__hint");
  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(section);

  const progress = () => {
    if (reduce) return 0.62;
    const r = section.getBoundingClientRect();
    return clamp(-r.top / (r.height - innerHeight));
  };

  const ctx = trail?.getContext("2d");
  const project = (v) => {
    const p = v.clone().project(camera);
    return [(p.x * 0.5 + 0.5) * section.clientWidth, (-p.y * 0.5 + 0.5) * innerHeight];
  };

  function frame(time) {
    requestAnimationFrame(frame);
    if (!visible) return;
    const p = progress();
    section.style.setProperty("--p", p.toFixed(4));

    // phases: 0-.08 rest · .08-.58 fold · .6-.95 fly
    const tf = seg(p, 0.08, 0.58);
    const lin = seg(p, 0.6, 0.97);
    const tfly = lin * 0.35 + ease(lin) * 0.65;
    fold(tf);

    // orientation: page pose -> plane pose (blend during last folds)
    const tq = ease(seg(tf, 0.38, 0.95));
    tmpQ.copy(qPage).slerp(qHold, tq);
    if (tfly > 0) {
      const u = tfly;
      const at = path.getPointAt(u);
      const tan = path.getTangentAt(Math.min(u, 0.999));
      if (mobile) { at.x *= 0.42; tan.x *= 0.42; tan.normalize(); }
      const qFly = planeBasis(tan);
      // bank into the turn
      qFly.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.sin(u * Math.PI) * 0.5));
      tmpQ.slerp(qFly, Math.min(1, u * 4));
      pivot.position.copy(at);
    } else {
      pivot.position.set(0, 0, 0);
    }
    // idle float (alive even when still)
    const bob = reduce ? 0 : Math.sin(time / 1100) * 0.04;
    pivot.position.y += bob;
    pivot.quaternion.copy(tmpQ);
    if (!reduce) pivot.rotateZ(Math.sin(time / 1700) * 0.02 * (1 - tfly));

    renderer.render(scene, camera);

    // marker trail: the flight path drawn behind the tail, like a highlighter
    if (ctx) {
      ctx.clearRect(0, 0, section.clientWidth, innerHeight);
      if (tfly > 0.005) {
        ctx.save();
        ctx.lineCap = "round"; ctx.lineJoin = "round";
        ctx.strokeStyle = "rgba(232, 97, 60, 0.55)";
        ctx.lineWidth = mobile ? 10 : 16;
        ctx.beginPath();
        const steps = 60;
        for (let i = 0; i <= steps; i++) {
          const u = (i / steps) * tfly;
          const pt = path.getPointAt(u).clone();
          if (mobile) pt.x *= 0.42;
          const w = pt.multiplyScalar(lift.scale.x).add(lift.position);
          const [x, y] = project(w);
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    // text phases (each has data-phase="start end")
    textSteps.forEach((el) => {
      const [a, b] = el.dataset.phase.split(" ").map(Number);
      const fin = a <= 0 ? 1 : seg(p, a - 0.05, a);
      const fout = b >= 1 ? 0 : seg(p, b - 0.05, b);
      const o = reduce ? (b >= 1 ? 1 : 0) : fin * (1 - fout);
      el.style.opacity = o.toFixed(3);
      el.style.translate = `0 ${((1 - o) * (p < a ? 40 : -40)).toFixed(1)}px`;
      el.style.visibility = o < 0.01 ? "hidden" : "visible";
      el.classList.toggle("is-in", o > 0.6);
    });
    hint && (hint.style.opacity = (1 - seg(p, 0.01, 0.06)).toFixed(3));
  }
  requestAnimationFrame(frame);
  section.classList.add("gl-ready");
}

/* ---------- the homework page texture ---------- */
function drawPage() {
  const w = 1024, h = 1434;
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d");
  g.fillStyle = "#FFFCF5"; g.fillRect(0, 0, w, h);
  // rules
  g.strokeStyle = "rgba(122, 146, 196, 0.45)"; g.lineWidth = 2;
  for (let y = 190; y < h - 40; y += 58) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  // margin
  g.strokeStyle = "rgba(232, 97, 60, 0.55)"; g.lineWidth = 3;
  g.beginPath(); g.moveTo(132, 0); g.lineTo(132, h); g.stroke();
  // handwriting
  g.fillStyle = "#1B2340";
  g.font = "600 66px Caveat, cursive";
  g.fillText("Math homework · Q7", 168, 168);
  g.font = "600 74px Caveat, cursive";
  g.fillText("x² + 5x + 6 = 0", 180, 340);
  g.fillText("(x + 5)(x + 1) ?", 200, 460);
  g.fillText("(x + 6)(x - 1) ??", 200, 576);
  // cross-outs
  g.strokeStyle = "#1B2340"; g.lineWidth = 5; g.lineCap = "round";
  [[190, 440, 640, 430], [196, 556, 700, 560]].forEach(([a, b, c2, d]) => { g.beginPath(); g.moveTo(a, b); g.lineTo(c2, d); g.stroke(); });
  // scribble knot
  g.beginPath();
  for (let i = 0; i < 70; i++) {
    const t = i / 70 * Math.PI * 9;
    const x = 380 + Math.cos(t) * (60 + Math.sin(i) * 18) + i * 2;
    const y = 760 + Math.sin(t * 1.1) * (34 + Math.cos(i * 1.7) * 10);
    i ? g.lineTo(x, y) : g.moveTo(x, y);
  }
  g.lineWidth = 4; g.stroke();
  // the big question mark, in marker
  g.fillStyle = "#E8613C";
  g.font = "700 300px Caveat, cursive";
  g.fillText("?", 640, 1080);
  g.fillStyle = "rgba(27,35,64,.75)";
  g.font = "600 60px Caveat, cursive";
  g.fillText("stuck...", 220, 1010);
  return c;
}
