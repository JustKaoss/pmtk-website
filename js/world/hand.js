/* =========================================================================
   PMTK 3D, the visitor's hand. The pointer tilts the camera a little, pushes
   what it passes, and takes hold of whatever a stage lets it hold.
   ========================================================================= */
const words = (e) => e.target.closest?.("a, button, h1, h2, h3, p, form, details"); // clicks on words and buttons are not for the model

/** el listens, canvas gives the coordinates, get() is the stage that is on now. Returns where the pointer is, from -1 to 1, eased */
export function hand(el, canvas, get) {
  const P = { x: 0, y: 0 }, to = { x: 0, y: 0 }; let held = false;
  const at = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top, r]; };
  const over = (S, x, y) => { const h = typeof S?.hit === "function" ? S.hit(x, y) : false; return typeof h === "boolean" ? h : h >= 0; };
  const holds = (S) => Object.hasOwn(Object.getPrototypeOf(S), "down"); // some stages let go of nothing: there a click is enough
  const cursor = (S, hit) => { el.style.cursor = held ? "grabbing" : hit ? (holds(S) ? "grab" : "pointer") : ""; };
  el.addEventListener("pointermove", (e) => {
    const S = get(), [x, y, r] = at(e), mouse = e.pointerType === "mouse"; if (mouse) { to.x = (x / r.width) * 2 - 1; to.y = (y / r.height) * 2 - 1; }
    if (S && (mouse || held)) { S.touch(x, y); cursor(S, !words(e) && over(S, x, y)); }
  }, { passive: true });
  el.addEventListener("pointerleave", () => { to.x = to.y = 0; if (!held) get()?.touch(null); });
  el.addEventListener("pointerdown", (e) => {
    const S = get(), [x, y] = at(e); if (!S || !holds(S) || words(e) || !over(S, x, y)) return;
    held = S; S.touch(x, y); S.down(x, y); el.setPointerCapture(e.pointerId); el.style.cursor = "grabbing"; if (e.pointerType === "mouse") e.preventDefault();
  });
  const drop = (e) => { if (!held) return; held.up(); if (e.pointerType !== "mouse") held.touch(null); held = false; el.style.cursor = ""; };
  el.addEventListener("pointerup", drop); el.addEventListener("pointercancel", drop);
  el.addEventListener("click", (e) => { const S = get(); if (!S || words(e)) return; const [x, y] = at(e); S.touch(x, y); S.poke(); if (matchMedia("(hover: none)").matches) setTimeout(() => get()?.touch(null), 350); });
  P.step = (dt) => { const k = 1 - Math.exp(-dt * 5); P.x += (to.x - P.x) * k; P.y += (to.y - P.y) * k; };
  P.forget = () => { held = false; el.style.cursor = ""; };
  return P;
}
