/* =========================================================================
   PMTK schedule: read live from the "Classes" tab of the Google Sheet.
   Four subjects; each row in the sheet is one class time (weekly or once).
   Dates and times are shown in the visitor's own time zone.
   Renders: [data-schedule] (classes page), [data-class-cards] (home),
            [data-subject-picker] + [data-time-picker] (sign-up).
   ========================================================================= */
(() => {
  const CFG = window.PMTK_CONFIG || {};
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // Keep in step with SUBJECTS in apps-script/Code.gs.
  const SUBJECTS = [
    { key: "english", name: "English", color: "#1F7A4D", blurb: "Essays, reading, grammar and writing.", ask: "e.g. Planning an essay, reading faster, or grammar for a test." },
    { key: "french", name: "French", color: "#2D5BD7", blurb: "Speaking, reading and grammar. Beginners welcome.", ask: "e.g. Starting from zero, verb tenses, or speaking with more confidence." },
    { key: "math", name: "Math", color: "#E8613C", blurb: "Homework, practice and test prep.", ask: "e.g. Fractions, algebra homework, or getting ready for a unit test." },
    { key: "science", name: "Science", color: "#7A4BD6", blurb: "Homework, big ideas and test prep.", ask: "e.g. Cells and biology, forces, chemistry basics, or a science fair project." }
  ];
  const subjectOf = (name) => SUBJECTS.find((s) => s.name.toLowerCase() === String(name || "").toLowerCase());

  /* ---------- time zones ---------- */
  const viewerTz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; } })();
  const validTz = (tz) => { try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return true; } catch { return false; } };
  // Minutes the zone is ahead of UTC at that moment.
  function offset(date, tz) {
    const p = {};
    new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
      .formatToParts(date).forEach((x) => (p[x.type] = x.value));
    const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
    return (asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000;
  }
  // "2026-12-08" + "16:30" in tz -> the real moment.
  function zoned(ymd, hm, tz) {
    const [y, m, d] = ymd.split("-").map(Number), [h, mi] = hm.split(":").map(Number);
    const guess = Date.UTC(y, m - 1, d, h, mi);
    if (!validTz(tz)) return new Date(guess);
    let t = guess - offset(new Date(guess), tz) * 60000;
    t = guess - offset(new Date(t), tz) * 60000;
    return new Date(t);
  }
  const addDays = (ymd, n) => { const [y, m, d] = ymd.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
  const dayGap = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5);

  // Every class date as real moments: [{ start, end }] from `from` on, at most `max`.
  function sessions(c, { from = Date.now(), max = 1 } = {}) {
    const out = [];
    const weekly = c.repeats === "weekly";
    const firstStart = zoned(c.first, c.start, c.tz);
    let k = weekly ? Math.max(0, Math.floor((from - firstStart) / (7 * 864e5)) - 1) : 0;
    for (let guard = 0; out.length < max && guard < 600; guard++, k++) {
      const day = weekly ? addDays(c.first, k * 7) : c.first;
      if (c.last && day > c.last) break;
      const start = zoned(day, c.start, c.tz);
      const end = c.end ? zoned(day, c.end, c.tz) : new Date(+start + 60 * 60000);
      if (+end > from) out.push({ start, end, timed: !!c.end });
      if (!weekly) break;
    }
    return out;
  }
  const totalClasses = (c) => (c.repeats !== "weekly" ? 1 : c.last ? Math.floor(dayGap(c.first, c.last) / 7) + 1 : null);

  /* ---------- formatting (always in the visitor's time zone) ---------- */
  const thisYear = new Date().getFullYear();
  const fmt = (d, o) => d.toLocaleString("en-US", { timeZone: viewerTz, ...o });
  const yearOf = (d) => +fmt(d, { year: "numeric" });
  const dateLong = (d) => fmt(d, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  const dateShort = (d) => fmt(d, { weekday: "short", month: "short", day: "numeric", ...(yearOf(d) !== thisYear ? { year: "numeric" } : {}) });
  const dateNoDay = (d) => fmt(d, { month: "short", day: "numeric", year: "numeric" });
  const timeRange = (s) => span(s).replace(/GMT[-−]([23]):30/, (_, h) => (h === "3" ? "NST" : "NDT")); // Newfoundland: American English has no short name for it
  function span(s) {
    const o = { timeZone: viewerTz, hour: "numeric", minute: "2-digit", timeZoneName: "short" };
    if (!s.timed) return s.start.toLocaleTimeString("en-US", o);
    try { if (dateLong(s.start) === dateLong(s.end)) return new Intl.DateTimeFormat("en-US", o).formatRange(s.start, s.end).replace(/\s?–\s?/, "–"); } catch {}
    return `${s.start.toLocaleTimeString("en-US", { timeZone: viewerTz, hour: "numeric", minute: "2-digit" })}–${s.end.toLocaleTimeString("en-US", o)}`; // past midnight a range would spell out both dates
  }
  const tzName = (() => {
    const pick = (style) => { try { return new Intl.DateTimeFormat("en-US", { timeZone: viewerTz, timeZoneName: style }).formatToParts(new Date()).find((x) => x.type === "timeZoneName")?.value; } catch { return ""; } };
    return pick("longGeneric") || pick("long") || viewerTz;
  })();
  $$("[data-tz-name]").forEach((el) => (el.textContent = tzName)); // known at once, unlike the class times

  // Everything a page needs to show one class time. In "head" and "dates" a time or a date never breaks in the middle, only a long one like "11:30 AM–12:30 PM EST" may after its dash; "label" is also sent to the sheet, so it stays plain text.
  const whole = (t) => t.replace(/\s/g, "\u00a0").replace(/–/g, t.length > 19 ? "\u2060–\u200b" : "\u2060–\u2060");
  function describe(c) {
    const next = sessions(c)[0];
    if (!next) return null;
    const weekly = c.repeats === "weekly";
    const firstS = sessions(c, { from: 0 })[0] || next;
    const started = +firstS.start < Date.now() && +firstS.start !== +next.start;
    const lastS = c.last ? { start: zoned(c.last, c.start, c.tz) } : null;
    const count = totalClasses(c);
    const head = weekly
      ? `${fmt(next.start, { weekday: "long" })}s · ${whole(timeRange(next))}`
      : `${whole(dateLong(next.start))} · ${whole(timeRange(next))}`;
    let dates;
    if (!weekly) dates = "One class";
    else if (started) dates = `Weekly · next class ${whole(dateShort(next.start))}${lastS ? ` · last class ${whole(dateShort(lastS.start))}` : ""}`;
    else dates = `Weekly · starts ${whole(dateLong(next.start))}${lastS ? ` · ends ${whole(dateNoDay(lastS.start))}` : ""}${count ? ` · ${whole(`${count} classes`)}` : ""}`;
    return {
      head, dates, next,
      tile: { m: fmt(next.start, { month: "short" }), d: fmt(next.start, { day: "numeric" }), w: fmt(next.start, { weekday: "short" }) },
      label: weekly ? `${c.subject} · ${fmt(next.start, { weekday: "long" })}s, ${timeRange(next)}` : `${c.subject} · ${dateShort(next.start)}, ${timeRange(next)}`,
      first: weekly ? dateLong(next.start) : "" // a single class has its date in the label already
    };
  }
  function spotsLabel(c) {
    if (c.left === null || c.left === undefined) return "";
    if (c.left === 0) return "Full · join the waitlist";
    if (c.left <= 3) return `Only ${c.left} ${c.left === 1 ? "spot" : "spots"} left`;
    return `${c.left} spots left`;
  }
  const full = (c) => c.left === 0;
  const tile = (t) => `<span class="date-tile" aria-hidden="true"><span class="date-tile__m">${esc(t.m)}</span><span class="date-tile__d">${esc(t.d)}</span><span class="date-tile__w">${esc(t.w)}</span></span>`;

  /* ---------- add to calendar (.ics with every upcoming date) ---------- */
  function icsFor(c) {
    const list = sessions(c, { max: c.last ? 60 : 16 });
    const stamp = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const escTxt = (s) => String(s).replace(/[\\;,]/g, (x) => "\\" + x).replace(/\n/g, "\\n");
    const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//PMTK//Classes//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
    list.forEach((s) => lines.push(
      "BEGIN:VEVENT", `UID:${c.id}-${stamp(s.start)}@pmtk`, `DTSTAMP:${stamp(new Date())}`,
      `DTSTART:${stamp(s.start)}`, `DTEND:${stamp(s.end)}`,
      `SUMMARY:${escTxt(`PMTK ${c.subject} class`)}`,
      `DESCRIPTION:${escTxt(`Free online class with PMTK. We'll email you the class link.${c.note ? ` ${c.note}` : ""}`)}`,
      "LOCATION:Online", "END:VEVENT"));
    lines.push("END:VCALENDAR");
    return lines.join("\r\n");
  }

  /* ---------- load ---------- */
  const CACHE_KEY = "pmtk-schedule-v2", CACHE_MS = 2 * 60 * 1000;
  async function load() {
    try {
      const c = JSON.parse(sessionStorage.getItem(CACHE_KEY) || "null");
      if (c && Date.now() - c.t < CACHE_MS) return { classes: c.classes, ok: true };
    } catch {}
    if (!CFG.sheets) return { classes: [], ok: false };
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 9000);
      const res = await fetch(`${CFG.sheets}?action=classes`, { signal: ctl.signal });
      clearTimeout(timer);
      const data = await res.json();
      if (!data.ok || !Array.isArray(data.classes)) throw new Error("bad reply");
      const classes = data.classes.filter((c) => c && c.id && subjectOf(c.subject) && /^\d{4}-\d{2}-\d{2}$/.test(c.first) && /^\d{2}:\d{2}$/.test(c.start));
      try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), classes })); } catch {}
      return { classes, ok: true };
    } catch {
      return { classes: [], ok: false };
    }
  }
  // Upcoming times for one subject, soonest first.
  const timesFor = (classes, subject) => classes
    .filter((c) => c.subject === subject)
    .map((c) => ({ c, d: describe(c) }))
    .filter((x) => x.d)
    .sort((a, b) => a.d.next.start - b.d.next.start);

  const offline = `<p class="class-empty">The class times couldn't load right now. You can still sign up and we'll email you the times.</p>`;

  /* ---------- classes page ---------- */
  function renderSchedule(root, classes, ok) {
    root.innerHTML = (ok ? "" : offline) + SUBJECTS.map((s) => {
      const times = timesFor(classes, s.name);
      const rows = times.length ? times.map(({ c, d }) => `
        <li class="slot">
          ${tile(d.tile)}
          <div class="slot__main">
            <b>${esc(d.head)}</b>
            <span>${esc(d.dates)}</span>
            ${c.note ? `<span class="slot__note">${esc(c.note)}</span>` : ""}
          </div>
          <div class="slot__side">
            ${spotsLabel(c) ? `<span class="spots${full(c) || c.left <= 3 ? " spots--low" : ""}">${esc(spotsLabel(c))}</span>` : ""}
            <a class="btn btn--sm${full(c) ? " btn--ghost" : ""}" href="signup.html?subject=${s.key}&amp;time=${encodeURIComponent(c.id)}" aria-label="${esc(`${full(c) ? "Join the waitlist" : "Sign up"}: ${d.label}`)}">${full(c) ? "Waitlist" : "Sign up"}</a>
          </div>
        </li>`).join("") : `
        <li class="slot slot--empty">
          <div class="slot__main"><b>${ok ? "New times coming soon" : "Times didn't load"}</b><span>Sign up now and we'll email you ${ok ? "when a time opens" : "the times"}.</span></div>
          <div class="slot__side"><a class="btn btn--sm btn--ghost" href="signup.html?subject=${s.key}" aria-label="Get notified about ${esc(s.name)} times">Get notified</a></div>
        </li>`;
      return `
      <section class="subj" id="${s.key}" data-subject="${s.key}" aria-labelledby="subj-${s.key}" style="--c:${s.color}">
        <div class="subj__pic"><img src="assets/still/${s.key}.webp" width="1000" height="750" alt="" loading="lazy"></div>
        <div class="subj__body">
          <div class="subj__head">
            <h2 id="subj-${s.key}">${esc(s.name)}</h2>
            <p>${esc(s.blurb)}</p>
          </div>
          <ul class="slots" role="list">${rows}</ul>
        </div>
      </section>`;
    }).join("");

    const filters = $("[data-class-filters]");
    if (!filters) return;
    filters.hidden = false;
    filters.innerHTML = [`<button class="filter-btn" type="button" data-filter="all" aria-pressed="true">All</button>`]
      .concat(SUBJECTS.map((s) => `<button class="filter-btn" type="button" data-filter="${s.key}" aria-pressed="false">${esc(s.name)}</button>`)).join("");
    const btns = $$("[data-filter]", filters), secs = $$(".subj", root), live = $(".filter-live");
    const apply = (val) => {
      let n = 0;
      secs.forEach((r) => {
        const show = val === "all" || r.dataset.subject === val;
        r.classList.toggle("is-hidden", !show);
        r.classList.remove("is-entering");
        if (show) { r.style.setProperty("--i", n++); void r.offsetWidth; r.classList.add("is-entering"); }
      });
      if (live) live.textContent = val === "all" ? "All subjects shown" : `${SUBJECTS.find((s) => s.key === val).name} shown`;
    };
    btns.forEach((b) => b.addEventListener("click", () => { btns.forEach((x) => x.setAttribute("aria-pressed", String(x === b))); apply(b.dataset.filter); }));
    const pre = (new URLSearchParams(location.search).get("subject") || location.hash.slice(1)).toLowerCase();
    if (pre) btns.find((b) => b.dataset.filter === pre)?.click();
  }

  /* ---------- home page: the next class of each subject ---------- */
  function renderCards(root, classes) {
    // the home page's subject list: fill in each subject's next class (the list itself is in the HTML)
    SUBJECTS.forEach((s) => {
      const el = $(`[data-subject-meta="${s.key}"]`, root), next = timesFor(classes, s.name)[0];
      if (el) el.textContent = next ? `Next class · ${dateShort(next.d.next.start)}` : "Times coming soon";
    });
  }

  /* ---------- sign-up: subject, then a time ---------- */
  // Subjects draw straight away; the times step waits for the schedule (its Next button is off until then).
  function setupSignup(subjRoot, timeRoot) {
    const form = subjRoot.closest("form");
    const q = new URLSearchParams(location.search);
    const wantSubj = subjectOf(q.get("subject"))?.key;
    const wantTime = q.get("time") || "";
    const timeNext = $("[data-next]", timeRoot.closest(".panel"));
    if (form.elements.time_zone) form.elements.time_zone.value = viewerTz;

    subjRoot.innerHTML = SUBJECTS.map((s) => `
      <label class="pick" style="--c:${s.color}">
        <input type="radio" name="subject" value="${esc(s.name)}" required${s.key === wantSubj ? " checked" : ""}>
        <span class="pick__card">
          <span class="pick__top"><b>${esc(s.name)}</b><span class="pick__tick" aria-hidden="true"></span></span>
          <span class="pick__when">${esc(s.blurb)}</span>
        </span>
      </label>`).join("");

    let classes = null, ok = true, shownFor = "";
    const help = form.elements.help_with;
    const drawTimes = () => {
      const subj = $("input[name=subject]:checked", subjRoot)?.value || "";
      $$("[data-chosen-subject]").forEach((el) => (el.textContent = subj || "this subject"));
      if (help) help.placeholder = subjectOf(subj)?.ask || help.placeholder;
      if (!subj) return;
      if (!classes) { timeRoot.innerHTML = `<p class="class-empty class-loading">Loading times…</p>`; if (timeNext) timeNext.disabled = true; return; }
      if (timeNext) timeNext.disabled = false;
      if (subj === shownFor) return;
      shownFor = subj;
      const times = timesFor(classes, subj);
      const pickMe = (id) => (wantTime && id === wantTime) || (!times.length && id === "");
      timeRoot.innerHTML = (ok ? "" : offline) + times.map(({ c, d }) => `
        <label class="pick">
          <input type="radio" name="class_id" value="${esc(c.id)}" required${pickMe(c.id) ? " checked" : ""} data-full="${full(c) ? "1" : ""}" data-label="${esc(d.label)}" data-first="${esc(d.first)}">
          <span class="pick__card pick__card--slot">
            ${tile(d.tile)}
            <span class="pick__body">
              <b>${esc(d.head)}</b>
              <span class="pick__when">${esc(d.dates)}</span>
              ${c.note ? `<span class="pick__when">${esc(c.note)}</span>` : ""}
              ${spotsLabel(c) ? `<span class="spots${full(c) || c.left <= 3 ? " spots--low" : ""}">${esc(spotsLabel(c))}</span>` : ""}
            </span>
            <span class="pick__tick" aria-hidden="true"></span>
          </span>
        </label>`).join("") + `
        <label class="pick">
          <input type="radio" name="class_id" value="" required${pickMe("") ? " checked" : ""} data-none="1" data-label="${esc(`${subj}: no time picked yet`)}">
          <span class="pick__card pick__card--slot pick__card--none">
            <span class="pick__body">
              <b>${times.length ? "None of these times work" : ok ? `No ${esc(subj)} times posted yet` : "Sign up without a time"}</b>
              <span class="pick__when">We'll email you ${times.length ? "when a new time opens" : ok ? "when one opens" : "the times"}.</span>
            </span>
            <span class="pick__tick" aria-hidden="true"></span>
          </span>
        </label>`;
      timeRoot.closest(".fieldset")?.classList.remove("has-error");
      sync();
    };
    const sync = () => {
      const chosen = $("input[name=class_id]:checked", timeRoot);
      const none = chosen?.dataset.none === "1";
      const wait = chosen?.dataset.full === "1";
      const state = !chosen ? "open" : none ? "none" : wait ? "waitlist" : "open";
      $$("[data-chosen-class]").forEach((el) => (el.textContent = chosen?.dataset.label || "your class"));
      $$("[data-chosen-first]").forEach((el) => (el.textContent = chosen?.dataset.first || ""));
      $$("[data-if-first]").forEach((el) => (el.hidden = !chosen?.dataset.first));
      $$("[data-if-waitlist]").forEach((el) => (el.hidden = state !== "waitlist"));
      $$("[data-if-none]").forEach((el) => (el.hidden = state !== "none"));
      $$("[data-if-open]").forEach((el) => (el.hidden = state !== "open"));
      if (form.elements._subject) form.elements._subject.value = `${state === "open" ? "Class sign-up" : "Waitlist"}: ${chosen?.dataset.label || ""}`;
      const cal = $("[data-add-calendar]");
      if (cal) {
        const c = (classes || []).find((x) => x.id === chosen?.value);
        cal.hidden = !(c && state === "open");
        cal.onclick = c ? () => {
          const blob = new Blob([icsFor(c)], { type: "text/calendar;charset=utf-8" });
          const a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = `PMTK-${c.subject}-class.ics`;
          document.body.append(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        } : null;
      }
    };
    subjRoot.addEventListener("change", drawTimes);
    addEventListener("pageshow", () => setTimeout(drawTimes)); // a reopened page gets its picked subject back after this ran
    timeRoot.addEventListener("change", sync);
    drawTimes();
    return (list, loaded) => { classes = list; ok = loaded; drawTimes(); };
  }

  // After a sign-up, the spot counts have changed: drop the cached list.
  document.addEventListener("submit", () => { try { sessionStorage.removeItem(CACHE_KEY); } catch {} }, true);

  // account.js uses these to show "My classes" times in the visitor's time zone.
  window.PMTK_SCHEDULE = { describe, subjectOf, tzName };

  const t = { schedule: $("[data-schedule]"), cards: $("[data-class-cards]"), subj: $("[data-subject-picker]"), time: $("[data-time-picker]") };
  if (!t.schedule && !t.cards && !t.subj) return;
  const signupReady = t.subj && t.time ? setupSignup(t.subj, t.time) : null;
  load().then(({ classes, ok }) => {
    if (t.schedule) renderSchedule(t.schedule, classes, ok);
    if (t.cards) renderCards(t.cards, classes);
    if (signupReady) signupReady(classes, ok);
    document.dispatchEvent(new CustomEvent("pmtk:classes", { detail: classes }));
  });
})();
