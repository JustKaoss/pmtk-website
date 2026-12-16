/* =========================================================================
   PMTK — smooth scroll, scroll-linked motion, forms.
   ========================================================================= */
(() => {
  const reduce = window.PMTK_REDUCE ? window.PMTK_REDUCE() : matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!window.PMTK_MOTION) console.info("PMTK motion: basic" + (window.gsap ? " (motion.js did not start)." : document.querySelector('script[src*="gsap"]') ? " (GSAP did not load; it is served from the site's own js/vendor/ folder, so check the Network tab)." : " (this page has no GSAP)."));
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  if (!window.PMTK_MOTION) $("[data-loader]")?.remove(); // no GSAP: no counter to show, so the curtain goes at once
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const seg = (x, a, b) => clamp((x - a) / (b - a));
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);

  /* ---------- smooth scroll (inertia, like paper sliding) ---------- */
  let lenis = null;
  if (!reduce && window.Lenis) {
    lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.85, touchMultiplier: 1, smoothWheel: true }); // glides, but keeps up with the wheel
    $$('a[href^="#"]').forEach((a) => a.addEventListener("click", (e) => {
      const t = $(a.getAttribute("href"));
      if (t) { e.preventDefault(); lenis.scrollTo(t, { offset: -20, duration: 1.4 }); }
    }));
  }

  // When motion.js (GSAP) is running, smooth scroll runs on GSAP's clock so scroll animations never
  // read a stale position: one loop drives both, and ScrollTrigger updates on every Lenis scroll.
  const gsapDrivesScroll = !!(lenis && window.PMTK_MOTION && window.gsap && window.ScrollTrigger);
  if (gsapDrivesScroll) {
    lenis.on("scroll", window.ScrollTrigger.update);
    window.gsap.ticker.add((t) => lenis.raf(t * 1000)); // ticker time is seconds, Lenis wants ms
    window.gsap.ticker.lagSmoothing(0);
  }

  /* ---------- reveal on enter (CSS; used when GSAP didn't load) ---------- */
  const io = "IntersectionObserver" in window && !reduce && !window.PMTK_MOTION
    ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -12% 0px", threshold: 0.15 })
    : null;
  if (!window.PMTK_MOTION) $$("[data-reveal], [data-inview], .hl, .cards").forEach((el) => (io ? io.observe(el) : el.classList.add("is-in")));

  /* ---------- scroll-linked elements ---------- */
  const rows = $$("[data-marquee]").map((el) => ({ el, dir: +el.dataset.marquee, x: 0, w: 0 }));
  // duplicate marquee content for a seamless loop
  rows.forEach((r) => { const s = r.el.firstElementChild; r.el.append(s.cloneNode(true), s.cloneNode(true)); });
  const measure = () => rows.forEach((r) => (r.w = r.el.firstElementChild.getBoundingClientRect().width));
  addEventListener("resize", measure);
  document.fonts?.ready.then(measure);
  measure();

  const header = $(".site-header");
  let mbar = null, typing = false; // the phone bar (made further down) hides while you scroll down or type
  let lastY = scrollY, velocity = 0, prev = performance.now();

  function tick(now) {
    requestAnimationFrame(tick);
    if (!gsapDrivesScroll) lenis?.raf(now);
    const y = scrollY, vh = innerHeight;
    const dt = Math.min(64, now - prev); prev = now;
    velocity += ((y - lastY) / Math.max(dt, 1) - velocity) * 0.2;

    // header
    if (header) {
      header.classList.toggle("is-scrolled", y > 24);
      if (y > lastY + 3 && y > 500) header.classList.add("is-hidden");
      else if (y < lastY - 3 || y < 200) header.classList.remove("is-hidden");
    }
    if (mbar && !typing) {
      if (y > lastY + 3 && y > 400) mbar.classList.add("is-hidden");
      else if (y < lastY - 3 || y < 200) mbar.classList.remove("is-hidden");
    }

    // marquee: steady drift + scroll velocity
    rows.forEach((r) => {
      if (!r.w) return;
      const speed = reduce ? 0 : 0.6 + Math.min(Math.abs(velocity) * 6, 14);
      r.x -= r.dir * speed * (dt / 16);
      r.x = ((r.x % r.w) - r.w) % r.w;
      r.el.style.transform = `translate3d(${r.x.toFixed(1)}px,0,0)`;
    });

    lastY = y;
  }
  requestAnimationFrame(tick);

  /* ---------- numbers count up when they scroll into view ---------- */
  const countUp = (el) => {
    const to = +el.dataset.count, suffix = el.dataset.suffix || "";
    const fmt = (n) => n.toLocaleString("en-US") + suffix;
    const t0 = performance.now(), dur = 1600;
    const step = (now) => {
      const k = easeOut(clamp((now - t0) / dur));
      el.textContent = fmt(Math.round(to * k));
      if (k < 1) requestAnimationFrame(step);
    };
    el.textContent = fmt(0);
    requestAnimationFrame(step);
  };
  if ("IntersectionObserver" in window && !reduce && !window.PMTK_MOTION) { // with GSAP, motion.js counts as the number arrives
    const cio = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { countUp(e.target); cio.unobserve(e.target); }
    }), { threshold: 0.6 });
    $$("[data-count]").forEach((el) => cio.observe(el));
  }

  /* ---------- buttons: marker fill starts where the pointer enters ---------- */
  $$(".btn").forEach((b) => b.addEventListener("pointerenter", (e) => {
    const r = b.getBoundingClientRect();
    b.style.setProperty("--mx", `${e.clientX - r.left}px`);
    b.style.setProperty("--my", `${e.clientY - r.top}px`);
  }));

  /* =======================================================================
     Forms — Formspree when configured, otherwise a pre-filled email
     ======================================================================= */
  const CFG = window.PMTK_CONFIG || {};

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
    bad?.focus();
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
      return;
    }
    if (CFG.sheets) {
      // Google Apps Script web app: the reply is opaque (no-cors), so a network error is the only failure we can see.
      await fetch(CFG.sheets, { method: "POST", mode: "no-cors", body: new URLSearchParams(fields) });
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
  function wireForm(form, onSuccess = showSuccess) {
    if (!form) return;
    form.addEventListener("input", (e) => {
      const w = e.target.closest(".field, .fieldset");
      if (!w?.classList.contains("has-error")) return;
      const ok = w.matches("[data-require-one]") ? $$("input:checked", w).length : e.target.checkValidity();
      if (ok) w.classList.remove("has-error");
    });
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!validate(form)) return;
      const btn = $("[type=submit]", form), status = $(".form-status", form);
      btn.setAttribute("aria-busy", "true");
      if (status) { status.textContent = ""; status.classList.remove("is-error"); }
      try { await send(form); onSuccess(form); }
      catch (err) {
        const signedOut = ["signed out", "unverified", "account required"].includes(err?.code);
        if (status) {
          status.innerHTML = signedOut
            ? `Your sign-in ran out. <a class="text-link" href="${location.pathname.split("/").pop()}${location.search}">Refresh the page</a>, sign in again, and send it.`
            : `Didn't send. Try again or email <a class="text-link" href="mailto:${CFG.email}">${CFG.email}</a>.`;
          status.classList.add("is-error");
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
      const time = !t ? "—" : t.dataset.none ? "No time yet. Email us when one opens." : `${t.dataset.label.replace(/^[^·]*·\s*/, "")}${t.dataset.first ? ` · first class ${t.dataset.first}` : ""}`;
      return [["Subject", d.subject], ["Time", time], ["Help with", d.help_with], ["Student", `${d.student_name}, grade ${d.grade}${d.school ? ` · ${d.school}` : ""}`], ["Confidence", d.level], ["Parent or guardian", `${d.contact_name} · ${d.contact_email}${d.contact_phone ? ` · ${d.contact_phone}` : ""}`]];
    },
    "volunteer-form": (d) => [["Name", d.name], ["Email", d.email], ["School", `${d.school} · ${d.grade}`], ["Can teach", d.subjects], ["Hours / week", d.hours_per_week], ["Days", d.days || "Flexible"], ["Languages", d.languages], ["Why", d.why]]
  };
  $$("form[data-steps]").forEach((stepForm) => {
    const panels = $$(".panel", stepForm), marks = $$(".progress li"), count = $(".step-count");
    let cur = 0;
    const review = () => {
      const rowsOut = (reviewers[stepForm.id] || (() => []))(collect(stepForm), stepForm);
      const dl = $(".review", stepForm); dl.innerHTML = "";
      rowsOut.forEach(([k, v]) => { const div = document.createElement("div"); const dt = document.createElement("dt"); dt.textContent = k; const dd = document.createElement("dd"); dd.textContent = v || "—"; div.append(dt, dd); dl.append(div); });
    };
    const go = (to) => {
      const back = to < cur;
      panels[cur].hidden = true; cur = to;
      const p = panels[cur];
      p.hidden = false; p.classList.remove("is-entering", "from-left"); void p.offsetWidth;
      p.classList.add("is-entering"); if (back) p.classList.add("from-left");
      marks.forEach((m, i) => { m.classList.toggle("is-done", i < cur); m.classList.toggle("is-current", i === Math.min(cur, marks.length - 1)); });
      if (count) count.textContent = cur < marks.length ? `${cur + 1} / ${marks.length}` : "Check";
      if (cur === panels.length - 1) review();
      const h = $("h2", p); h.tabIndex = -1; h.focus({ preventScroll: true });
    };
    const next = () => { if (validate(panels[cur])) go(cur + 1); };
    $$("[data-next]", stepForm).forEach((b) => b.addEventListener("click", next));
    $$("[data-back]", stepForm).forEach((b) => b.addEventListener("click", () => go(cur - 1)));
    $$("[data-edit]", stepForm).forEach((b) => b.addEventListener("click", () => go(+b.dataset.edit)));
    stepForm.addEventListener("submit", (e) => { if (cur < panels.length - 1) { e.preventDefault(); e.stopImmediatePropagation(); next(); } });
    wireForm(stepForm, (f) => { $(".progress")?.setAttribute("hidden", ""); count && (count.hidden = true); showSuccess(f); });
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
  if (!/^(signup|volunteer|account)\.html$/.test(page)) { // not where you're already joining, applying or signing in
    const bar = document.createElement("nav");
    bar.className = "mbar is-hidden";
    bar.setAttribute("aria-label", "Get started");
    bar.innerHTML = `<a class="btn" href="signup.html">Join a class</a><a class="btn btn--ghost" href="volunteer.html">Volunteer</a>`;
    document.body.append(bar);
    document.body.classList.add("has-mbar");
    mbar = bar;
    setTimeout(() => { if (!typing) bar.classList.remove("is-hidden"); }, reduce ? 0 : 700); // slides up once the page has settled
    // out of the way while you type (the keyboard already takes half the screen)
    const isField = (el) => el.matches?.("input:not([type=checkbox]):not([type=radio]), textarea, select");
    addEventListener("focusin", (e) => { if (isField(e.target)) { typing = true; bar.classList.add("is-hidden"); } });
    addEventListener("focusout", (e) => { if (isField(e.target)) { typing = false; bar.classList.remove("is-hidden"); } });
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
