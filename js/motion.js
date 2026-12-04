/* =========================================================================
   PMTK — motion (GSAP + ScrollTrigger + SplitText).

   Loads after GSAP and before main.js. When it runs it sets
   window.PMTK_MOTION, so main.js skips its own CSS reveals and hands its
   smooth scroll (Lenis) to GSAP's clock. If GSAP didn't load (blocked CDN,
   offline), this file does nothing and main.js shows everything the old way.

   Reduced motion is tiered, not switched off: visitors who ask for less
   motion get short fades only (no movement, no pinning, no zoom, no smooth
   scroll). Flipping the system setting takes effect without a reload.

   For checking: ?t=1.2 freezes the home intro at 1.2 seconds, and
   ?reduce=1 shows the reduced-motion version.
   ========================================================================= */
(() => {
  const { gsap, ScrollTrigger, SplitText } = window;
  if (!gsap || !ScrollTrigger) return;

  const root = document.documentElement;
  const params = new URLSearchParams(location.search);
  const forceCalm = params.get("reduce") === "1";
  const seekT = params.get("t");
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const EASE = "expo.out";
  const fontsReady = () => Promise.race([document.fonts?.ready || Promise.resolve(), new Promise((r) => setTimeout(r, 1200))]);

  // Fallback when SplitText didn't load: wrap each word in a span.
  function splitWords(el) {
    el.setAttribute("aria-label", el.textContent.replace(/\s+/g, " ").trim());
    const words = [];
    const walk = (node) => [...node.childNodes].forEach((n) => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach((part) => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.append(part); return; }
          const w = document.createElement("span");
          w.className = "w"; w.setAttribute("aria-hidden", "true"); w.textContent = part;
          frag.append(w); words.push(w);
        });
        n.replaceWith(frag);
      } else if (n.nodeType === 1) {
        if (n.matches(".hl")) { n.classList.add("w"); n.setAttribute("aria-hidden", "true"); words.push(n); }
        else walk(n);
      }
    });
    walk(el);
    return { words, lines: words, revert() {} };
  }
  // Lines in masks (they rise from behind their own baseline), or words.
  const splitLines = (el) => SplitText
    ? SplitText.create(el, { type: "lines", mask: "lines", linesClass: "split-line", ignore: ".hl svg" })
    : splitWords(el);
  const splitAllWords = (el) => SplitText
    ? SplitText.create(el, { type: "words", wordsClass: "split-word", ignore: ".hl svg" })
    : splitWords(el);

  /* =======================================================================
     Full motion
     ======================================================================= */
  function full(self) {
    const done = new Set();       // reveal elements that have their own animation
    const undo = [];              // things to put back if the visitor turns on reduced motion
    const mm = gsap.matchMedia(); // screen-size variants
    undo.push(() => mm.revert());

    /* ---------- home hero: one calm, sequenced entrance ---------- */
    const hero = $(".hero");
    if (hero) {
      const title = $(".hero__title", hero), k = $(".hero__k", hero), sub = $(".hero__sub", hero);
      const actions = $(".hero__actions", hero), vol = $(".hero__vol", hero), stage = $(".hero__stage", hero), globe = $(".globe", hero);
      $$("[data-reveal]", hero).forEach((el) => done.add(el));
      gsap.set([k, sub, vol, stage, title].filter(Boolean), { autoAlpha: 0 });
      if (actions) { gsap.set(actions, { autoAlpha: 1 }); gsap.set(actions.children, { autoAlpha: 0 }); }
      gsap.set(".site-header", { yPercent: -100, autoAlpha: 0 });

      self.add("intro", () => {
        const split = splitLines(title);
        gsap.set(title, { autoAlpha: 1 });
        const tl = gsap.timeline({ defaults: { ease: "power4.out", duration: 1.1 }, delay: 0.1 });
        tl.to(".site-header", { yPercent: 0, autoAlpha: 1, duration: 1, ease: "power3.out", clearProps: "transform,opacity,visibility" }, 0)
          .fromTo(k, { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.8, ease: "power3.out" }, 0.05)
          .from(split.lines, { yPercent: 110, autoAlpha: SplitText ? 1 : 0, stagger: 0.12, duration: 1.15 }, 0.15)
          .add(() => { split.revert(); title.classList.add("is-in"); }, ">-0.1") // the highlighter draws under "every"
          .fromTo(sub, { autoAlpha: 0, y: 20 }, { autoAlpha: 1, y: 0, ease: "power3.out" }, 0.55)
          .fromTo(actions ? actions.children : [], { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, stagger: 0.1, duration: 0.8, ease: "power3.out", clearProps: "transform" }, 0.7)
          .fromTo(vol, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.8, ease: "power2.out" }, 0.95)
          .fromTo(stage, { autoAlpha: 0, y: 80, scale: 0.96 }, { autoAlpha: 1, y: 0, scale: 1, duration: 1.6, ease: "power3.out", clearProps: "transform" }, 0.45)
          .add(() => [k, sub, actions, vol].forEach((el) => el?.classList.add("is-in")));
        if (seekT !== null) { tl.pause(); tl.seek(parseFloat(seekT) || 0, false); }
        window.__introDuration = tl.duration();
      });
      fontsReady().then(() => self.intro?.());

      // as you scroll, the globe grows into the space and the words step back
      if (globe) gsap.fromTo(globe, { scale: 0.9 }, { scale: 1.06, ease: "none", scrollTrigger: { trigger: stage, start: "top 85%", end: "bottom 35%", scrub: 0.5 } });
      mm.add("(min-width: 861px)", () => {
        gsap.to(".hero__copy", { y: -60, autoAlpha: 0.25, ease: "none", scrollTrigger: { trigger: hero, start: "top top", end: "40% top", scrub: 0.4 } });
      });
    }

    /* ---------- inner pages: the big title rises line by line ---------- */
    $$(".page-top .mega[data-reveal]").forEach((h) => {
      done.add(h);
      gsap.set(h, { autoAlpha: 0 });
      self.add(() => fontsReady().then(() => {
        const split = splitLines(h);
        gsap.set(h, { autoAlpha: 1 });
        h.classList.add("is-in");
        gsap.from(split.lines, { yPercent: 110, autoAlpha: SplitText ? 1 : 0, duration: 1.15, ease: "power4.out", stagger: 0.12, delay: 0.05, onComplete: () => split.revert() });
      }));
    });

    /* ---------- mission: words light up as you read down ---------- */
    const mission = $(".mission__text");
    if (mission) {
      done.add(mission);
      gsap.set(mission, { autoAlpha: 1 });
      mission.classList.add("is-in");
      const split = splitAllWords(mission);
      undo.push(() => split.revert());
      gsap.fromTo(split.words, { opacity: 0.16 }, { opacity: 1, ease: "none", stagger: 0.1, scrollTrigger: { trigger: mission, start: "top 82%", end: "bottom 58%", scrub: 0.6 } });
    }

    /* ---------- stats: the marker draws, then the number lands ---------- */
    $$(".stat[data-reveal]").forEach((el, i) => {
      done.add(el);
      gsap.set(el, { autoAlpha: 1, "--line": 0 });
      gsap.set(el.children, { autoAlpha: 0, y: 30 });
      ScrollTrigger.create({
        trigger: el, start: "top 88%", once: true,
        onEnter: () => {
          el.classList.add("is-in");
          gsap.timeline({ delay: i * 0.12 })
            .to(el, { "--line": 1, duration: 0.9, ease: "expo.inOut" })
            .to(el.children, { autoAlpha: 1, y: 0, duration: 1.1, ease: EASE, stagger: 0.08, clearProps: "transform" }, 0.3);
        }
      });
    });

    /* ---------- how it works: pinned on wide screens, the steps change as you scroll ---------- */
    const scene = $("[data-how]");
    const howMark = scene && $(".hl", scene); // the underline under "Learn."
    if (scene) {
      const steps = $$(".how__step", scene);
      mm.add("(min-width: 861px)", () => {
        scene.classList.add("is-pinned");
        const dots = document.createElement("div");
        dots.className = "how__dots";
        dots.setAttribute("aria-hidden", "true");
        dots.innerHTML = steps.map(() => "<i><b></b></i>").join("");
        scene.append(dots);
        const fills = $$("b", dots);
        gsap.set(steps.slice(1), { autoAlpha: 0 });

        const tl = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: { trigger: scene, start: "top top", end: () => `+=${innerHeight * steps.length}`, pin: true, scrub: 0.6, anticipatePin: 1, invalidateOnRefresh: true }
        });
        steps.forEach((st, i) => {
          tl.to(fills[i], { scaleX: 1, duration: 1 }, i);
          const next = steps[i + 1];
          if (!next) return;
          const at = i + 0.55;
          tl.to($(".how__text", st), { autoAlpha: 0, y: -50, duration: 0.35, ease: "power2.in" }, at)
            .to($(".how__art", st), { autoAlpha: 0, y: -30, scale: 0.95, duration: 0.35, ease: "power2.in" }, at)
            .set(next, { autoAlpha: 1 }, at + 0.3)
            .fromTo($(".how__text", next), { autoAlpha: 0, y: 50 }, { autoAlpha: 1, y: 0, duration: 0.45, ease: "power2.out" }, at + 0.35)
            .fromTo($(".how__art", next), { autoAlpha: 0, y: 40, scale: 1.05 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.5, ease: "power2.out" }, at + 0.35);
          if (howMark && !steps[i + 2]) tl.add(() => howMark.classList.toggle("is-in", tl.scrollTrigger.direction > 0), at + 0.6);
        });

        return () => {
          scene.classList.remove("is-pinned");
          dots.parentNode?.removeChild(dots);
          howMark?.classList.add("is-in");
        };
      });
      // phones and narrow windows: each step's words and picture rise in
      mm.add("(max-width: 860px)", () => {
        const parts = $$(".how__text, .how__art", scene);
        gsap.set(parts, { autoAlpha: 0, y: 40 });
        ScrollTrigger.batch(parts, { start: "top 90%", once: true, onEnter: (els) => gsap.to(els, { autoAlpha: 1, y: 0, duration: 1.1, ease: EASE, stagger: 0.1, clearProps: "transform" }) });
        if (howMark) ScrollTrigger.create({ trigger: howMark, start: "top 85%", once: true, onEnter: () => howMark.classList.add("is-in") });
      });
    }

    /* ---------- class cards: dealt onto the table ---------- */
    const cards = $(".cards");
    if (cards) {
      ScrollTrigger.create({
        trigger: cards, start: "top 88%", once: true,
        onEnter: () => {
          gsap.fromTo($$(".icard", cards), { opacity: 0, y: 80 }, { opacity: 1, y: 0, duration: 1.3, ease: EASE, stagger: 0.1, clearProps: "transform,opacity" });
          cards.classList.add("is-in"); // cards drawn later from the sheet just appear
        }
      });
    }

    /* ---------- the closing "Ready?" ---------- */
    const ready = $(".end__top [data-inview]");
    if (ready) {
      done.add(ready);
      gsap.set(ready, { autoAlpha: 0, y: 70 });
      ScrollTrigger.create({
        trigger: ready, start: "top 90%", once: true,
        onEnter: () => {
          gsap.to(ready, { autoAlpha: 1, y: 0, duration: 1.4, ease: EASE, clearProps: "transform" });
          gsap.delayedCall(0.35, () => ready.classList.add("is-in")); // marker circle draws round it
        }
      });
    }

    /* ---------- everything else marked data-reveal: rise and fade in ---------- */
    const rest = $$("[data-reveal]").filter((el) => !done.has(el));
    gsap.set(rest, { autoAlpha: 0, y: 36 });
    ScrollTrigger.batch(rest, {
      start: "top 90%", once: true,
      onEnter: (els) => {
        gsap.to(els, { autoAlpha: 1, y: 0, duration: 1.2, ease: EASE, stagger: 0.09, clearProps: "transform" });
        els.forEach((el) => {
          el.classList.add("is-in");
          if (el.matches(".faq__list")) gsap.from($$(".faq__item", el), { autoAlpha: 0, y: 18, duration: 0.9, ease: EASE, stagger: 0.05, delay: 0.1, clearProps: "transform" });
        });
      }
    });

    // highlighter strokes and other draw-ins that sit outside a reveal
    const marks = $$("[data-inview], .hl").filter((el) => !done.has(el) && !el.closest(".hero, .how, [data-reveal]"));
    if (marks.length) ScrollTrigger.batch(marks, { start: "top 85%", once: true, onEnter: (els) => els.forEach((el) => el.classList.add("is-in")) });

    /* ---------- reading progress: a thin marker line along the top ---------- */
    const line = document.createElement("div");
    line.className = "scroll-line";
    line.setAttribute("aria-hidden", "true");
    document.body.append(line);
    undo.push(() => line.parentNode?.removeChild(line));
    gsap.fromTo(line, { scaleX: 0 }, { scaleX: 1, ease: "none", scrollTrigger: { start: 0, end: "max", scrub: 0.3 } });

    /* ---------- hover touches (mouse and trackpad only) ---------- */
    mm.add("(hover: hover) and (pointer: fine)", () => {
      // main buttons lean toward the pointer
      const off = $$(".hero__actions .btn, .fan__head .btn, .end__top .btn, .lost .actions .btn").map((b) => {
        b.classList.add("is-magnetic");
        const xTo = gsap.quickTo(b, "x", { duration: 0.4, ease: "power3.out" });
        const yTo = gsap.quickTo(b, "y", { duration: 0.4, ease: "power3.out" });
        const move = (e) => {
          const r = b.getBoundingClientRect();
          xTo((e.clientX - r.left - r.width / 2) * 0.2);
          yTo((e.clientY - r.top - r.height / 2) * 0.28 - 2);
        };
        const leave = () => gsap.to(b, { x: 0, y: 0, duration: 0.6, ease: "elastic.out(1, 0.5)", overwrite: "auto" });
        b.addEventListener("pointermove", move);
        b.addEventListener("pointerleave", leave);
        return () => { b.removeEventListener("pointermove", move); b.removeEventListener("pointerleave", leave); b.classList.remove("is-magnetic"); gsap.set(b, { clearProps: "transform" }); };
      });
      // the dot on the PMTK logo hops
      const brand = $(".brand"), dot = brand && $("i", brand);
      const hop = () => gsap.fromTo(dot, { y: 0 }, { y: -9, duration: 0.2, ease: "power2.out", yoyo: true, repeat: 1, overwrite: true });
      brand?.addEventListener("pointerenter", hop);
      return () => { off.forEach((f) => f()); brand?.removeEventListener("pointerenter", hop); };
    });

    return () => undo.reverse().forEach((f) => f());
  }

  /* =======================================================================
     Reduced motion: things still appear, as short fades with no movement
     ======================================================================= */
  function calm() {
    root.classList.add("calm");
    $$(".hl, [data-inview], .cards").forEach((el) => el.classList.add("is-in"));
    const items = $$("[data-reveal]");
    gsap.set(items, { autoAlpha: 0 });
    ScrollTrigger.batch(items, {
      start: "top 95%", once: true,
      onEnter: (els) => { els.forEach((el) => el.classList.add("is-in")); gsap.to(els, { autoAlpha: 1, duration: 0.15, ease: "power1.out" }); }
    });
    return () => root.classList.remove("calm");
  }

  function init() {
    gsap.registerPlugin(ScrollTrigger, ...(SplitText ? [SplitText] : []));
    root.classList.add("gsap");
    const mm = gsap.matchMedia();
    mm.add({ motion: "(prefers-reduced-motion: no-preference)", less: "(prefers-reduced-motion: reduce)" }, (self) => {
      // a fresh page state for whichever version runs (also when the setting is flipped live)
      $$("[data-reveal], [data-inview], .hl, .cards").forEach((el) => el.classList.remove("is-in"));
      return self.conditions.less || forceCalm ? calm() : full(self);
    });
    window.PMTK_CALM = () => forceCalm || matchMedia("(prefers-reduced-motion: reduce)").matches;

    // keep trigger points right when fonts load or the class list is drawn from the sheet
    // (only when the page height really changed, so the pinned section's own spacing can't loop it)
    let t, lastH = 0;
    ScrollTrigger.addEventListener("refresh", () => { lastH = document.body.scrollHeight; });
    const refresh = () => { clearTimeout(t); t = setTimeout(() => { if (document.body.scrollHeight !== lastH) ScrollTrigger.refresh(); }, 150); };
    document.fonts?.ready.then(() => ScrollTrigger.refresh());
    if ("ResizeObserver" in window) new ResizeObserver(refresh).observe(document.body);
  }

  try {
    init();
    window.PMTK_MOTION = true;
  } catch (err) {
    // Something went wrong: undo, show everything, and let main.js take over.
    console.warn("PMTK motion off:", err);
    root.classList.remove("gsap", "calm");
    ScrollTrigger.getAll().forEach((st) => st.kill());
    gsap.set($$("[data-reveal], [data-inview], .site-header, .stat, .stat > *, .hero__stage, .hero__actions > *, .globe, .how__step, .how__text, .how__art, .icard, .w"), { clearProps: "transform,opacity,visibility" });
    $$("[data-reveal], [data-inview], .hl, .cards").forEach((el) => el.classList.add("is-in"));
    $("[data-how]")?.classList.remove("is-pinned");
  }
})();
