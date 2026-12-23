/* =========================================================================
   PMTK, motion on paper (GSAP + ScrollTrigger + SplitText): headlines that
   rise line by line, things that arrive as you scroll, answers that slide
   open, class times that land, and the name in the footer with its dot.
   The 3D worlds are not here: js/home.js and js/page.js run those.

   Loads after GSAP and before main.js. When it runs it sets
   window.PMTK_MOTION, and main.js hands its smooth scroll to GSAP's clock.
   If GSAP didn't load, this file does nothing and main.js shows everything
   with plain CSS.

   Reduced motion is tiered, not switched off: visitors who ask for less
   motion get short fades only. The console says which version ran.
   ========================================================================= */
(() => {
  const { gsap, ScrollTrigger, SplitText } = window;
  if (!gsap || !ScrollTrigger) return;
  const root = document.documentElement;
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const EASE = "expo.out";
  const fonts = () => Promise.race([document.fonts?.ready || Promise.resolve(), new Promise((r) => setTimeout(r, 1200))]);

  function full() {
    const undo = [], done = new Set();

    /* ---------- headlines: every line rises out of its own edge ---------- */
    const rise = (el, o = {}) => {
      if (!SplitText) return gsap.fromTo(el, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 1, ease: EASE, ...o });
      const s = SplitText.create(el, { type: "lines", mask: "lines", linesClass: "ln", aria: "none" }); undo.push(() => s.revert());
      gsap.set(el, { opacity: 1 });
      return gsap.fromTo(s.lines, { yPercent: 125 }, { yPercent: 0, duration: 1.15, ease: "power4.out", stagger: 0.1, onComplete: () => s.revert(), ...o });
    };
    const heads = $$("[data-split]"); if (heads.length) gsap.set(heads, { opacity: 0 }); // what waits is see-through, never "hidden": the keyboard, screen readers and the browser's search must find it
    const intro = $$(".top__in > *:not(.top__view, .cups)"); // the title of an inner page and what stands under it (the account's titles change with its views)
    if (intro.length) gsap.set(intro, { opacity: 0 });
    /* it moves on the browser's own animation thread: page.js builds the 3D world in the same second, and that must not make it stutter */
    const enter = ([title, ...rest]) => {
      const move = (el, from, delay) => el.animate([from, { transform: "none", opacity: 1 }], { duration: 1150, delay, easing: "cubic-bezier(.16, 1, .3, 1)", fill: "backwards" });
      gsap.set([title, ...rest], { opacity: 1 }); rest.forEach((el, i) => move(el, { transform: "translateY(22px)", opacity: 0 }, 260 + i * 90));
      if (!SplitText) return move(title, { transform: "translateY(30px)", opacity: 0 }, 40);
      const s = SplitText.create(title, { type: "lines", mask: "lines", linesClass: "ln", aria: "none" }); undo.push(() => s.revert());
      s.lines.map((l, i) => move(l, { transform: "translateY(125%)" }, 40 + i * 90)).at(-1)?.finished.then(() => s.revert(), () => {});
    };
    let off = false; undo.push(() => (off = true));
    window.PMTK_INTRO = fonts().then(() => {
      if (off) return;
      heads.forEach((el) => ScrollTrigger.create({ trigger: el, start: "top 88%", once: true, onEnter: () => rise(el) }));
      if (intro.length) enter(intro);
    });

    /* ---------- long text (privacy): paragraphs arrive one by one, not as one block ---------- */
    $$(".prose[data-reveal]").forEach((p) => {
      done.add(p); gsap.set(p, { opacity: 1 }); p.classList.add("is-in");
      const kids = [...p.children]; gsap.set(kids, { opacity: 0, y: 24 });
      ScrollTrigger.batch(kids, { start: "top 94%", once: true, onEnter: (els) => gsap.to(els, { opacity: 1, y: 0, duration: 0.9, ease: EASE, stagger: 0.06, clearProps: "transform" }) });
    });

    /* ---------- things drawn later from the Google Sheet (class times, sign-up choices) ---------- */
    const fresh = new WeakSet();
    const arrive = (els) => {
      els = els.filter((el) => !fresh.has(el) && el.offsetParent); if (!els.length) return;
      els.forEach((el) => fresh.add(el));
      gsap.fromTo(els, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.7, ease: "power3.out", stagger: 0.05, clearProps: "transform,opacity" });
    };
    const main = $("main");
    if (main && $("[data-schedule], [data-subject-picker], [data-time-picker], form[data-steps]")) {
      const mo = new MutationObserver((list) => {
        const added = [];
        list.forEach((m) => {
          if (m.type === "attributes" && m.target.matches(".panel") && !m.target.hidden) added.push(...$$(".pick, .chip, .field", m.target));
          m.addedNodes.forEach((n) => { if (n.nodeType === 1) added.push(...(n.matches(".slot, .pick") ? [n] : []), ...$$(".slot, .pick", n)); });
        });
        const now = added.filter((el) => el.getBoundingClientRect().top < innerHeight), later = added.filter((el) => !now.includes(el) && !fresh.has(el));
        arrive(now); if (later.length) ScrollTrigger.batch(later, { start: "top 94%", once: true, onEnter: arrive }); // further down the page they wait until they scroll into view
      });
      mo.observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] }); undo.push(() => mo.disconnect());
    }

    /* ---------- everything marked data-reveal: rises and fades in ---------- */
    const rest = $$("[data-reveal]").filter((el) => !done.has(el)); if (rest.length) gsap.set(rest, { opacity: 0, y: 44 });
    ScrollTrigger.batch(rest, { start: "top 92%", once: true, onEnter: (els) => { gsap.to(els, { opacity: 1, y: 0, duration: 1.2, ease: EASE, stagger: 0.1, clearProps: "transform" }); els.forEach((el) => el.classList.add("is-in")); } });

    /* ---------- the pictures in the three doors drift a little as they pass ---------- */
    $$(".door img").forEach((img) => gsap.fromTo(img, { yPercent: 7 }, { yPercent: -3, ease: "none", scrollTrigger: { trigger: img.closest(".door"), start: "top bottom", end: "bottom top", scrub: 0.6 } }));

    /* ---------- FAQ: answers slide open and closed, in every browser ---------- */
    $$(".faq__item").forEach((d) => {
      const sum = $("summary", d), body = $("p", d); if (!sum || !body) return; let busy = false;
      const click = (e) => {
        e.preventDefault(); if (busy) return; busy = true;
        if (!d.open) { d.open = true; gsap.fromTo(body, { height: 0, paddingBottom: 0, autoAlpha: 0, y: -8 }, { height: "auto", paddingBottom: 26, autoAlpha: 1, y: 0, duration: 0.6, ease: "power3.out", clearProps: "all", onComplete: () => (busy = false) }); } // open first, so the answer has a height to grow to
        else { d.classList.add("is-closing"); gsap.to(body, { height: 0, paddingBottom: 0, autoAlpha: 0, duration: 0.4, ease: "power3.inOut", onComplete: () => { d.open = false; d.classList.remove("is-closing"); gsap.set(body, { clearProps: "all" }); busy = false; } }); }
      };
      sum.addEventListener("click", click); undo.push(() => sum.removeEventListener("click", click));
    });

    /* ---------- the footer: the letters stand up, and the dot hops across them to its place ---------- */
    const foot = $(".foot__big"), dot = foot && $("i", foot);
    if (dot) {
      const L = $$("span", foot); gsap.set(L, { yPercent: 118 }); gsap.set(dot, { autoAlpha: 0 });
      const play = () => {
        const home = dot.getBoundingClientRect(), H = home.height, tl = gsap.timeline(); gsap.set(L, { yPercent: 0 }); const tops = L.map((l) => { const r = l.getBoundingClientRect(); return { x: r.left + r.width / 2 - home.left - H / 2, y: r.top - home.bottom + H * 0.2 }; }); gsap.set(L, { yPercent: 118 });
        tl.to(L, { yPercent: 0, duration: 0.95, ease: "power4.out", stagger: 0.07 }); let t = 0.55, at = { x: tops[0].x - H * 3, y: tops[0].y - H * 2.4 };
        tl.set(dot, { x: at.x, y: at.y, autoAlpha: 1 }, t);
        [...tops, { x: 0, y: 0 }].forEach((p, i) => { // one hop: straight across, up and down on a true arc
          const up = i === 0 ? 0 : H * 1.5, peak = Math.min(at.y, p.y) - up, a = Math.sqrt(at.y - peak), b = Math.sqrt(p.y - peak), T = 0.036 * (a + b) * Math.sqrt(48 / H), k = a / (a + b);
          tl.to(dot, { x: p.x, duration: T, ease: "none" }, t); if (a > 0) tl.to(dot, { y: peak, duration: T * k, ease: "power1.out" }, t); tl.to(dot, { y: p.y, duration: T * (1 - k), ease: "power1.in" }, t + T * k); t += T;
          tl.fromTo(dot, { scaleY: 0.72, scaleX: 1.18 }, { scaleY: 1, scaleX: 1, duration: 0.5, ease: "elastic.out(1, .45)", transformOrigin: "50% 100%" }, t);
          if (L[i]) tl.fromTo(L[i], { scaleY: 0.92 }, { scaleY: 1, duration: 0.9, ease: "elastic.out(1, .38)", overwrite: "auto" }, t); at = p;
        });
        tl.to(dot, { y: -H * 0.42, duration: 0.17, ease: "power1.out", yoyo: true, repeat: 1 }, t + 0.02); return tl;
      };
      let ran = null; ScrollTrigger.create({ trigger: ".site-footer", start: "clamp(top 62%)", onEnter: () => { ran?.kill(); ran = play(); }, onLeaveBack: () => { ran?.kill(); gsap.set(L, { yPercent: 118, scaleY: 1 }); gsap.set(dot, { autoAlpha: 0, x: 0, y: 0 }); } });
      undo.push(() => gsap.set([...L, dot], { clearProps: "all" }));
    }

    /* ---------- the dot on the PMTK logo hops ---------- */
    const brand = $(".brand"), bd = brand && $("i", brand), hop = () => gsap.fromTo(bd, { y: 0 }, { y: -11, duration: 0.2, ease: "power2.out", yoyo: true, repeat: 1, overwrite: true });
    brand?.addEventListener("pointerenter", hop); undo.push(() => brand?.removeEventListener("pointerenter", hop));
    return () => undo.reverse().forEach((f) => f());
  }

  /* reduced motion: things still appear, as short fades with no movement */
  function calm() {
    root.classList.add("calm"); const items = $$("[data-reveal]"); if (items.length) gsap.set(items, { opacity: 0 });
    ScrollTrigger.batch(items, { start: "top 94%", once: true, onEnter: (els) => { els.forEach((el) => el.classList.add("is-in")); gsap.to(els, { opacity: 1, duration: 0.6, ease: "power1.out", stagger: 0.07 }); } });
    return () => root.classList.remove("calm");
  }

  try {
    gsap.registerPlugin(ScrollTrigger, ...(SplitText ? [SplitText] : [])); root.classList.add("gsap");
    gsap.matchMedia().add({ less: "(prefers-reduced-motion: reduce)", any: "(min-width: 1px)" }, () => { // "any" so one version always runs; flipping the system setting re-runs this (don't name it "all": GSAP would run it twice)
      $$("[data-reveal]").forEach((el) => el.classList.remove("is-in"));
      const less = window.PMTK_REDUCE ? window.PMTK_REDUCE() : matchMedia("(prefers-reduced-motion: reduce)").matches;
      console.info(less ? "PMTK motion: reduced (the system's reduce-motion setting, the switch in the footer, or ?reduce=1; on Windows the setting is Settings › Accessibility › Visual effects › Animation effects). The footer's switch or ?motion=1 turns the full version on for this browser." : "PMTK motion: full.");
      return less ? calm() : full();
    });
    // trigger points stay right when fonts load or the class list is drawn from the sheet
    let t, was = 0; ScrollTrigger.addEventListener("refresh", () => (was = document.body.scrollHeight));
    const refresh = () => { clearTimeout(t); t = setTimeout(() => { if (document.body.scrollHeight !== was) ScrollTrigger.refresh(); }, 150); };
    document.fonts?.ready.then(() => ScrollTrigger.refresh()); if ("ResizeObserver" in window) new ResizeObserver(refresh).observe(document.body);
    window.PMTK_MOTION = true;
  } catch (err) { // something went wrong: undo, show everything, and let main.js take over
    console.warn("PMTK motion off:", err); root.classList.remove("gsap", "calm"); ScrollTrigger.getAll().forEach((s) => s.kill());
    gsap.set($$("[data-reveal], [data-split], .top__in > *, .foot__big > *"), { clearProps: "all" }); $$("[data-reveal]").forEach((el) => el.classList.add("is-in"));
  }
})();
