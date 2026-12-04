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
      const k = $(".hero__k", hero), hand = $(".hero__hand", hero), actions = $(".hero__actions", hero), vol = $(".hero__vol", hero);
      $$("[data-reveal]", hero).forEach((el) => done.add(el));
      gsap.set([k, title, hand, actions, vol].filter(Boolean), { opacity: 1 });

      const tl = gsap.timeline({ defaults: { ease: EASE, duration: 1.3 }, delay: 0.15 });
      tl.fromTo(".site-header", { yPercent: -100, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 1.1, clearProps: "transform,opacity" }, 0)
        .fromTo(k, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 1 }, 0.1)
        .fromTo(words, { opacity: 0, yPercent: 55, rotation: 4 }, { opacity: 1, yPercent: 0, rotation: 0, stagger: 0.08, clearProps: "transform" }, 0.2)
        .add(() => title.classList.add("is-in"), 0.75) // highlighter draws under "every"
        .fromTo(hand, { opacity: 0, y: 18, rotation: -9 }, { opacity: 1, y: 0, rotation: -3, duration: 1.1 }, 0.65)
        .fromTo(actions ? actions.children : [], { opacity: 0, y: 22 }, { opacity: 1, y: 0, stagger: 0.09, clearProps: "transform,opacity" }, 0.8)
        .fromTo(vol, { opacity: 0 }, { opacity: 1, duration: 1 }, 1.05)
        .add(() => [k, hand, actions, vol].forEach((el) => el && el.classList.add("is-in")));

      // the copy drifts up and fades a little as the globe takes over (wide screens only)
      mm.add("(min-width: 861px)", () => {
        gsap.to(".hero__copy", { yPercent: -10, opacity: 0.35, ease: "none", scrollTrigger: { trigger: hero, start: "top top", end: "bottom top", scrub: 0.4 } });
        gsap.to(".globe", { yPercent: 8, ease: "none", scrollTrigger: { trigger: hero, start: "top top", end: "bottom top", scrub: 0.4 } });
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

    /* ---------- how it works: lines slide in from alternate sides ---------- */
    $$(".steps__line[data-reveal]").forEach((el, i) => {
      done.add(el);
      gsap.set(el, { opacity: 0, x: i % 2 ? "8vw" : "-8vw" });
      ScrollTrigger.create({
        trigger: el, start: "top 90%", once: true,
        onEnter: () => {
          el.classList.add("is-in");
          gsap.to(el, { opacity: 1, x: 0, duration: 1.5, ease: EASE, clearProps: "transform,opacity" });
        }
      });
    });

    /* ---------- class cards: dealt onto the table ---------- */
    const cards = $(".cards");
    if (cards) {
      ScrollTrigger.create({
        trigger: cards, start: "top 88%", once: true,
        onEnter: () => {
          const items = $$(".icard", cards);
          gsap.fromTo(items, { opacity: 0, y: 90, rotation: (i) => (i % 2 ? 5 : -5) }, { opacity: 1, y: 0, rotation: 0, duration: 1.3, ease: EASE, stagger: 0.1, clearProps: "transform,opacity" });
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
    const marks = $$("[data-inview], .hl").filter((el) => !done.has(el) && !el.closest(".hero") && !el.closest("[data-reveal]"));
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

      // class cards tilt a touch under the pointer (cards can be redrawn, so listen on the row)
      const tiltMove = (e) => {
        const c = e.target.closest(".icard");
        if (!c) return;
        const r = c.getBoundingClientRect();
        const dx = (e.clientX - r.left) / r.width - 0.5, dy = (e.clientY - r.top) / r.height - 0.5;
        gsap.to(c, { rotationY: dx * 9, rotationX: -dy * 9, transformPerspective: 900, duration: 0.6, ease: "power3.out", overwrite: "auto" });
      };
      const tiltOut = (e) => {
        const c = e.target.closest(".icard");
        if (c && !c.contains(e.relatedTarget)) gsap.to(c, { rotationY: 0, rotationX: 0, duration: 0.9, ease: "elastic.out(1, 0.5)", overwrite: "auto" });
      };
      cards?.addEventListener("pointermove", tiltMove);
      cards?.addEventListener("pointerout", tiltOut);

      // the dot on the PMTK logo hops
      const brand = $(".brand"), dot = brand && $("i", brand);
      const hop = () => gsap.fromTo(dot, { y: 0 }, { y: -9, duration: 0.22, ease: "power2.out", yoyo: true, repeat: 1, overwrite: true });
      brand?.addEventListener("pointerenter", hop);

      return () => {
        off.forEach((f) => f());
        cards?.removeEventListener("pointermove", tiltMove);
        cards?.removeEventListener("pointerout", tiltOut);
        brand?.removeEventListener("pointerenter", hop);
      };
    });

    // keep trigger points right when fonts load or the class list is drawn from the sheet
    let t;
    const refresh = () => { clearTimeout(t); t = setTimeout(() => ScrollTrigger.refresh(), 150); };
    document.fonts?.ready.then(refresh);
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
    gsap.set($$("[data-reveal], [data-inview], .stat, .stat > *, .steps__line, .icard, .w"), { clearProps: "transform,opacity" });
    $$("[data-reveal], [data-inview], .hl, .cards").forEach((el) => el.classList.add("is-in"));
  }
})();
