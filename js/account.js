/* =========================================================================
   PMTK parent accounts: Firebase Authentication (Google or email).
   "Your classes" comes from the Google Sheet through the Apps Script,
   which checks the sign-in token before returning anything.
   ========================================================================= */
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.3.0/firebase-app.js";
import {
  getAuth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup,
  createUserWithEmailAndPassword, signInWithEmailAndPassword, updateProfile,
  sendEmailVerification, sendPasswordResetEmail, signOut, deleteUser
} from "https://www.gstatic.com/firebasejs/12.3.0/firebase-auth.js";
import { showSchoolNote } from "./email-check.js?v=1";

const CFG = window.PMTK_CONFIG || {};
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const FLAG = "pmtk-account";

const auth = getAuth(initializeApp(CFG.firebase));
auth.useDeviceLanguage();
// ?next=signup.html?... : where to go once signed in (only our own pages, never another site).
const NEXT = (() => {
  const n = new URLSearchParams(location.search).get("next") || "";
  return /^[a-z0-9-]+\.html(\?[^#\s<>"']*)?$/i.test(n) ? n : "";
})();
const actionSettings = () => {
  const u = new URL("account.html", location.href);
  if (NEXT) u.searchParams.set("next", NEXT);
  return { url: u.href };
};
if (NEXT) $$("[data-next-note]").forEach((el) => (el.hidden = false));

/* ---------- views ---------- */
let view = "loading", seen = false;
function show(name) {
  if (name === view) return;
  view = name;
  $$("[data-view]").forEach((v) => {
    const on = v.dataset.view === name;
    v.hidden = !on;
    if (on) { v.classList.remove("is-entering"); void v.offsetWidth; v.classList.add("is-entering"); }
  });
  if (window.PMTK_LENIS) window.PMTK_LENIS.scrollTo(0, { immediate: true, force: true }); else scrollTo({ top: 0 }); // a page that is still gliding would carry on
  // the keyboard and screen readers go along to the new view, except to the first one the page opens with
  const h = seen && $$("[data-view]").find((v) => !v.hidden)?.querySelector("h1, h2");
  if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  if (name !== "loading") seen = true;
}
function status(el, msg, isError = true) {
  if (!el) return;
  el.textContent = msg || "";
  el.classList.toggle("is-error", !!msg && isError);
  el.classList.toggle("is-ok", !!msg && !isError);
  if (msg && el.getBoundingClientRect().bottom > innerHeight) el.scrollIntoView({ block: "end" }); // with the pressed button still in sight where there is room
}
function busy(btn, on) { on ? btn.setAttribute("aria-busy", "true") : btn.removeAttribute("aria-busy"); }

/* ---------- remember who is signed in (header link + sign-up prefill on other pages) ---------- */
function saveFlag(user) {
  try { localStorage.setItem(FLAG, JSON.stringify({ name: user.displayName || "", email: user.email || "" })); } catch {}
  dispatchEvent(new CustomEvent("pmtk:account"));
}
function clearFlag() {
  try { localStorage.removeItem(FLAG); } catch {}
  dispatchEvent(new CustomEvent("pmtk:account"));
}

/* ---------- friendly error messages ---------- */
function explain(err) {
  const code = (err && err.code) || "";
  const map = {
    "auth/invalid-credential": "That email and password don't match. Try again, or reset your password.",
    "auth/wrong-password": "That email and password don't match. Try again, or reset your password.",
    "auth/user-not-found": "That email and password don't match. Try again, or reset your password.",
    "auth/invalid-login-credentials": "That email and password don't match. Try again, or reset your password.",
    "auth/email-already-in-use": "There's already an account with that email. Sign in instead.",
    "auth/weak-password": "Pick a longer password (at least 8 characters).",
    "auth/password-does-not-meet-requirements": "Pick a longer password (at least 8 characters).",
    "auth/invalid-email": "Check the email address.",
    "auth/missing-email": "Add your email.",
    "auth/too-many-requests": "Too many tries. Wait a minute, then try again.",
    "auth/network-request-failed": "No connection. Check your internet and try again.",
    "auth/popup-blocked": "Your browser blocked the Google window. Allow pop-ups for this site, or use email below.",
    "auth/unauthorized-domain": "Sign-in isn't switched on for this web address yet.",
    "auth/operation-not-allowed": "That sign-in method isn't switched on yet.",
    "auth/account-exists-with-different-credential": "That email already has an account. Sign in with your email and password.",
    "auth/user-disabled": "This account is turned off. Email us and we'll help.",
    "auth/requires-recent-login": "For safety, sign out, sign back in, then try again.",
    "auth/web-storage-unsupported": "Your browser is blocking sign-in. Turn off private mode or allow cookies, then try again."
  };
  return map[code] || "Something went wrong. Try again.";
}
const silent = (err) => ["auth/popup-closed-by-user", "auth/cancelled-popup-request", "auth/user-cancelled"].includes(err && err.code);

/* ---------- signed out: Google ---------- */
const outStatus = $("[data-email-form] .form-status");
$("[data-google]").addEventListener("click", async (e) => {
  const btn = e.currentTarget;
  status(outStatus, "");
  busy(btn, true);
  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    await signInWithPopup(auth, provider);
  } catch (err) {
    if (!silent(err)) status(outStatus, explain(err));
  } finally { busy(btn, false); }
});

/* ---------- signed out: email (sign in / create account) ---------- */
const form = $("[data-email-form]");
const nameIn = $("#a-name"), emailIn = $("#a-email"), passIn = $("#a-pass");
let mode = "in";
function setMode(m) {
  mode = m;
  $$("[data-mode]").forEach((b) => {
    const on = b.dataset.mode === m;
    b.setAttribute("aria-selected", String(on));
    b.tabIndex = on ? 0 : -1;
  });
  form.setAttribute("aria-labelledby", m === "in" ? "tab-in" : "tab-up");
  $$("[data-only]", form).forEach((el) => (el.hidden = el.dataset.only !== m));
  nameIn.disabled = m !== "up";
  passIn.autocomplete = m === "up" ? "new-password" : "current-password";
  $("[data-error-pass]").textContent = m === "up" ? "Use at least 8 characters." : "Add your password.";
  $("[data-title-out]").textContent = m === "up" ? "Join us." : "Sign in.";
  $$(".has-error", form).forEach((f) => { f.classList.remove("has-error"); window.PMTK_MARK?.(f); });
  status(outStatus, "");
}
$$("[data-mode]").forEach((b) => {
  b.addEventListener("click", () => setMode(b.dataset.mode));
  b.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const next = b.dataset.mode === "in" ? "up" : "in";
    setMode(next);
    $(`[data-mode="${next}"]`).focus();
  });
});
setMode(new URLSearchParams(location.search).get("mode") === "up" ? "up" : "in");

$("[data-toggle-pass]").addEventListener("click", (e) => {
  const showing = passIn.type === "text";
  passIn.type = showing ? "password" : "text";
  e.currentTarget.textContent = showing ? "Show" : "Hide"; // the word says it all: with a pressed state on top it would read "Hide, pressed"
});

function check(scope) {
  let bad = null;
  $$(".field", scope).forEach((f) => f.classList.remove("has-error"));
  $$("input", scope).forEach((el) => {
    if (el.disabled || el.closest("[hidden]")) return;
    if (mode === "up" && el === passIn && el.value.length < 8) { el.setCustomValidity("short"); } else el.setCustomValidity("");
    if (el.type === "email") el.value = el.value.trim();
    if (!el.checkValidity() || (el.required && !el.value.trim())) { el.closest(".field").classList.add("has-error"); bad ??= el; }
  });
  $$(".field", scope).forEach((f) => window.PMTK_MARK?.(f)); // says the red words too (js/main.js)
  bad?.focus();
  return !bad;
}
[form, $("[data-reset-form]")].forEach((f) => f.addEventListener("input", (e) => {
  const w = e.target.closest(".field");
  if (w?.classList.contains("has-error")) { e.target.setCustomValidity(""); if (e.target.checkValidity()) { w.classList.remove("has-error"); window.PMTK_MARK?.(w); } }
}));

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  status(outStatus, "");
  if (!check(form)) return;
  const btn = $("[type=submit]", form);
  busy(btn, true);
  try {
    if (mode === "up") {
      const cred = await createUserWithEmailAndPassword(auth, emailIn.value, passIn.value);
      passIn.value = "";
      try {
        await updateProfile(cred.user, { displayName: nameIn.value.trim().slice(0, 80) });
        await sendEmailVerification(cred.user, actionSettings());
        resendAt = Date.now() + 60000;
      } catch (err) {
        // the account exists; the "check your email" view has a "Send it again" button
        status(vStatus, explain(err));
      }
      route(auth.currentUser);
    } else {
      await signInWithEmailAndPassword(auth, emailIn.value, passIn.value);
      passIn.value = "";
    }
  } catch (err) {
    if (err.code === "auth/email-already-in-use") setMode("in");
    status(outStatus, explain(err));
  } finally { busy(btn, false); }
});

/* ---------- forgot password ---------- */
$("[data-forgot]").addEventListener("click", () => {
  $("#r-email").value = emailIn.value.trim();
  status($("[data-reset-form] .form-status"), "");
  show("reset");
  $("#r-email").focus();
});
$$("[data-go]").forEach((b) => b.addEventListener("click", () => show(b.dataset.go)));
$("[data-reset-form]").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.currentTarget, st = $(".form-status", f), btn = $("[type=submit]", f);
  status(st, "");
  if (!check(f)) return;
  busy(btn, true);
  try {
    await sendPasswordResetEmail(auth, $("#r-email").value, actionSettings());
    status(st, "Done. If there's an account for that email, a link is on its way. Check spam too.", false);
  } catch (err) {
    // don't reveal whether an account exists
    if (err.code === "auth/user-not-found") status(st, "Done. If there's an account for that email, a link is on its way. Check spam too.", false);
    else status(st, explain(err));
  } finally { busy(btn, false); }
});

/* ---------- check your email ---------- */
const vStatus = $("[data-verify-status]");
async function recheck(fromButton) {
  const user = auth.currentUser;
  if (!user) return;
  const btn = $("[data-verified]");
  if (fromButton) busy(btn, true);
  try {
    await user.reload();
    if (auth.currentUser.emailVerified) { await auth.currentUser.getIdToken(true); status(vStatus, ""); route(auth.currentUser); }
    else if (fromButton) status(vStatus, "Not yet. Open the email and click the link first.");
  } catch (err) { if (fromButton) status(vStatus, explain(err)); }
  finally { busy(btn, false); }
}
$("[data-verified]").addEventListener("click", () => recheck(true));
document.addEventListener("visibilitychange", () => { if (!document.hidden && view === "verify") recheck(false); });
let resendAt = 0;
$("[data-resend]").addEventListener("click", async () => {
  if (!auth.currentUser) return;
  if (Date.now() < resendAt) { status(vStatus, "Sent. Give it a minute before asking again."); return; }
  try {
    await sendEmailVerification(auth.currentUser, actionSettings());
    resendAt = Date.now() + 60000;
    status(vStatus, "Sent again.", false);
  } catch (err) { status(vStatus, explain(err)); }
});

/* ---------- sign out / delete ---------- */
$$("[data-signout]").forEach((b) => b.addEventListener("click", () => signOut(auth)));
$("[data-delete]").addEventListener("click", async (e) => {
  const btn = e.currentTarget, st = $("[data-delete-status]");
  status(st, "");
  busy(btn, true);
  try { await deleteUser(auth.currentUser); status(outStatus, "Your account is deleted.", false); setTimeout(() => { outStatus.tabIndex = -1; outStatus.scrollIntoView({ block: "center" }); outStatus.focus({ preventScroll: true }); }, 60); }
  catch (err) { status(st, explain(err)); }
  finally { busy(btn, false); }
});
if (CFG.email) $$("[data-email-link]").forEach((a) => { a.href = `mailto:${CFG.email}`; a.textContent = CFG.email; });

/* ---------- your classes ---------- */
const STATUS = {
  New: ["Spot saved", "new"], Contacted: ["Spot saved", "new"], Scheduled: ["Scheduled", "sched"],
  Active: ["In class", "active"], Waitlist: ["Waitlist", "wait"], Done: ["Finished", "done"]
};
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

/** nothing of the last person may stay on the page for the next one: their classes, students and links */
function wipe() { renderTeach(null, 0); $("[data-teach-list]").replaceChildren(); $("[data-mine]").replaceChildren(); }

async function loadMine(user) {
  const box = $("[data-mine]"); wipe();
  box.replaceChildren(el("p", "class-empty class-loading", "Loading your classes…"));
  try {
    if (!CFG.sheets) throw new Error("no endpoint");
    const idToken = await user.getIdToken();
    // text/plain keeps this a "simple" request (no CORS preflight); the token travels in the body, never the URL.
    const res = await fetch(CFG.sheets, { method: "POST", body: JSON.stringify({ action: "mine", idToken }) });
    const data = await res.json();
    if (auth.currentUser !== user) return; // somebody else is signed in by now
    if (!data.ok) throw new Error(data.error || "failed");
    renderMine(box, data.signups || []);
    renderTeach(data.tutor || null, (data.signups || []).length);
  } catch (err) {
    if (auth.currentUser !== user) return;
    console.warn("PMTK: couldn't load classes", err);
    const p = el("p", "class-empty", "Couldn't load your classes right now. ");
    const retry = el("button", "link-btn", "Try again");
    retry.type = "button";
    retry.addEventListener("click", () => loadMine(auth.currentUser || user));
    p.append(retry);
    box.replaceChildren(p);
  }
}

function renderMine(box, rows) {
  if (!rows.length) {
    const p = el("p", "class-empty", "No classes yet. ");
    const a = el("a", "text-link", "Join one");
    a.href = "signup.html";
    p.append(a, document.createTextNode(", it takes two minutes."));
    box.replaceChildren(p);
    return;
  }
  const list = el("ul", "mine__list");
  list.setAttribute("role", "list");
  rows.forEach((r, i) => {
    const [label, tone] = r.status === "Waitlist" && !r.slot && /^No time picked/.test(r.classTime || "") ? ["Waiting for a time", "wait"] : STATUS[r.status] || ["Spot saved", "new"]; // "Waitlist" means the class is full
    const li = el("li", "mine__row");
    li.style.setProperty("--i", i);
    const main = el("div");
    main.append(el("h3", null, r.subject || "Class"));
    const who = [r.student, r.grade ? `grade ${r.grade}` : ""].filter(Boolean).join(" · ");
    if (who) main.append(el("span", "grade", who));
    if (r.help) main.append(el("p", "mine__help", r.help));
    // Show the time in this visitor's own time zone when the class time is still on the schedule.
    const live = r.slot && window.PMTK_SCHEDULE ? window.PMTK_SCHEDULE.describe(r.slot) : null;
    const when = el("div", "when");
    when.append(el("b", null, live ? live.head : (r.classTime && !/^No time picked/.test(r.classTime) ? r.classTime : "Time to be announced")));
    if (live) when.append(el("span", "mine__date", live.dates));
    when.append(el("span", "mine__date", "Live on Google Meet"));
    if (r.submitted) when.append(el("span", "mine__date", `Signed up ${new Date(r.submitted).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`));
    li.append(main, when, el("span", `pill pill--${tone}`, label));
    // The Meet link goes full width under the row once we've confirmed the sign-up; otherwise, when to expect it.
    if (r.meet) li.append(meetBox(r.meet));
    else if (["New", "Contacted", "Scheduled", "Active"].includes(r.status) && r.slot) li.append(el("p", "meet-soon", "Google Meet link: we'll email it before your first class, and it'll show here."));
    list.append(li);
  });
  box.replaceChildren(list);
}

/* ---------- Google Meet link (families once approved, tutors always) ---------- */
function meetBox(m) {
  const box = el("div", "meet-box");
  box.append(el("span", "meet-box__label", "Google Meet"));
  const facts = el("div", "meet-box__facts");
  if (m.code) { const p = el("span"); p.append(document.createTextNode("Meeting code "), el("b", null, m.code)); facts.append(p); }
  box.append(facts);
  if (/^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/.test(m.link || "")) {
    const a = el("a", "btn btn--sm", "Join on Google Meet");
    a.href = m.link; a.target = "_blank"; a.rel = "noopener";
    box.append(a);
  }
  return box;
}

/* ---------- volunteers: classes you teach ---------- */
function renderTeach(t, parentCount) {
  const sec = $("[data-teach]"), list = $("[data-teach-list]"), parent = $("[data-parent-section]");
  sec.hidden = !t;
  // A volunteer with no children signed up doesn't need an empty "Your classes" list.
  if (parent) parent.hidden = !!t && !parentCount;
  if (!t) return;
  if (!t.classes.length) {
    list.replaceChildren(el("p", "class-empty", t.approved
      ? "You're an approved PMTK volunteer. No class is assigned to you yet. When you get one, it shows up here."
      : "Thanks for applying to teach. We're reviewing your application and will email you. Once you're approved and given a class, it shows up here."));
    if (t.hours?.length) list.append(hoursBox(t.hours));
    return;
  }
  const S = window.PMTK_SCHEDULE;
  const ul = el("ul", "teach__list");
  ul.setAttribute("role", "list");
  t.classes.forEach((c, i) => {
    const li = el("li", "teach__card");
    li.style.setProperty("--i", i);
    const head = el("div", "teach__head");
    head.append(el("h3", null, c.slot.subject), el("span", "teach__id", c.slot.id));
    li.append(head);
    const d = S ? S.describe(c.slot) : null;
    const when = el("p", "teach__when");
    when.append(el("b", null, d ? d.head : "No upcoming dates"));
    if (d) when.append(el("span", null, d.dates));
    li.append(when);
    li.append(c.meet ? meetBox(c.meet) : el("p", "meet-soon", "Google Meet link coming soon. We'll add it before the first class."));
    if (c.plan) {
      const plan = el("div", "teach__plan");
      plan.append(el("span", "teach__label", "Lesson plan"), el("p", null, c.plan));
      li.append(plan);
    }
    const kids = el("div", "teach__kids");
    kids.append(el("span", "teach__label", `Students (${c.students.length})`));
    if (!c.students.length) kids.append(el("p", "class-empty", "No students yet."));
    else {
      const sl = el("ul", "teach__students");
      sl.setAttribute("role", "list");
      c.students.forEach((s) => {
        const row = el("li");
        row.append(el("b", null, s.name || "Student"));
        const meta = [s.grade ? `grade ${s.grade}` : "", s.level].filter(Boolean).join(" · ");
        if (meta) row.append(el("span", "teach__meta", meta));
        if (s.help) row.append(el("span", "teach__help", `Needs help with: ${s.help}`));
        sl.append(row);
      });
      kids.append(sl);
    }
    li.append(kids);
    ul.append(li);
  });
  list.replaceChildren(ul);
  if (t.hours?.length) list.append(hoursBox(t.hours));
}

/* ---------- volunteers: hours taught + community service certificates ---------- */
const dayLabel = (ymd) => {
  const [y, m, d] = String(ymd).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", year: "numeric" });
};
const hrs = (h) => { const r = Math.round((+h || 0) * 100) / 100; return Number.isInteger(Math.round(r * 100) / 10) ? r.toFixed(1) : r.toFixed(2); };
function hoursBox(hours) {
  const box = el("section", "hours");
  const total = hours.filter((h) => h.verified).reduce((s, h) => s + (+h.hours || 0), 0);
  const head = el("div", "hours__head");
  head.append(el("h3", null, "Volunteer hours"), el("span", "hours__total", `${hrs(total)} verified ${Math.round(total * 100) === 100 ? "hour" : "hours"}`));
  box.append(head, el("p", "hours__note", "After each class you teach, PMTK checks it and marks it verified. Then you can print a community service certificate for that day."));
  const ul = el("ul", "hours__list");
  ul.setAttribute("role", "list");
  hours.forEach((h) => {
    const li = el("li", "hours__row");
    const info = el("div");
    info.append(el("b", null, dayLabel(h.date)), el("span", null, [h.subject, h.time, `${hrs(h.hours)} h`].filter(Boolean).join(" · ")));
    li.append(info);
    if (h.verified && h.certNo) {
      const a = el("a", "btn btn--sm", "Certificate");
      a.href = `certificate.html?no=${encodeURIComponent(h.certNo)}`;
      a.target = "_blank"; a.rel = "noopener";
      a.setAttribute("aria-label", `Certificate for ${dayLabel(h.date)} (${h.certNo})`);
      li.append(a);
    } else {
      li.append(el("span", "pill pill--wait", "Waiting to be verified"));
    }
    ul.append(li);
  });
  box.append(ul);
  return box;
}

/* ---------- route on sign-in state ---------- */
let here = false; // was somebody signed in on this page?
function route(user) {
  if (!user) {
    wipe(); clearFlag(); document.title = "Your account | PMTK";
    if (here) { form.reset(); $("[data-reset-form]").reset(); $$("[data-user-email], [data-user-first]").forEach((n) => (n.textContent = "")); }
    status(vStatus, ""); status($("[data-delete-status]"), ""); $(".acct__danger").open = false; resendAt = 0; // messages of the last account
    $$(".has-error").forEach((f) => { f.classList.remove("has-error"); window.PMTK_MARK?.(f); });
    here = false; show("out"); return;
  }
  here = true;
  $$("[data-user-email]").forEach((n) => (n.textContent = user.email || ""));
  showSchoolNote(user.email);
  if (!user.emailVerified) { show("verify"); return; }
  saveFlag(user);
  if (NEXT) { location.replace(NEXT); return; }
  const first = (user.displayName || "").trim().split(/\s+/)[0] || "there";
  $("[data-user-first]").textContent = first;
  const google = user.providerData.some((p) => p.providerId === "google.com");
  $("[data-user-via]").textContent = google ? "Signed in with Google" : "";
  document.title = "Your classes | PMTK";
  show("in");
  loadMine(user);
}
onAuthStateChanged(auth, (user) => { window.PMTK_SIGNIN = true; route(user); }); // sign-in answered: no need for "Can't reach sign-in" (js/config.js)
