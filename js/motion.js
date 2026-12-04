/* =========================================================================
   PMTK — motion (GSAP + ScrollTrigger): the home hero entrance, scroll
   reveals, and a few small hover touches.

   Loads after GSAP and before main.js. When it runs, it sets
   window.PMTK_MOTION so main.js skips its own CSS reveals. If GSAP didn't
   load (blocked CDN, offline) or the visitor prefers reduced motion, this
   file does nothing and main.js shows everything the old way.
   ========================================================================= */
(() => {
  const { gsap, ScrollTrigger } = window;
  if (!gsap || !ScrollTrigger) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const root = document.documentElement;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const EASE = "expo.out";
  const done = new Set(); // reveal elements handled by their own animation

  // Wrap each word in <span class="w"> so words can move one by one.
  // Elements matching `keep` (the highlighter) move as a single word.
  // The heading keeps its full text as its accessible name.
  function splitWords(el, keep = ".hl") {
    if (!el) return [];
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
        if (n.matches(keep)) { n.classList.add("w"); n.setAttribute("aria-hidden", "true"); words.push(n); }
        else walk(n);
      }
    });
    walk(el);
    return words;
  }

  function init() {
    gsap.registerPlugin(ScrollTrigger);
    root.classList.add("gsap");
    const mm = gsap.matchMedia();

    /* ---------- home hero: one short, calm entrance ---------- */
    const hero = $(".hero");
    if (hero) {
      const title = $(".hero__title", hero);
      const words = splitWords(title);
      const k = $(".hero__k", hero), sub = $(".hero__sub", hero), actions = $(".hero__actions", hero), vol = $(".hero__vol", hero);
      const stage = $(".hero__stage", hero), globe = $(".globe", hero);
      $$("[data-reveal]", hero).forEach((el) => done.add(el));
      gsap.set([k, title, sub, actions, vol].filter(Boolean), { opacity: 1 });

      const tl = gsap.timeline({ defaults: { ease: EASE, duration: 1.3 }, delay: 0.15 });
      tl.fromTo(".site-header", { yPercent: -100, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 1.1, clearProps: "transform,opacity" }, 0)
        .fromTo(k, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 1 }, 0.1)
        .fromTo(words, { opacity: 0, yPercent: 55, rotation: 4 }, { opacity: 1, yPercent: 0, rotation: 0, stagger: 0.08, clearProps: "transform" }, 0.2)
        .add(() => title.classList.add("is-in"), 0.75) // highlighter draws under "every"
        .fromTo(sub, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 1.2, clearProps: "transform" }, 0.6)
        .fromTo(actions ? actions.children : [], { opacity: 0, y: 22 }, { opacity: 1, y: 0, stagger: 0.09, clearProps: "transform,opacity" }, 0.75)
        .fromTo(vol, { opacity: 0 }, { opacity: 1, duration: 1 }, 1)
        .fromTo(stage, { opacity: 0, y: 90 }, { opacity: 1, y: 0, duration: 1.8, clearProps: "transform,opacity" }, 0.5)
        .add(() => [k, sub, actions, vol].forEach((el) => el && el.classList.add("is-in")));

      // as you scroll, the globe grows into the space and the words step back
      if (globe) gsap.fromTo(globe, { scale: 0.9 }, { scale: 1.06, ease: "none", scrollTrigger: { trigger: stage, start: "top 85%", end: "bottom 35%", scrub: 0.5 } });
      mm.add("(min-width: 861px)", () => {
        gsap.to(".hero__copy", { y: -60, opacity: 0.25, ease: "none", scrollTrigger: { trigger: hero, start: "top top", end: "40% top", scrub: 0.4 } });
      });
    }

    /* ---------- inner pages: the big title rises word by word ---------- */
    $$(".page-top .mega[data-reveal]").forEach((h) => {
      done.add(h);
      const words = splitWords(h);
      gsap.set(h, { opacity: 1 });
      h.classList.add("is-in");
      gsap.fromTo(words, { opacity: 0, yPercent: 60, rotation: 3 }, { opacity: 1, yPercent: 0, rotation: 0, duration: 1.3, ease: EASE, stagger: 0.08, delay: 0.1, clearProps: "transform" });
    });

    /* ---------- mission: words light up as you read down ---------- */
    const mission = $(".mission__text");
    if (mission) {
      done.add(mission);
      const words = splitWords(mission);
      gsap.set(mission, { opacity: 1 });
      mission.classList.add("is-in");
      gsap.fromTo(words, { opacity: 0.16 }, { opacity: 1, ease: "none", stagger: 0.1, scrollTrigger: { trigger: mission, start: "top 82%", end: "bottom 58%", scrub: 0.6 } });
    }

    /* ---------- stats: the rule draws, then the number lands ---------- */
    $$(".stat[data-reveal]").forEach((el, i) => {
      done.add(el);
      gsap.set(el, { opacity: 1, "--line": 0 });
      gsap.set(el.children, { opacity: 0, y: 30 });
      ScrollTrigger.create({
        trigger: el, start: "top 88%", once: true,
        onEnter: () => {
          el.classList.add("is-in");
          gsap.timeline({ delay: i * 0.12 })
            .to(el, { "--line": 1, duration: 1.1, ease: "expo.inOut" })
            .to(el.children, { opacity: 1, y: 0, duration: 1.1, ease: EASE, stagger: 0.08, clearProps: "transform,opacity" }, 0.35);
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
          gsap.set([...steps, ...$$(".how__text, .how__art", scene)], { clearProps: "transform,opacity,visibility" });
        };
      });
      // phones and narrow windows: each step's words and picture rise in
      mm.add("(max-width: 860px)", () => {
        const parts = $$(".how__text, .how__art", scene);
        gsap.set(parts, { opacity: 0, y: 40 });
        ScrollTrigger.batch(parts, { start: "top 90%", once: true, onEnter: (els) => gsap.to(els, { opacity: 1, y: 0, duration: 1.1, ease: EASE, stagger: 0.1, clearProps: "transform,opacity" }) });
        if (howMark) ScrollTrigger.create({ trigger: howMark, start: "top 85%", once: true, onEnter: () => howMark.classList.add("is-in") });
        return () => gsap.set(parts, { clearProps: "transform,opacity" });
      });
    }

    /* ---------- class cards: dealt onto the table ---------- */
    const cards = $(".cards");
    if (cards) {
      ScrollTrigger.create({
        trigger: cards, start: "top 88%", once: true,
        onEnter: () => {
          const items = $$(".icard", cards);
          gsap.fromTo(items, { opacity: 0, y: 80 }, { opacity: 1, y: 0, duration: 1.3, ease: EASE, stagger: 0.1, clearProps: "transform,opacity" });
          cards.classList.add("is-in"); // cards drawn later from the sheet just appear
        }
      });
    }

    /* ---------- the closing "Ready?" ---------- */
    const ready = $(".end__top [data-inview]");
    if (ready) {
      done.add(ready);
      gsap.set(ready, { opacity: 0, y: 70 });
      ScrollTrigger.create({
        trigger: ready, start: "top 90%", once: true,
        onEnter: () => {
          gsap.to(ready, { opacity: 1, y: 0, duration: 1.4, ease: EASE, clearProps: "transform,opacity" });
          gsap.delayedCall(0.35, () => ready.classList.add("is-in")); // marker circle draws round it
        }
      });
    }

    /* ---------- everything else marked data-reveal: rise and fade in ---------- */
    const rest = $$("[data-reveal]").filter((el) => !done.has(el));
    gsap.set(rest, { opacity: 0, y: 36 });
    ScrollTrigger.batch(rest, {
      start: "top 90%", once: true,
      onEnter: (els) => {
        gsap.to(els, { opacity: 1, y: 0, duration: 1.2, ease: EASE, stagger: 0.09, clearProps: "transform,opacity" });
        els.forEach((el) => {
          el.classList.add("is-in");
          if (el.matches(".faq__list")) gsap.from($$(".faq__item", el), { opacity: 0, y: 18, duration: 0.9, ease: EASE, stagger: 0.05, delay: 0.1, clearProps: "transform,opacity" });
        });
      }
    });

    // highlighter strokes and other draw-ins that sit outside a reveal
    const marks = $$("[data-inview], .hl").filter((el) => !done.has(el) && !el.closest(".hero") && !el.closest(".how") && !el.closest("[data-reveal]"));
    if (marks.length) ScrollTrigger.batch(marks, { start: "top 85%", once: true, onEnter: (els) => els.forEach((el) => el.classList.add("is-in")) });

    /* ---------- reading progress: a thin marker line along the top ---------- */
    const line = document.createElement("div");
    line.className = "scroll-line";
    line.setAttribute("aria-hidden", "true");
    document.body.append(line);
    gsap.fromTo(line, { scaleX: 0 }, { scaleX: 1, ease: "none", scrollTrigger: { start: 0, end: "max", scrub: 0.3 } });

    /* ---------- hover touches (mouse and trackpad only) ---------- */
    mm.add("(hover: hover) and (pointer: fine)", () => {
      // main buttons lean toward the pointer
      const magnets = $$(".hero__actions .btn, .fan__head .btn, .end__top .btn, .lost .actions .btn");
      const off = magnets.map((b) => {
        b.classList.add("is-magnetic");
        const xTo = gsap.quickTo(b, "x", { duration: 0.5, ease: "power3.out" });
        const yTo = gsap.quickTo(b, "y", { duration: 0.5, ease: "power3.out" });
        const move = (e) => {
          const r = b.getBoundingClientRect();
          xTo((e.clientX - r.left - r.width / 2) * 0.22);
          yTo((e.clientY - r.top - r.height / 2) * 0.3 - 2);
        };
        const leave = () => gsap.to(b, { x: 0, y: 0, duration: 0.8, ease: "elastic.out(1, 0.45)", overwrite: "auto" });
        b.addEventListener("pointermove", move);
        b.addEventListener("pointerleave", leave);
        return () => { b.removeEventListener("pointermove", move); b.removeEventListener("pointerleave", leave); b.classList.remove("is-magnetic"); gsap.set(b, { clearProps: "transform" }); };
      });

      // the dot on the PMTK logo hops
      const brand = $(".brand"), dot = brand && $("i", brand);
      const hop = () => gsap.fromTo(dot, { y: 0 }, { y: -9, duration: 0.22, ease: "power2.out", yoyo: true, repeat: 1, overwrite: true });
      brand?.addEventListener("pointerenter", hop);

      return () => {
        off.forEach((f) => f());
        brand?.removeEventListener("pointerenter", hop);
      };
    });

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
    root.classList.remove("gsap");
    ScrollTrigger.getAll().forEach((st) => st.kill());
    gsap.set($$("[data-reveal], [data-inview], .stat, .stat > *, .hero__stage, .globe, .how__step, .how__text, .how__art, .icard, .w"), { clearProps: "transform,opacity,visibility" });
    $("[data-how]")?.classList.remove("is-pinned");
    $$("[data-reveal], [data-inview], .hl, .cards").forEach((el) => el.classList.add("is-in"));
  }
})();
