/* =========================================================================
   PMTK, the world on top of every inner page: one small 3D scene beside the
   title, on the page's own colour. A clock over the classes, a certificate
   for tutors, a staircase of books that follows the sign-up form, a name
   badge for the account, a padlock for privacy, and a cup game where a page
   is missing.

   html.world (set by the head script) turns it on. Without it, or if
   anything here fails, a picture of the same scene stands there.
   For checking: ?reduce=1 shows the picture, ?level=0…3 fixes the quality.
   ========================================================================= */
const V = "?v=20261223";
const root = document.documentElement, $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)], top = $("[data-top]");
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
let over = false;
function picture(why) { if (over) return; over = true; root.classList.remove("world"); top.classList.remove("is-live"); console.info(`PMTK scene: picture (${why}).`); }

/* what each scene listens to, and the part of the canvas it may use: below the menu, above the paper's edge */
const KINDS = {
  clock: ["Clock"], award: ["Award"], lock: ["Lock"],
  // every finished step of the form is one book up; the last one is climbed when the form is sent
  steps: ["Steps", (S) => { S.setStep(Math.min(3, document.querySelectorAll(".progress .is-done").length)); addEventListener("pmtk:step", (e) => S.setStep(e.detail)); }], // the form may already be further when the books arrive
  badge: ["Badge", (S) => {
    const name = () => { try { S.setName((JSON.parse(localStorage.getItem("pmtk-account") || "null")?.name || "").trim().split(/\s+/)[0]); } catch { S.setName(""); } };
    name(); addEventListener("pmtk:account", name);
    if (!document.fonts.check("500 40px Fraunces")) document.fonts.load("500 40px Fraunces").then(() => { S.name = null; name(); }, () => {}); // print the card again when the typeface arrives late
  }],
  cups: ["Cups", (S) => {
    const hit = S.hit.bind(S); S.hit = (x, y) => (S.state === "guess" || S.state === "empty" ? hit(x, y) : -1); // cups can only be lifted when it is your turn
    const line = $("[data-game]"), again = $("[data-again]"), box = $(".cups"), cups = $$("[data-cup]");
    S.onstate = (state, tries) => {
      const key = cups.includes(document.activeElement); // a cup was lifted with the keyboard: its button goes away now
      if (state === "shuffle") line.textContent = "This page doesn't exist. Watch the dot."; if (state === "guess" && !tries) line.textContent = "Which cup?"; if (state === "empty") line.textContent = "Not that one. Try again.";
      if (state === "won") line.textContent = tries < 2 ? "Found it, first try." : "Found it."; again.hidden = state !== "won"; box.hidden = state !== "guess" && state !== "empty"; if (state === "won" && key) again.focus({ preventScroll: true });
    };
    again.addEventListener("click", () => S.again());
    cups.forEach((b, i) => { b.addEventListener("focus", () => (S.aim = i)); b.addEventListener("blur", () => (S.aim = -1)); b.addEventListener("click", () => S.pick(i)); }); // the keyboard's way to play
  }, { wide: [0.06, 0.37, 0.94, 0.98], tall: [0.01, 0.32, 0.99, 0.88], flat: [0.47, 0.2, 0.99, 0.97] }]
};

if (top && root.classList.contains("world")) begin().catch((e) => picture(e.message));

async function begin() {
  const file = top.dataset.top, [cls, setup, slots = { wide: [0.47, 0.125, 0.985, 0.915], tall: [0.02, 0.17, 0.98, 0.98] }] = KINDS[file], canvas = $("canvas", top), sheet = $(".sheet"), level = new URLSearchParams(location.search).get("level");
  const [{ Gfx }, m, { hand }] = await Promise.all([import("./world/gl.js" + V), import(`./world/${file}.js${V}`), import("./world/hand.js" + V), Promise.race([Promise.all(["500 40px Fraunces", "italic 500 40px Fraunces", "700 40px 'Instrument Sans'"].map((f) => document.fonts.load(f).catch(() => {}))), wait(2500)])]);
  await Promise.race([window.PMTK_INTRO, wait(1300)]); await Promise.race([new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))), wait(200)]); // building the world keeps the computer busy for a moment: first let the title start moving
  if (!root.classList.contains("world")) return picture("it took too long to start"); // the head script gave up waiting
  const gfx = new Gfx(canvas); if (gfx.cpu && level === null) { gfx.r.dispose(); throw new Error("this computer draws without a graphics chip"); }
  if (level !== null) { gfx.level = +level; gfx.fixed = true; gfx.apply(); }
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); picture("the graphics chip let go of the page"); }); // from now on: it can also happen while the scene is being made
  const S = new m[cls](gfx), phone = matchMedia("(max-width: 760px) and (max-aspect-ratio: 3/2)"), flat = matchMedia("(max-height: 480px) and (min-aspect-ratio: 3/2)"), dock = $("[data-dock]"); let docked = false;
  const size = () => { if (canvas.clientWidth) { gfx.size(canvas.clientWidth, canvas.clientHeight); S.slot = docked ? [0.05, 0.06, 0.95, 0.94] : phone.matches ? slots.tall : (flat.matches && slots.flat) || slots.wide; const go = S.slot === slots.wide && $(".top__go", top); if (go) S.slot = [slots.wide[0], Math.max(slots.wide[1], (go.getBoundingClientRect().bottom - top.getBoundingClientRect().top + 20) / canvas.clientHeight), ...slots.wide.slice(2)]; } }; // never behind the buttons under the title
  const move = () => { const to = !!dock && dock.offsetParent !== null; if (to === docked) return; docked = to; if (to) dock.append(canvas); else top.prepend(canvas); size(); gfx.draw(S); }; // the same canvas, in another place
  move(); size(); setup?.(S); S.beat = -1; S.step(0); await gfx.warm(S); if (over) return; gfx.rehearse(S); S.beat = 0; await gfx.pick(S); if (!root.classList.contains("world")) picture("it took too long to start"); if (over) return; gfx.draw(S);
  new ResizeObserver(size).observe(canvas); addEventListener("resize", size); for (const q of [phone, flat]) q.addEventListener("change", size); const hands = [hand(top, canvas, () => (docked ? null : S)), dock && hand(dock, canvas, () => (docked ? S : null))];
  if (dock) { addEventListener("pmtk:dock", move); addEventListener("resize", move); move(); } // once more, in case the door opened while this was loading
  matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", () => { if (window.PMTK_REDUCE?.()) picture("the system now asks for less motion"); });
  window.PMTK_WORLD = true; window.PMTK_SCENE = S; top.classList.add("is-live"); console.info(`PMTK scene: live (${gfx.name}, level ${gfx.level}, ${gfx.ms.toFixed(1)} ms a frame).`); gfx.settle(S);
  let last = performance.now(), asleep = false;
  (function frame(now) {
    if (over) return; requestAnimationFrame(frame); const ms = Math.max(0, now - last); last = now; // the first frame's time can lie before the start
    const r = docked && canvas.getBoundingClientRect(); if (docked ? r.bottom < 0 || r.top > innerHeight : sheet && sheet.getBoundingClientRect().top <= 0) { asleep = true; return; } if (asleep) { asleep = false; return; } // out of sight, or covered by the paper
    const dt = Math.min(ms / 1000, 0.05), P = hands[docked ? 1 : 0]; P.step(dt); S.par.x = P.x; S.par.y = P.y; S.step(dt); gfx.pace(ms); gfx.draw(S);
  })(last);
}
