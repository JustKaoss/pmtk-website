/* =========================================================================
   PMTK account gate: a free account comes first (class sign-up and volunteer
   application), so the account can show their classes. Google is one tap; email goes through
   account.html and comes straight back here once the email is verified.
   The Apps Script checks the sign-in token again before saving anything.
   ========================================================================= */
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/12.3.0/firebase-app.js";
import { getAuth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signOut } from "https://www.gstatic.com/firebasejs/12.3.0/firebase-auth.js";
import { showSchoolNote } from "./email-check.js?v=1";

const CFG = window.PMTK_CONFIG || {};
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const FLAG = "pmtk-account";

const auth = getAuth(getApps()[0] || initializeApp(CFG.firebase));
auth.useDeviceLanguage();

// Where account.html should send people back to (this page, with the subject/time they picked).
const here = location.pathname.split("/").pop().replace(/(\.html)?$/, ".html") + location.search; // GitHub also opens the page as /signup
$$("[data-gate-to]").forEach((a) => {
  const u = new URL(a.getAttribute("href"), location.href);
  u.searchParams.set("next", here);
  a.href = u.pathname.split("/").pop() + u.search;
});

let state = "", seen = false;
function show(name) {
  if (name === state) return;
  state = name;
  $$("[data-gate-state]").forEach((el) => (el.hidden = el.dataset.gateState !== name));
  $("[data-gate]").hidden = name === "in";
  $$("[data-signup-body]").forEach((el) => (el.hidden = name !== "in"));
  $(".has-side")?.classList.toggle("is-in", name === "in");
  if ($("[data-dock]") && name !== "loading") { document.documentElement.classList.toggle("docked", name === "in"); dispatchEvent(new CustomEvent("pmtk:dock")); } // past the door the books stand beside the form (js/page.js)
  // the keyboard and screen readers go along to the new part, except to the first one a page opens with
  const h = seen && $$(name === "in" ? "[data-signup-body] h2" : `[data-gate-state="${name}"] h2`).find((e) => e.offsetParent);
  if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  if (name !== "loading") seen = true;
}
const say = (msg) => { const s = $("[data-gate-status]"); if (s) { s.textContent = msg || ""; s.classList.toggle("is-error", !!msg); if (msg && s.getBoundingClientRect().bottom > innerHeight) s.scrollIntoView({ block: "end" }); } };

function remember(user) {
  try {
    if (user) localStorage.setItem(FLAG, JSON.stringify({ name: user.displayName || "", email: user.email || "" }));
    else localStorage.removeItem(FLAG);
  } catch {}
  dispatchEvent(new CustomEvent("pmtk:account"));
}

// The form says which of its fields hold the email and the name (data-email-field / data-name-field).
let lastName = ""; try { lastName = JSON.parse(localStorage.getItem(FLAG) || "null")?.name || ""; } catch {} // the name filled in for the last account (main.js does it from the same note): it goes when that person goes, a name typed by hand stays
function fill(user) {
  $$("[data-gate-email-addr]").forEach((el) => (el.textContent = user.email || ""));
  showSchoolNote(user.email);
  const f = $("form[data-account-form]");
  if (!f) return;
  const email = f.elements[f.dataset.emailField], name = f.elements[f.dataset.nameField];
  if (email) email.value = user.email || "";
  if (name && (!name.value || name.value === lastName)) name.value = user.displayName || "";
  lastName = user.displayName || "";
}

let who = ""; // the last account on this page
function route(user) {
  if (!user) { remember(null); reapply = false; const s = $("[data-gate-verify-status]"); if (s) s.textContent = ""; show("out"); return; }
  if (who && who !== user.uid && $(".success:not([hidden])")) { location.reload(); return; } // the thank-you of the last account is not for this one
  who = user.uid; fill(user);
  if (!user.emailVerified) { show("verify"); return; }
  remember(user);
  if ($("form[data-check-volunteer]") && !reapply) { checkApplied(user); return; }
  show("in");
}

/* ---------- volunteer page: already applied? ----------
   Asks the sheet (same private "mine" call as My account) whether this account has applied to volunteer.
   If so, shows where their application stands instead of a blank form. Any problem: just show the form. */
let reapply = false;
const appliedKey = (user) => "pmtk-vol:" + user.uid;

function showApplied(v) {
  if (!v || v.none) { show("in"); return; }
  const set = (sel, text) => $$(sel).forEach((el) => (el.textContent = text));
  if (v.approved && v.classes) {
    set("[data-applied-step]", "Approved volunteer");
    set("[data-applied-title]", "You're already a PMTK tutor.");
    set("[data-applied-why]", `Your ${v.classes === 1 ? "class" : "classes"}, students, lesson plan and Google Meet link are in your account.`);
  } else if (v.approved) {
    set("[data-applied-step]", "Approved volunteer");
    set("[data-applied-title]", "You're an approved volunteer.");
    set("[data-applied-why]", "Thanks for joining PMTK. No class is assigned to you yet. When you get one, it shows up in your account.");
  } else {
    set("[data-applied-step]", "Your application");
    set("[data-applied-title]", "We got your application.");
    set("[data-applied-why]", "We're reviewing it and will email you. Once you're approved and given a class, it shows up in your account.");
  }
  show("applied");
}

async function checkApplied(user) {
  let cached = null;
  try { cached = JSON.parse(sessionStorage.getItem(appliedKey(user)) || "null"); } catch {}
  if (cached) showApplied(cached); else show("loading");
  try {
    if (!CFG.sheets) throw new Error("no endpoint");
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    // text/plain keeps this a "simple" request; the token travels in the body, never the URL.
    const res = await fetch(CFG.sheets, { method: "POST", body: JSON.stringify({ action: "mine", idToken: await user.getIdToken() }), signal: ctrl.signal });
    clearTimeout(timer);
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || "failed");
    const t = data.tutor;
    const v = t ? { approved: !!t.approved, classes: (t.classes || []).length } : { none: true };
    try { sessionStorage.setItem(appliedKey(user), JSON.stringify(v)); } catch {}
    if (reapply || auth.currentUser !== user) return;
    showApplied(v);
  } catch (err) {
    console.warn("PMTK: couldn't check for an earlier application", err);
    if (!reapply && auth.currentUser === user && state === "loading") show("in");
  }
}

$$("[data-gate-reapply]").forEach((b) => b.addEventListener("click", () => {
  reapply = true;
  show("in");
  $("form[data-account-form] .panel input:not([type=hidden])")?.focus(); // the first real field (the trap for robots comes before it)
}));

// If sign-in can't load (no connection, blocked), say so instead of spinning forever.
const slow = setTimeout(() => { if (!state) show("error"); }, 10000);
onAuthStateChanged(auth, (user) => { clearTimeout(slow); window.PMTK_SIGNIN = true; route(user); }); // answered: no need for the message in js/config.js

$("[data-gate-google]")?.addEventListener("click", async (e) => {
  const btn = e.currentTarget;
  say("");
  btn.setAttribute("aria-busy", "true");
  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    await signInWithPopup(auth, provider);
  } catch (err) {
    const code = err?.code || "";
    if (!["auth/popup-closed-by-user", "auth/cancelled-popup-request", "auth/user-cancelled"].includes(code)) {
      say(code === "auth/popup-blocked"
        ? "Your browser blocked the Google window. Allow pop-ups for this site, or use your email instead."
        : code === "auth/network-request-failed" ? "No connection. Check your internet and try again." : "Couldn't sign in. Try again, or use your email instead.");
    }
  } finally { btn.removeAttribute("aria-busy"); }
});

$("[data-gate-recheck]")?.addEventListener("click", async (e) => {
  const btn = e.currentTarget, st = $("[data-gate-verify-status]");
  btn.setAttribute("aria-busy", "true");
  try {
    await auth.currentUser?.reload();
    if (auth.currentUser?.emailVerified) { await auth.currentUser.getIdToken(true); route(auth.currentUser); }
    else if (st) st.textContent = "Not yet. Open the email and click the link first.";
  } catch { if (st) st.textContent = "Couldn't check. Try again."; }
  finally { btn.removeAttribute("aria-busy"); }
});
document.addEventListener("visibilitychange", async () => {
  if (document.hidden || state !== "verify" || !auth.currentUser) return;
  try { await auth.currentUser.reload(); if (auth.currentUser.emailVerified) { await auth.currentUser.getIdToken(true); route(auth.currentUser); } } catch {}
});

$$("[data-gate-signout]").forEach((b) => b.addEventListener("click", () => signOut(auth)));

// main.js asks for a fresh sign-in token when the form is sent.
window.PMTK_AUTH = {
  token: async () => (auth.currentUser && auth.currentUser.emailVerified ? auth.currentUser.getIdToken() : null)
};
