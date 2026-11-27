/* =========================================================================
   PMTK account gate — a free account comes first (class sign-up and volunteer
   application), so the account can show their classes. Google is one tap; email goes through
   account.html and comes straight back here once the email is verified.
   The Apps Script checks the sign-in token again before saving anything.
   ========================================================================= */
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/12.3.0/firebase-app.js";
import { getAuth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signOut } from "https://www.gstatic.com/firebasejs/12.3.0/firebase-auth.js";

const CFG = window.PMTK_CONFIG || {};
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const FLAG = "pmtk-account";

const auth = getAuth(getApps()[0] || initializeApp(CFG.firebase));
auth.useDeviceLanguage();

// Where account.html should send people back to (this page, with the subject/time they picked).
const here = location.pathname.split("/").pop() + location.search;
$$("[data-gate-to]").forEach((a) => {
  const u = new URL(a.getAttribute("href"), location.href);
  u.searchParams.set("next", here);
  a.href = u.pathname.split("/").pop() + u.search;
});

let state = "";
function show(name) {
  if (name === state) return;
  state = name;
  $$("[data-gate-state]").forEach((el) => (el.hidden = el.dataset.gateState !== name));
  $("[data-gate]").hidden = name === "in";
  $$("[data-signup-body]").forEach((el) => (el.hidden = name !== "in"));
}
const say = (msg) => { const s = $("[data-gate-status]"); if (s) { s.textContent = msg || ""; s.classList.toggle("is-error", !!msg); } };

function remember(user) {
  try {
    if (user) localStorage.setItem(FLAG, JSON.stringify({ name: user.displayName || "", email: user.email || "" }));
    else localStorage.removeItem(FLAG);
  } catch {}
  dispatchEvent(new CustomEvent("pmtk:account"));
}

// The form says which of its fields hold the email and the name (data-email-field / data-name-field).
function fill(user) {
  $$("[data-gate-email-addr]").forEach((el) => (el.textContent = user.email || ""));
  const f = $("form[data-account-form]");
  if (!f) return;
  const email = f.elements[f.dataset.emailField], name = f.elements[f.dataset.nameField];
  if (email) email.value = user.email || "";
  if (name && !name.value && user.displayName) name.value = user.displayName;
}

function route(user) {
  if (!user) { remember(null); show("out"); return; }
  fill(user);
  if (!user.emailVerified) { show("verify"); return; }
  remember(user);
  show("in");
}

// If sign-in can't load (no connection, blocked), say so instead of spinning forever.
const slow = setTimeout(() => { if (!state) show("error"); }, 10000);
onAuthStateChanged(auth, (user) => { clearTimeout(slow); route(user); });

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
