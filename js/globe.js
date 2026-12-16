/* =========================================================================
   PMTK home: a dotted 3D globe. It spins in, lights up the countries we
   teach in, and paper planes fly between them. Drag it to spin.
   ========================================================================= */
const THREE_URL = new URL("./vendor/three.module.min.js?v=0.160.0", import.meta.url).href; // the site's own copy
const THREE_CDN = "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js"; // only if that one fails
let THREE; // loaded below; a failed import shows a still globe instead of an empty box

// Which of 36,000 evenly spread points are on land (bitmask, built from Natural Earth 1:110m land).
const LAND = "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ICAUhKCAEBAaikJQQAkIDSEhICQUhKCCEhAaCkJQQAsIQSEhICQUhaCQEhCaQkJQSAgIQSEhICQFhaCQEhCCQkJASCoKASUlIAQFhKCQFBCCQkpASCoIQSElKASFhKCQFBSCSkJQCAoIQSEpKASFhKDQFBCCSkJAKAoIQSEpKASVlKDQFBCCQlJQCAoJQSEpIASFhIAQFBCCQlJACAopQaEpIASFpIAQFBCCQlJACCoJAaEoIBSFpIAQFFKCQlJACApJASEoIASFpIAQVFKCQlFACApJASGoIAWFoAAQFJICQlBAKApJASCoJAWFoABQFJICQlBBKipBASAoBAWEoABUVJICQFABKgpBASAoBAWEoABUVIICQFABCgJBAaioBAWAoAJUFIICQFAICgBBAagoBAWAoAJUBIICUFAJCgBBBagoBAWAoABUBIICUFEJCgBBBagIBAWAoAJUBIICUFEICgBBAagIBAWgoBAUAIIKUFEICgBBBagIBAWgohBUAIIKUBEICkBBAagIBBWgolAUAIIKUBEICkBFAagABBWgohAUgIIKUBEoCkBFASgAFBWgIhAUgIICUBEIKkBFgSgABBWgIhAUgIoCUAEIKkBFISgABQWgIhAUgIoCUAAKKkRFICgABQWgIlRUgIoCUAAqCkRFICgABQWgIFRUiIpAUAAKCkBFKKgAFQWgAFQUiIpQUCAKCkBBKKgAFQWgQFQUgIpQUCEqCkCBqCgQFSGgQhQUgIpQUAEqSkCBqCgAFaGgQhSUgAJRUSAqQkSBKCgABaOgQhSUgAJRUCAKQkCFKCgBBaOiQhSEgAJRcAIKRkCFKCgBBaOgABSEgAJRUAIKRkEBKAgBBaKiBBSMgApQUAIKRsEJKAgBBaLgBBSMgAJQMAIKREEJKBgBBaDgBBSMggNQMAIqREEJKBgBBaAgBBSIghJQMAIqREEJqBgFBaAgBFSIghJQMAIKQEEIqBAFJaBgBFSIghJQMQIKQEEIKBAFJaBiBBSIghJQMQoKQMEIKBAFJaAiBBSAihBQICpKQMGIKAAFJaAgFBSAghBwAApKQEGIKAAFJaBAFBSAghFwACpKQEGoKAAFI6AAFJSAghBQAApKQAEoKAAFI6AAFJSAglBQAApGQAEoKAAFIaAAFJSAAlBQAApCQAEoKAAFIaAAFISAAlBQAApCQAEoKBEFoKAAFISAAlBQAApCQAEoKAEFoKBAFISAAlBQIApCQQEoCAEFoqBAFISAAlBQIApAQQEoCAEFoKBAFISAAlBQIgpEQYEoCAEFoKBAFICCAlAQAgpEQaEoCAEFoKBAFICCAlAQAgpAQaEoAAEFoKBEFIiCAlEQIgpAQYEoEAUFoCAEFIiCQlEAIgpAQYkoEAUFoiBEFICCQlEgKgpAQYkoEAWFogBEFICCQlEgCgpEQYhoa23tr63l/f//////f2/v7+29vQ+FokBEFIgCUlEgCgpFAYgoEAWFokBEFIgCEFEgCgpFgZgoEAWkokBEFIgCEFEgCgpFgYgoEAWgokAUFIoCEFEgCghFgYgoEAUgokAUFIoCEVEgCkBFgYgoEAUgokAUEIoCEVEgCkBEgYgoFAUiokAUEIoCEVEgCkREgYgoFAUiokAUgIoCEVEgCkREgaggFAUiokAUiIgCEVEoDkREgagAFAUiokAUiIgCUUEoCkREgagQFQUiokAciIgCUQEoCkREgagQEQWiolAUiIgCUQEoCkREgagQEQWiAlAUiIgCUSEoCkREgSgQEQWiQlAUiIgCUSEgCkRFoSgQEQWiQlAUiIgCUSEgCkSFoCgQEQWiQkAUiIgCUSAgCkSFoCgQEQWiQkAUiApBUSAgCkSFgCgQEQWiQEAUiApBUSAgCkSFgCgQEQeiQEAUiAoBUSAgCkSBgCgQEQKiQEAUiAoBUSAiCkSBgCgQFQKiQEAUiAoBUSAiBkSBgCgQFQKiQEQUiAIBUSAiBESBgCgQFQKiQEQMiAIBUSAqBESBgCgQFQKiQEQMiAIBUSAqBESBiBgQBQKiQEQIiAIBUSAqBESBiBgQBQKiQEQIiAIBESAKBESBiBgQBQKiQFQIiAIBMSAKBESBiBAQBQIiQBQIiAIRMSAKBESBiBAQBQIiQBQIiAIRMSAKBESBCBAQBQJiQBQIiAIRISAKBESAKBAQBQJiABQIiAIRIQAKBEQAKBAQBQJCABQIiAARIAAKBEQAKBAQBSJCABQIiAAQIAAKBMQAKBAQASJCABQIiAAQIAAKAIQAKBAAASBAAAQIiAAAIAAKAIQACBAAASBAAAQAiAEQIAACAIAACBAAASBAAAQAAAEQIAQCAIAACBAAASBAAAQAAAEQIAACAIAACAAAASBAAAQAAAEQAAACQIAACAAAAiBAAAQAAAEQAAACQIAQCAAAAiBAAASAAAEQAAACQIAACAAAAiAAAASAACEQAAAAQAAACAAAQiAAAASAACAQAAAAQAAACAAAQCAAAAQAACAQAAAAQAAACAAAQCAAAAAAAAAQAAAAQAAACAAAACAAAACAAAAQAAAAQAAACAAAACAAAAiAAAAQAACAQAAAEAAAQCAAAACAAAAQAAAAQAAAEAAAQCAAAACAAAAQAACAQAAAEAABACAAAACAAAAgAACAQAAAAAABAAAAAACAAAAAAACAQAAAAAABAAAAAACAAAAAAACAQAAAAAABAAAAAACAAAAAAACAQAAAAAABAAAAAACBAAAAAACAAAAAAAABAAAAAACBAAAAAAIAAAAAAAABAAAAAACAAAAAAAIAAAAAAAABAAAABAAAAAAAAAIAAAAAAAABAAAABAAAAAAAAAIAAAAIAAABAAAABAAAAAAAAAIAAAAMAAAAAAAABAAAAAAAAAIAAAAIAAAAAAAABAAAAAAAAAIAAAAIAAAAAAAABAAAAAAAAAAAAAAIAAEAAAAABAAAABAAAAAAAAAIAAAAAAAAAAAAABAAAAAAAAAIAAAAIAAAAAAAABAAAAAAAAAAAAAAIAAAAAAAABAAAABAAAAAAAAAIAAAAIAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
const N = 36000;

// Where PMTK teaches. lat/lng are each country's geographic centre.
const PLACES = [
  { name: "Canada", lat: 56.1, lng: -106.3, side: "up" },
  { name: "United States", lat: 39.8, lng: -98.6, side: "down" },
  { name: "China", lat: 35.9, lng: 104.2, side: "up" }
];
const ROUTES = [[0, 2], [1, 2], [0, 1]];
const VIEW = { lat: 48, lng: -177 }; // looking down on the North Pacific, so all three face you

const stage = document.querySelector("[data-globe]");
const canvas = stage && stage.querySelector("canvas");
const reduce = window.PMTK_REDUCE ? window.PMTK_REDUCE() : matchMedia("(prefers-reduced-motion: reduce)").matches;
const C = { ink: 0x1b2340, paper: 0xf2ebdc, marker: 0xe8613c, markerDeep: 0xb8431f, card: 0xfffcf5 };
const rad = (d) => (d * Math.PI) / 180;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (t) => 1 - Math.pow(1 - clamp(t), 3);
const toVec = (lat, lng, r = 1) => new THREE.Vector3(Math.cos(rad(lat)) * Math.sin(rad(lng)) * r, Math.sin(rad(lat)) * r, Math.cos(rad(lat)) * Math.cos(rad(lng)) * r);

if (stage && canvas) {
  import(THREE_URL).catch(() => import(THREE_CDN))
    .then((m) => { THREE = m; start(); })
    .catch((err) => { console.warn("PMTK globe off:", err); stage.classList.remove("is-ready"); stillGlobe(); });
}

// No three.js or no WebGL: a still, dotted globe with the same three country labels.
function stillGlobe() {
  stage.classList.add("no-gl");
  const labels = stage.querySelector("[data-globe-labels]");
  if (!labels) return;
  labels.replaceChildren(); // drop any half-made 3D labels
  [["Canada", 34, 30, "up"], ["United States", 38, 50, "down"], ["China", 68, 38, "up"]].forEach(([name, x, y, side]) => {
    const el = document.createElement("span");
    el.className = `globe__label globe__label--${side} globe__label--still`;
    el.style.left = `${x}%`; el.style.top = `${y}%`;
    el.textContent = name;
    labels.append(el);
  });
}

function start() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
  camera.position.set(0, 0, 5.4);

  scene.add(new THREE.AmbientLight(0xffffff, 2.1));
  const sun = new THREE.DirectionalLight(0xffffff, 1.1);
  sun.position.set(-3, 4, 5);
  scene.add(sun);

  const tilt = new THREE.Group(), spin = new THREE.Group();
  scene.add(tilt); tilt.add(spin);

  // soft paper globe
  spin.add(new THREE.Mesh(new THREE.SphereGeometry(0.992, 72, 48), new THREE.MeshStandardMaterial({ color: C.paper, roughness: 1 })));

  // halo behind the globe
  const haloTex = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const g = c.getContext("2d"), grd = g.createRadialGradient(128, 128, 60, 128, 128, 128);
    grd.addColorStop(0, "rgba(232,97,60,0.16)"); grd.addColorStop(0.55, "rgba(232,97,60,0.06)"); grd.addColorStop(1, "rgba(232,97,60,0)");
    g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  })();
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 3.3), new THREE.MeshBasicMaterial({ map: haloTex, transparent: true, depthWrite: false }));
  halo.position.z = -1.2; scene.add(halo);

  // land dots
  const bits = Uint8Array.from(atob(LAND), (ch) => ch.charCodeAt(0));
  const pos = [], delay = [];
  const ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i++) {
    if (!(bits[i >> 3] & (1 << (i & 7)))) continue;
    const y = 1 - ((i + 0.5) * 2) / N, r = Math.sqrt(1 - y * y), th = i * ga;
    const x = Math.cos(th) * r, z = Math.sin(th) * r;
    pos.push(x * 1.004, y * 1.004, z * 1.004);
    delay.push(0.55 * ((Math.atan2(x, z) / Math.PI + 1) / 2) + Math.random() * 0.25);
  }
  const dotGeo = new THREE.BufferGeometry();
  dotGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  dotGeo.setAttribute("aDelay", new THREE.Float32BufferAttribute(delay, 1));
  const dotMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uSize: { value: 14 }, uIntro: { value: reduce ? 2 : 0 }, uColor: { value: new THREE.Color(C.ink) } },
    vertexShader: `
      uniform float uSize, uIntro; attribute float aDelay; varying float vFace, vA;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vFace = dot(normalize(wp.xyz), normalize(cameraPosition - wp.xyz));
        vA = clamp((uIntro - aDelay) * 3.0, 0.0, 1.0);
        vec4 mv = viewMatrix * wp;
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * (0.55 + 0.45 * vA) / -mv.z;
      }`,
    fragmentShader: `
      uniform vec3 uColor; varying float vFace, vA;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        if (dot(c, c) > 0.25) discard;
        gl_FragColor = vec4(uColor, vA * smoothstep(-0.02, 0.4, vFace) * 0.85);
      }`
  });
  spin.add(new THREE.Points(dotGeo, dotMat));

  // country pins: dot + pulsing ring + HTML label
  const labels = stage.querySelector("[data-globe-labels]");
  const pins = PLACES.map((p) => {
    const n = toVec(p.lat, p.lng);
    const g = new THREE.Group();
    g.position.copy(n.clone().multiplyScalar(1.006));
    g.lookAt(n.clone().multiplyScalar(2));
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.026, 32), new THREE.MeshBasicMaterial({ color: C.marker, transparent: true }));
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.034, 0.044, 48), new THREE.MeshBasicMaterial({ color: C.marker, transparent: true, depthWrite: false }));
    g.add(dot, ring); g.scale.setScalar(0); spin.add(g);
    const el = document.createElement("span");
    el.className = `globe__label globe__label--${p.side}`;
    el.textContent = p.name;
    labels && labels.append(el);
    return { n, g, ring, el };
  });

  // flight paths + paper planes
  const planeGeo = new THREE.BufferGeometry();
  const Pn = [0, 0, 0.085], TL = [-0.05, 0.012, -0.04], TR = [0.05, 0.012, -0.04], TC = [0, 0, -0.04], K = [0, -0.022, -0.04];
  planeGeo.setAttribute("position", new THREE.Float32BufferAttribute([...Pn, ...TC, ...TL, ...Pn, ...TR, ...TC, ...Pn, ...K, ...TC], 3));
  planeGeo.computeVertexNormals();
  const planeMat = new THREE.MeshStandardMaterial({ color: C.card, side: THREE.DoubleSide, flatShading: true, roughness: 0.8 });
  const routes = ROUTES.map(([a, b], i) => {
    const A = pins[a].n, B = pins[b].n;
    const ang = A.angleTo(B);
    const mid = A.clone().add(B).normalize().multiplyScalar(1 + 0.12 + ang * 0.42);
    const curve = new THREE.QuadraticBezierCurve3(A.clone().multiplyScalar(1.008), mid, B.clone().multiplyScalar(1.008));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uHead: { value: reduce ? 1 : 0 }, uTail: { value: 0 }, uColor: { value: new THREE.Color(C.markerDeep) } },
      vertexShader: `varying float vT; void main() { vT = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform float uHead, uTail; uniform vec3 uColor; varying float vT;
        void main() {
          if (vT > uHead || vT < uTail) discard;
          if (fract(vT * 46.0) > 0.55) discard;
          gl_FragColor = vec4(uColor, 0.9 * smoothstep(uTail, uTail + 0.08, vT));
        }`
    });
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 160, 0.0045, 6, false), mat);
    spin.add(tube);
    const plane = new THREE.Mesh(planeGeo, planeMat);
    plane.visible = false; spin.add(plane);
    return { curve, mat, plane, offset: i * 1.6 };
  });

  // size + resize
  let W = 1, H = 1;
  const resize = () => {
    // layout size, not on-screen size: the page scales the globe a little while you scroll
    W = Math.max(1, stage.clientWidth); H = Math.max(1, stage.clientHeight);
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.position.z = Math.max(5.4, 1.3 / (Math.tan(rad(14)) * (W / H)));
    camera.updateProjectionMatrix();
    // dot size follows the globe's size on screen
    dotMat.uniforms.uSize.value = 14 * (Math.min(W, H) / 640) * renderer.getPixelRatio() * (camera.position.z / 5.4);
    draw(performance.now());
  };
  new ResizeObserver(resize).observe(stage);

  // drag to spin (mouse and touch; vertical swipes still scroll the page)
  let dragLng = 0, vel = 0, dragging = false, lastX = 0;
  const hint = stage.querySelector(".globe__hint");
  canvas.addEventListener("pointerdown", (e) => { dragging = true; lastX = e.clientX; vel = 0; canvas.setPointerCapture(e.pointerId); stage.classList.add("is-dragging"); if (hint) hint.style.opacity = "0"; /* you found it */ });
  canvas.addEventListener("pointermove", (e) => { if (!dragging) return; const dx = e.clientX - lastX; lastX = e.clientX; dragLng += dx * 0.006; vel += (dx * 0.006 - vel) * 0.5; /* smoothed, so letting go doesn't jolt */ if (reduce) draw(performance.now()); });
  const stop = () => { dragging = false; stage.classList.remove("is-dragging"); };
  canvas.addEventListener("pointerup", stop); canvas.addEventListener("pointercancel", stop);

  // pointer tilt (desktop)
  let tx = 0, ty = 0, mx = 0, my = 0;
  addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; } }, { passive: true });

  const v = new THREE.Vector3(), camDir = new THREE.Vector3();
  let t0 = null, lastNow = 0, visible = true;
  function draw(now) {
    lastNow = now;
    if (t0 === null) t0 = now;
    const t = reduce ? 10 : (now - t0) / 1000;
    const intro = ease(t / 1.8);
    const scrollP = clamp(1 - stage.getBoundingClientRect().top / Math.max(1, innerHeight)); // turns a little as it rises into view

    if (!dragging) { vel *= 0.94; dragLng += vel; }
    tx += (mx - tx) * 0.05; ty += (my - ty) * 0.05;
    spin.rotation.y = -rad(VIEW.lng) + (1 - intro) * 1.4 + (reduce ? 0 : Math.sin(t * 0.12) * 0.1) + dragLng + scrollP * 0.7 + tx * 0.25;
    tilt.rotation.x = rad(VIEW.lat) + ty * 0.15;
    tilt.rotation.z = (1 - intro) * -0.15;
    const s = 0.78 + 0.22 * intro;
    tilt.scale.setScalar(s);
    halo.scale.setScalar(s);
    dotMat.uniforms.uIntro.value = reduce ? 2 : t * 0.9;

    // pins pop in one after another, rings pulse
    pins.forEach((p, i) => {
      const k = reduce ? 1 : ease((t - 1.1 - i * 0.22) / 0.45);
      p.g.scale.setScalar(k * (1 + Math.sin(clamp((t - 1.1 - i * 0.22) / 0.45) * Math.PI) * 0.35));
      const ph = reduce ? 0.3 : ((t * 0.55 + i * 0.33) % 1);
      p.ring.scale.setScalar(1 + ph * 2.4);
      p.ring.material.opacity = (1 - ph) * 0.8;
      // label follows its pin, hidden when the pin turns away
      p.g.getWorldPosition(v);
      camDir.copy(camera.position).sub(v).normalize();
      const facing = v.clone().normalize().dot(camDir);
      const sp = v.clone().project(camera);
      p.el.style.transform = `translate(${((sp.x + 1) / 2) * W}px, ${((1 - sp.y) / 2) * H}px)`;
      p.el.style.opacity = String(clamp((facing - 0.15) * 5) * k);
    });

    // planes: draw the path, fly along it, then wipe it away; staggered loop
    routes.forEach((r) => {
      if (reduce) { r.plane.visible = false; return; }
      const local = t - 2.2 - r.offset;
      if (local < 0) { r.mat.uniforms.uHead.value = 0; r.plane.visible = false; return; }
      const u = (local % 4.8) / 4.8;
      const head = ease(u / 0.62), tail = clamp((u - 0.62) / 0.3);
      r.mat.uniforms.uHead.value = head;
      r.mat.uniforms.uTail.value = tail * tail;
      r.plane.visible = u < 0.64;
      if (r.plane.visible) {
        const h = Math.min(head, 0.999);
        r.curve.getPoint(h, r.plane.position);
        const tan = r.curve.getTangent(h);
        r.plane.up.copy(r.plane.position).normalize();
        r.plane.lookAt(r.plane.position.clone().add(tan));
        r.plane.scale.setScalar(Math.min(1, u * 14, (0.64 - u) * 14) * 1.4);
      }
    });

    renderer.render(scene, camera);
  }

  // only animate while the globe is on screen
  // the globe sits further down the page now: its intro plays the first time it comes into view
  let seen = false;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !seen) { seen = true; t0 = null; } if (visible && !reduce) requestAnimationFrame(loop); }).observe(stage);
  function loop(now) { if (!visible) return; draw(now); requestAnimationFrame(loop); }
  stage.classList.add("is-ready");
  resize();
  if (!reduce) requestAnimationFrame(loop);
}
