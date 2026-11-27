/* =========================================================================
   PMTK classes — read live from the "Classes" tab of the Google Sheet.
   Add, edit, hide or resize a class there and the website follows.
   Renders: [data-class-list] (classes page), [data-class-cards] (home),
            [data-class-picker] (sign-up step 1).
   ========================================================================= */
(() => {
  const CFG = window.PMTK_CONFIG || {};
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const slug = (s) => String(s || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-");

  // Shown only if the sheet can't be reached (offline, or before setup).
  const FALLBACK = [
    { name: "English Essay Help", subject: "English", level: "All levels", when: "", where: "Online", about: "Plan, write and polish essays, step by step.", spots: 0, left: null },
    { name: "English General Help", subject: "English", level: "All levels", when: "", where: "Online", about: "Reading, grammar, homework: whatever you're working on.", spots: 0, left: null },
    { name: "French Basic Help", subject: "French", level: "Beginner", when: "", where: "Online", about: "Start from zero, or fill the gaps.", spots: 0, left: null },
    { name: "Math Help", subject: "Math", level: "Any grade up to 10", when: "", where: "Online", about: "Homework, practice and test prep, for any grade up to 10.", spots: 0, left: null }
  ];

  const CACHE_KEY = "pmtk-classes-v1", CACHE_MS = 2 * 60 * 1000;
  async function load() {
    try {
      const c = JSON.parse(sessionStorage.getItem(CACHE_KEY) || "null");
      if (c && Date.now() - c.t < CACHE_MS) return c.classes;
    } catch {}
    if (!CFG.sheets) return FALLBACK;
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 9000);
      const res = await fetch(`${CFG.sheets}?action=classes`, { signal: ctl.signal });
      clearTimeout(timer);
      const data = await res.json();
      if (!data.ok || !Array.isArray(data.classes)) throw new Error("bad reply");
      try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), classes: data.classes })); } catch {}
      return data.classes;
    } catch {
      return FALLBACK;
    }
  }

  const when = (c) => c.when || "Time to be announced";
  const full = (c) => c.left === 0;
  function spotsLabel(c) {
    if (c.left === null || c.left === undefined) return "";
    if (c.left === 0) return "Full · join the waitlist";
    if (c.left <= 3) return `Only ${c.left} ${c.left === 1 ? "spot" : "spots"} left`;
    return `${c.left} spots left`;
  }
  const joinHref = (c) => `signup.html?class=${encodeURIComponent(c.name)}`;
  const meta = (c) => [c.subject, c.level].filter(Boolean).join(" · ");

  /* ---------- classes page ---------- */
  function renderList(root, classes) {
    const filters = $("[data-class-filters]");
    if (!classes.length) {
      root.innerHTML = `<p class="class-empty">No classes are open right now. Check back soon, or <a class="text-link" href="index.html#contact">send us a message</a>.</p>`;
      filters && (filters.hidden = true);
      return;
    }
    root.innerHTML = classes.map((c) => `
      <article class="class-row" data-subject="${esc(slug(c.subject))}">
        <div>
          <h3>${esc(c.name)}</h3>
          <span class="grade">${esc(meta(c))}</span>
          ${c.about ? `<p class="class-about">${esc(c.about)}</p>` : ""}
        </div>
        <p class="when"><b>${esc(when(c))}</b>${esc(c.where || "")}${spotsLabel(c) ? `<span class="spots${full(c) || c.left <= 3 ? " spots--low" : ""}">${esc(spotsLabel(c))}</span>` : ""}</p>
        <a class="btn btn--sm${full(c) ? " btn--ghost" : ""}" href="${joinHref(c)}">${full(c) ? "Waitlist" : "Join"}</a>
      </article>`).join("");

    if (!filters) return;
    const subjects = [...new Set(classes.map((c) => c.subject).filter(Boolean))];
    filters.hidden = subjects.length < 2;
    filters.innerHTML = [`<button class="filter-btn" type="button" data-filter="all" aria-pressed="true">All</button>`]
      .concat(subjects.map((s) => `<button class="filter-btn" type="button" data-filter="${esc(slug(s))}" aria-pressed="false">${esc(s)}</button>`)).join("");
    const btns = $$("[data-filter]", filters), rows = $$(".class-row", root), live = $(".filter-live");
    const apply = (val) => {
      let n = 0;
      rows.forEach((r) => {
        const show = val === "all" || r.dataset.subject === val;
        r.classList.toggle("is-hidden", !show);
        r.classList.remove("is-entering");
        if (show) { r.style.setProperty("--i", n++); void r.offsetWidth; r.classList.add("is-entering"); }
      });
      if (live) live.textContent = `${n} ${n === 1 ? "class" : "classes"} shown`;
    };
    btns.forEach((b) => b.addEventListener("click", () => { btns.forEach((x) => x.setAttribute("aria-pressed", String(x === b))); apply(b.dataset.filter); }));
    const pre = slug(new URLSearchParams(location.search).get("subject"));
    if (pre) btns.find((b) => b.dataset.filter === pre)?.click();
  }

  /* ---------- home page cards (first four classes) ---------- */
  // "English Essay Help" -> "Essay Help" (the subject is already on the tag), but keep "Math Help" whole.
  const cardTitle = (c) => {
    const subj = (c.subject || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const short = subj ? c.name.replace(new RegExp(`^${subj}\\s+`, "i"), "") : c.name;
    return short.trim().split(/\s+/).length >= 2 ? short : c.name;
  };
  function renderCards(root, classes) {
    if (!classes.length) return; // keep whatever is in the HTML
    root.innerHTML = classes.slice(0, 4).map((c) => `
      <a class="icard" href="${joinHref(c)}">
        <span class="icard__tag">${esc(c.subject || "Class")}</span>
        <h3>${esc(cardTitle(c))}</h3>
        <span class="icard__meta">${esc(c.level || "")}${c.level ? "<br>" : ""}${esc(full(c) ? "Waitlist open" : spotsLabel(c) || when(c))}</span>
        <span class="icard__go" aria-hidden="true">→</span>
      </a>`).join("");
  }

  /* ---------- sign-up step 1: pick a class ---------- */
  function renderPicker(root, classes) {
    const wanted = new URLSearchParams(location.search).get("class");
    if (!classes.length) {
      root.innerHTML = `<p class="class-empty">No classes are open right now. Check back soon, or <a class="text-link" href="index.html#contact">send us a message</a>.</p>`;
      return;
    }
    root.innerHTML = classes.map((c, i) => `
      <label class="pick">
        <input type="radio" name="class_name" value="${esc(c.name)}" required${(wanted ? c.name === wanted : classes.length === 1) ? " checked" : ""} data-full="${full(c) ? "1" : ""}">
        <span class="pick__card">
          <span class="pick__top"><b>${esc(c.name)}</b><span class="pick__tick" aria-hidden="true"></span></span>
          <span class="pick__meta">${esc(meta(c))}</span>
          <span class="pick__when">${esc(when(c))}${c.where ? ` · ${esc(c.where)}` : ""}</span>
          ${spotsLabel(c) ? `<span class="spots${full(c) || c.left <= 3 ? " spots--low" : ""}">${esc(spotsLabel(c))}</span>` : ""}
        </span>
      </label>`).join("");
    const sync = () => {
      const chosen = $("input:checked", root);
      const name = chosen?.value || "";
      const wait = chosen?.dataset.full === "1";
      $$("[data-chosen-class]").forEach((el) => (el.textContent = name || "your class"));
      $$("[data-if-waitlist]").forEach((el) => (el.hidden = !wait));
      $$("[data-if-open]").forEach((el) => (el.hidden = wait));
      const subj = $("input[name=_subject]", root.closest("form"));
      if (subj) subj.value = `${wait ? "Waitlist" : "Class sign-up"}: ${name}`;
    };
    root.addEventListener("change", sync);
    sync();
  }

  // After a sign-up, the spot counts have changed: drop the cached list.
  document.addEventListener("submit", () => { try { sessionStorage.removeItem(CACHE_KEY); } catch {} }, true);

  const targets = { list: $("[data-class-list]"), cards: $("[data-class-cards]"), picker: $("[data-class-picker]") };
  if (!targets.list && !targets.cards && !targets.picker) return;
  load().then((classes) => {
    if (targets.list) renderList(targets.list, classes);
    if (targets.cards) renderCards(targets.cards, classes);
    if (targets.picker) renderPicker(targets.picker, classes);
    document.dispatchEvent(new CustomEvent("pmtk:classes", { detail: classes }));
  });
})();
