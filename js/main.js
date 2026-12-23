/* =========================================================================
   PMTK, every page: smooth scroll, the header, buttons, forms, the account link.
   ========================================================================= */
(() => {
  const root = document.documentElement; root.classList.add("ready"); // titles that motion.js doesn't animate may show now
  const reduce = window.PMTK_REDUCE ? window.PMTK_REDUCE() : matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!window.PMTK_MOTION) console.info("PMTK motion: basic" + (window.gsap ? " (motion.js did not start)." : document.querySelector('script[src*="gsap"]') ? " (GSAP did not load; it is served from the site's own js/vendor/ folder, so check the Network tab)." : " (this page has no GSAP)."));
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  /* ---------- smooth scroll (inertia, like paper sliding) ---------- */
  let lenis = null;
  if (!reduce && window.Lenis) lenis = window.PMTK_LENIS = new Lenis({ lerp: 0.1, wheelMultiplier: 0.9, touchMultiplier: 1, smoothWheel: true, prevent: (n) => n.tagName === "TEXTAREA" && n.scrollHeight > n.clientHeight }); // glides, but keeps up with the wheel
  if (lenis) { // it skips a trip to where it believes to be already: when the browser itself has scrolled in the same moment (screen readers do), it has to be told first
    const glide = lenis.scrollTo; lenis.scrollTo = (to, how) => { if (lenis.isScrolling !== "smooth" && Math.abs(lenis.targetScroll - scrollY) > 1) lenis.targetScroll = lenis.animatedScroll = scrollY; return glide.call(lenis, to, how); };
  }
  // With motion.js (GSAP) one clock drives both, so scroll animations never read a stale position.
  if (lenis && window.PMTK_MOTION && window.gsap && window.ScrollTrigger) {
    lenis.on("scroll", window.ScrollTrigger.update);
    window.gsap.ticker.add((t) => lenis.raf(t * 1000)); // ticker time is seconds, Lenis wants ms
    window.gsap.ticker.lagSmoothing(0);
  } else if (lenis) { const loop = (t) => { lenis.raf(t); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
  // links within the page: a chapter of the home page's story knows its own way (home.js), the rest scrolls. The keyboard goes along, so the next Tab carries on from there
  addEventListener("click", (e) => {
    const a = e.target.closest?.('a[href^="#"]'), id = a?.getAttribute("href").slice(1), t = id && document.getElementById(id);
    if (!t || a.matches(".skip-link") || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const told = window.PMTK_STORY?.jump(id), px = (el, k) => parseFloat(getComputedStyle(el)[k]) || 0; if (!told && (!lenis || (!window.PMTK_STORY && root.classList.contains("world") && t.closest("[data-story]")))) return; // the story is still loading: the browser keeps the place in the address, and home.js opens there
    e.preventDefault(); if (!t.matches("a, button, input, [tabindex]")) t.tabIndex = -1; t.focus({ preventScroll: true });
    if (!told) lenis.scrollTo(t, { offset: -px(t, "scrollMarginTop") - px(root, "scrollPaddingTop"), duration: 1.3 });
  });
  // on wide screens the footer stands behind the paper, so the browser thinks a link in it is already in view: go to it
  $(".site-footer")?.addEventListener("focusin", (e) => {
    if (!e.target.matches(":focus-visible") || getComputedStyle($(".foot")).position !== "fixed") return;
    const y = root.scrollHeight; if (lenis) lenis.scrollTo(y, { immediate: true, force: true }); else scrollTo(0, y);
  });

  /* ---------- things that arrive as you scroll (plain CSS; only when GSAP didn't load) ---------- */
  if (!window.PMTK_MOTION) {
    const io = "IntersectionObserver" in window && !reduce ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -10% 0px", threshold: 0.1 }) : null;
    $$("[data-reveal]").forEach((el) => (io ? io.observe(el) : el.classList.add("is-in")));
  }

  /* ---------- the header: bare over the coloured world, a paper bar over the paper, out of the way while you read down ---------- */
  const header = $(".site-header"), sheet = $(".sheet"), title = $(".top .mega");
  let mbar = null, typing = false, lastY = scrollY; // the phone bar (made further down) hides while you scroll down or type
  function onScroll() {
    const y = scrollY, top = sheet ? sheet.getBoundingClientRect().top : 0, down = y > lastY + 3, up = y < lastY - 3;
    const under = title?.getBoundingClientRect(), paper = top < 58 || (under?.height && under.top < 60) || (!root.classList.contains("world") && !$(".top")); // the home page without its live worlds has many colours: the bar is always there
    header?.classList.toggle("is-paper", (paper && y > 24) || header.hasAttribute("data-bar")); // data-bar: always a bar (on the account page the badge hangs from it)
    if (header) { if (down && top < -420) header.classList.add("is-hidden"); else if (up || top > -200) header.classList.remove("is-hidden"); }
    if (mbar && !typing) { const early = $("[data-story]") && top > innerHeight * 0.7; if (early || (down && y > 400)) mbar.classList.add("is-hidden"); else if (up || y < 200) mbar.classList.remove("is-hidden"); }
    if (down || up) lastY = y;
  }
  addEventListener("scroll", onScroll, { passive: true }); addEventListener("resize", onScroll); onScroll();

  /* ---------- inner pages: the coloured top stays behind while the paper slides over it. One that is taller than the window scrolls to its end first ---------- */
  const world = $("[data-top]:not(.top--whole)");
  if (world) { const svh = window.CSS?.supports?.("top", "1svh"), stick = () => { const h = world.offsetHeight + ($(".mbar")?.offsetHeight || 0); world.style.setProperty("--stick", svh ? `min(0px, calc(100svh - ${h}px))` : `${Math.min(0, innerHeight - h)}px`); }; stick(); // svh: a phone's address bar slides away while you scroll, and nothing may jump then
    new ResizeObserver(stick).observe(world); addEventListener("resize", stick); }

  /* ---------- motion on or off: the switch in the footer, and a note where the system turned it off ---------- */
  let typed = null; document.addEventListener("input", (e) => { typed = e.target.form || typed; if (e.target.autocomplete === "off") e.target.defaultValue = e.target.value; }); // Safari puts such fields back to their default when you return with Back
  const unsent = () => !!typed?.offsetParent && [...typed.elements].some((e) => e.matches("textarea, input:not([type=hidden], [type=radio], [type=checkbox])") && e.value.trim());
  const setMotion = (v) => { if (unsent() && !confirm("This opens the page again, and what you typed will be cleared. Go ahead?")) return; try { localStorage.setItem("pmtk-motion", v); } catch (e) {} const u = new URL(location.href); if (!u.searchParams.has("reduce") && !u.searchParams.has("motion")) return location.reload(); u.searchParams.delete("reduce"); u.searchParams.delete("motion"); location.replace(u); };
  const row = $(".foot__row"), sw = document.createElement("button");
  sw.type = "button"; sw.textContent = reduce ? "Turn motion on" : "Turn motion off"; sw.addEventListener("click", () => setMotion(reduce ? "full" : "calm")); row?.append(sw);
  if (reduce && window.PMTK_MOTION_PREF === "auto" && matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const chip = document.createElement("p"); chip.className = "motion-chip"; chip.innerHTML = 'Motion is off on this device. <button type="button" class="link-btn">Turn it on here</button>';
    $("button", chip).addEventListener("click", () => setMotion("full")); ($(".ch--hero .beat") || $(".top__in"))?.append(chip);
  }

  /* ---------- buttons: marker fill starts where the pointer enters ---------- */
  $$(".btn").forEach((b) => b.addEventListener("pointerenter", (e) => {
    const r = b.getBoundingClientRect();
    b.style.setProperty("--mx", `${e.clientX - r.left}px`);
    b.style.setProperty("--my", `${e.clientY - r.top}px`);
  }));

  /* =======================================================================
     Forms: Formspree when configured, otherwise a pre-filled email
     ======================================================================= */
  const CFG = window.PMTK_CONFIG || {};

  /** ties the red words under a field to the field itself, so a screen reader says them too (account.js uses it as well) */
  const mark = (window.PMTK_MARK = (f) => {
    const err = $(".error", f), on = f.classList.contains("has-error"); if (!err) return;
    err.id ||= "err-" + Math.random().toString(36).slice(2, 8);
    $$("input:not([type=hidden]), select, textarea", f).forEach((el) => {
      if (on) { el.setAttribute("aria-describedby", err.id); if (el.type !== "radio") el.setAttribute("aria-invalid", "true"); }
      else { el.removeAttribute("aria-describedby"); el.removeAttribute("aria-invalid"); }
    });
  });
  function validate(scope) {
    let bad = null;
    $$(".field, .fieldset", scope).forEach((f) => f.classList.remove("has-error"));
    $$("input, select, textarea", scope).forEach((el) => {
      if (el.closest("[hidden]") || el.closest(".hp") || el.type === "hidden") return;
      if (!el.checkValidity()) { el.closest(".field, .fieldset")?.classList.add("has-error"); bad ??= el; }
    });
    $$("[data-require-one]", scope).forEach((g) => {
      if (!$$("input:checked", g).length) { g.classList.add("has-error"); bad ??= $("input", g); }
    });
    $$(".field, .fieldset", scope).forEach(mark);
    if (bad) ($(".has-error :is(input:not([type=hidden]), select, textarea)", scope) || bad).focus(); // the first one on the page
    return !bad;
  }
  function collect(form) {
    const out = {};
    for (const [k, v] of new FormData(form).entries()) {
      if (k === "_gotcha") continue;
      out[k] = out[k] ? `${out[k]}, ${v}` : v;
    }
    return out;
  }
  async function send(form) {
    if (form.elements._gotcha?.value) return;
    const fields = collect(form);
    // Class sign-ups and volunteer applications need a signed-in account (signup-gate.js); the script checks the token.
    if (form.hasAttribute("data-account-form") && CFG.sheets) {
      const token = await window.PMTK_AUTH?.token();
      if (!token) throw Object.assign(new Error("signed out"), { code: "signed out" });
      const res = await fetch(CFG.sheets, { method: "POST", body: JSON.stringify({ action: "signup", idToken: token, fields }) });
      const data = await res.json();
      if (!data.ok) throw Object.assign(new Error(data.error || "failed"), { code: data.error });
      try { Object.keys(sessionStorage).forEach((k) => k.startsWith("pmtk-vol:") && sessionStorage.removeItem(k)); } catch {} // "hasn't applied yet" (js/signup-gate.js) is no longer true
      if (data.repeat) throw Object.assign(new Error("repeat"), { code: "repeat" }); // sent twice within ten minutes: the script keeps the first one
      const time = $("input[name=class_id]:checked", form);
      if (data.status === "Waitlist" && time && !time.dataset.none) { time.dataset.full = "1"; time.dispatchEvent(new Event("change", { bubbles: true })); } // the last spot went while the form was open: the thank-you says so
      return;
    }
    if (CFG.sheets) {
      const res = await fetch(CFG.sheets, { method: "POST", body: new URLSearchParams(fields) });
      if (!(await res.json()).ok) throw new Error("failed"); // the script answers, but couldn't save it
      return;
    }
    if (CFG.formspree) {
      const res = await fetch(CFG.formspree, { method: "POST", headers: { Accept: "application/json", "Content-Type": "application/json" }, body: JSON.stringify(fields) });
      if (!res.ok) throw new Error("send failed");
      return;
    }
    const body = Object.entries(fields).filter(([k]) => !k.startsWith("_")).map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`).join("\n");
    location.href = `mailto:${CFG.email}?subject=${encodeURIComponent(fields._subject || "PMTK website")}&body=${encodeURIComponent(body)}`;
  }
  function showSuccess(form) {
    const s = form.dataset.success && $(form.dataset.success);
    if (!s) return;
    const note = $("[data-mail-note]", s);
    if (note) note.hidden = !!(CFG.sheets || CFG.formspree);
    form.hidden = true; s.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => s.classList.add("is-in")));
    const h = $("h2, h3", s); h.tabIndex = -1; h.focus();
  }
  // a button that is still working takes no second press: the mouse is kept off by the styles, Enter and Space by this.
  // And the second click of a double click must not reach the next step, which has just opened under it: a box would be ticked, a link followed, a step skipped
  let turned = -1e4, finger = false; // when the last step changed; was the screen touched or the mouse clicked?
  addEventListener("pointerdown", (e) => { finger = e.pointerType !== "mouse"; }, { capture: true, passive: true });
  document.addEventListener("click", (e) => {
    const second = (e.detail > 1 || (e.detail && finger)) && performance.now() - turned < (e.target.closest?.("[type=submit]") ? 700 : 500);
    if (second || e.target.closest?.('button[aria-busy="true"]')) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  function wireForm(form, onSuccess = showSuccess) {
    if (!form) return;
    form.addEventListener("input", (e) => {
      const w = e.target.closest(".field, .fieldset");
      if (!w?.classList.contains("has-error")) return;
      const ok = w.matches("[data-require-one]") ? $$("input:checked", w).length : e.target.checkValidity();
      if (ok) { w.classList.remove("has-error"); mark(w); }
    });
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = $("[type=submit]", form), status = $(".form-status", form);
      if (btn.getAttribute("aria-busy") || !validate(form)) return; // still sending: a second Enter must not send it twice
      btn.setAttribute("aria-busy", "true");
      if (status) { status.textContent = ""; status.classList.remove("is-error"); }
      try { await send(form); onSuccess(form); }
      catch (err) {
        const signedOut = ["signed out", "unverified", "account required"].includes(err?.code);
        if (status) {
          status.innerHTML = signedOut
            ? `Your sign-in ran out. <a class="text-link" href="${location.pathname.split("/").pop()}${location.search}">Refresh the page</a>, sign in again, and send it.`
            : err?.code === "repeat"
            ? `We already have yours from a few minutes ago, so this one wasn't saved. To change something, email <a class="text-link" href="mailto:${CFG.email}">${CFG.email}</a>.`
            : `Didn't send. Try again or email <a class="text-link" href="mailto:${CFG.email}">${CFG.email}</a>.`;
          status.classList.add("is-error"); status.scrollIntoView({ block: "center" }); // on phones it would stand below the screen
        }
      } finally { btn.removeAttribute("aria-busy"); }
    });
  }
  wireForm($("#contact-form"));

  /* Classes (list, filters, home cards, sign-up picker) are drawn by classes.js from the Google Sheet. */

  /* ---------- multi-step forms: student sign-up + volunteer application ---------- */
  const reviewers = {
    "signup-form": (d, f) => {
      const t = $("input[name=class_id]:checked", f);
      const time = !t ? "—" : t.dataset.none ? "No time yet. We'll email you when one opens." : `${t.dataset.label.replace(/^[^·]*·\s*/, "")}${t.dataset.first ? ` · first class ${t.dataset.first}` : ""}`;
      return [["Subject", d.subject], ["Time", time], ["Help with", d.help_with], ["Student", `${d.student_name}, grade ${d.grade}${d.school ? ` · ${d.school}` : ""}`], ["Confidence", d.level], ["Parent or guardian", `${d.contact_name} · ${d.contact_email}${d.contact_phone ? ` · ${d.contact_phone}` : ""}`]];
    },
    "volunteer-form": (d) => [["Name", d.name], ["Email", d.email], ["School", `${d.school} · ${/^\d+$/.test(d.grade) ? "grade " : ""}${d.grade}`], ["Can teach", d.subjects], ["Hours / week", d.hours_per_week], ["Days", d.days || "Flexible"], ["Languages", d.languages], ["Why", d.why]]
  };
  $$("form[data-steps]").forEach((stepForm) => {
    const panels = $$(".panel", stepForm), marks = $$(".progress li"), count = $(".step-count");
    let cur = 0;
    const review = () => {
      const rowsOut = (reviewers[stepForm.id] || (() => []))(collect(stepForm), stepForm);
      const dl = $(".review", stepForm); dl.innerHTML = "";
      rowsOut.filter(([, v]) => v).forEach(([k, v]) => { const div = document.createElement("div"); const dt = document.createElement("dt"); dt.textContent = k; const dd = document.createElement("dd"); dd.textContent = v; div.append(dt, dd); dl.append(div); });
    };
    const go = (to) => {
      const back = to < cur;
      panels[cur].hidden = true; cur = to; turned = performance.now();
      const p = panels[cur];
      p.hidden = false; p.classList.remove("is-entering", "from-left"); void p.offsetWidth;
      p.classList.add("is-entering"); if (back) p.classList.add("from-left");
      marks.forEach((m, i) => { m.classList.toggle("is-done", i < cur); m.classList.toggle("is-current", i === Math.min(cur, marks.length - 1)); });
      if (count) count.textContent = cur < marks.length ? `${cur + 1} / ${marks.length}` : "Check";
      if (cur === panels.length - 1) review();
      const h = $("h2", p); h.tabIndex = -1; h.focus({ preventScroll: true });
      const bar = $(".signup__bar"), top = bar ? bar.getBoundingClientRect().top : 99; if (top < 76) { const y = top + scrollY - 96; if (lenis) lenis.scrollTo(y, { duration: 0.8 }); else scrollTo({ top: y }); } // the next step starts at its top, not where the last one ended
      dispatchEvent(new CustomEvent("pmtk:step", { detail: Math.min(cur, 3) })); // the books on top of the page climb along (js/page.js)
    };
    const next = () => { if (validate(panels[cur])) go(cur + 1); };
    $$("[data-next]", stepForm).forEach((b) => b.addEventListener("click", next));
    $$("[data-back]", stepForm).forEach((b) => b.addEventListener("click", () => go(cur - 1)));
    $$("[data-edit]", stepForm).forEach((b) => b.addEventListener("click", () => go(+b.dataset.edit)));
    stepForm.addEventListener("submit", (e) => { if (cur < panels.length - 1) { e.preventDefault(); e.stopImmediatePropagation(); next(); } });
    wireForm(stepForm, (f) => {
      $$(".signup__bar, .signup > .acct-note").forEach((el) => (el.hidden = true)); showSuccess(f);
      // the thank-you, with the scene still in view: beside it, or above it on phones
      const paper = $(".sheet").getBoundingClientRect().top + scrollY, y = root.classList.contains("docked") && innerWidth >= 980 ? $(".has-side").getBoundingClientRect().top + scrollY - 104 : stepForm.id === "signup-form" ? Math.max(paper - (innerWidth <= 760 ? Math.min(innerHeight * 0.55, $(".top h1").getBoundingClientRect().top - 10) : innerHeight * 0.55), $(".success:not([hidden]) h2").getBoundingClientRect().bottom + scrollY - innerHeight * 0.85) : $(".success:not([hidden])").getBoundingClientRect().top + scrollY - 140;
      if (lenis) lenis.scrollTo(Math.max(0, y), { duration: 1.1 }); else scrollTo({ top: Math.max(0, y) });
      setTimeout(() => dispatchEvent(new CustomEvent("pmtk:step", { detail: 4 })), 800);
    });
  });

  /* ---------- parent accounts: header link + sign-up prefill ----------
     account.js (Firebase) only loads on account.html. It leaves a small note in this browser
     while someone is signed in, so other pages stay light and can still greet them. */
  const readAccount = () => { try { return JSON.parse(localStorage.getItem("pmtk-account") || "null"); } catch { return null; } };
  function paintAccount() {
    const acct = readAccount();
    $$("[data-account-link]").forEach((a) => {
      const label = acct ? "My classes" : "Sign in";
      $(".nav-account__text", a).textContent = label;
      $(".nav-account__icon b", a).textContent = acct ? ((acct.name || acct.email || "?").trim()[0] || "?").toUpperCase() : "";
      a.classList.toggle("is-in", !!acct);
      a.setAttribute("aria-label", acct ? `My classes (signed in as ${acct.email})` : "Sign in");
    });
    $$("[data-acct-in]").forEach((el) => (el.hidden = !acct));
    $$("[data-acct-out]").forEach((el) => (el.hidden = !!acct));
    const f = $("#signup-form");
    if (acct && f) {
      const fill = (name, v) => { const el = f.elements[name]; if (el && !el.value && v) el.value = v; };
      fill("contact_name", acct.name);
      fill("contact_email", acct.email);
    }
  }
  paintAccount();
  addEventListener("pmtk:account", paintAccount);
  addEventListener("storage", (e) => { if (e.key === "pmtk-account") paintAccount(); });

  /* ---------- page fades: a page that opts out (the certificate) just skips the fade, quietly ---------- */
  ["pageswap", "pagereveal"].forEach((type) => addEventListener(type, (e) => {
    const t = e.viewTransition;
    if (t) [t.ready, t.finished, t.updateCallbackDone].forEach((pr) => pr?.catch(() => {}));
  }));

  /* ---------- phones: "Join a class" and "Volunteer" always one tap away ---------- */
  const page = location.pathname.split("/").pop() || "index.html";
  if (!/^(signup|volunteer|account)(\.html)?$/.test(page)) { // not where you're already joining, applying or signing in
    const bar = document.createElement("nav");
    bar.className = "mbar is-hidden";
    bar.setAttribute("aria-label", "Get started");
    bar.innerHTML = `<a class="btn" href="signup.html">Join a class</a><a class="btn btn--ghost" href="volunteer.html">Volunteer</a>`;
    document.body.append(bar);
    document.body.classList.add("has-mbar");
    mbar = bar; dispatchEvent(new Event("resize")); // a tall coloured top scrolls far enough to clear the bar
    if (!$("[data-story]")) setTimeout(() => { if (!typing) bar.classList.remove("is-hidden"); }, reduce ? 0 : 700); // slides up once the page has settled; on the home page, after the story
    // out of the way while you type (the keyboard already takes half the screen)
    const isField = (el) => el.matches?.("input:not([type=checkbox]):not([type=radio]), textarea, select");
    addEventListener("focusin", (e) => { if (isField(e.target)) { typing = true; bar.classList.add("is-hidden"); } });
    addEventListener("focusout", (e) => { if (isField(e.target)) { typing = false; onScroll(); } });
  }

  if (CFG.email) $$("[data-email-link]").forEach((a) => { a.href = `mailto:${CFG.email}`; a.textContent = CFG.email; });

  /* ---------- long pages: a small table of contents that follows the reading ---------- */
  $$("[data-toc]").forEach((toc) => {
    const article = toc.parentElement && toc.parentElement.querySelector(".prose");
    const heads = article ? $$("h2", article) : [];
    if (heads.length < 3) return;
    const list = $(".toc__list", toc);
    heads.forEach((h, i) => {
      if (!h.id) h.id = "s-" + (h.textContent || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "s-" + i;
      const li = document.createElement("li");
      li.innerHTML = `<a href="#${h.id}"><i></i><span></span></a>`;
      li.querySelector("span").textContent = h.textContent;
      list.append(li);
    });
    toc.hidden = false;
    const links = $$("a", list);
    if ("IntersectionObserver" in window) {
      let current = -1;
      const set = (i) => { if (i === current) return; current = i; links.forEach((a, k) => a.classList.toggle("is-current", k === i)); };
      const io = new IntersectionObserver(() => {
        const line = innerHeight * 0.3; let best = 0;
        heads.forEach((h, i) => { if (h.getBoundingClientRect().top <= line) best = i; });
        set(best);
      }, { rootMargin: "-30% 0px -60% 0px", threshold: [0, 1] });
      heads.forEach((h) => io.observe(h));
      addEventListener("scroll", () => { const line = innerHeight * 0.3; let best = 0; heads.forEach((h, i) => { if (h.getBoundingClientRect().top <= line) best = i; }); set(best); }, { passive: true });
    }
  });

  $$("[data-year]").forEach((el) => (el.textContent = new Date().getFullYear()));
})();
