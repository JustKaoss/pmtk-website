/* =========================================================================
   PMTK community service certificate (certificate.html?no=PMTK-2026-001).
   Only for the signed-in volunteer, and only for a day PMTK has ticked "Verified"
   in the Volunteer hours tab. The details come from the sheet, through the
   Apps Script, after Google confirms who is signed in.
   ========================================================================= */
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/12.3.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.3.0/firebase-auth.js";

const CFG = window.PMTK_CONFIG || {};
const C = CFG.certificate || {};
const $ = (s) => document.querySelector(s);
const no = (new URLSearchParams(location.search).get("no") || "").trim();
const msg = $("[data-msg]"), title = document.title;

function say(text, link) {
  msg.textContent = text;
  if (link) { msg.append(" "); const a = document.createElement("a"); a.href = link.href; a.textContent = link.text; msg.append(a); }
  msg.classList.remove("msg--sr");
  $("[data-stage]").hidden = $("[data-print]").hidden = true; document.title = title;
}

// "2026-12-08" -> "December 8, 2026" (a calendar date, no time zone shifts)
const longDate = (ymd) => {
  const [y, m, d] = String(ymd).split("-").map(Number);
  if (!y || !m || !d) return "";
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" });
};
// 1 -> "1.0", 1.5 -> "1.5", 1.25 -> "1.25"
const hoursText = (h) => { const r = Math.round((+h || 0) * 100) / 100; return Number.isInteger(Math.round(r * 100) / 10) ? r.toFixed(1) : r.toFixed(2); };

function fill(row) {
  const contact = [CFG.email, C.phone, C.website].filter(Boolean).join("  ·  ");
  const values = {
    orgLine: C.orgLine || "",
    address: C.address || "",
    contact,
    name: row.name,
    start: longDate(row.date),
    end: longDate(row.date),
    hours: hoursText(row.hours),
    role: `Volunteer Tutor, ${row.subject}`,
    service: `Taught a free, live small-group ${row.subject} class on Google Meet for PMTK students${row.time ? ` (${row.time})` : ""}: planning the lesson, teaching the class and helping each student with what they needed.`,
    signer: C.signer || "PMTK Volunteer Program",
    signerTitle: C.signerTitle ? `${C.signerTitle}, PMTK` : "",
    issued: longDate(row.issued),
    certNo: row.certNo,
    verifyContact: [CFG.email, C.phone].filter(Boolean).join(" · ")
  };
  document.querySelectorAll("[data-c]").forEach((el) => { el.textContent = values[el.dataset.c] ?? ""; });
  document.querySelectorAll("[data-if]").forEach((el) => { el.hidden = !values[el.dataset.if]; });
  document.title = `PMTK certificate ${row.certNo} ${row.name}`; // also the PDF's file name
  msg.textContent = "Your certificate is ready."; msg.classList.add("msg--sr"); // only screen readers need to be told
  $("[data-stage]").hidden = false;
  const btn = $("[data-print]");
  btn.hidden = false;
  btn.onclick = () => window.print(); // not addEventListener: signing in again would print twice
  fit();
}

// On small screens, shrink the page to fit (printing always uses the real size).
function fit() {
  const page = $("[data-page]"), stage = $("[data-stage]");
  const s = Math.min(1, (innerWidth - 24) / page.offsetWidth);
  page.style.transformOrigin = "top left";
  page.style.transform = s < 1 ? `scale(${s})` : "";
  page.style.marginLeft = s < 1 ? `${(innerWidth - page.offsetWidth * s) / 2}px` : "";
  stage.style.height = s < 1 ? `${page.offsetHeight * s + 48}px` : "";
}
addEventListener("resize", () => { if (!$("[data-stage]").hidden) fit(); });

if (!/^PMTK-\d{4}-\d+$/.test(no)) {
  window.PMTK_SIGNIN = true; // nothing to wait for (js/config.js)
  say("This certificate link isn't complete. Open it from", { href: "account.html", text: "your account" });
} else {
  const auth = getAuth(getApps()[0] || initializeApp(CFG.firebase));
  const here = `certificate.html?no=${encodeURIComponent(no)}`;
  onAuthStateChanged(auth, async (user) => {
    window.PMTK_SIGNIN = true; // sign-in answered
    if (!user) { say("Sign in to see your certificate.", { href: `account.html?next=${encodeURIComponent(here)}`, text: "Sign in" }); return; }
    if (!user.emailVerified) { say("Verify your email first.", { href: `account.html?next=${encodeURIComponent(here)}`, text: "Go to your account" }); return; }
    try {
      const res = await fetch(CFG.sheets, { method: "POST", body: JSON.stringify({ action: "mine", idToken: await user.getIdToken() }) });
      const data = await res.json();
      if (auth.currentUser !== user) return; // somebody else is signed in by now, or nobody
      if (!data.ok) throw new Error(data.error || "failed");
      const row = (data.tutor?.hours || []).find((h) => h.verified && h.certNo === no);
      if (!row) { say(`We couldn't find certificate ${no} for ${user.email}. It shows up once PMTK has verified that day.`, { href: "account.html", text: "Back to your account" }); return; }
      if (!row.name) { say(`Certificate ${no} doesn't have your name on it yet.`, { href: "index.html#contact", text: "Message us" }); return; }
      fill(row);
    } catch {
      if (auth.currentUser !== user) return;
      say("Couldn't load your certificate right now. Check your connection and refresh.");
    }
  });
}
