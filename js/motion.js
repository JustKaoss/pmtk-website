/* =========================================================================
   PMTK — motion (GSAP + ScrollTrigger + SplitText).

   Loads after GSAP and before main.js. When it runs it sets
   window.PMTK_MOTION, so main.js skips its own CSS reveals and hands its
   smooth scroll (Lenis) to GSAP's clock. If GSAP didn't load (blocked CDN,
   offline), this file does nothing and main.js shows everything the old way.

   The home page also has a 3D scene (js/scene.js) that this file steers:
   the loader waits for it, the subject list tells it which row to lift,
   and "How it works" tells it when to fly the paper planes across.

   Reduced motion is tiered, not switched off: visitors who ask for less
   motion get short fades only (no movement, no pinning, no zoom, no smooth
   scroll). Flipping the system setting takes effect without a reload.

   For checking: ?t=1.2 freezes the home intro at 1.2 seconds, ?reduce=1
   shows the reduced-motion version, and ?motion=1 forces the full version
   even where the system asks for less motion (remembered on that browser;
   ?motion=0 forgets it; see the head script of each page and js/config.js).
   The console says which version ran ("PMTK motion: …").
   ========================================================================= */
(() => {
  const { gsap, ScrollTrigger, SplitText } = window;
  if (!gsap || !ScrollTrigger) return;

  const root = document.documentElement;
  const params = new URLSearchParams(location.search);
  const forceCalm = params.get("reduce") === "1";
  const forceFull = window.PMTK_MOTION_PREF === "full"; // ?motion=1, kept for the tab
  const seekT = params.get("t");
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const EASE = "expo.out";
  const PAPER = "#F6F1E7", PAPER2 = "#EDE5D3", INK = "#1B2340", INK_SOFT = "#4A5068";
  const fontsReady = () => Promise.race([document.fonts?.ready || Promise.resolve(), new Promise((r) => setTimeout(r, 1200))]);
  // the 3D scene (a module script, so it runs after this file): wait for it to appear, then for it to build, 3.5 s at most
  const sceneReady = () => new Promise((resolve) => {
    if (!$("[data-scene]")) return resolve(false);
    const t0 = performance.now();
    const look = () => {
      const s = window.PMTK_SCENE, left = 3500 - (performance.now() - t0);
      if (s) Promise.race([s.ready, new Promise((r) => setTimeout(() => r(false), Math.max(0, left)))]).then(resolve);
      else if (left <= 0) resolve(false);
      else setTimeout(look, 50);
    };
    look();
  });
  // runs fn once the tab is actually showing (a background tab or a prerendered page would play the intro unseen)
  const whenVisible = (fn) => {
    const ok = () => document.visibilityState === "visible" && !document.prerendering;
    if (ok()) return fn();
    const go = () => { if (ok()) { document.removeEventListener("visibilitychange", go); document.removeEventListener("prerenderingchange", go); fn(); } };
    document.addEventListener("visibilitychange", go);
    document.addEventListener("prerenderingchange", go);
  };
  const scene = () => window.PMTK_SCENE || {};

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
  const splitLines = (el) => {
    try { return SplitText ? SplitText.create(el, { type: "lines", mask: "lines", linesClass: "split-line", ignore: ".hl svg" }) : splitWords(el); }
    catch (err) { console.warn("PMTK split off:", err); return splitWords(el); }
  };
  const splitAllWords = (el) => {
    try { return SplitText ? SplitText.create(el, { type: "words", wordsClass: "split-word", ignore: ".hl svg" }) : splitWords(el); }
    catch (err) { console.warn("PMTK split off:", err); return splitWords(el); }
  };

  /* =======================================================================
     Full motion
     ======================================================================= */
  function full(self) {
    const done = new Set();       // reveal elements that have their own animation
    const undo = [];              // things to put back if the visitor turns on reduced motion
    const mm = gsap.matchMedia(); // screen-size variants
    undo.push(() => mm.revert());

    /* ---------- loader (home, first visit in a session): a counter, then the curtain lifts ---------- */
    const loader = $("[data-loader]");
    let gate;
    if (!loader || root.classList.contains("seen")) {
      loader?.remove();
      gate = fontsReady().then(sceneReady);
    } else {
      const num = $("[data-loader-count]", loader), bar = $(".loader__bar", loader), o = { v: 0 };
      const show = () => { if (num) num.textContent = String(Math.round(o.v)).padStart(2, "0"); if (bar) bar.style.transform = `scaleX(${o.v / 100})`; };
      const creep = gsap.to(o, { v: 84, duration: 1.7, ease: "power2.out", onUpdate: show });
      gate = Promise.all([fontsReady().then(sceneReady), new Promise((r) => setTimeout(r, 1000))]).then(() => new Promise((resolve) => {
        creep.kill();
        gsap.to(o, { v: 100, duration: 0.4, ease: "power2.inOut", onUpdate: show, onComplete: () => {
          try { sessionStorage.setItem("pmtk-seen", "1"); } catch {}
          gsap.to(loader, { yPercent: -100, duration: 0.95, ease: "power4.inOut", onComplete: () => loader.remove() });
          setTimeout(resolve, 300); // the hero starts rising while the curtain is still lifting
        } });
      }));
      undo.push(() => loader.parentNode && loader.remove());
    }
    gate = gate.catch(() => {});

    /* ---------- home hero: the headline rises in its two corners while the cards fly in ---------- */
    const hero = $(".hero");
    if (hero) {
      const lines = $$(".hero__line > span", hero), hl = $(".hl", hero), hint = $(".hero__scroll", hero);
      const foot = $$(".hero__k, .hero__sub, .hero__actions > *, .hero__vol", hero);
      $$("[data-reveal]", hero).forEach((el) => done.add(el));
      gsap.set(lines, { yPercent: 112 });
      gsap.set(foot, { autoAlpha: 0, y: 18 });
      if (hint) gsap.set(hint, { autoAlpha: 0 });
      // the header slides in on a first visit; coming from another PMTK page it simply stays put
      const fromSite = (() => { try { return new URL(document.referrer).origin === location.origin; } catch { return false; } })();
      if (!fromSite) gsap.set(".site-header", { yPercent: -100, autoAlpha: 0 });

      self.add("intro", () => {
        scene().intro?.();
        const tl = gsap.timeline({ defaults: { ease: "power4.out", duration: 1.3 } });
        if (!fromSite) tl.to(".site-header", { yPercent: 0, autoAlpha: 1, duration: 1, ease: "power3.out", clearProps: "transform,opacity,visibility" }, 0.15);
        tl.to(lines, { yPercent: 0, stagger: 0.09, duration: 1.3 }, 0.05)
          .add(() => hl?.classList.add("is-in"), 0.8) // the highlighter draws under "every"
          .to(foot, { autoAlpha: 1, y: 0, stagger: 0.07, duration: 0.9, ease: "power3.out", clearProps: "transform" }, 0.6)
          .to(hint, { autoAlpha: 1, duration: 0.8, ease: "power2.out" }, 1.3)
          .add(() => hero.classList.add("is-in"));
        if (seekT !== null) { tl.pause(); tl.seek(parseFloat(seekT) || 0, false); }
        window.__introDuration = tl.duration();
      });
      gate.then(() => whenVisible(() => self.intro?.()));

      // as you scroll on, the words lift and fade while the cards go to their wall
      mm.add("(min-width: 861px)", () => {
        gsap.to(".hero__grid", { y: -70, autoAlpha: 0.15, ease: "none", scrollTrigger: { trigger: hero, start: "top top", end: "bottom 20%", scrub: 0.4 } });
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

    /* ---------- subjects: the list on the left; the chosen one lights up and lifts its row of cards ---------- */
    const subjects = $("[data-subjects]");
    if (subjects) {
      const items = $$(".subj-item", subjects);
      let cur = -1;
      const setActive = (idx) => {
        items.forEach((li, i) => { li.classList.toggle("is-active", i === idx); li.style.setProperty("--d", idx < 0 ? 0 : Math.abs(i - idx)); });
        scene().active?.(idx);
      };
      gsap.set(items, { autoAlpha: 0, y: 40 });
      ScrollTrigger.create({ trigger: subjects, start: "top 80%", once: true, onEnter: () => gsap.to(items, { autoAlpha: 1, y: 0, duration: 1.1, ease: EASE, stagger: 0.08, clearProps: "transform" }) });
      mm.add("(min-width: 861px) and (min-height: 560px)", () => { // not on short windows (a laptop at 150 % scaling): the pinned screen would not fit
        subjects.classList.add("is-pinned");
        const st = ScrollTrigger.create({
          trigger: subjects, start: "top top", end: () => `+=${innerHeight * items.length * 0.75}`, pin: true, anticipatePin: 1, invalidateOnRefresh: true,
          onUpdate: (s) => { const i = Math.min(items.length - 1, Math.floor(s.progress * items.length * 0.999)); if (i !== cur) { cur = i; setActive(i); } },
          onLeaveBack: () => { cur = -1; setActive(-1); }
        });
        // pointing at a subject picks it for a moment
        const enter = (i) => () => setActive(i), leave = () => setActive(cur);
        const offs = items.map((li, i) => { const f = enter(i); li.addEventListener("pointerenter", f); li.addEventListener("pointerleave", leave); return () => { li.removeEventListener("pointerenter", f); li.removeEventListener("pointerleave", leave); }; });
        return () => { st.kill(); offs.forEach((f) => f()); subjects.classList.remove("is-pinned"); cur = -1; setActive(-1); };
      });
      mm.add("(max-width: 860px), (max-height: 559px)", () => {
        const sts = items.map((li, i) => ScrollTrigger.create({ trigger: li, start: "top 62%", end: "bottom 38%", onToggle: (s) => { if (s.isActive) { cur = i; setActive(i); } } }));
        return () => sts.forEach((s) => s.kill());
      });
    }

    /* ---------- how it works: pinned on wide screens; the page turns to ink for the last step; planes fly across ---------- */
    const sceneEl = $("[data-how]"), howSec = $(".how");
    const howMark = sceneEl && $(".hl", sceneEl); // the underline under "Learn."
    if (sceneEl && howSec) {
      const steps = $$(".how__step", sceneEl);
      const body = document.body;
      let dark = false, inHow = false, isDarkNow = () => false;
      const paint = (color) => gsap.to(body, { backgroundColor: color, duration: 0.8, ease: "power2.inOut", overwrite: "auto" });
      const setDark = (on) => {
        if (on === dark) return;
        dark = on;
        howSec.classList.toggle("is-dark", on);
        gsap.to(howSec, { "--how-fg": on ? PAPER : INK, "--how-soft": on ? "rgba(246,241,231,.72)" : INK_SOFT, "--how-acc": on ? "#F2906F" : "#A8391A", duration: 0.8, ease: "power2.inOut", overwrite: "auto" });
        paint(on ? INK : PAPER2);
      };
      ScrollTrigger.create({
        trigger: howSec, start: "top 55%", end: "bottom 45%", refreshPriority: -1, // measured after the pin inside it has added its scroll room
        onToggle: (s) => { inHow = s.isActive; if (!s.isActive) { setDark(false); paint(PAPER); } else { setDark(isDarkNow()); if (!dark) paint(PAPER2); } }
      });
      undo.push(() => { gsap.killTweensOf(body); gsap.set(body, { clearProps: "backgroundColor" }); howSec.classList.remove("is-dark"); gsap.set(howSec, { clearProps: "--how-fg,--how-soft,--how-acc" }); });

      // each picture plays a short scene of its own when its step comes up
      const artScene = (art) => {
        const tl = gsap.timeline({ paused: true, defaults: { ease: "power3.out", duration: 0.6 } });
        if (!art) return tl;
        if (art.matches(".how__art--pick")) {
          tl.from($$(".mock__list li", art), { autoAlpha: 0, x: -28, stagger: 0.08 })
            .from($(".is-on", art), { scale: 0.94, duration: 0.5, ease: "back.out(2)" }, "+=0.05")
            .from($(".tick", art), { scale: 0, rotation: -90, duration: 0.5, ease: "back.out(2.4)" }, "<0.1");
        } else if (art.matches(".how__art--save")) {
          tl.from($(".mock__date", art), { autoAlpha: 0, y: -26, rotation: -8, duration: 0.7, ease: "back.out(1.8)" })
            .from($(".mock__info", art), { autoAlpha: 0, x: 24 }, "<0.1")
            .from($(".mock__pill", art), { autoAlpha: 0, scale: 0.6, duration: 0.55, ease: "back.out(2.2)" }, "-=0.1");
        } else if (art.matches(".how__art--learn")) {
          tl.from($(".call__main", art), { autoAlpha: 0, scale: 0.94, duration: 0.7 })
            .from($$(".call__tile", art), { autoAlpha: 0, scale: 0.7, stagger: 0.1, duration: 0.5, ease: "back.out(1.8)" }, "<0.15")
            .from($$(".board__line", art), { autoAlpha: 0, y: 10, stagger: 0.45, duration: 0.5 }, "-=0.1");
        }
        return tl;
      };
      const arts = steps.map((st) => artScene($(".how__art", st)));

      mm.add("(min-width: 861px) and (min-height: 560px)", () => {
        sceneEl.classList.add("is-pinned");
        const dots = document.createElement("div");
        dots.className = "how__dots";
        dots.setAttribute("aria-hidden", "true");
        dots.innerHTML = steps.map(() => "<i><b></b></i>").join("");
        sceneEl.append(dots);
        const fills = $$("b", dots);
        gsap.set(steps.slice(1), { autoAlpha: 0 });

        const tl = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: {
            trigger: sceneEl, start: "top top", end: () => `+=${innerHeight * steps.length}`, pin: true, scrub: 0.6, anticipatePin: 1, invalidateOnRefresh: true,
            onUpdate: (s) => scene().how?.(s.progress)
          }
        });
        // the first picture plays as the section arrives
        ScrollTrigger.create({ trigger: sceneEl, start: "top 60%", once: true, onEnter: () => arts[0].play() });
        let darkAt = Infinity;
        steps.forEach((st, i) => {
          tl.to(fills[i], { scaleX: 1, duration: 1 }, i);
          const next = steps[i + 1];
          if (!next) return;
          const at = i + 0.55;
          tl.to($(".how__text", st), { autoAlpha: 0, y: -50, duration: 0.35, ease: "power2.in" }, at)
            .to($(".how__art", st), { autoAlpha: 0, y: -30, scale: 0.95, duration: 0.35, ease: "power2.in" }, at)
            .set(next, { autoAlpha: 1 }, at + 0.3)
            .fromTo($(".how__text", next), { autoAlpha: 0, y: 50 }, { autoAlpha: 1, y: 0, duration: 0.45, ease: "power2.out" }, at + 0.35)
            .fromTo($(".how__art", next), { autoAlpha: 0, y: 40, scale: 1.05 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.5, ease: "power2.out" }, at + 0.35)
            .add(() => { if (tl.scrollTrigger.direction > 0) arts[i + 1].restart(); else arts[i].progress(1); }, at + 0.4);
          if (!steps[i + 2]) { // the last step: the page goes dark and the underline draws
            darkAt = at + 0.15;
            tl.add(() => { if (inHow) setDark(tl.scrollTrigger.direction > 0); }, darkAt);
            if (howMark) tl.add(() => howMark.classList.toggle("is-in", tl.scrollTrigger.direction > 0), at + 0.6);
          }
        });
        isDarkNow = () => tl.time() > darkAt;

        return () => {
          sceneEl.classList.remove("is-pinned");
          dots.parentNode?.removeChild(dots);
          howMark?.classList.add("is-in");
          isDarkNow = () => false;
          scene().how?.(0);
        };
      });
      // phones and narrow windows: each step's words and picture rise in; the last step still turns the page dark
      mm.add("(max-width: 860px), (max-height: 559px)", () => {
        const parts = $$(".how__text, .how__art", sceneEl);
        gsap.set(parts, { autoAlpha: 0, y: 40 });
        ScrollTrigger.batch(parts, {
          start: "top 90%", once: true,
          onEnter: (els) => {
            gsap.to(els, { autoAlpha: 1, y: 0, duration: 1.1, ease: EASE, stagger: 0.1, clearProps: "transform" });
            els.forEach((el) => {
              const step = el.closest(".how__step"), i = steps.indexOf(step);
              step?.classList.add("is-in");
              if (el.matches(".how__art") && arts[i]) gsap.delayedCall(0.35, () => arts[i].play());
            });
          }
        });
        if (howMark) ScrollTrigger.create({ trigger: howMark, start: "top 85%", once: true, onEnter: () => howMark.classList.add("is-in") });
        const last = steps[steps.length - 1];
        const st = ScrollTrigger.create({ trigger: last, start: "top 70%", end: "bottom 30%", onToggle: (s) => { if (inHow) setDark(s.isActive); } });
        isDarkNow = () => last.getBoundingClientRect().top < innerHeight * 0.7 && last.getBoundingClientRect().bottom > innerHeight * 0.3;
        return () => { st.kill(); isDarkNow = () => false; };
      });
    }

    /* ---------- why we exist: words light up as you read down ---------- */
    const mission = $(".mission__text");
    if (mission) {
      done.add(mission);
      gsap.set(mission, { autoAlpha: 1 });
      mission.classList.add("is-in");
      const split = splitAllWords(mission);
      undo.push(() => split.revert());
      gsap.fromTo(split.words, { opacity: 0.16 }, { opacity: 1, ease: "none", stagger: 0.1, scrollTrigger: { trigger: mission, start: "top 82%", end: "bottom 58%", scrub: 0.6 } });
    }

    /* ---------- the numbers: the marker draws, the digits roll in like an odometer ---------- */
    $$(".stat[data-reveal]").forEach((el, i) => {
      done.add(el);
      gsap.set(el, { autoAlpha: 1, "--line": 0 });
      gsap.set(el.children, { autoAlpha: 0, y: 24 });
      const num = $("[data-count]", el), stacks = [];
      if (num) {
        const final = num.textContent.trim();
        num.setAttribute("aria-label", final);
        const odo = document.createElement("span");
        odo.className = "odo"; odo.setAttribute("aria-hidden", "true");
        [...final].forEach((chr) => {
          const col = document.createElement("span");
          col.className = "odo__col";
          if (/\d/.test(chr)) {
            col.classList.add("odo__digit");
            const stack = document.createElement("span");
            stack.innerHTML = "01234567890123456789".split("").map((d) => `<i>${d}</i>`).join("");
            stack.dataset.to = String(10 + +chr); // one full turn, then the digit
            col.append(stack); stacks.push(stack);
          } else col.textContent = chr;
          odo.append(col);
        });
        num.replaceChildren(odo);
      }
      ScrollTrigger.create({
        trigger: el, start: "top 88%", once: true,
        onEnter: () => {
          el.classList.add("is-in");
          const tl = gsap.timeline({ delay: i * 0.12 })
            .to(el, { "--line": 1, duration: 0.9, ease: "expo.inOut" })
            .to(el.children, { autoAlpha: 1, y: 0, duration: 1.1, ease: EASE, stagger: 0.08, clearProps: "transform" }, 0.3);
          if (stacks.length) {
            const em = parseFloat(getComputedStyle(num).fontSize) || 60;
            tl.to(stacks, { y: (k, s) => -(+s.dataset.to) * em, duration: 1.8, ease: "power4.out", stagger: { each: 0.08, from: "end" } }, 0.45);
          }
        }
      });
    });

    /* ---------- fact strips at the top of inner pages: the rule draws, then the facts rise ---------- */
    $$("[data-facts]").forEach((dl) => {
      const items = [...dl.children];
      gsap.set(dl, { "--line": 0 });
      gsap.set(items, { autoAlpha: 0, y: 18 });
      ScrollTrigger.create({
        trigger: dl, start: "top 92%", once: true,
        onEnter: () => gsap.timeline({ delay: 0.25 })
          .to(dl, { "--line": 1, duration: 1, ease: "expo.inOut" })
          .to(items, { autoAlpha: 1, y: 0, duration: 0.9, ease: EASE, stagger: 0.08, clearProps: "transform" }, 0.35)
      });
    });

    /* ---------- the 404 page: the flashcards drift in behind "Lost?" ---------- */
    if ($(".lost")) gate.then(() => gsap.delayedCall(0.2, () => scene().intro?.()));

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

    /* ---------- section titles ("Questions.") rise line by line ---------- */
    $$("h2.big[data-reveal]").forEach((h) => {
      done.add(h);
      gsap.set(h, { autoAlpha: 0 });
      ScrollTrigger.create({
        trigger: h, start: "top 88%", once: true,
        onEnter: () => {
          const split = splitLines(h);
          gsap.set(h, { autoAlpha: 1 });
          h.classList.add("is-in");
          gsap.from(split.lines, { yPercent: 110, autoAlpha: SplitText ? 1 : 0, duration: 1.1, ease: "power4.out", stagger: 0.1, onComplete: () => split.revert() });
        }
      });
    });

    /* ---------- long text (privacy): paragraphs arrive one by one, not as one block ---------- */
    $$(".prose[data-reveal]").forEach((p) => {
      done.add(p);
      gsap.set(p, { autoAlpha: 1 });
      p.classList.add("is-in");
      const kids = [...p.children];
      gsap.set(kids, { autoAlpha: 0, y: 24 });
      ScrollTrigger.batch(kids, { start: "top 92%", once: true, onEnter: (els) => gsap.to(els, { autoAlpha: 1, y: 0, duration: 0.9, ease: EASE, stagger: 0.06, clearProps: "transform" }) });
    });

    /* ---------- the closing section: a warm light rises as you arrive ---------- */
    const end = $(".end");
    if (end) gsap.fromTo(end, { "--glow-y": "-55%" }, { "--glow-y": "-10%", ease: "none", scrollTrigger: { trigger: end, start: "top bottom", end: "bottom bottom", scrub: 0.5 } });

    /* ---------- things drawn later from the Google Sheet (class times, sign-up choices) ---------- */
    const fresh = new WeakSet();
    const arrive = (els) => {
      els = els.filter((el) => !fresh.has(el) && el.offsetParent);
      if (!els.length) return;
      els.forEach((el) => fresh.add(el));
      gsap.fromTo(els, { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 0.7, ease: "power3.out", stagger: 0.05, clearProps: "transform,opacity,visibility" });
    };
    const watch = (rootEl) => {
      const mo = new MutationObserver((list) => {
        const added = [];
        list.forEach((m) => {
          if (m.type === "attributes" && m.target.matches(".panel") && !m.target.hidden) added.push(...$$(".pick, .chip, .field", m.target));
          m.addedNodes.forEach((n) => { if (n.nodeType === 1) added.push(...(n.matches(".slot, .pick") ? [n] : []), ...$$(".slot, .pick", n)); });
        });
        if (!added.length) return;
        // slots further down the page wait until they scroll into view
        const visible = added.filter((el) => el.getBoundingClientRect().top < innerHeight);
        arrive(visible);
        const later = added.filter((el) => !visible.includes(el) && !fresh.has(el));
        if (later.length) ScrollTrigger.batch(later, { start: "top 92%", once: true, onEnter: arrive });
      });
      mo.observe(rootEl, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
      undo.push(() => mo.disconnect());
    };
    const sheetRoot = $("main");
    if (sheetRoot && $("[data-schedule], [data-subject-picker], [data-time-picker], form[data-steps]")) watch(sheetRoot);

    /* ---------- everything else marked data-reveal: rise and fade in ---------- */
    const rest = $$("[data-reveal]").filter((el) => !done.has(el));
    if (rest.length) gsap.set(rest, { autoAlpha: 0, y: 36 });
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

    /* ---------- FAQ: answers slide open and closed, in every browser ---------- */
    $$(".faq__item").forEach((d) => {
      const sum = $("summary", d), body = $("p", d);
      if (!sum || !body) return;
      let busy = false;
      const onClick = (e) => {
        e.preventDefault();
        if (busy) return;
        busy = true;
        if (!d.open) {
          d.open = true; // open first, so the answer has a height to grow to
          gsap.from(body, { height: 0, paddingBottom: 0, autoAlpha: 0, y: -8, duration: 0.6, ease: "power3.out", clearProps: "height,paddingBottom,transform,opacity,visibility", onComplete: () => { busy = false; } });
        } else {
          gsap.to(body, { height: 0, paddingBottom: 0, autoAlpha: 0, duration: 0.4, ease: "power3.in", onComplete: () => { d.open = false; gsap.set(body, { clearProps: "all" }); busy = false; } });
        }
      };
      sum.addEventListener("click", onClick);
      undo.push(() => sum.removeEventListener("click", onClick));
    });

    /* ---------- reading progress: a ruler of ticks on wide screens, a thin marker line on phones ---------- */
    const line = document.createElement("div");
    line.className = "scroll-line";
    line.setAttribute("aria-hidden", "true");
    document.body.append(line);
    undo.push(() => line.parentNode?.removeChild(line));
    gsap.fromTo(line, { scaleX: 0 }, { scaleX: 1, ease: "none", scrollTrigger: { start: 0, end: "max", scrub: 0.3 } });
    mm.add("(min-width: 861px)", () => {
      const ruler = document.createElement("div"), n = 44;
      ruler.className = "ruler"; ruler.setAttribute("aria-hidden", "true");
      ruler.innerHTML = Array.from({ length: n }, () => "<i></i>").join("");
      document.body.append(ruler);
      root.classList.add("has-ruler");
      const ticks = $$("i", ruler);
      let p = 0, cur = -1;
      const st = ScrollTrigger.create({ start: 0, end: "max", onUpdate: (s) => { p = s.progress; } });
      const tick = () => {
        if (Math.abs(p - cur) < 0.0004) return;
        cur += (p - cur) * 0.14;
        ticks.forEach((t, i) => { const d = (i / (n - 1) - cur) / 0.05; t.style.transform = `scaleX(${(1 + 2.8 * Math.exp(-d * d)).toFixed(3)})`; });
      };
      gsap.ticker.add(tick);
      return () => { gsap.ticker.remove(tick); st.kill(); ruler.remove(); root.classList.remove("has-ruler"); };
    });

    /* ---------- hover touches (mouse and trackpad only) ---------- */
    mm.add("(hover: hover) and (pointer: fine)", () => {
      // main buttons lean toward the pointer
      const off = $$(".hero__actions .btn, .subjects__cta .btn, .end__top .btn, .lost .actions .btn").map((b) => {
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
      return () => {
        off.forEach((f) => f());
        brand?.removeEventListener("pointerenter", hop);
      };
    });

    return () => undo.reverse().forEach((f) => f());
  }

  /* =======================================================================
     Reduced motion: things still appear, as short fades with no movement
     ======================================================================= */
  function calm() {
    root.classList.add("calm");
    $("[data-loader]")?.remove();
    $$(".hl, [data-inview], .cards, .subj-item, .how__step").forEach((el) => el.classList.add("is-in"));
    // the hero's words and buttons arrive one after another, as plain fades (nothing moves)
    const heroBits = $$(".hero__line > span, .hero__foot > *");
    if (heroBits.length) gsap.fromTo(heroBits, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.9, ease: "power1.out", stagger: 0.12, delay: 0.1, immediateRender: true });
    const items = $$("[data-reveal]");
    if (items.length) gsap.set(items, { autoAlpha: 0 });
    ScrollTrigger.batch(items, {
      start: "top 92%", once: true,
      onEnter: (els) => { els.forEach((el) => el.classList.add("is-in")); gsap.to(els, { autoAlpha: 1, duration: 0.7, ease: "power1.out", stagger: 0.08 }); }
    });
    return () => root.classList.remove("calm");
  }

  function init() {
    gsap.registerPlugin(ScrollTrigger, ...(SplitText ? [SplitText] : []));
    root.classList.add("gsap");
    const mm = gsap.matchMedia();
    mm.add({ less: "(prefers-reduced-motion: reduce)", all: "all" }, (self) => { // "all" so one version always runs
      // a fresh page state for whichever version runs (also when the setting is flipped live)
      $$("[data-reveal], [data-inview], .hl, .cards, .subj-item").forEach((el) => el.classList.remove("is-in"));
      const calmNow = forceCalm || (self.conditions.less && !forceFull);
      console.info(calmNow
        ? "PMTK motion: reduced" + (forceCalm ? " (?reduce=1)." : " (the system's reduce-motion setting; on Windows that is Settings › Accessibility › Visual effects › Animation effects). Add ?motion=1 to the address to force the full version on this browser (?motion=0 forgets it).")
        : "PMTK motion: full" + (forceFull ? " (?motion=1)." : "."));
      return calmNow ? calm() : full(self);
    });
    window.PMTK_CALM = () => forceCalm || (!forceFull && matchMedia("(prefers-reduced-motion: reduce)").matches);

    // keep trigger points right when fonts load or the class list is drawn from the sheet
    // (only when the page height really changed, so the pinned sections' own spacing can't loop it)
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
    $("[data-loader]")?.remove();
    ScrollTrigger.getAll().forEach((st) => st.kill());
    gsap.set($$("[data-reveal], [data-inview], .site-header, .stat, .stat > *, .hero__line > span, .hero__k, .hero__sub, .hero__actions > *, .hero__vol, .hero__scroll, .subj-item, .how__step, .how__text, .how__art, .w"), { clearProps: "transform,opacity,visibility" });
    $$("[data-reveal], [data-inview], .hl, .cards, .subj-item, .how__step").forEach((el) => el.classList.add("is-in"));
    $("[data-how]")?.classList.remove("is-pinned");
  }
})();
