/* =========================================================================
   PMTK, the home page's story: one pinned screen and six small 3D worlds.
   Scrolling picks the world and the beat it shows; everything then plays in
   real time. The orange dot carries you on. Going forward it grows until it
   fills the screen with the next world's floor; going back it swallows the
   world in its own floor colour and shrinks again inside the one before.

   html.world (set by the head script) turns this on. Without it, or if
   anything here fails, the same chapters are a normal page with pictures.

   For checking: ?reduce=1 shows the pictures, ?level=0…3 fixes the quality.
   ========================================================================= */
const V = "?v=20261223";
const root = document.documentElement, story = document.querySelector("[data-story]");
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
let stopped = false;
const deep = root.classList.contains("deep"); let said = story && $("[data-beat]", story); // the beat whose words are on the screen
if (deep) { // opened in the middle: the words of the first screen are not needed, and those of the chapter don't wait for slow files
  $$(".is-on", story).forEach((e) => e.classList.remove("is-on")); said = null;
  setTimeout(() => { if (stopped || said) return; let at = [0, 0, location.hash.slice(1)]; try { if (performance.getEntriesByType("navigation")[0].type !== "navigate") at = sessionStorage.getItem("pmtk-at").split(" "); } catch {}
    const c = document.getElementById(at[2]); said = c && $$("[data-beat]", c)[+at[3] || 0]; if (said) { c.classList.add("is-on"); said.classList.add("is-on"); } else said = null; }, 1200);
}

/** back to pictures: the page keeps every word and link */
let looking = () => null; // what the visitor is looking at: the page changes its shape when the pictures take over
function pictures(why) {
  if (stopped) return; const at = looking(); stopped = true; root.classList.remove("world"); story?.classList.remove("is-live"); const head = $(".site-header"); head.dataset.tone = "light"; head.dataset.on = ""; delete $(".brand", head).dataset.tone;
  console.info(`PMTK story: pictures (${why}).`); dispatchEvent(new Event("resize"));
  if (at) { const r = at.el.getBoundingClientRect(), y = scrollY + r.top + (at.q === undefined ? -Math.max(90, (innerHeight - r.height) / 2) : at.q * r.height - 90), L = window.PMTK_LENIS; if (L) { L.resize(); L.scrollTo(y, { immediate: true, force: true }); } else scrollTo(0, y); }
}

if (story && root.classList.contains("world")) { // asks for 3D before anything is loaded: without it the page takes its other shape at once, and a link to #contact still lands there
  const gl = $("canvas", story).getContext("webgl2", { alpha: true, depth: true, stencil: false, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: "high-performance" }), x = gl?.getExtension("WEBGL_debug_renderer_info");
  if (!gl) pictures("this browser has no 3D graphics");
  else if (!/[?&]level=/.test(location.search) && /swiftshader|llvmpipe|software|basic render/i.test(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER))) pictures("this computer draws without a graphics chip");
  else begin().catch((e) => pictures(e.message));
}

async function begin() {
  const { THREE, Gfx, Stage, COL, BALL, ball, clamp } = await import("./world/gl.js" + V), { Hero } = await import("./world/hero.js" + V), { hand } = await import("./world/hand.js" + V);
  if (!root.classList.contains("world")) return pictures("it took too long to start"); // the head script gave up waiting
  const stage = $(".story__stage", story), canvas = $("canvas", stage), header = $(".site-header"), brand = $(".brand", header), gfx = new Gfx(canvas), level = new URLSearchParams(location.search).get("level");
  if (gfx.cpu && level === null) { gfx.r.dispose(); throw new Error("this computer draws without a graphics chip"); }
  if (level !== null) { gfx.level = +level; gfx.fixed = true; gfx.apply(); }

  /* ---------- the chapters: where each one starts, its floor, the part of the screen its model may use, and how long its first part holds (1 = like the others) ---------- */
  const O = COL.dot, CH = [
    { id: "top", name: "Start", file: "hero", cls: "Hero", floors: [COL.paper], hold: 0.75, words: "under", wide: [0, 0.08, 1, 0.76], tall: [0, 0.11, 1, 0.68] },
    { id: "classes", name: "Classes", file: "book", cls: "Book", floors: [O, COL.green, COL.blue, O, COL.purple], wide: [0.4, 0.06, 0.99, 0.97], tall: [0, 0.11, 1, 0.62], wait: 0.28 },
    { id: "how", name: "How it works", file: "plan", cls: "Plan", floors: [COL.sky], wide: [0.03, 0.1, 0.6, 0.97], tall: [0, 0.1, 1, 0.58] },
    { id: "students", name: "Students", file: "night", cls: "Night", floors: [COL.ink], hold: 1.5, words: "under", wide: [0.05, 0.12, 0.95, 0.74], tall: [0.02, 0.13, 0.98, 0.62] },
    { id: "about", name: "About us", file: "cradle", cls: "Cradle", floors: [COL.gold], words: "under", wide: [0.1, 0.15, 0.9, 0.66], tall: [0.02, 0.12, 0.98, 0.6] },
    { id: "goals", name: "Our goals", file: "ruler", cls: "Ruler", floors: [COL.blue], words: "over", wide: [0.02, 0.3, 0.98, 0.99], tall: [0, 0.35, 1, 0.92] }
  ];
  let LEN = 0; CH.forEach((c, i) => { c.i = i; c.el = document.getElementById(c.id); c.beats = $$("[data-beat]", c.el); c.n = c.beats.length; c.hold ??= 1; c.len = c.n - 1 + c.hold; c.at = LEN; LEN += c.len; if (c.wait) c.el.style.setProperty("--wait", c.wait + "s"); });
  story.style.setProperty("--len", LEN); // index.html says the same number, so the page has its full height from the start
  const part = (c, x) => (x < c.hold ? x / c.hold : x - c.hold + 1), along = (c, q) => (q < 1 ? q * c.hold : q - 1 + c.hold); // scrolled so far into a chapter: which part is that? And back

  /* ---------- the page around the worlds ---------- */
  const cue = stage.appendChild(Object.assign(document.createElement("i"), { className: "cue", ariaHidden: "true" }));
  const rail = stage.appendChild(Object.assign(document.createElement("nav"), { className: "rail", ariaLabel: "Chapters", innerHTML: CH.map((c) => `<a href="#${c.id}" aria-label="${c.name}"><i><b></b></i><span aria-hidden="true">${c.name}</span></a>`).join("") })), stops = $$("a", rail);
  const lines = () => { // headlines are cut into lines so each can rise on its own
    const S = window.SplitText; if (!S || !window.gsap) return; window.gsap.registerPlugin(S);
    $$(".say", stage).forEach((el) => S.create(el, { type: "lines", mask: "lines", linesClass: "ln", autoSplit: true, aria: "none", onSplit: (s) => s.lines.forEach((l, i) => l.style.setProperty("--n", i)) }));
  };
  CH.forEach((c) => c.beats.forEach((b) => [...b.children].filter((k) => !k.matches(".say")).forEach((k, i) => k.style.setProperty("--n", i))));

  /* ---------- sizes ---------- */
  const box = { top: 0, step: 1, end: 1, fit: 1 };
  function measure() {
    const r = story.getBoundingClientRect(), W = canvas.clientWidth, H = canvas.clientHeight; if (!W || !H || stopped) return;
    if ((H < 270 || (W < 500 && H < 480)) && !document.activeElement?.matches("input, textarea, select")) return pictures("a very small window"); // the keyboard of a phone doesn't count
    const was = box.step, wide = gfx.W;
    box.top = r.top + scrollY; box.end = r.height - H; box.step = (r.height - 2 * H) / LEN; box.fit = CH[0].el.offsetHeight / H; gfx.size(W, H); CH.forEach(place);
    if (raf && (Math.abs(box.step - was) > 1 || W !== wide)) keep();
  }
  /** the story's length follows the window, so turning a phone would throw the visitor somewhere else. note() remembers the place, keep() goes back to it */
  const spot = { p: 0, el: null, q: 0 }, blocks = $$("[data-sheet] > *"); let calm = 0;
  function note() {
    if (performance.now() < calm) return; const y = scrollY - box.top, pin = LEN * box.step; spot.el = null;
    if (y <= pin + gfx.H) { spot.p = y <= pin ? y / box.step : LEN + (y - pin) / gfx.H; return; }
    spot.p = Infinity; spot.el = blocks.find((e) => e.getBoundingClientRect().bottom > 90); if (spot.el) { const r = spot.el.getBoundingClientRect(); spot.q = (90 - r.top) / r.height; }
  }
  function keep() {
    const r = spot.el?.getBoundingClientRect(), L = window.PMTK_LENIS, y = r ? scrollY + r.top + spot.q * r.height - 90 : spot.p === Infinity ? 1e7 : box.top + Math.min(spot.p, LEN) * box.step + Math.max(0, spot.p - LEN) * gfx.H;
    calm = performance.now() + 500; L?.resize(); if (L) L.scrollTo(y, { immediate: true, force: true }); else scrollTo({ top: y, behavior: "instant" });
  }
  looking = () => {
    if (spot.p === Infinity) return spot.el ? { el: spot.el, q: spot.q } : { el: $(".site-footer") }; if (spot.p < 0.5) return null;
    const p = Math.min(spot.p, LEN - 1e-4), c = CH.findLast((k) => p >= k.at); return { el: c.beats[Math.min(c.n - 1, Math.floor(part(c, p - c.at)))] };
  };
  /** gives a world its part of the screen, and never the part where its words stand (they need more room in a short window) */
  function place(c) {
    if (!c.S) return; c.S.fit = box.fit; const tall = gfx.W / gfx.H < 0.86, s = (tall ? c.tall : c.wide).slice(), H = c.el.offsetHeight, words = c.i ? [...c.beats, ...$$(".ch__name", c.el)] : $$(".hero__text, .hero__go", c.el);
    s[1] = Math.max(s[1], (header.offsetHeight + 4) / H); // and never under the menu
    const side = tall && c.words !== "over" ? "under" : c.words;
    if (side === "under") s[3] = Math.min(s[3], Math.min(...words.map((e) => e.offsetTop)) / H - 0.02);
    if (side === "over") s[1] = Math.max(s[1], Math.max(...c.beats.map((e) => e.offsetTop + e.offsetHeight)) / H + 0.02);
    c.S.slot = c.S.room = s;
  }
  /** what the scroll position asks for: chapter i, beat b, and how far through that beat (0 to 1) */
  function wanted() {
    const p = clamp((scrollY - box.top) / box.step, 0, LEN - 1e-4), c = CH.findLast((k) => p >= k.at), q = part(c, p - c.at); return { i: c.i, b: Math.min(c.n - 1, Math.floor(q)), f: q % 1, p };
  }

  /* ---------- making the worlds: the first one now, the others in quiet moments ---------- */
  const quiet = () => new Promise((ok) => { const look = () => { const h = CH[0].S; if (want.i !== 0 || (h.ready && h.tourT < 0 && performance.now() - moved > 200)) (window.requestIdleCallback || setTimeout)(ok, { timeout: 300 }); else setTimeout(look, 120); }; look(); });
  /** stands in for a world that could not be made: its floor, and the dot */
  class Plain extends Stage {
    constructor(floor) { super(gfx, floor); this.scene.add((this.b = ball(gfx, floor === COL.dot ? COL.card : COL.dot))); this.b.position.y = BALL; }
    step(dt) { this.t += dt; this.look(this.shot({ c: [0, 1, 0], w: 9, h: 5 }, this.slot)); this.grow(this.b, this.b.position.clone()); }
  }
  const run = (S, sec) => { for (let k = Math.ceil(sec * 30); k--; ) S.step(1 / 30); };
  function stow(c) { const S = c.S; S.beat = -1; S.dive = 0; for (let k = 0; k < 240 && (k < 3 || !S.gone()); k++) S.step(1 / 30); c.stowed = true; }
  function settle(c, b) { const S = c.S; S.dive = 0; if (S.reset) { S.quiet = false; S.reset(true); run(S, 0.1); } else if (c.stowed || c.beat !== b) { S.beat = b; run(S, 4); } c.stowed = false; }
  function load(c, now) {
    return (c.coming ??= (async () => {
      const [m] = await Promise.all([Promise.race([import(`./world/${c.file}.js${V}`), new Promise((_, no) => setTimeout(no, 8000, new Error("its file took too long")))]), Promise.race([Promise.all([document.fonts.load("500 40px Fraunces"), document.fonts.load("700 40px 'Instrument Sans'")]).catch(() => {}), new Promise((ok) => setTimeout(ok, 2500))])]);
      if (!now) await quiet(); gfx.busy = Infinity; if (!stopped) await make(c, new m[c.cls](gfx));
    })().catch((e) => { console.warn(`PMTK story: ${c.file} stays plain:`, e); c.el.classList.add("is-plain"); return make(c, new Plain(c.floors[0])); }).finally(() => (gfx.busy = performance.now() + 400)));
  }
  async function make(c, S) {
    c.S = S; place(c); S.beat = -1; S.step(0); await gfx.warm(S);
    if (cur !== c) { S.beat = 0; run(S, 3); gfx.draw(S); gfx.rehearse(S); if (cur.S) gfx.draw(cur.S); stow(c); } // drawn once unseen, so its first real frame is quick
    S.isReady = true;
  }

  /* ---------- what is on now ---------- */
  let cur = CH[0], want = { i: 0, b: 0, f: 0, p: 0 }, g = 0, last = 0, moved = 0, tone = "", raf = 0, lean = 0.5, held = 0;
  const flat = new THREE.Color(COL.paper), goal = new THREE.Color();
  const P = hand(stage, canvas, () => cur.S);
  function say(w) {
    const el = w && CH[w.i].beats[w.b]; cue.classList.toggle("is-on", !!w && w.i === 0); if (el === said) return;
    said?.classList.remove("is-on"); if (!el || el.parentNode !== said?.parentNode) said?.closest(".ch").classList.remove("is-on"); said = el || null;
    el?.classList.add("is-on"); el?.closest(".ch").classList.add("is-on");
  }
  /** the colour behind the header right now, x pixels from the left: from the flood or the growing dot */
  function under(x = gfx.W / 2) { const S = cur.S, u = S.bg.u; if (g > 0 && S.covers(x, 44)) return flat; return S.bg.r > Math.hypot(S.bg.x - x, S.bg.y - 40) ? u.uB.value : u.uA.value; }
  const shade = (c) => (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b < 0.2 ? "dark" : "light");
  function paintTone() { // the logo and the menu each turn light or dark as the dot sweeps past them
    const c = under(Math.min(90, gfx.W * 0.2)), logo = shade(c), menu = shade(under(gfx.W * (gfx.W > 760 ? 0.72 : 0.8))), on = Math.abs(c.r - DOT.r) + Math.abs(c.g - DOT.g) < 0.04 ? "dot" : "";
    if (logo + menu + on === tone) return; tone = logo + menu + on; header.dataset.tone = rail.dataset.tone = menu; brand.dataset.tone = logo; header.dataset.on = on;
  }
  const DOT = new THREE.Color(COL.dot);

  /* ---------- from one world to the next ---------- */
  const GROW = 0.62, SHRINK = 0.68;
  function turn(next, w, on) {
    const old = cur; old.S.touch(null); old.S.dive = 0; old.stowed = false; cur = next; P.forget();
    if (on) { if (!next.stowed) stow(next); next.stowed = false; g = 0; next.S.step(0); next.beat = next.S.beat = w.b; }
    else { settle(next, w.b); next.beat = next.S.beat = w.b; g = 1; next.S.dive = 1; next.S.step(0); (window.requestIdleCallback || setTimeout)(() => { if (cur !== old) stow(old); }); }
  }
  function frame(now) {
    if (stopped) return; raf = requestAnimationFrame(frame); const ms = Math.max(0, now - last), dt = Math.min(ms / 1000, 0.05); last = now; // the first frame's time can lie before the start
    if (scrollY > box.top + box.end + 4) { if (!held) { held = 1; rail.inert = true; } return; } // the paper covers everything
    if (held) { held = 0; rail.inert = false; return; }
    want = wanted(); const away = want.i !== cur.i, k = 1 - Math.exp(-dt * 5);
    if (away) {
      const on = want.i > cur.i, next = CH[want.i]; goal.copy(on ? DOT.clone().set(next.floors[0]) : cur.S.bg.u.uB.value);
      if (g === 0) flat.copy(goal); else { flat.lerp(goal, 1 - Math.exp(-dt * 16)); if (Math.abs(flat.r - goal.r) + Math.abs(flat.g - goal.g) + Math.abs(flat.b - goal.b) < 0.004) flat.copy(goal); }
      g = Math.min(1, g + dt / GROW); load(next, true);
      if (g < 1 || !flat.equals(goal)) say(null); else if (next.S?.isReady) turn(next, want, on); else say(want); // on a slow line the words don't wait for their model
    } else if (g > 0) g = Math.max(0, g - dt / SHRINK);
    const S = cur.S, e = g < 0.5 ? 4 * g * g * g : 1 - Math.pow(-2 * g + 2, 3) / 2;
    if (want.i === cur.i) { if (S.beat !== want.b) cur.beat = S.beat = want.b; if (g < 0.42) say(want); }
    S.quiet = cur.i === 0 && (away || want.f > 0.5); S.diveCol = flat; S.dive = g > 0 ? S.dotR * Math.pow(Math.max(1, S.fullDive / S.dotR), e) : 0;
    P.step(dt); lean += (want.f - lean) * k; S.par.x = P.x; S.par.y = P.y + (lean - 0.5) * 1.5; // the pointer and the scroll both tilt the camera a little
    S.step(dt); gfx.pace(ms); gfx.draw(S); paintTone(); paintBar(); progress();
  }
  /** phones: the browser's own bar takes the colour of the floor */
  const bar = $('meta[name="theme-color"]'); let barCol = ""; function paintBar() { if (g > 0 && g < 0.98) return; const c = "#" + under().getHexString(); if (c !== barCol) bar.content = barCol = c; }
  let shown = -1; function progress() { if (shown !== want.i) { shown = want.i; stops.forEach((a, i) => { a.classList.toggle("is-on", i === shown); if (i === shown) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); }); } const c = CH[want.i]; stops[want.i].style.setProperty("--p", clamp((want.p - c.at) / c.len).toFixed(3)); }

  /* ---------- links and keys inside the story ---------- */
  /** goes to a chapter (and beat); at once when the screen is pinned anyway, otherwise it scrolls there */
  function jump(i, b = 0) {
    const c = CH[i], y = Math.round(box.top + (c.at + along(c, b + (i === 0 ? 0 : 0.3))) * box.step), pinned = scrollY <= box.top + box.end - gfx.H, L = window.PMTK_LENIS;
    if (L) L.scrollTo(y, pinned ? { immediate: true, force: true } : { duration: 1.1 }); else scrollTo({ top: y, behavior: "instant" });
  }
  window.PMTK_STORY = { jump: (id) => { if (stopped) return false; const c = CH.find((k) => k.id === id); if (c) jump(c.i); return !!c; }, get now() { return { ...want, on: cur.id, g, level: gfx.level, dull: gfx.dull }; }, get stage() { return cur.S; } };
  let back = false; addEventListener("focus", (e) => { if (e.target === window) { back = true; setTimeout(() => (back = false)); } }); // coming back from another tab gives the last link its focus again: that is no reason to go there
  story.addEventListener("focusin", (e) => { const b = e.target.closest("[data-beat]"); if (stopped || back || !b || (b === said && !held) || !e.target.matches(":focus-visible")) return; const c = CH.find((k) => k.beats.includes(b)); jump(c.i, c.beats.indexOf(b)); });
  /* Space and Page Down would skip scenes: here they go one on, or one back */
  addEventListener("keydown", (e) => {
    const d = e.key === "PageDown" || (e.key === " " && !e.shiftKey) ? 1 : e.key === "PageUp" || e.key === " " ? -1 : 0;
    if (!d || stopped || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.target.closest("button, input, textarea, select, summary") || scrollY > box.top + box.end - gfx.H + (d > 0 ? -4 : 4)) return;
    let i = want.i, b = want.b + d; if (b < 0) { i--; b = i < 0 ? 0 : CH[i].beats.length - 1; } else if (b >= CH[i].beats.length) { i++; b = 0; }
    if (i >= 0 && i < CH.length) { e.preventDefault(); jump(i, b); }
  });
  addEventListener("hashchange", () => window.PMTK_STORY.jump(location.hash.slice(1)));
  addEventListener("pagehide", () => { // Back or a reload starts in the colour that is on now (the head script reads it)
    const f = CH[want.i].floors[0]; try { if (!stopped && want.i && scrollY < box.top + box.end) sessionStorage.setItem("pmtk-at", `${f} ${shade(new THREE.Color(f))} ${CH[want.i].id} ${want.b}`); else sessionStorage.removeItem("pmtk-at"); } catch {}
  });
  matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", () => { if (window.PMTK_REDUCE?.()) pictures("the system now asks for less motion"); });
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); pictures("the graphics chip let go of the page"); });

  /* ---------- begin ---------- */
  new ResizeObserver(measure).observe(canvas); addEventListener("resize", measure); addEventListener("scroll", () => { moved = performance.now(); note(); }, { passive: true });
  measure(); await Promise.race([document.fonts.ready, new Promise((ok) => setTimeout(ok, 1500))]); lines();
  const late = () => { if (!stopped && !root.classList.contains("world")) { looking = () => null; pictures("it took too long to start"); } return stopped; }; if (late()) return; // the head script gave up waiting, and took the visitor to the right place
  const h = CH[0], here = location.hash.slice(1);
  if (performance.getEntriesByType("navigation")[0]?.type === "navigate" && CH.some((c) => c.id === here)) window.PMTK_STORY.jump(here); // after Back or a reload the browser already knows the place
  want = wanted(); note(); if (want.i) say(want);
  h.S = new Hero(gfx); place(h); h.S.reset(true); run(h.S, 0.1); await gfx.warm(h.S); if (stopped) return; await gfx.pick(h.S);
  if (late()) return; gfx.draw(h.S); h.S.isReady = true;
  window.PMTK_WORLD = true; want = wanted(); note();
  if (want.i > 0) { g = 1; flat.set(CH[want.i].floors[0]); load(CH[want.i], true); } // opened in the middle: as after a scroll, its floor and its words are there and its model builds up
  else if (!root.classList.contains("seen")) h.S.reset(false);
  try { sessionStorage.setItem("pmtk-seen", "1"); } catch {}
  story.classList.add("is-live"); say(want); rail.classList.add("is-on"); last = performance.now(); frame(last);
  console.info(`PMTK story: live (${gfx.name}, level ${gfx.level}, ${gfx.ms.toFixed(1)} ms a frame).`);
  if (gfx.due) { await CH[want.i].coming; await gfx.settle(...CH.filter((c) => c.S).map((c) => c.S)); } // before the other worlds are built
  for (const c of CH) if (c.i) await load(c);
}
